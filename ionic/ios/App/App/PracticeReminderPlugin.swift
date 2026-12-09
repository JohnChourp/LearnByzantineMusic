import Capacitor
import UIKit

/// What the daily practice reminder (ClickUp 1amndjntq9c, PR 9) needs beyond `@capacitor/local-notifications`. iOS has
/// no notification channels, so `ensureChannel` has nothing to do here.
@objc(PracticeReminderPlugin)
public class PracticeReminderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PracticeReminderPlugin"
    public let jsName = "PracticeReminder"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "ensureChannel", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openNotificationSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "timeFormat", returnType: CAPPluginReturnPromise),
    ]

    @objc func ensureChannel(_ call: CAPPluginCall) {
        call.resolve()
    }

    /// The app's notification settings; before iOS 16, its page in Settings.
    @objc func openNotificationSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let address: String
            if #available(iOS 16.0, *) {
                address = UIApplication.openNotificationSettingsURLString
            } else {
                address = UIApplication.openSettingsURLString
            }
            if let url = URL(string: address) {
                UIApplication.shared.open(url)
            }
            call.resolve()
        }
    }

    /// Whether the phone shows times in 24 hours: its hour format then has no AM/PM.
    @objc func timeFormat(_ call: CAPPluginCall) {
        let format = DateFormatter.dateFormat(fromTemplate: "j", options: 0, locale: Locale.current) ?? ""
        call.resolve(["is24Hour": !format.contains("a")])
    }
}
