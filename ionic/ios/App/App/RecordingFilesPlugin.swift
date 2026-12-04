import Capacitor
import Foundation

/// The recordings folder for the manager on the iPhone (ClickUp 1amndjntq9a, PR 3): the same `RecordingFiles`
/// plugin as on Android (`src/app/audio/native/recording-files.ts`), over `RecordingFileOps.swift`.
///
/// Every call opens the picked folder's security-scoped bookmark (`FolderBookmarks`, PR 2b) for as long as it runs,
/// and refuses a URL outside that folder. The calls run one after another on a background queue, as on Android.
@objc(RecordingFilesPlugin)
public class RecordingFilesPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RecordingFilesPlugin"
    public let jsName = "RecordingFiles"
    public let pluginMethods: [CAPPluginMethod] = ["scan", "createFolder", "rename", "move", "delete"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private let worker = DispatchQueue(label: "recording-files")
    private let ops = RecordingFileOps()

    @objc func scan(_ call: CAPPluginCall) {
        guard let rootUri = call.getString("rootUri") else { return reject(call) }
        worker.async {
            guard let access = FolderBookmarks.open(uri: rootUri) else {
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

    /// Runs [body] on the worker with the picked folder open and [uris] as URLs inside it.
    private func inFolder(_ call: CAPPluginCall, _ uris: [String], _ body: @escaping ([URL]) -> Void) {
        guard let rootUri = call.getString("rootUri") else { return reject(call) }
        worker.async {
            guard let access = FolderBookmarks.open(uri: rootUri) else {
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
