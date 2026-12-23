import Capacitor
import UIKit

/// The bridge view controller with the app's own plugins registered (Capacitor's way for local
/// plugins): the native ison of gate subtask 02 (ClickUp 1amndjntq96), the recorder and the recordings
/// folder for the manager and the in-app player (1amndjntq9a), whether the device can vibrate and the 8 Ήχοι touch tones (1amndjntq9b),
/// the notes' backup folder, the lectern's PDFs and its reader's window (1amndjntq9e), and the «Δεδομένα μάθησης»
/// file's pickers (1amndjntq9f).
class MainViewController: CAPBridgeViewController {
    /// `server.errorPath` (capacitor.config.ts) is Android's page for an old WebView. Capacitor opens it on the iPhone too,
    /// after any page load that fails, and it speaks of Google Play (ClickUp 1amndjntq9j).
    override open func instanceDescriptor() -> InstanceDescriptor {
        let descriptor = super.instanceDescriptor()
        descriptor.errorPath = nil
        return descriptor
    }

    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(IsonPlayerPlugin())
        bridge?.registerPluginInstance(RecorderPlugin())
        bridge?.registerPluginInstance(RecordingFilesPlugin())
        bridge?.registerPluginInstance(RecordingPlayerPlugin())
        bridge?.registerPluginInstance(RecordingDecoderPlugin())
        bridge?.registerPluginInstance(DeviceVibratorPlugin())
        bridge?.registerPluginInstance(TouchTonePlayerPlugin())
        bridge?.registerPluginInstance(AudioRoutePlugin())
        bridge?.registerPluginInstance(BackgroundIsonPlugin())
        bridge?.registerPluginInstance(AppShortcutsPlugin())
        bridge?.registerPluginInstance(PracticeReminderPlugin())
        bridge?.registerPluginInstance(NotesBackupPlugin())
        bridge?.registerPluginInstance(LecternPdfPlugin())
        bridge?.registerPluginInstance(LecternWindowPlugin())
        bridge?.registerPluginInstance(LearningDataFilesPlugin())
    }

    /// Set while the lectern's reader is open, the only page that turns to landscape; leaving it turns the phone back.
    var turnsToLandscape = false {
        didSet {
            guard turnsToLandscape != oldValue else { return }
            if #available(iOS 16.0, *) {
                setNeedsUpdateOfSupportedInterfaceOrientations()
            } else {
                // It follows the way the phone is held, so a phone still on its side has to be told upright first.
                if !turnsToLandscape {
                    UIDevice.current.setValue(UIInterfaceOrientation.portrait.rawValue, forKey: "orientation")
                }
                UIViewController.attemptRotationToDeviceOrientation()
            }
        }
    }

    override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
        turnsToLandscape ? .allButUpsideDown : .portrait
    }
}
