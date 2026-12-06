import AVFoundation
import Capacitor
import Foundation
import UIKit

/// The 8 Ήχοι touch tones for iOS (ClickUp 1amndjntq9b, decision of gate 02: in the WebView a touch
/// took ≈ 370 ms to sound). One engine stays running while the page uses it, so a touch only swaps
/// the voice: the new φθόγγος starts with its own attack and the one before fades out under it sample
/// by sample, never in steps. Its TypeScript side is `src/app/audio/native/touch-tone-player.ts`.
@objc(TouchTonePlayerPlugin)
public class TouchTonePlayerPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "TouchTonePlayerPlugin"
    public let jsName = "TouchTonePlayer"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise),
    ]

    /// The fade of a released or replaced tone, the length of the native app's five 8 ms steps.
    private static let releaseMs = 40.0

    private final class Voice {
        let tone: IsonTone
        var gain = 1.0
        var step = 0.0

        init(_ tone: IsonTone) {
            self.tone = tone
        }
    }

    /// Whether its engine is open: the background ison then leaves the shared session active when it stops.
    static var isOpen: Bool {
        openLock.lock()
        defer { openLock.unlock() }
        return engineOpen
    }
    private static let openLock = NSLock()
    private static var engineOpen = false

    private static func setOpen(_ value: Bool) {
        openLock.lock()
        engineOpen = value
        openLock.unlock()
    }

    private let engine = AVAudioEngine()
    /// Opening and shutting the engine: the calls come on Capacitor's bridge queue, going to the background on main.
    private let queue = DispatchQueue(label: "touch-tone-player")
    private var source: AVAudioSourceNode?
    /// Read under [lock] too, by `releaseHeld`.
    private var sampleRate = 48_000.0
    private var lock = os_unfair_lock()
    private var current: Voice?
    /// Every released tone fades to its end: dropping one mid-fade would click on a fast drag.
    private var fading: [Voice] = []

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(wentToBackground),
                                               name: UIApplication.didEnterBackgroundNotification, object: nil)
    }

    @objc func start(_ call: CAPPluginCall) {
        guard let frequency = call.getDouble("frequency"), frequency > 0, frequency.isFinite else {
            call.reject("frequency must be a positive number")
            return
        }
        let timbre = call.getString("timbre") ?? "CLEAN"
        do {
            try queue.sync { try open() }
        } catch {
            call.reject("could not open the audio output: \(error.localizedDescription)")
            return
        }
        os_unfair_lock_lock(&lock)
        let rate = sampleRate
        os_unfair_lock_unlock(&lock)
        let voice = Voice(IsonTone(frequencyHz: frequency, timbre: timbre, sampleRate: rate))
        os_unfair_lock_lock(&lock)
        releaseHeld()
        current = voice
        os_unfair_lock_unlock(&lock)
        call.resolve()
    }

    @objc func stop(_ call: CAPPluginCall) {
        os_unfair_lock_lock(&lock)
        releaseHeld()
        os_unfair_lock_unlock(&lock)
        call.resolve()
    }

    /// Closes the output: the page has left.
    @objc func close(_ call: CAPPluginCall) {
        queue.sync { shutDown() }
        call.resolve()
    }

    @objc private func wentToBackground() {
        queue.async { self.shutDown() }
    }

    /// The held tone starts to fade out, under any still fading: each ends only at the end of its own
    /// fade. Under the lock.
    private func releaseHeld() {
        guard let held = current else { return }
        current = nil
        held.step = held.gain / max(1, sampleRate * TouchTonePlayerPlugin.releaseMs / 1000)
        fading.append(held)
    }

    /// On [queue].
    private func open() throws {
        if source != nil, engine.isRunning { return }
        // A reopen keeps the session: the WebView's microphone or the page's ison may be running through it,
        // and deactivating a session with running I/O stops it.
        shutDown(releasingSession: false)
        let session = AVAudioSession.sharedInstance()
        // «Πού είμαι» may hold the microphone through the WebView (play and record): resetting the
        // category to playback would end its capture.
        if session.category != .playback, session.category != .playAndRecord {
            try session.setCategory(.playback, mode: .default)
        }
        try session.setActive(true)
        let format = engine.outputNode.inputFormat(forBus: 0)
        let rate = format.sampleRate > 0 ? format.sampleRate : 48_000
        os_unfair_lock_lock(&lock)
        sampleRate = rate
        os_unfair_lock_unlock(&lock)
        guard let mono = AVAudioFormat(standardFormatWithSampleRate: rate, channels: 1) else {
            throw NSError(domain: "TouchTonePlayer", code: 1)
        }
        let node = AVAudioSourceNode(format: mono) { [weak self] _, _, frameCount, bufferList in
            let buffers = UnsafeMutableAudioBufferListPointer(bufferList)
            guard let self, let data = buffers.first?.mData?.assumingMemoryBound(to: Float.self) else {
                return noErr
            }
            self.render(into: data, count: Int(frameCount))
            return noErr
        }
        engine.attach(node)
        engine.connect(node, to: engine.mainMixerNode, format: mono)
        source = node
        try engine.start()
        Self.setOpen(true)
    }

    private func render(into out: UnsafeMutablePointer<Float>, count: Int) {
        os_unfair_lock_lock(&lock)
        for i in 0..<count {
            var value = current?.tone.next() ?? 0
            for voice in fading {
                value += voice.tone.next() * voice.gain
                voice.gain -= voice.step
            }
            if fading.contains(where: { $0.gain <= 0 }) { fading.removeAll { $0.gain <= 0 } }
            out[i] = Float(max(-1, min(1, value)))
        }
        os_unfair_lock_unlock(&lock)
    }

    /// On [queue]. The session is handed back to the music the user was listening to, unless the ison
    /// still sounds through it or the engine is only being reopened ([releasingSession] false).
    private func shutDown(releasingSession: Bool = true) {
        let wasOpen = source != nil
        if engine.isRunning {
            engine.stop()
        }
        if let source {
            engine.detach(source)
        }
        source = nil
        Self.setOpen(false)
        os_unfair_lock_lock(&lock)
        current = nil
        fading.removeAll()
        os_unfair_lock_unlock(&lock)
        if releasingSession, wasOpen, !IsonPlayerPlugin.isSounding, !BackgroundIsonPlugin.isSounding {
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        }
    }
}
