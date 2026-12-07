import AVFoundation
import Capacitor
import Foundation

/// Whether media plays from the phone's own speaker (ClickUp 1amndjntq9b): «Πού είμαι» hears a
/// speaker's ison as a voice, so the page says «βάλε ακουστικά» only then. On iOS that is the route's
/// built-in speaker (or the receiver); headphones, Bluetooth, AirPlay, a car or a USB output take media
/// off it. `change` reports every change. Its TypeScript side is `src/app/audio/native/audio-route.ts`.
@objc(AudioRoutePlugin)
public class AudioRoutePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AudioRoutePlugin"
    public let jsName = "AudioRoute"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "onPhoneSpeaker", returnType: CAPPluginReturnPromise),
    ]

    private var lastReported: Bool?

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(routeChanged),
                                               name: AVAudioSession.routeChangeNotification, object: nil)
    }

    @objc func onPhoneSpeaker(_ call: CAPPluginCall) {
        call.resolve(["value": AudioRoutePlugin.playsFromPhoneSpeaker()])
    }

    /// The notification comes on any thread: the main queue orders the reports and guards [lastReported].
    @objc private func routeChanged() {
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            let now = AudioRoutePlugin.playsFromPhoneSpeaker()
            if self.lastReported == now { return }
            self.lastReported = now
            self.notifyListeners("change", data: ["onPhoneSpeaker": now])
        }
    }

    private static func playsFromPhoneSpeaker() -> Bool {
        let outputs = AVAudioSession.sharedInstance().currentRoute.outputs
        if outputs.isEmpty { return true }
        return outputs.allSatisfy { $0.portType == .builtInSpeaker || $0.portType == .builtInReceiver }
    }
}
