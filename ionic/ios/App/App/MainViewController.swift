import Capacitor
import UIKit

/// The bridge view controller with the app's own plugins registered (Capacitor's way for local
/// plugins): today the native ison of gate subtask 02 (ClickUp 1amndjntq96).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(IsonPlayerPlugin())
    }
}
