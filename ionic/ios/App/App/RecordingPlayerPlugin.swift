import AVFoundation
import Capacitor
import Foundation

/// The in-app player on the iPhone (ClickUp 1amndjntq9a, PR 4a): the same `RecordingPlayer` plugin as on Android
/// (`src/app/audio/native/recording-player.ts`). Thin on purpose: every decision is in the TypeScript
/// `PlayerController`.
///
/// - The recording is copied to the app's caches inside the picked folder's bookmark, then played from there, so
///   playback never holds the folder open.
/// - `AVAudioPlayerNode` → `AVAudioUnitTimePitch` → mixer: speed (`rate`) and pitch (`pitch`, in cents) apart, as
///   Android's `PlaybackParams`. Unlike Android, a speed set while paused does not start playback.
/// - The position is the node's own frame count from where it was last scheduled. A seek reschedules; a
///   generation number ignores the completion of a schedule that was replaced.
///
/// - A route change (headphones out, Bluetooth gone) stops the engine, and an interruption (a call) silences it: the
///   player then pauses where it was and says so (`interrupted`), so the card does not show it playing.
///
/// Each player has a `playerId` from TypeScript, and its events (`prepared`, `error`, `completion`, `interrupted`)
/// carry it. Every call runs on the main queue; only the copy runs on a background one.
@objc(RecordingPlayerPlugin)
public class RecordingPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RecordingPlayerPlugin"
    public let jsName = "RecordingPlayer"
    public let pluginMethods: [CAPPluginMethod] = ["prepare", "start", "pause", "seekTo", "setTuning", "position", "release"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private static let cacheFolder = "byz_recordings_play"
    private let worker = DispatchQueue(label: "recording-player")
    private var players: [String: EnginePlayer] = [:]

    @objc func prepare(_ call: CAPPluginCall) {
        guard let id = call.getString("playerId"), let uri = call.getString("uri"), let source = URL(string: uri),
              source.isFileURL
        else { return call.reject("A playerId or uri is missing", "BAD_ARGUMENTS") }
        let rootUri = call.getString("rootUri")
        // The player's own events, held weakly: the player lives in this plugin, and must not keep it.
        let notify: (String, Int?) -> Void = { [weak self] name, positionMs in
            self?.event(name, id, positionMs: positionMs)
        }
        DispatchQueue.main.async {
            self.releasePlayer(id)
            // Holds the place while the copy is made: a release meanwhile removes it, and the copy is then dropped.
            let pending = EnginePlayer()
            self.players[id] = pending
            call.resolve()
            self.worker.async {
                let copy = Self.copy(source, rootUri: rootUri)
                DispatchQueue.main.async {
                    guard self.players[id] === pending else {
                        if let copy { try? FileManager.default.removeItem(at: copy) }
                        return
                    }
                    guard let copy, let durationMs = pending.load(
                        copy,
                        onCompletion: { notify("completion", nil) },
                        onInterrupted: { positionMs in notify("interrupted", positionMs) }
                    ) else {
                        self.players[id] = nil
                        if let copy { try? FileManager.default.removeItem(at: copy) }
                        return self.event("error", id)
                    }
                    self.event("prepared", id, durationMs: durationMs)
                }
            }
        }
    }

    @objc func start(_ call: CAPPluginCall) {
        withPlayer(call) { player in
            Self.activateSession()
            if player.start() { call.resolve() } else { call.reject("The player cannot start", "START_FAILED") }
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        withPlayer(call) { player in
            player.pause()
            call.resolve()
        }
    }

    @objc func seekTo(_ call: CAPPluginCall) {
        withPlayer(call) { player in
            player.seek(toMs: call.getInt("positionMs") ?? 0)
            call.resolve()
        }
    }

    @objc func setTuning(_ call: CAPPluginCall) {
        withPlayer(call) { player in
            let applied = player.tune(speed: call.getFloat("speed") ?? 1, pitchRatio: call.getFloat("pitchRatio") ?? 1)
            call.resolve(["applied": applied])
        }
    }

    @objc func position(_ call: CAPPluginCall) {
        withPlayer(call) { player in call.resolve(["positionMs": player.positionMs]) }
    }

    @objc func release(_ call: CAPPluginCall) {
        guard let id = call.getString("playerId") else { return call.reject("A playerId is missing", "BAD_ARGUMENTS") }
        DispatchQueue.main.async {
            self.releasePlayer(id)
            call.resolve()
        }
    }

    /// A call on a released or unknown player is not an error: the TypeScript side may be one step behind.
    private func withPlayer(_ call: CAPPluginCall, _ body: @escaping (EnginePlayer) -> Void) {
        guard let id = call.getString("playerId") else { return call.reject("A playerId is missing", "BAD_ARGUMENTS") }
        DispatchQueue.main.async {
            // No `positionMs`: TypeScript keeps the last one it read.
            guard let player = self.players[id], player.isLoaded else { return call.resolve(["applied": false]) }
            body(player)
        }
    }

    private func releasePlayer(_ id: String) {
        players.removeValue(forKey: id)?.release()
    }

    private func event(_ name: String, _ id: String, durationMs: Int? = nil, positionMs: Int? = nil) {
        var data: [String: Any] = ["playerId": id]
        if let durationMs { data["durationMs"] = durationMs }
        if let positionMs { data["positionMs"] = positionMs }
        notifyListeners(name, data: data)
    }

    /// The copy in the caches: inside the picked folder's bookmark when there is one, else the file as it is.
    private static func copy(_ source: URL, rootUri: String?) -> URL? {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        let ops = RecordingFileOps()
        guard let rootUri, let access = FolderBookmarks.open(uri: rootUri) else {
            return ops.cachedCopy(of: source, in: caches, folder: cacheFolder, keep: 4)
        }
        defer { access.release() }
        // A folder deleted in Files counts as no folder (ClickUp 1amndjnvy94).
        guard !NotesSnapshots.isInTrash(access.url), RecordingFileOps.contains(root: access.url, source) else { return nil }
        return ops.cachedCopy(of: source, in: caches, folder: cacheFolder, keep: 4)
    }

    /// The ison's category: playback, through the silent switch. The recorder sets its own while it records, and
    /// nothing plays then.
    private static func activateSession() {
        let session = AVAudioSession.sharedInstance()
        if session.category != .playback { try? session.setCategory(.playback, mode: .default) }
        try? session.setActive(true)
    }
}

/// One recording on its own engine.
final class EnginePlayer {
    private let engine = AVAudioEngine()
    private let node = AVAudioPlayerNode()
    private let timePitch = AVAudioUnitTimePitch()
    private var file: AVAudioFile?
    private var url: URL?
    private var onCompletion: () -> Void = {}
    private var onInterrupted: (Int) -> Void = { _ in }
    private var observers: [NSObjectProtocol] = []
    /// Where the current schedule starts, in the file's frames; the position while paused.
    private var startFrame: AVAudioFramePosition = 0
    /// The last frame read while playing: a stopped engine has no render time to read it from.
    private var lastFrame: AVAudioFramePosition = 0
    private var playing = false
    private var generation = 0

    var isLoaded: Bool { file != nil }

    /// Opens [url] and wires the engine; the duration in ms, or nil when the file cannot be decoded.
    func load(_ url: URL, onCompletion: @escaping () -> Void, onInterrupted: @escaping (Int) -> Void) -> Int? {
        guard let file = try? AVAudioFile(forReading: url), file.length > 0 else { return nil }
        self.file = file
        self.url = url
        self.onCompletion = onCompletion
        self.onInterrupted = onInterrupted
        let center = NotificationCenter.default
        observers = [
            center.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
                self?.stoppedByItself()
            },
            center.addObserver(forName: AVAudioSession.interruptionNotification, object: nil, queue: .main) {
                [weak self] note in
                let type = (note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt)
                    .flatMap(AVAudioSession.InterruptionType.init(rawValue:))
                if type == .began { self?.stoppedByItself() }
            },
        ]
        engine.attach(node)
        engine.attach(timePitch)
        engine.connect(node, to: timePitch, format: file.processingFormat)
        engine.connect(timePitch, to: engine.mainMixerNode, format: file.processingFormat)
        engine.prepare()
        return Int(Double(file.length) * 1000 / file.processingFormat.sampleRate)
    }

    func start() -> Bool {
        guard let file else { return false }
        if !engine.isRunning {
            guard (try? engine.start()) != nil else { return false }
        }
        if playing { return true }
        if startFrame >= file.length { startFrame = 0 }
        schedule(from: startFrame)
        node.play()
        playing = true
        return true
    }

    func pause() {
        guard playing else { return }
        startFrame = currentFrame
        stopNode()
    }

    func seek(toMs positionMs: Int) {
        guard let file else { return }
        let frame = min(file.length, max(0, AVAudioFramePosition(Double(positionMs) * file.processingFormat.sampleRate / 1000)))
        let wasPlaying = playing
        if wasPlaying { stopNode() }
        startFrame = frame
        if wasPlaying {
            schedule(from: frame)
            node.play()
            playing = true
        }
    }

    func tune(speed: Float, pitchRatio: Float) -> Bool {
        guard speed > 0, pitchRatio > 0 else { return false }
        timePitch.rate = speed
        timePitch.pitch = 1200 * log2(pitchRatio)
        return true
    }

    var positionMs: Int {
        guard let file else { return 0 }
        return Int(Double(min(currentFrame, file.length)) * 1000 / file.processingFormat.sampleRate)
    }

    func release() {
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
        generation += 1
        node.stop()
        engine.stop()
        playing = false
        file = nil
        if let url { try? FileManager.default.removeItem(at: url) }
        url = nil
    }

    /// The node counts the frames it has played since it was scheduled: speed changes how fast, not what. Without a
    /// render time (the engine stopped) it is the last frame read.
    private var currentFrame: AVAudioFramePosition {
        guard playing else { return startFrame }
        guard engine.isRunning, let renderTime = node.lastRenderTime,
              let playerTime = node.playerTime(forNodeTime: renderTime)
        else { return max(startFrame, lastFrame) }
        lastFrame = startFrame + max(0, playerTime.sampleTime)
        return lastFrame
    }

    /// The engine stopped, or the session was interrupted: paused where it was, and TypeScript is told.
    private func stoppedByItself() {
        guard playing, file != nil else { return }
        pause()
        onInterrupted(positionMs)
    }

    private func schedule(from frame: AVAudioFramePosition) {
        guard let file else { return }
        lastFrame = frame
        generation += 1
        let mine = generation
        let count = AVAudioFrameCount(max(0, file.length - frame))
        guard count > 0 else { return }
        node.scheduleSegment(file, startingFrame: frame, frameCount: count, at: nil, completionCallbackType: .dataPlayedBack) {
            [weak self] _ in
            DispatchQueue.main.async {
                guard let self, self.generation == mine, self.playing, let file = self.file else { return }
                self.playing = false
                self.node.stop()
                self.startFrame = file.length
                self.onCompletion()
            }
        }
    }

    /// Stops the node; the stop's own completion callback is ignored by the generation.
    private func stopNode() {
        generation += 1
        playing = false
        node.stop()
    }
}
