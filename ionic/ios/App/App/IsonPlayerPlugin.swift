import AVFoundation
import Capacitor
import Foundation

/// The native ison for iOS (gate subtask 02, ClickUp 1amndjntq96): `AVAudioEngine` with an
/// `AVAudioSourceNode` and the `audio` background mode, so the drone keeps playing with the screen
/// locked. Audio-session interruptions and route changes go back to the page as `interruption` events.
/// Its TypeScript side is `src/app/audio/native/ison-player.ts`.
@objc(IsonPlayerPlugin)
public class IsonPlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "IsonPlayerPlugin"
    public let jsName = "IsonPlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "retune", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "usePlaybackSession", returnType: CAPPluginReturnPromise),
    ]

    /// Whether the ison's engine is running: the touch tones then keep the shared session active.
    static var isSounding: Bool {
        soundingLock.lock()
        defer { soundingLock.unlock() }
        return sounding
    }
    private static let soundingLock = NSLock()
    private static var sounding = false

    private let engine = AVAudioEngine()
    private var source: AVAudioSourceNode?
    private var tone: IsonTone?
    private var level = 1.0

    override public func load() {
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(interrupted(_:)),
                           name: AVAudioSession.interruptionNotification, object: nil)
        center.addObserver(self, selector: #selector(routeChanged(_:)),
                           name: AVAudioSession.routeChangeNotification, object: nil)
    }

    @objc func start(_ call: CAPPluginCall) {
        guard let frequency = call.getDouble("frequency"), frequency > 0, frequency.isFinite else {
            call.reject("frequency must be a positive number")
            return
        }
        let timbre = call.getString("timbre") ?? "SOFT"
        let volume = min(1, max(0, call.getDouble("volume") ?? 1))
        do {
            try configureSession()
            stopEngine()
            let format = engine.outputNode.inputFormat(forBus: 0)
            let sampleRate = format.sampleRate > 0 ? format.sampleRate : 48_000
            let tone = IsonTone(frequencyHz: frequency, timbre: timbre, sampleRate: sampleRate)
            self.tone = tone
            self.level = volume
            let mono = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1)
            let node = AVAudioSourceNode(format: mono!) { [weak self] _, _, frameCount, bufferList in
                let buffers = UnsafeMutableAudioBufferListPointer(bufferList)
                guard let self, let data = buffers.first?.mData?.assumingMemoryBound(to: Float.self) else {
                    return noErr
                }
                tone.render(into: data, count: Int(frameCount), level: self.level)
                return noErr
            }
            engine.attach(node)
            engine.connect(node, to: engine.mainMixerNode, format: mono)
            source = node
            try engine.start()
            Self.setSounding(true)
            call.resolve()
        } catch {
            call.reject("could not start the ison: \(error.localizedDescription)")
        }
    }

    @objc func retune(_ call: CAPPluginCall) {
        guard let frequency = call.getDouble("frequency"), frequency > 0, frequency.isFinite else {
            call.reject("frequency must be a positive number")
            return
        }
        tone?.requestedHz = frequency
        call.resolve()
    }

    @objc func stop(_ call: CAPPluginCall) {
        stopEngine()
        call.resolve()
    }

    /// Category playback: the silent switch no longer mutes the app, and audio may continue in the
    /// background. It applies to the WebView's Web Audio as well, which shares the app's session.
    @objc func usePlaybackSession(_ call: CAPPluginCall) {
        do {
            try configureSession()
            call.resolve(["category": AVAudioSession.sharedInstance().category.rawValue])
        } catch {
            call.reject("could not set the audio session: \(error.localizedDescription)")
        }
    }

    private func configureSession() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default)
        try session.setActive(true)
    }

    private func stopEngine() {
        if engine.isRunning {
            engine.stop()
        }
        if let source {
            engine.detach(source)
        }
        source = nil
        tone = nil
        Self.setSounding(false)
    }

    private static func setSounding(_ value: Bool) {
        soundingLock.lock()
        sounding = value
        soundingLock.unlock()
    }

    /// A call or another app's audio stops the engine. When the interruption ends and iOS says the app
    /// should resume, the session is reactivated and a sounding ison restarted, as the user expects.
    @objc private func interrupted(_ notification: Notification) {
        let info = notification.userInfo
        let raw = info?[AVAudioSessionInterruptionTypeKey] as? UInt
        let type = raw.flatMap(AVAudioSession.InterruptionType.init(rawValue:))
        guard type == .ended else {
            emit("interruption", type == .began ? "began" : "unknown")
            return
        }
        let options = AVAudioSession.InterruptionOptions(
            rawValue: info?[AVAudioSessionInterruptionOptionKey] as? UInt ?? 0)
        guard options.contains(.shouldResume), source != nil else {
            emit("interruption", "ended (no resume)")
            return
        }
        do {
            try configureSession()
            if !engine.isRunning {
                try engine.start()
            }
            emit("interruption", "ended, ison resumed")
        } catch {
            emit("interruption", "ended, resume failed: \(error.localizedDescription)")
        }
    }

    @objc private func routeChanged(_ notification: Notification) {
        let raw = notification.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt
        let reason = raw.flatMap(AVAudioSession.RouteChangeReason.init(rawValue:))
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs.map { $0.portType.rawValue }
        emit("route-change", "\(reason.map { String(describing: $0.rawValue) } ?? "?") → \(outputs.joined(separator: ", "))")
    }

    private func emit(_ kind: String, _ detail: String) {
        notifyListeners("interruption", data: [
            "kind": kind,
            "detail": detail,
            "at": Date().timeIntervalSince1970 * 1000,
        ])
    }
}
