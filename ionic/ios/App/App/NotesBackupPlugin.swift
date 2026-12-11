import Capacitor
import UIKit
import UniformTypeIdentifiers

/// The folder of the notes' backups on the iPhone (ClickUp 1amndjntq9e, PR 2): the same `NotesBackup` plugin as on
/// Android (`src/app/notes/notes-backup-plugin.ts`), over `NotesSnapshots.swift`.
///
/// The user picks the folder in Files (decision of 2026-12-11); its security-scoped bookmark (`FolderBookmarks`) is kept
/// under its URL, which the page stores as `notes_folder_tree_uri`. File work runs on one background queue, in order.
@objc(NotesBackupPlugin)
public class NotesBackupPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "NotesBackupPlugin"
    public let jsName = "NotesBackup"
    public let pluginMethods: [CAPPluginMethod] = ["pickFolder", "status", "backUp", "syncPending", "pickBackup"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    /// No backup of written notes comes near it: a film picked by mistake must not fill the memory.
    private static let maxBackupBytes = 32 * 1024 * 1024

    private let worker = DispatchQueue(label: "notes-backup")
    private let snapshots = NotesSnapshots(
        pendingDir: FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("notes_pending_snapshots", isDirectory: true))
    /// The picker on the screen: what it was opened for, and the call waiting for it.
    private var picking: (call: CAPPluginCall, folder: Bool)?

    /// Files' folder picker; rejected with `FOLDER_PERMISSION` when the folder's grant cannot be kept, or the folder
    /// is a deleted one.
    @objc func pickFolder(_ call: CAPPluginCall) {
        present(call, folder: true)
    }

    /// Files' picker for one file, and its text. Rejected with `READ_FAILED` when it cannot be read.
    @objc func pickBackup(_ call: CAPPluginCall) {
        present(call, folder: false)
    }

    /// Refused with `PICKER_OPEN` while another picker is open. UIKit shows nothing over a screen that is still closing,
    /// and says nothing about it: a picker asked for right after another one waits for that one to go, up to [tries].
    private func present(_ call: CAPPluginCall, folder: Bool, tries: Int = 20) {
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else {
                call.reject("No screen to show the picker on")
                return
            }
            // One picker at a time: a second tap while it opens is refused, not left waiting.
            guard self.picking == nil else {
                call.reject("A picker is already open", "PICKER_OPEN")
                return
            }
            guard presenter.presentedViewController == nil else {
                guard tries > 0 else {
                    call.reject("Another screen is in front of the picker")
                    return
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) {
                    self.present(call, folder: folder, tries: tries - 1)
                }
                return
            }
            self.picking = (call, folder)
            let picker = UIDocumentPickerViewController(
                forOpeningContentTypes: folder ? [.folder] : [.json, .plainText, .data])
            picker.delegate = self
            picker.allowsMultipleSelection = false
            // Files opens where it was last: not inside the folder that was deleted.
            if folder, let uri = Self.uri(of: call) {
                FolderBookmarks.withAccess(uri: uri) { $0.flatMap(NotesSnapshots.placeOfTrash) }
                    .map { picker.directoryURL = $0 }
            }
            presenter.present(picker, animated: true)
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let (call, folder) = picking else { return }
        picking = nil
        guard let url = urls.first else {
            call.resolve(["cancelled": true])
            return
        }
        guard folder else {
            worker.async { self.read(url, for: call) }
            return
        }
        guard !NotesSnapshots.isInTrash(url), FolderBookmarks.remember(url) else {
            call.reject("The folder permission could not be kept", "FOLDER_PERMISSION")
            return
        }
        worker.async {
            var info = Self.folderInfo(url.absoluteString)
            info["cancelled"] = false
            call.resolve(info)
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        picking?.call.resolve(["cancelled": true])
        picking = nil
    }

    /// The folder [uri] as it is now, and how many snapshots wait in the app.
    @objc func status(_ call: CAPPluginCall) {
        let uri = Self.uri(of: call)
        worker.async {
            var info = uri.map(Self.folderInfo) ?? ["granted": false, "name": NSNull()]
            info["pending"] = self.snapshots.pendingCount()
            call.resolve(info)
        }
    }

    @objc func backUp(_ call: CAPPluginCall) {
        guard let name = call.getString("name"), let text = call.getString("text") else {
            call.reject("A name or text is missing", "BAD_ARGUMENTS")
            return
        }
        inFolder(call) { folder, whyNot in
            self.snapshots.backUp(folder: folder, whyNoFolder: whyNot, name: name, text: text)
        }
    }

    @objc func syncPending(_ call: CAPPluginCall) {
        inFolder(call) { folder, whyNot in self.snapshots.syncPending(folder: folder, whyNoFolder: whyNot) }
    }

    /// Runs [body] on the worker with the folder open, or nil and why not. A snapshot asked for as the app leaves the
    /// screen gets the time to finish.
    private func inFolder(_ call: CAPPluginCall, _ body: @escaping (URL?, String) -> BackupOutcome) {
        let uri = Self.uri(of: call)
        var task = UIBackgroundTaskIdentifier.invalid
        let ended = { () -> Void in
            guard task != .invalid else { return }
            UIApplication.shared.endBackgroundTask(task)
            task = .invalid
        }
        DispatchQueue.main.async {
            task = UIApplication.shared.beginBackgroundTask(withName: "notes-backup", expirationHandler: ended)
        }
        worker.async {
            let name = uri.flatMap(Self.usableName)
            let access = name == nil ? nil : uri.flatMap(FolderBookmarks.open(uri:))
            let outcome = body(access?.url, uri == nil ? "backup_folder_not_selected" : "backup_folder_not_accessible")
            access?.release()
            call.resolve([
                "written": outcome.written,
                "queued": outcome.queued,
                "synced": outcome.synced,
                "error": outcome.error ?? NSNull(),
                "pending": outcome.pending,
                "name": name ?? NSNull(),
            ])
            DispatchQueue.main.async(execute: ended)
        }
    }

    private func read(_ url: URL, for call: CAPPluginCall) {
        let accessing = url.startAccessingSecurityScopedResource()
        defer { if accessing { url.stopAccessingSecurityScopedResource() } }
        // Coordinated: a file still in iCloud is brought down first.
        var data: Data?
        NSFileCoordinator().coordinate(readingItemAt: url, options: [], error: nil) { file in
            let size = (try? file.resourceValues(forKeys: [.fileSizeKey]))?.fileSize ?? 0
            if size <= Self.maxBackupBytes { data = try? Data(contentsOf: file) }
        }
        guard let data else {
            call.reject("The file could not be read", "READ_FAILED")
            return
        }
        call.resolve(["cancelled": false, "text": String(decoding: data, as: UTF8.self)])
    }

    private static func folderInfo(_ uri: String) -> [String: Any] {
        let granted = FolderBookmarks.withAccess(uri: uri) { $0.map { !NotesSnapshots.isInTrash($0) } ?? false }
        return ["uri": uri, "granted": granted, "name": usableName(uri) ?? NSNull()]
    }

    /// The folder's name, nil when it is gone, deleted in Files or cannot be written.
    private static func usableName(_ uri: String) -> String? {
        guard !FolderBookmarks.withAccess(uri: uri, { $0.map(NotesSnapshots.isInTrash) ?? true }) else { return nil }
        let info = FolderBookmarks.info(uri: uri)
        return info["usable"] as? Bool == true ? info["name"] as? String : nil
    }

    private static func uri(of call: CAPPluginCall) -> String? {
        call.getString("uri").flatMap { $0.trimmingCharacters(in: .whitespaces).isEmpty ? nil : $0 }
    }
}
