import Foundation

// The manager's work on the user's folder on the iPhone (ClickUp 1amndjntq9a, PR 3): the Android
// `RecordingFileOps.kt` over `FileManager`, with the same outcomes. Only Foundation, so the Mac runs its tests
// (`RecorderCoreTests/main.swift`); `RecordingFilesPlugin.swift` opens the folder's bookmark around each call.

enum FileRenameOutcome: String { case SUCCESS, NAME_EXISTS, REMOVED, FAILED }

enum FileDeleteOutcome: String { case SUCCESS, REMOVED, FAILED }

struct ScannedFile {
    let url: URL
    let parent: URL
    let relativePath: String
    let name: String
    let isDirectory: Bool
    let mimeType: String?
    let lastModified: Int64

    var json: [String: Any] {
        [
            "uri": url.absoluteString,
            "parentUri": parent.absoluteString,
            "relativePath": relativePath,
            "name": name,
            "isDirectory": isDirectory,
            "mimeType": mimeType ?? NSNull(),
            "lastModified": lastModified,
        ]
    }
}

struct FolderScanResult {
    let readable: Bool
    let entries: [ScannedFile]
    let errors: Int
}

struct RecordingFileOps {
    /// The file system's own move and delete; the tests swap in ones that refuse, as awkward providers do on Android.
    var moveItem: (URL, URL) throws -> Void = { try FileManager.default.moveItem(at: $0, to: $1) }
    var removeItem: (URL) throws -> Void = { try FileManager.default.removeItem(at: $0) }
    private let manager = FileManager.default

    /// Every folder and file below [root], breadth first, hidden ones left out. Each URL is built from its folder's,
    /// so a child's `parentUri` is always its folder's `uri`, and the root's children have the root's.
    func scan(root: URL) -> FolderScanResult {
        guard isDirectory(root), manager.isReadableFile(atPath: root.path) else {
            return FolderScanResult(readable: false, entries: [], errors: 1)
        }
        var entries: [ScannedFile] = []
        var errors = 0
        var queue: [(URL, String)] = [(root, "")]
        while !queue.isEmpty {
            let (folder, folderPath) = queue.removeFirst()
            guard let names = try? manager.contentsOfDirectory(atPath: folder.path) else {
                errors += 1
                continue
            }
            for name in names.sorted() where !name.hasPrefix(".") {
                let directory = isDirectory(folder.appendingPathComponent(name))
                let url = folder.appendingPathComponent(name, isDirectory: directory)
                let relativePath = folderPath.isEmpty ? name : "\(folderPath)/\(name)"
                entries.append(ScannedFile(
                    url: url, parent: folder, relativePath: relativePath, name: name, isDirectory: directory,
                    mimeType: directory ? nil : Self.mimeType(of: name), lastModified: lastModified(url)))
                if directory { queue.append((url, relativePath)) }
            }
        }
        return FolderScanResult(readable: true, entries: entries, errors: errors)
    }

    /// False for a blank name, a name already there, or a folder that cannot take it.
    func createFolder(parent: URL, rawName: String) -> Bool {
        let name = Self.sanitizeName(rawName)
        guard !name.isEmpty, isDirectory(parent), !has(parent, name) else { return false }
        return (try? manager.createDirectory(at: parent.appendingPathComponent(name, isDirectory: true),
                                             withIntermediateDirectories: false)) != nil
    }

    /// The Android rename, in the same order: the folder, then a taken name, then a vanished source. A file the
    /// system will not move is copied under the new name and the source deleted; if the source stays, the copy goes,
    /// so no duplicate is left. A folder is never copied.
    func rename(source: URL, parent: URL, name: String, isFolder: Bool) -> (FileRenameOutcome, URL?) {
        guard isDirectory(parent) else { return (.FAILED, nil) }
        if has(parent, name) { return (.NAME_EXISTS, nil) }
        var sourceIsDirectory: ObjCBool = false
        guard manager.fileExists(atPath: source.path, isDirectory: &sourceIsDirectory),
              sourceIsDirectory.boolValue == isFolder
        else { return (.REMOVED, nil) }
        let target = parent.appendingPathComponent(name, isDirectory: isFolder)
        if (try? moveItem(source, target)) != nil { return (.SUCCESS, target) }
        if isFolder { return (.FAILED, nil) }
        guard (try? manager.copyItem(at: source, to: target)) != nil else {
            try? removeItem(target)
            return (.FAILED, nil)
        }
        guard (try? removeItem(source)) != nil else {
            try? removeItem(target)
            return (.FAILED, nil)
        }
        return (.SUCCESS, target)
    }

    /// Still in the folder, as Android's `checkRecordingExists`: here, or only in iCloud Drive (a file iOS took off the
    /// phone to make room leaves a `.name.icloud` placeholder, and is brought back when it is opened).
    func exists(_ url: URL) -> Bool {
        if manager.fileExists(atPath: url.path) { return true }
        let placeholder = url.deletingLastPathComponent().appendingPathComponent(".\(url.lastPathComponent).icloud")
        return manager.fileExists(atPath: placeholder.path) || manager.isUbiquitousItem(at: url)
    }

    func delete(_ url: URL) -> FileDeleteOutcome {
        guard manager.fileExists(atPath: url.path) else { return .REMOVED }
        if (try? removeItem(url)) != nil { return .SUCCESS }
        return manager.fileExists(atPath: url.path) ? .FAILED : .REMOVED
    }

    /// Into [targetFolder] under the same name; nil when something there has it already, as Android's provider.
    func move(_ source: URL, into targetFolder: URL) -> URL? {
        guard isDirectory(targetFolder), manager.fileExists(atPath: source.path) else { return nil }
        let name = source.lastPathComponent
        guard !has(targetFolder, name) else { return nil }
        let target = targetFolder.appendingPathComponent(name, isDirectory: isDirectory(source))
        return (try? moveItem(source, target)) != nil ? target : nil
    }

