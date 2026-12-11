import Capacitor
import UIKit

/// What the lectern's reader asks of the iPhone's window (ClickUp 1amndjntq9e, PR 4): the same `LecternWindow` plugin as
/// on Android (`src/app/lectern/lectern-window-plugin.ts`). The screen stays on and turns to landscape
/// (`MainViewController.turnsToLandscape`), and the keys of a pedal or a keyboard turn the page (`MainWindow`).
@objc(LecternWindowPlugin)
public class LecternWindowPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LecternWindowPlugin"
    public let jsName = "LecternWindow"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "set", returnType: CAPPluginReturnPromise)]

    @objc func set(_ call: CAPPluginCall) {
        let reading = call.getBool("reading", false)
        let keys = call.getBool("keys", false)
        DispatchQueue.main.async {
            UIApplication.shared.isIdleTimerDisabled = reading
            let page = self.bridge?.viewController as? MainViewController
            page?.turnsToLandscape = reading
            (page?.view.window as? MainWindow)?.onTurn = keys
                ? { [weak self] by in self?.notifyListeners("turn", data: ["by": by]) }
                : nil
            call.resolve()
        }
    }
}

/// The app's window. While `onTurn` is set it takes the page-turn keys before the system, whole, as Android's
/// `MainActivity.dispatchKeyEvent`: with no text field in focus they did not reach the web page.
final class MainWindow: UIWindow {
    var onTurn: ((Int) -> Void)?

    override func sendEvent(_ event: UIEvent) {
        guard let onTurn, let presses = (event as? UIPressesEvent)?.allPresses, !presses.isEmpty else {
            return super.sendEvent(event)
        }
        let turns = presses.map { press in (press.phase, press.key.flatMap(Self.turn)) }
        guard turns.allSatisfy({ $0.1 != nil }) else { return super.sendEvent(event) }
        // A press begins once, however long the key is held.
        for case let (.began, by?) in turns { onTurn(by) }
    }

    private static func turn(of key: UIKey) -> Int? {
        // With Command, Control or Option it is a shortcut.
        guard key.modifierFlags.isDisjoint(with: [.command, .control, .alternate]) else { return nil }
        return LecternKeys.turn(usage: key.keyCode.rawValue, shift: key.modifierFlags.contains(.shift))
    }
}
