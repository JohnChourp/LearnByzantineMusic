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

    private let engine = AVAudioEngine()
    private var source: AVAudioSourceNode?
    private var sampleRate = 48_000.0
    private var lock = os_unfair_lock()
    private var current: Voice?
    private var fading: Voice?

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
            try open()
        } catch {
            call.reject("could not open the audio output: \(error.localizedDescription)")
            return
        }
        let voice = Voice(IsonTone(frequencyHz: frequency, timbre: timbre, sampleRate: sampleRate))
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
        shutDown()
        call.resolve()
    }

    @objc private func wentToBackground() {
        shutDown()
    }

    /// The held tone starts to fade out; a tone already fading under it is dropped. Under the lock.
    private func releaseHeld() {
        guard let held = current else { return }
        current = nil
        held.step = held.gain / max(1, sampleRate * TouchTonePlayerPlugin.releaseMs / 1000)
        fading = held
    }

    private func open() throws {
        if source != nil, engine.isRunning { return }
        shutDown()
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playback, mode: .default)
        try session.setActive(true)
        let format = engine.outputNode.inputFormat(forBus: 0)
        sampleRate = format.sampleRate > 0 ? format.sampleRate : 48_000
        guard let mono = AVAudioFormat(standardFormatWithSampleRate: sampleRate, channels: 1) else {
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
    }

    private func render(into out: UnsafeMutablePointer<Float>, count: Int) {
        os_unfair_lock_lock(&lock)
        for i in 0..<count {
            var value = current?.tone.next() ?? 0
            if let voice = fading {
                value += voice.tone.next() * voice.gain
                voice.gain -= voice.step
                if voice.gain <= 0 { fading = nil }
            }
            out[i] = Float(max(-1, min(1, value)))
        }
        os_unfair_lock_unlock(&lock)
    }

    private func shutDown() {
        if engine.isRunning {
            engine.stop()
        }
        if let source {
            engine.detach(source)
        }
        source = nil
        os_unfair_lock_lock(&lock)
        current = nil
        fading = nil
        os_unfair_lock_unlock(&lock)
    }
}
