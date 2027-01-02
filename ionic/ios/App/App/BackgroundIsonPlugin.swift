import AVFoundation
import Capacitor
import Foundation
import MediaPlayer

/// One φθόγγος the ison can hold, as the page computed it on its own ladder.
struct IsonChoice: Equatable {
    let label: String
    let frequencyHz: Double
}

/// What the page asks the background ison to hold: «Ίσον σε…»'s choices by pitch, and the one held.
struct IsonRequest: Equatable {
    let modeKey: String
    let modeName: String
    let choices: [IsonChoice]
    var index: Int
    let baseIndex: Int
    let timbre: String
    let texts: [String: String]

    var held: IsonChoice { choices[index] }

    /// Nil when the page's request is not one: no mode, no choices, or an index off the list.
    init?(_ data: [String: Any]) {
        guard let modeKey = data["modeKey"] as? String, !modeKey.isEmpty,
              let list = data["choices"] as? [[String: Any]], !list.isEmpty else { return nil }
        let choices = list.compactMap { item -> IsonChoice? in
            guard let hz = (item["frequencyHz"] as? NSNumber)?.doubleValue, hz > 0, hz.isFinite else { return nil }
            return IsonChoice(label: item["label"] as? String ?? "", frequencyHz: hz)
        }
        let index = (data["index"] as? NSNumber)?.intValue ?? -1
        guard choices.count == list.count, choices.indices.contains(index) else { return nil }
        let base = (data["baseIndex"] as? NSNumber)?.intValue ?? index
        self.modeKey = modeKey
        self.modeName = data["modeName"] as? String ?? ""
        self.choices = choices
        self.index = index
        self.baseIndex = choices.indices.contains(base) ? base : index
        self.timbre = data["timbre"] as? String ?? "CLEAN"
        self.texts = data["texts"] as? [String: String] ?? [:]
    }

    var asData: [String: Any] {
        [
            "modeKey": modeKey,
            "modeName": modeName,
            "choices": choices.map { ["label": $0.label, "frequencyHz": $0.frequencyHz] },
            "index": index,
            "baseIndex": baseIndex,
            "timbre": timbre,
            "texts": texts,
        ]
    }

    func text(_ key: String, _ argument: String) -> String {
        (texts[key] ?? "%1$s").replacingOccurrences(of: "%1$s", with: argument)
    }
}

