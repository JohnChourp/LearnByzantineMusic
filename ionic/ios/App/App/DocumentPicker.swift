import Capacitor
import UIKit
import UniformTypeIdentifiers

/// Files' picker for one file or folder, shared by the notes' backup and the lectern (ClickUp 1amndjntq9e).
///
/// One at a time: a second tap while it opens is refused with `PICKER_OPEN`, not left waiting. UIKit shows nothing over
/// a screen that is still closing, and says nothing about it: a picker asked for right after another one waits for that
/// one to go.
final class DocumentPicker: NSObject, UIDocumentPickerDelegate {
    private static let tries = 20

    /// The picker on the screen: the call waiting for it, and what takes the chosen URL.
    private var picking: (call: CAPPluginCall, picked: (URL) -> Void)?

    /// Opens over [bridge]'s screen, at [directory] when there is one. A picker closed without a choice resolves [call]
    /// as `cancelled`; a choice goes to [picked], on the main thread and inside the picker's grant.
    func open(
        _ call: CAPPluginCall, over bridge: CAPBridgeProtocol?, types: [UTType],
        directory: @escaping () -> URL? = { nil }, picked: @escaping (URL) -> Void
    ) {
        DispatchQueue.main.async {
            self.present(call, over: bridge, types: types, directory: directory, picked: picked, tries: Self.tries)
        }
    }

    private func present(
        _ call: CAPPluginCall, over bridge: CAPBridgeProtocol?, types: [UTType],
        directory: @escaping () -> URL?, picked: @escaping (URL) -> Void, tries: Int
    ) {
        guard let presenter = bridge?.viewController else {
            call.reject("No screen to show the picker on")
            return
        }
        guard picking == nil else {
            call.reject("A picker is already open", "PICKER_OPEN")
            return
        }
        guard presenter.presentedViewController == nil else {
            guard tries > 0 else {
                call.reject("Another screen is in front of the picker")
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                self.present(call, over: bridge, types: types, directory: directory, picked: picked, tries: tries - 1)
            }
            return
        }
        picking = (call, picked)
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: types)
        picker.delegate = self
        picker.allowsMultipleSelection = false
        if let directory = directory() { picker.directoryURL = directory }
        presenter.present(picker, animated: true)
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let (call, picked) = picking else { return }
        picking = nil
        guard let url = urls.first else {
            call.resolve(["cancelled": true])
            return
        }
        picked(url)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        picking?.call.resolve(["cancelled": true])
        picking = nil
    }
}