    func lastModified(_ url: URL) -> Int64 {
        let date = (try? manager.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date
        return date.map { Int64($0.timeIntervalSince1970 * 1000) } ?? 0
    }

    /// Whether [url] is [root] or inside it: the plugin touches nothing outside the picked folder.
    static func contains(root: URL, _ url: URL) -> Bool {
        let base = root.standardizedFileURL.resolvingSymlinksInPath().path
        let path = url.standardizedFileURL.resolvingSymlinksInPath().path
        return path == base || path.hasPrefix(base.hasSuffix("/") ? base : base + "/")
    }

    /// «Άνοιγμα φακέλου» on the iPhone: the Files app's address for [folder], `shareddocuments://` and its path, as
    /// written in its file URL. Nil for a URL that is not a file.
    static func filesAppURL(for folder: URL) -> URL? {
        guard folder.isFileURL, var parts = URLComponents(url: folder, resolvingAgainstBaseURL: false) else { return nil }
        parts.scheme = "shareddocuments"
        return parts.url
    }

    static func sanitizeName(_ raw: String) -> String {
        raw.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "/", with: "_")
    }

    static func mimeType(of name: String) -> String? {
        let ext = (name as NSString).pathExtension.lowercased()
        return RecordingFormat.allCases.first { $0.fileExtension == ext }?.mimeType
    }

    /// A copy of [source] in the app's caches under [folder], for the player, opening and sharing (PR 4a): the
    /// native `RecordingExternalOpener`'s cache. Only the newest [keep] copies stay. Nil when the copy fails.
    func cachedCopy(of source: URL, in caches: URL, folder: String, keep: Int = 32, now: Date = Date()) -> URL? {
        let dir = caches.appendingPathComponent(folder, isDirectory: true)
        guard (try? manager.createDirectory(at: dir, withIntermediateDirectories: true)) != nil else { return nil }
        let old = ((try? manager.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? [])
            .sorted { modified($0) > modified($1) }
        for stale in old.dropFirst(max(0, keep - 1)) { try? manager.removeItem(at: stale) }
        let target = dir.appendingPathComponent(Self.cacheFileName(source.lastPathComponent, now: now))
        try? manager.removeItem(at: target)
        guard (try? manager.copyItem(at: source, to: target)) != nil else { return nil }
        // A copy keeps its source's date: stamp it, so the newest copies are the ones kept.
        try? manager.setAttributes([.modificationDate: now], ofItemAtPath: target.path)
        return target
    }

    /// The copy's name: letters, digits and `._-` of the name, at most 48, then the time, then the extension.
    static func cacheFileName(_ fileName: String, now: Date = Date()) -> String {
        let ext = (fileName as NSString).pathExtension.trimmingCharacters(in: .whitespaces).lowercased()
        let stem = ext.isEmpty ? fileName : (fileName as NSString).deletingPathExtension
        let allowed = Set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._-")
        var base = String(stem.trimmingCharacters(in: .whitespaces).map { allowed.contains($0) ? $0 : "_" }.prefix(48))
        if base.isEmpty { base = "recording" }
        let stamp = Int64(now.timeIntervalSince1970 * 1000)
        return ext.isEmpty ? "\(base)_\(stamp)" : "\(base)_\(stamp).\(ext)"
    }

    /// A 44-byte RIFF header of a mono 16-bit PCM WAV with [samples] frames at [sampleRate] (the analysis's decoded
    /// file, PR 4b; the native `MonoWavWriter`).
    static func monoWavHeader(sampleRate: Int, samples: Int) -> Data {
        let dataBytes = UInt32(clamping: samples * 2)
        var header = Data()
        func append<T: FixedWidthInteger>(_ value: T) { withUnsafeBytes(of: value.littleEndian) { header.append(contentsOf: $0) } }
        header.append(contentsOf: Array("RIFF".utf8))
        append(UInt32(36) &+ dataBytes)
        header.append(contentsOf: Array("WAVEfmt ".utf8))
        append(UInt32(16))
        append(UInt16(1)) // PCM
        append(UInt16(1)) // mono
        append(UInt32(sampleRate))
        append(UInt32(sampleRate * 2)) // byte rate
        append(UInt16(2)) // block align
        append(UInt16(16)) // bits per sample
        header.append(contentsOf: Array("data".utf8))
        append(dataBytes)
        return header
    }

    /// Removes the files in [dir] last changed more than [age] before [now]: left behind by an analysis that never
    /// finished. Their count.
    @discardableResult
    func pruneStale(in dir: URL, olderThan age: TimeInterval, now: Date = Date()) -> Int {
        let files = (try? manager.contentsOfDirectory(at: dir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
        var removed = 0
        for file in files where now.timeIntervalSince(modified(file)) > age {
            if (try? manager.removeItem(at: file)) != nil { removed += 1 }
        }
        return removed
    }

    private func modified(_ url: URL) -> Date {
        (try? url.resourceValues(forKeys: [.contentModificationDateKey]))?.contentModificationDate ?? .distantPast
    }

    /// A name exactly as listed, as Android's `findFile`: a change of case only is not a taken name.
    private func has(_ folder: URL, _ name: String) -> Bool {
        ((try? manager.contentsOfDirectory(atPath: folder.path)) ?? []).contains(name)
    }

    private func isDirectory(_ url: URL) -> Bool {
        var directory: ObjCBool = false
        return manager.fileExists(atPath: url.path, isDirectory: &directory) && directory.boolValue
    }
}
