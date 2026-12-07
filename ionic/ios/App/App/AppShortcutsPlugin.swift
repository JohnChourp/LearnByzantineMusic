import Capacitor
import UIKit

/// The app icon's quick actions on the iPhone (ClickUp 1amndjntq9b, PR 7), the twin of Android's
/// `AppShortcutsPlugin`: «Νέα ηχογράφηση» and «Ίσο», published from the page side ([publish]) so their titles
/// follow the language chosen in the app.
///
/// `SceneDelegate` hands a chosen action here ([open]), on a cold start before this plugin exists as well as
/// while the app runs; `open` reaches the page side, kept until a listener takes it.
@objc(AppShortcutsPlugin)
public class AppShortcutsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppShortcutsPlugin"
    public let jsName = "AppShortcuts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "languages", returnType: CAPPluginReturnPromise),
    ]

    private static let chosen = Notification.Name("LbmAppShortcutChosen")
    /// The action chosen and not yet handed over; main queue only.
    private static var pending: String?

    /// From `SceneDelegate`, on the main queue: the quick action the user chose.
    static func open(_ type: String) {
        pending = type
        NotificationCenter.default.post(name: chosen, object: nil)
    }

    override public func load() {
        NotificationCenter.default.addObserver(self, selector: #selector(handOver),
                                               name: Self.chosen, object: nil)
        handOver()
    }

    @objc private func handOver() {
        guard let type = Self.pending else { return }
        Self.pending = nil
        notifyListeners("open", data: ["id": type], retainUntilConsumed: true)
    }

    /// The device's languages, in its order. WKWebView gives the page only the first, so the page asks here to label
    /// the actions as Android does: in English wherever the device lists it (PR 10 review).
    @objc func languages(_ call: CAPPluginCall) {
        call.resolve(["languages": Locale.preferredLanguages])
    }

    /// Replaces the app's quick actions with `items` ({ id, shortLabel, longLabel, symbol }), in that order.
    @objc func publish(_ call: CAPPluginCall) {
        guard let items = call.getArray("items") as? [[String: Any]] else {
            call.reject("not a list of shortcuts")
            return
        }
        let actions = items.compactMap { item -> UIApplicationShortcutItem? in
            guard let id = item["id"] as? String, let title = item["shortLabel"] as? String else { return nil }
            let icon = (item["symbol"] as? String).map { UIApplicationShortcutIcon(systemImageName: $0) }
            return UIApplicationShortcutItem(type: id, localizedTitle: title, localizedSubtitle: nil,
                                             icon: icon, userInfo: nil)
        }
        DispatchQueue.main.async {
            UIApplication.shared.shortcutItems = actions
            call.resolve(["published": true])
        }
    }
}
