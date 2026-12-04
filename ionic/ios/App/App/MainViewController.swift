import Capacitor
import UIKit

/// The bridge view controller with the app's own plugins registered (Capacitor's way for local
/// plugins): the native ison of gate subtask 02 (ClickUp 1amndjntq96), the recorder and the recordings
/// folder for the manager (1amndjntq9a).
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(IsonPlayerPlugin())
        bridge?.registerPluginInstance(RecorderPlugin())
        bridge?.registerPluginInstance(RecordingFilesPlugin())
    }
}