/// «Συνέχισε στο παρασκήνιο» on the iPhone (ClickUp 1amndjntq9b, PR 6b), the twin of Android's
/// `BackgroundIsonService`: the page hands every change of its ison here from the first moment, and the
/// `audio` background mode keeps it sounding with the screen locked or over another app.
///
/// iOS has no notification with buttons for this, so the **lock screen and Control Center** stand in for
/// it: ⏮ and ⏭ walk «Ίσον σε…»'s choices by pitch (φθόγγος − and +), pause is «Στάση», and play sounds
/// the same ison again, which iOS allows from those controls. It stops by itself after an hour, when the
/// headphones come out, or when a call interrupts it, and then waits paused there. The page follows every
/// change through `change`. Everything runs on the main queue.
@objc(BackgroundIsonPlugin)
public class BackgroundIsonPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackgroundIsonPlugin"
    public let jsName = "BackgroundIson"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "play", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "forget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "tone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endTone", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "current", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "askNotifications", returnType: CAPPluginReturnPromise),
    ]

    /// An hour: longer than any practice session, short enough not to play all night.
    static let maxPlaySeconds: TimeInterval = 60 * 60

    /// Whether its engine runs: the touch tones then keep the shared session active.
    static var isSounding: Bool {
        soundingLock.lock()
        defer { soundingLock.unlock() }
        return sounding
    }
    private static let soundingLock = NSLock()
    private static var sounding = false

    private let engine = AVAudioEngine()
    private var source: AVAudioSourceNode?
    /// The ison, and the απήχημα's tone over it.
    private var voices: IsonWithTones?
    /// What sounds, or nil.
    private var request: IsonRequest?
    /// The last request sounded, which play on the lock screen sounds again after a stop.
    private var last: IsonRequest?
    private var timeUp: Timer?
    private var commandsOn = false
    /// Whether the engine last started on headphones or another output of their kind, not the phone itself.
    private var startedOffPhone = false

    override public func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(routeChanged(_:)),
                           name: AVAudioSession.routeChangeNotification, object: nil)
        center.addObserver(self, selector: #selector(interrupted(_:)),
                           name: AVAudioSession.interruptionNotification, object: nil)
        center.addObserver(self, selector: #selector(engineReconfigured(_:)),
                           name: .AVAudioEngineConfigurationChange, object: engine)
    }

    @objc func play(_ call: CAPPluginCall) {
        guard let next = IsonRequest(call.options as? [String: Any] ?? [:]) else {
            call.reject("not a background ison request")
            return
        }
        DispatchQueue.main.async {
            call.resolve(["started": self.sound(next)])
        }
    }

    /// Silences a sounding ison and takes it off the lock screen; a paused one keeps its play, as Android's
    /// stopped notification keeps «Αναπαραγωγή».
    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.request != nil {
                self.pause()
                self.clearLockScreen()
            }
            call.resolve()
        }
    }

    /// «Συνέχισε στο παρασκήνιο» turned off: silent, and gone from the lock screen.
    @objc func forget(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.request != nil { self.pause() }
            self.last = nil
            self.clearLockScreen()
            call.resolve()
        }
    }

    /// A tone of the απήχημα over the sounding ison, in its own engine, so that the two never cancel each other
    /// (ClickUp 1amndjnxxwj). `heardInMs` is null when no ison sounds, and the page then plays it elsewhere.
    @objc func tone(_ call: CAPPluginCall) {
        guard let frequency = call.getDouble("frequency"), frequency > 0, frequency.isFinite else {
            call.reject("frequency must be a positive number")
            return
        }
        DispatchQueue.main.async {
            guard let voices = self.voices, self.engine.isRunning else {
                call.resolve(["heardInMs": NSNull()])
                return
            }
            voices.start(frequencyHz: frequency)
            let session = AVAudioSession.sharedInstance()
            call.resolve(["heardInMs": (session.outputLatency + session.ioBufferDuration) * 1000])
        }
    }

    @objc func endTone(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.voices?.release()
            call.resolve()
        }
    }

    @objc func current(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["playing": self.request?.asData ?? NSNull()])
        }
    }

    /// No notification to allow on the iPhone: the lock screen shows it as it is.
    @objc func askNotifications(_ call: CAPPluginCall) {
        call.resolve(["granted": true])
    }

    // ---- sounding -----------------------------------------------------------------------------------

    /// Starts, moves or restarts the ison; false when the engine would not start.
    private func sound(_ next: IsonRequest) -> Bool {
        let before = request
        let fresh = before == nil || voices == nil || !engine.isRunning
        request = next
        last = next
        if fresh {
            do {
                try start(next)
            } catch {
                // The page plays the ison itself on the refusal; a silence published here would turn it off there.
                request = nil
                stopEngine()
                timeUp?.invalidate()
                timeUp = nil
                clearLockScreen()
                CAPLog.print("BackgroundIson: could not start: \(error.localizedDescription)")
                return false
            }
            if before == nil { scheduleTimeUp() }
        } else if before?.timbre != next.timbre {
            voices?.changeTimbre(frequencyHz: next.held.frequencyHz, timbre: next.timbre)
        } else if before?.held.frequencyHz != next.held.frequencyHz {
            voices?.ison.requestedHz = next.held.frequencyHz
        }
        showOnLockScreen(next, playing: true)
        publish()
        return true
    }

    private func start(_ next: IsonRequest) throws {
        let session = AVAudioSession.sharedInstance()
        // «Πού είμαι» may hold the microphone through the WebView (play and record): keep that category.
        if session.category != .playback, session.category != .playAndRecord {
            try session.setCategory(.playback, mode: .default)
        }
        try session.setActive(true)
        stopEngine()
        let format = engine.outputNode.inputFormat(forBus: 0)
        let rate = format.sampleRate > 0 ? format.sampleRate : 48_000
        let ison = IsonTone(frequencyHz: next.held.frequencyHz, timbre: next.timbre, sampleRate: rate)
        let voices = IsonWithTones(ison: ison, timbre: next.timbre, sampleRate: rate)
        let mono = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1)!
        let node = AVAudioSourceNode(format: mono) { _, _, frameCount, bufferList in
            let buffers = UnsafeMutableAudioBufferListPointer(bufferList)
            if let data = buffers.first?.mData?.assumingMemoryBound(to: Float.self) {
                voices.render(into: data, count: Int(frameCount))
            }
            return noErr
        }
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: mono)
        source = node
        self.voices = voices
        try engine.start()
        startedOffPhone = Self.isOffPhone(session.currentRoute)
        Self.setSounding(true)
    }

    /// The route plays somewhere other than the phone's own speaker or earpiece.
    private static func isOffPhone(_ route: AVAudioSessionRouteDescription) -> Bool {
        route.outputs.contains { $0.portType != .builtInSpeaker && $0.portType != .builtInReceiver }
    }

    /// One φθόγγος up (> 0) or down (< 0) through the choices; at the ends it stays.
    private func move(_ direction: Int) {
        guard var next = request else { return }
        let to = next.index + direction.signum()
        guard direction != 0, next.choices.indices.contains(to) else { return }
        next.index = to
        _ = sound(next)
    }

    /// Silent, and paused on the lock screen, where play sounds it again.
    private func pause() {
        timeUp?.invalidate()
        timeUp = nil
        request = nil
        stopEngine()
        releaseSession()
        if let last { showOnLockScreen(last, playing: false) }
        publish()
    }

    /// Hands the session back to the music the ison interrupted, as the touch tones do when they close, unless
    /// the page's own ison or the touch tones still sound through it.
    private func releaseSession() {
        guard !IsonPlayerPlugin.isSounding, !TouchTonePlayerPlugin.isOpen else { return }
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func stopEngine() {
        if engine.isRunning { engine.stop() }
        if let source { engine.detach(source) }
        source = nil
        voices = nil
        Self.setSounding(false)
    }

    private func scheduleTimeUp() {
        timeUp?.invalidate()
        timeUp = Timer.scheduledTimer(withTimeInterval: Self.maxPlaySeconds, repeats: false) { [weak self] _ in
            self?.pause()
        }
    }

    private static func setSounding(_ value: Bool) {
        soundingLock.lock()
        sounding = value
        soundingLock.unlock()
    }

    private func publish() {
        notifyListeners("change", data: ["playing": request?.asData ?? NSNull()])
    }

    // ---- the lock screen ----------------------------------------------------------------------------

    private func showOnLockScreen(_ shown: IsonRequest, playing: Bool) {
        enableCommands()
        MPNowPlayingInfoCenter.default().nowPlayingInfo = [
            MPMediaItemPropertyTitle: shown.text("title", shown.modeName),
            MPMediaItemPropertyArtist: shown.text(playing ? "playing" : "stopped", shown.held.label),
            MPNowPlayingInfoPropertyPlaybackRate: playing ? 1.0 : 0.0,
            MPNowPlayingInfoPropertyIsLiveStream: true,
        ]
    }

    private func clearLockScreen() {
        MPNowPlayingInfoCenter.default().nowPlayingInfo = nil
        guard commandsOn else { return }
        let center = MPRemoteCommandCenter.shared()
        for command in [center.playCommand, center.pauseCommand, center.togglePlayPauseCommand,
                        center.previousTrackCommand, center.nextTrackCommand] {
            command.removeTarget(nil)
            command.isEnabled = false
        }
        commandsOn = false
    }

    private func enableCommands() {
        guard !commandsOn else { return }
        commandsOn = true
        let center = MPRemoteCommandCenter.shared()
        center.playCommand.addTarget { [weak self] _ in self?.resume() ?? .commandFailed }
        center.pauseCommand.addTarget { [weak self] _ in
            self?.pause()
            return .success
        }
        center.togglePlayPauseCommand.addTarget { [weak self] _ in
            guard let self else { return .commandFailed }
            if self.request != nil {
                self.pause()
                return .success
            }
            return self.resume()
        }
        center.previousTrackCommand.addTarget { [weak self] _ in
            self?.move(-1)
            return .success
        }
        center.nextTrackCommand.addTarget { [weak self] _ in
            self?.move(+1)
            return .success
        }
        for command in [center.playCommand, center.pauseCommand, center.togglePlayPauseCommand,
                        center.previousTrackCommand, center.nextTrackCommand] {
            command.isEnabled = true
        }
    }

    private func resume() -> MPRemoteCommandHandlerStatus {
        guard request == nil, let last else { return .noActionableNowPlayingItem }
        return sound(last) ? .success : .commandFailed
    }

    // ---- what stops it by itself --------------------------------------------------------------------

    /// The headphones came out: a drone that suddenly sounds from the loudspeaker must never happen.
    @objc private func routeChanged(_ notification: Notification) {
        let raw = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        guard raw.flatMap(AVAudioSession.RouteChangeReason.init(rawValue:)) == .oldDeviceUnavailable else { return }
        DispatchQueue.main.async {
            if self.request != nil { self.pause() }
        }
    }

    /// A new output (headphones in, a Bluetooth speaker) stops the engine: it starts again on the same ison, or
    /// waits paused if it cannot, rather than sit silent while it shows as playing.
    @objc private func engineReconfigured(_ notification: Notification) {
        DispatchQueue.main.async {
            guard let current = self.request else { return }
            // The headphones came out: never a restart on the loudspeaker, whichever notice comes first.
            if self.startedOffPhone, !Self.isOffPhone(AVAudioSession.sharedInstance().currentRoute) {
                self.pause()
                return
            }
            do {
                try self.start(current)
            } catch {
                CAPLog.print("BackgroundIson: could not restart: \(error.localizedDescription)")
                self.pause()
            }
        }
    }

    /// A call stops the engine: the ison waits paused, to be played again by hand.
    @objc private func interrupted(_ notification: Notification) {
        let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
        guard raw.flatMap(AVAudioSession.InterruptionType.init(rawValue:)) == .began else { return }
        DispatchQueue.main.async {
            if self.request != nil { self.pause() }
        }
    }
}
