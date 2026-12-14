import Capacitor
import UIKit
import UniformTypeIdentifiers

/// The two pickers of the «Δεδομένα μάθησης» file (ClickUp 1amndjntq9f, PR 3); its TypeScript side is
/// `src/app/settings/learning-data-files.ts`, and Android's is `LearningDataFilesPlugin.kt`. The native app has no
/// iPhone: Files' «Save» sheet takes the place of Android's «Save as», and Files' picker that of «Open». Both open where
/// Files was last; the notes' folder Android starts in is not passed here.
@objc(LearningDataFilesPlugin)
public class LearningDataFilesPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "LearningDataFilesPlugin"
    public let jsName = "LearningDataFiles"
    public let pluginMethods: [CAPPluginMethod] = ["save", "open"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    /// `LEARNING_DATA_MAX_CHARS` of `learning-data-file.ts`: a file is cut one character past it, so a huge one is
    /// refused rather than read whole.
    private static let maxChars = 1_000_000
    private static let tries = 20

    private let worker = DispatchQueue(label: "learning-data-files")
    private let picker = DocumentPicker()
    /// The «Save» sheet on the screen: the call waiting for it, and the copy it exports.
    private var saving: (call: CAPPluginCall, file: URL)?

    /// Files' «Save» sheet for a copy of `text` named `fileName`; `written` is true once Files has it.
    @objc func save(_ call: CAPPluginCall) {
        guard let fileName = call.getString("fileName"), !fileName.isEmpty, let text = call.getString("text") else {
            call.reject("A file name or text is missing", "BAD_ARGUMENTS")
            return
        }
        // Only the name's last part: the file is written in the app's own temporary folder.
        let name = (fileName as NSString).lastPathComponent
        let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do {
            try Data(text.utf8).write(to: file, options: .atomic)
        } catch {
            call.resolve(["cancelled": false, "written": false])
            return
        }
        DispatchQueue.main.async { self.present(call, file, tries: Self.tries) }
    }

    /// As `DocumentPicker`: a screen still in front, such as the last sheet closing, is waited for, up to 2 seconds.
    private func present(_ call: CAPPluginCall, _ file: URL, tries: Int) {
        guard let presenter = bridge?.viewController, saving == nil else {
            refuse(call, file, "A picker is already open", "PICKER_OPEN")
            return
        }
        guard presenter.presentedViewController == nil else {
            guard tries > 0 else {
                refuse(call, file, "Another screen is in front of the picker", "PICKER_OPEN")
                return
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { self.present(call, file, tries: tries - 1) }
            return
        }
        saving = (call, file)
        let sheet = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        sheet.delegate = self
        presenter.present(sheet, animated: true)
    }

    private func refuse(_ call: CAPPluginCall, _ file: URL, _ message: String, _ code: String) {
        try? FileManager.default.removeItem(at: file)
        call.reject(message, code)
    }

    /// Files' picker for one file, and its text. Rejected with `READ_FAILED` when it cannot be read.
    @objc func open(_ call: CAPPluginCall) {
        picker.open(call, over: bridge, types: [.json, .plainText, .data]) { url in
            self.worker.async { self.read(url, for: call) }
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finishSaving(urls.isEmpty ? ["cancelled": true] : ["cancelled": false, "written": true])
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishSaving(["cancelled": true])
    }

    private func finishSaving(_ result: [String: Any]) {
        guard let (call, file) = saving else { return }
        saving = nil
        try? FileManager.default.removeItem(at: file)
        call.resolve(result)
    }

    private func read(_ url: URL, for call: CAPPluginCall) {
        let accessing = url.startAccessingSecurityScopedResource()
        defer { if accessing { url.stopAccessingSecurityScopedResource() } }
        // Coordinated: a file still in iCloud is brought down first. At most four bytes a character are read.
        var data: Data?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: nil) { file in
            guard let handle = try? FileHandle(forReadingFrom: file) else { return }
            defer { try? handle.close() }
            data = try? handle.read(upToCount: (Self.maxChars + 1) * 4)
        }
        guard let data else {
            call.reject("The file could not be read", "READ_FAILED")
            return
        }
        call.resolve(["cancelled": false, "text": String(String(decoding: data, as: UTF8.self).prefix(Self.maxChars + 1))])
    }
}
