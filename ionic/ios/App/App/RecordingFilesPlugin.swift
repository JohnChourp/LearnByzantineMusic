import Capacitor
import Foundation
import UIKit

/// The recordings folder for the manager on the iPhone (ClickUp 1amndjntq9a, PR 3): the same `RecordingFiles`
/// plugin as on Android (`src/app/audio/native/recording-files.ts`), over `RecordingFileOps.swift`.
///
/// Every call opens the picked folder's security-scoped bookmark (`FolderBookmarks`, PR 2b) for as long as it runs,
/// and refuses a URL outside that folder. The calls run one after another on a background queue, as on Android.
@objc(RecordingFilesPlugin)
public class RecordingFilesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RecordingFilesPlugin"
    public let jsName = "RecordingFiles"
    public let pluginMethods: [CAPPluginMethod] = ["scan", "createFolder", "rename", "move", "delete", "exists", "openExternally", "share"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private let worker = DispatchQueue(label: "recording-files")
    /// `exists` only reads, so it does not queue behind the worker's scans.
    private let checker = DispatchQueue(label: "recording-files-exists")
    private let ops = RecordingFileOps()

    @objc func scan(_ call: CAPPluginCall) {
        guard let rootUri = call.getString("rootUri") else { return reject(call) }
        worker.async {
            guard let access = FolderBookmarks.openRecordings(uri: rootUri) else {
                call.resolve(["readable": false, "rootDocUri": rootUri, "rootName": NSNull(), "entries": [], "errors": 1])
                return
            }
            defer { access.release() }
            let result = self.ops.scan(root: access.url)
            call.resolve([
                "readable": result.readable,
                "rootDocUri": access.url.absoluteString,
                "rootName": access.url.lastPathComponent,
                "entries": result.entries.map(\.json),
                "errors": result.errors,
            ])
        }
    }

    @objc func createFolder(_ call: CAPPluginCall) {
        guard let parentUri = call.getString("parentUri") else { return reject(call) }
        inFolder(call, [parentUri]) { urls in
            call.resolve(["created": self.ops.createFolder(parent: urls[0], rawName: call.getString("name") ?? "")])
        }
    }

    @objc func rename(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"), let parentUri = call.getString("parentUri"),
              let name = call.getString("name")
        else { return reject(call) }
        inFolder(call, [uri, parentUri]) { urls in
            let (outcome, target) = self.ops.rename(
                source: urls[0], parent: urls[1], name: name, isFolder: call.getBool("isDirectory") ?? false)
            var answer: [String: Any] = ["outcome": outcome.rawValue]
            if let target { answer.merge(self.place(target)) { _, new in new } }
            call.resolve(answer)
        }
    }

    @objc func move(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"), let targetUri = call.getString("targetUri") else { return reject(call) }
        inFolder(call, [uri, targetUri]) { urls in
            let moved = self.ops.move(urls[0], into: urls[1])
            var answer: [String: Any] = ["moved": moved != nil]
            if let moved { answer.merge(self.place(moved)) { _, new in new } }
            call.resolve(answer)
        }
    }

    @objc func delete(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri") else { return reject(call) }
        inFolder(call, [uri]) { urls in
            call.resolve(["outcome": self.ops.delete(urls[0]).rawValue])
        }
    }

    /// Whether the recording is still in the folder, as on Android (`checkRecordingExists`). Resolves `{ exists }`.
    @objc func exists(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri") else { return reject(call) }
        // Its own queue: a tap does not wait for a scan of the whole folder, as natively (the IO pool).
        inFolder(call, [uri], on: checker) { urls in
            call.resolve(["exists": self.ops.exists(urls[0])])
        }
    }

    /// Another app opens the recording (PR 4a). The iPhone has no "open with" for a file in a picked folder, so it is
    /// the share sheet with a copy, as sharing: its "Open in…" apps are there. Resolves `{ opened }`.
    @objc func openExternally(_ call: CAPPluginCall) {
        presentShareSheet(call, answerKey: "opened")
    }

    /// The share sheet with a copy of the recording in the caches, never the folder itself (PR 4a). Resolves `{ shared }`.
    @objc func share(_ call: CAPPluginCall) {
        presentShareSheet(call, answerKey: "shared")
    }

    private func presentShareSheet(_ call: CAPPluginCall, answerKey: String) {
        guard let uri = call.getString("uri") else { return reject(call) }
        inFolder(call, [uri]) { urls in
            let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            guard let copy = self.ops.cachedCopy(of: urls[0], in: caches, folder: "byz_recordings_open") else {
                return call.resolve([answerKey: false])
            }
            DispatchQueue.main.async {
                guard let presenter = self.bridge?.viewController else { return call.resolve([answerKey: false]) }
                let sheet = UIActivityViewController(activityItems: [copy], applicationActivities: nil)
                // On the iPad the sheet is a popover, and needs a place to point from: the middle of the screen.
                if let popover = sheet.popoverPresentationController {
                    popover.sourceView = presenter.view
                    popover.sourceRect = CGRect(x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 0, height: 0)
                    popover.permittedArrowDirections = []
                }
                presenter.present(sheet, animated: true)
                call.resolve([answerKey: true])
            }
        }
    }

    /// Runs [body] on the worker with the picked folder open and [uris] as URLs inside it.
    private func inFolder(
        _ call: CAPPluginCall, _ uris: [String], on queue: DispatchQueue? = nil, _ body: @escaping ([URL]) -> Void
    ) {
        guard let rootUri = call.getString("rootUri") else { return reject(call) }
        (queue ?? worker).async {
            guard let access = FolderBookmarks.openRecordings(uri: rootUri) else {
                call.reject("The recordings folder cannot be opened", "FOLDER_UNAVAILABLE")
                return
            }
            defer { access.release() }
            let urls = uris.compactMap { URL(string: $0) }
            guard urls.count == uris.count,
                  urls.allSatisfy({ $0.isFileURL && RecordingFileOps.contains(root: access.url, $0) })
            else {
                call.reject("A uri is outside the recordings folder", "BAD_ARGUMENTS")
                return
            }
            body(urls)
        }
    }

    private func place(_ url: URL) -> [String: Any] {
        [
            "uri": url.absoluteString,
            "mimeType": RecordingFileOps.mimeType(of: url.lastPathComponent) ?? NSNull(),
            "lastModified": ops.lastModified(url),
        ]
    }

    private func reject(_ call: CAPPluginCall) {
        call.reject("A uri or name is missing", "BAD_ARGUMENTS")
    }
}
