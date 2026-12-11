import Capacitor
import UIKit

/// The user's own PDFs on the iPhone (ClickUp 1amndjntq9e, PR 3): the same `LecternPdf` plugin as on Android
/// (`src/app/lectern/lectern-pdf-plugin.ts`), over `LecternPdf.swift`.
///
/// A PDF is picked in Files; the bookmark that lets the app read it again (`FolderBookmarks`) is kept under its URL,
/// which the library stores. Each PDF has a queue of its own: one still coming down from iCloud holds back no other.
@objc(LecternPdfPlugin)
public class LecternPdfPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LecternPdfPlugin"
    public let jsName = "LecternPdf"
    public let pluginMethods: [CAPPluginMethod] = ["pick", "keep", "release", "open", "render", "close"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private final class OpenPdf {
        let queue = DispatchQueue(label: "lectern-pdf", qos: .userInitiated)
        /// Touched only on [queue].
        var pdf: LecternPdf?
    }

    private let picker = DocumentPicker()
    private let lock = NSLock()
    /// By the number each got when it was asked for; under [lock], as [lastNumber] and [picked].
    private var pdfs: [Int: OpenPdf] = [:]
    private var lastNumber = 0
    /// What was picked since the app opened: a PDF that the library does not keep opens through it, this time only.
    private var picked: [String: URL] = [:]

    /// The images of every open PDF; emptied first, of what a killed app left there.
    private let images: URL = {
        let images = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("lectern", isDirectory: true)
        try? FileManager.default.removeItem(at: images)
        return images
    }()

    /// Files' picker for one PDF: its `uri` and its `title`.
    @objc func pick(_ call: CAPPluginCall) {
        picker.open(call, over: bridge, types: [.pdf]) { url in
            self.locked { self.picked[url.absoluteString] = url }
            // The disk may hold a letter and its accent apart.
            let title = url.lastPathComponent.precomposedStringWithCanonicalMapping
            call.resolve(["cancelled": false, "uri": url.absoluteString, "title": title])
        }
    }

    /// Keeps the app's access to `uri` for later launches; `kept` is false when it cannot be kept.
    @objc func keep(_ call: CAPPluginCall) {
        guard let uri = uri(of: call) else { return }
        let url = locked { picked[uri] }
        call.resolve(["kept": url.map(FolderBookmarks.remember) ?? false])
    }

    /// Gives that access back. Harmless when there is none.
    @objc func release(_ call: CAPPluginCall) {
        guard let uri = uri(of: call) else { return }
        FolderBookmarks.forget(uri: uri)
        call.resolve()
    }

    /// Opens `uri`: `document`, `pageCount` and `sha256`, or the `failure`. The one opened before it is closed: a page
    /// that was loaded again never came to close its own.
    @objc func open(_ call: CAPPluginCall) {
        guard let uri = uri(of: call) else { return }
        let slot = OpenPdf()
        let number = locked { () -> Int in
            lastNumber += 1
            pdfs[lastNumber] = slot
            return lastNumber
        }
        slot.queue.async {
            do {
                let pdf = try self.read(uri)
                slot.pdf = pdf
                self.locked { self.pdfs.keys.filter { $0 < number } }.forEach(self.closePdf)
                call.resolve(["document": number, "pageCount": pdf.pageCount, "sha256": pdf.sha256Hex])
            } catch {
                self.closePdf(number)
                call.resolve(["failure": (error as? LecternOpenFailure ?? .unreadable).rawValue])
            }
        }
    }

    /// The image of one page: its `path`, or null when the page cannot be drawn or its PDF is closed.
    @objc func render(_ call: CAPPluginCall) {
        guard let pageIndex = call.getInt("pageIndex"), let width = call.getInt("width") else {
            call.reject("A page or width is missing", "BAD_ARGUMENTS")
            return
        }
        guard let slot = locked({ call.getInt("document").flatMap { pdfs[$0] } }) else {
            call.resolve(["path": NSNull()])
            return
        }
        slot.queue.async {
            call.resolve(["path": slot.pdf?.render(pageIndex, targetWidth: width)?.path ?? NSNull()])
        }
    }

    @objc func close(_ call: CAPPluginCall) {
        call.getInt("document").map(closePdf)
        call.resolve()
    }

    /// Closes the PDF after what its queue still does.
    private func closePdf(_ number: Int) {
        guard let slot = locked({ pdfs.removeValue(forKey: number) }) else { return }
        slot.queue.async {
            slot.pdf?.close()
            slot.pdf = nil
        }
    }

    /// The PDF of [uri], through its bookmark or else as it was picked. One deleted in Files is in its trash, where the
    /// bookmark still follows it: for the user it is gone.
    private func read(_ uri: String) throws -> LecternPdf {
        let directory = images.appendingPathComponent(UUID().uuidString, isDirectory: true)
        if FolderBookmarks.isKept(uri) {
            let access: (url: URL, release: () -> Void)
            do { access = try FolderBookmarks.resolve(uri: uri) } catch { throw LecternOpenFailure.whileReading(error) }
            defer { access.release() }
            guard !NotesSnapshots.isInTrash(access.url) else { throw LecternOpenFailure.notFound }
            return try LecternPdf.open(access.url, directory: directory)
        }
        guard let url = locked({ picked[uri] }) else { throw LecternOpenFailure.noAccess }
        let accessing = url.startAccessingSecurityScopedResource()
        defer { if accessing { url.stopAccessingSecurityScopedResource() } }
        return try LecternPdf.open(url, directory: directory)
    }

    private func uri(of call: CAPPluginCall) -> String? {
        let uri = call.getString("uri").flatMap { $0.trimmingCharacters(in: .whitespaces).isEmpty ? nil : $0 }
        if uri == nil { call.reject("A uri is missing", "BAD_ARGUMENTS") }
        return uri
    }

    private func locked<T>(_ body: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }
}
