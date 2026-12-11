import Foundation

/// One run of the backup: what reached the folder, and what still waits in the app.
struct BackupOutcome: Equatable {
    /// This run's own snapshot is in the folder, or waits in the app. False on both: only the database holds it.
    var written: Bool
    var queued: Bool
    /// Waiting snapshots that reached the folder now.
    var synced: Int
    /// Why the last write failed (the native `notes_last_sync_error`); nil when nothing waits because of an error.
    var error: String?
    var pending: Int
}

/// The notes' backup files on the iPhone (ClickUp 1amndjntq9e, PR 2), as `NotesSnapshots.kt` has them on Android: a
/// snapshot per change goes into the picked folder; one that cannot waits in [pendingDir], and every later run tries it
/// again, oldest first. Foundation only, tested on the Mac (`RecorderCoreTests`).
struct NotesSnapshots {
    let pendingDir: URL
    private var manager: FileManager { .default }

    init(pendingDir: URL) {
        self.pendingDir = pendingDir
    }

    func pendingCount() -> Int { pendingFiles().count }

    /// Writes [text] as [name], or keeps it in the app, and then sends what waits. [folder] is nil when unusable.
    func backUp(folder: URL?, whyNoFolder: String, name: String, text: String) -> BackupOutcome {
        let written = folder.map { Self.write(Data(text.utf8), name: name, into: $0) } ?? false
        let queued = !written && queue(name: name, text: text)
        var outcome = syncPending(folder: folder, whyNoFolder: whyNoFolder)
        outcome.written = written
        outcome.queued = queued
        if !written, !queued { outcome.error = "pending_snapshot_write_failed" }
        return outcome
    }

    /// Sends the waiting snapshots, oldest first, up to the first that fails.
    func syncPending(folder: URL?, whyNoFolder: String) -> BackupOutcome {
        var synced = 0
        var error: String? = folder == nil ? whyNoFolder : nil
        if let folder {
            for file in pendingFiles() {
                guard let data = try? Data(contentsOf: file) else {
                    error = "pending_snapshot_read_failed"
                    break
                }
                guard Self.write(data, name: file.lastPathComponent, into: folder) else {
                    error = "backup_file_write_failed"
                    break
                }
                guard (try? manager.removeItem(at: file)) != nil else {
                    error = "pending_snapshot_cleanup_failed"
                    break
                }
                synced += 1
            }
        }
        return BackupOutcome(written: false, queued: false, synced: synced, error: error, pending: pendingCount())
    }

    /// A folder deleted in Files waits in its `.Trash`: the app's bookmark follows it there, and it can still be written.
    static func isInTrash(_ folder: URL) -> Bool { placeOfTrash(folder) != nil }

    /// Where the trash that holds [folder] is, such as «On My iPhone»; nil when [folder] is in none.
    static func placeOfTrash(_ folder: URL) -> URL? {
        let parts = folder.pathComponents
        guard let trash = parts.firstIndex(of: ".Trash") else { return nil }
        return URL(fileURLWithPath: NSString.path(withComponents: Array(parts[..<trash])), isDirectory: true)
    }

    /// The whole file or nothing, and never over another: a second file of the same name gets `_1`, `_2`…
    static func write(_ data: Data, name: String, into folder: URL) -> Bool {
        let base = (name as NSString).deletingPathExtension
        let ending = (name as NSString).pathExtension
        var target = folder.appendingPathComponent(name)
        var index = 1
        while FileManager.default.fileExists(atPath: target.path) {
            target = folder.appendingPathComponent("\(base)_\(index).\(ending)")
            index += 1
        }
        return (try? data.write(to: target, options: .atomic)) != nil
    }

    private func queue(name: String, text: String) -> Bool {
        do {
            try manager.createDirectory(at: pendingDir, withIntermediateDirectories: true)
            try Data(text.utf8).write(to: pendingDir.appendingPathComponent(name), options: .atomic)
            return true
        } catch {
            return false
        }
    }

    /// The waiting snapshots, oldest first.
    private func pendingFiles() -> [URL] {
        let files = (try? manager.contentsOfDirectory(
            at: pendingDir, includingPropertiesForKeys: [.contentModificationDateKey])) ?? []
        var waiting: [(url: URL, at: Date)] = []
        for url in files where url.pathExtension == "json" {
            let values = try? url.resourceValues(forKeys: [.contentModificationDateKey])
            waiting.append((url, values?.contentModificationDate ?? .distantPast))
        }
        waiting.sort { one, other in
            one.at == other.at ? one.url.lastPathComponent < other.url.lastPathComponent : one.at < other.at
        }
        return waiting.map(\.url)
    }
}
