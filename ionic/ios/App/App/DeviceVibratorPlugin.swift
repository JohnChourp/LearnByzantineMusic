import Capacitor
import UIKit

/// Whether this device can vibrate, for the metronome of «Δίσημος, Τρίσημος, Τετράσημος» (ClickUp 1amndjntq9b): the
/// native page hides its vibration switches without a vibrator (`Vibrator.hasVibrator`). Every iPhone has one; an
/// iPad or a Mac has none.
@objc(DeviceVibratorPlugin)
public class DeviceVibratorPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DeviceVibratorPlugin"
    public let jsName = "DeviceVibrator"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "hasVibrator", returnType: CAPPluginReturnPromise)]

    @objc func hasVibrator(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            call.resolve(["value": UIDevice.current.userInterfaceIdiom == .phone])
        }
    }
}
