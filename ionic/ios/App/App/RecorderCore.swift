import AVFoundation
import Foundation

// The recorder of the iPhone (ClickUp 1amndjntq9a, PR 2b), without UIKit or Capacitor, so that
// `ios/App/RecorderCoreTests` runs it on the Mac with `swiftc`. It follows the Android recorder
// (`android/.../app/recorder/`), which is the native app's: the same save order, the same pending list,
// the same names and sidecars, the same «πρόσφατες» entries. `RecorderPlugin.swift` wires the
// microphone, the folder the user picked and the page.

// MARK: - Formats

/// `RecordingFormatOption`: FLAC, WAV, AAC and M4A are recorded; a stored MP3 or opus records as M4A.
enum RecordingFormat: String, CaseIterable {
    case FLAC, MP3, WAV, AAC, M4A, OPUS

    var fileExtension: String {
        switch self {
        case .FLAC: return "flac"
        case .MP3: return "mp3"
        case .WAV: return "wav"
        case .AAC: return "aac"
        case .M4A: return "m4a"
        case .OPUS: return "opus"
        }
    }

    var mimeType: String {
        switch self {
        case .FLAC: return "audio/flac"
        case .MP3: return "audio/mpeg"
        case .WAV: return "audio/wav"
        case .AAC: return "audio/aac"
        case .M4A: return "audio/mp4"
        case .OPUS: return "audio/ogg"
        }
    }

    var recordable: Bool { self != .MP3 && self != .OPUS }

    /// Blank or unknown is FLAC; MP3 and opus are M4A.
    static func forRecording(_ raw: String?) -> RecordingFormat {
        guard let raw = raw?.trimmingCharacters(in: .whitespaces), !raw.isEmpty,
              let stored = RecordingFormat(rawValue: raw.uppercased())
        else { return .FLAC }
        return stored.recordable ? stored : .M4A
    }
}

// MARK: - Target and metadata

/// Where a recording goes below the picked folder: hymn sub-folders, the prefix of a renamed one, a label.
struct RecordingTarget: Equatable {
    var folderSegments: [String] = []
    var matchPrefix: String?
    var label: String?

    /// A name that starts with the prefix, or the prefix alone without its trailing space.
    static func matchesPrefix(_ folderName: String?, _ prefix: String) -> Bool {
        guard let folderName, !prefix.trimmingCharacters(in: .whitespaces).isEmpty else { return false }
        return folderName == trimEnd(prefix) || folderName.hasPrefix(prefix)
    }

    /// The folder named exactly [segment], else the first matching [prefix]; nil: a new one is made.
    static func pickFolder<T>(_ folders: [T], segment: String, prefix: String?, name: (T) -> String?) -> T? {
        if let exact = folders.first(where: { name($0) == segment }) { return exact }
        guard let prefix else { return nil }
        return folders.first { matchesPrefix(name($0), prefix) }
    }

    private static func trimEnd(_ text: String) -> String {
        var result = text
        while let last = result.last, last.isWhitespace { result.removeLast() }
        return result
    }
}

struct RecordingMeta: Equatable {
    var target = RecordingTarget()
    /// `recording_yyyyMMdd_HHmmss`, given at the first save attempt and kept by every retry.
    var baseName: String?

    func named(at date: Date) -> RecordingMeta {
        guard baseName == nil else { return self }
        var named = self
        named.baseName = RecordingFiles.baseName(for: date)
        return named
    }
}

/// `<id>.wav` plus its `<id>.json` sidecar, whose keys (`version`, `baseName`, `folder`, `matchPrefix`,
/// `label`) are the Android ones.
enum RecordingFiles {
    static func baseName(for date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd_HHmmss"
        return "recording_" + formatter.string(from: date)
    }

    static func sidecar(of wav: URL) -> URL {
        wav.deletingPathExtension().appendingPathExtension("json")
    }

    @discardableResult
    static func writeMeta(_ wav: URL, _ meta: RecordingMeta) -> Bool {
        var json: [String: Any] = ["version": 1, "folder": meta.target.folderSegments]
        if let baseName = meta.baseName { json["baseName"] = baseName }
        if let prefix = meta.target.matchPrefix { json["matchPrefix"] = prefix }
        if let label = meta.target.label { json["label"] = label }
        guard let data = try? JSONSerialization.data(withJSONObject: json) else { return false }
        return (try? data.write(to: sidecar(of: wav), options: .atomic)) != nil
    }

    static func readMeta(_ wav: URL) -> RecordingMeta? {
        guard let data = try? Data(contentsOf: sidecar(of: wav)),
              let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        else { return nil }
        let text = { (key: String) -> String? in
            guard let value = json[key] as? String, !value.trimmingCharacters(in: .whitespaces).isEmpty else {
                return nil
            }
            return value
        }
        let segments = (json["folder"] as? [Any] ?? []).compactMap { $0 as? String }
            .filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
        return RecordingMeta(
            target: RecordingTarget(folderSegments: segments, matchPrefix: text("matchPrefix"), label: text("label")),
            baseName: text("baseName"))
    }

    /// True when the audio is gone; audio that stays keeps its sidecar.
    @discardableResult
    static func deleteBundle(_ wav: URL) -> Bool {
        let manager = FileManager.default
        let gone = !manager.fileExists(atPath: wav.path) || (try? manager.removeItem(at: wav)) != nil
        if gone { try? manager.removeItem(at: sidecar(of: wav)) }
        return gone
    }
}

// MARK: - WAV

/// PCM 16-bit mono 44.1 kHz, with a 44-byte header that a capture writes empty and fills in at the end.
enum WavFormat {
    static let headerSize = 44
    static let sampleRate = 44_100
    static let bytesPerSecond = sampleRate * 2

    static func header(pcmBytes: Int) -> Data {
        var data = Data()
        func append(_ text: String) { data.append(contentsOf: Array(text.utf8)) }
        func u32(_ value: UInt32) { withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) } }
        func u16(_ value: UInt16) { withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) } }
        let size = UInt32(clamping: pcmBytes)
        append("RIFF"); u32(size &+ 36); append("WAVE")
        append("fmt "); u32(16); u16(1); u16(1); u32(UInt32(sampleRate)); u32(UInt32(bytesPerSecond)); u16(2); u16(16)
        append("data"); u32(size)
        return data
    }

    static func pcmBytes(fileLength: Int) -> Int {
        let pcm = max(0, fileLength - headerSize)
        return pcm - pcm % 2
    }

    static func durationMs(pcmBytes: Int) -> Int { pcmBytes * 1000 / bytesPerSecond }

    static func fileLength(_ url: URL) -> Int {
        ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.intValue ?? 0
    }

    /// Writes the sizes the file really has, so a capture cut short still plays.
    static func finalizeHeader(_ url: URL) throws {
        let handle = try FileHandle(forUpdating: url)
        defer { try? handle.close() }
        try handle.seek(toOffset: 0)
        try handle.write(contentsOf: header(pcmBytes: pcmBytes(fileLength: fileLength(url))))
    }
}

// MARK: - Pending recordings

/// A recording that is safe on this device but not yet in the user's folder.
struct PendingRecording: Equatable {
    let id: String
    let wav: URL
    let meta: RecordingMeta
    let durationMs: Int
    let recordedAt: Date

    var baseName: String { meta.baseName ?? RecordingFiles.baseName(for: recordedAt) }
}

/// `Application Support/recordings_pending/`: what the folder could not take, until the user saves or deletes it.
final class PendingStore {
    let dir: URL
    private let manager = FileManager.default

    init(dir: URL) { self.dir = dir }

    func list() -> [PendingRecording] {
        let files = (try? manager.contentsOfDirectory(at: dir, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "wav" }.map(entry).sorted { $0.recordedAt > $1.recordedAt }
    }

    func find(_ id: String) -> PendingRecording? { list().first { $0.id == id } }

    /// Moves [wav] in, or refreshes its sidecar when it is already here; nil leaves it where it was.
    func keep(_ wav: URL, _ meta: RecordingMeta) -> PendingRecording? {
        guard manager.fileExists(atPath: wav.path) else { return nil }
        guard (try? manager.createDirectory(at: dir, withIntermediateDirectories: true)) != nil else { return nil }
        if wav.deletingLastPathComponent().standardizedFileURL.path == dir.standardizedFileURL.path {
            RecordingFiles.writeMeta(wav, meta)
            return entry(wav)
        }
        let destination = freeFile(for: wav.deletingPathExtension().lastPathComponent)
        // The sidecar first: a process killed mid-move loses neither the hymn nor the name.
        RecordingFiles.writeMeta(destination, meta)
        guard (try? manager.moveItem(at: wav, to: destination)) != nil else {
            try? manager.removeItem(at: RecordingFiles.sidecar(of: destination))
            return nil
        }
        try? manager.removeItem(at: RecordingFiles.sidecar(of: wav))
        return entry(destination)
    }

    func delete(_ recording: PendingRecording) -> Bool { RecordingFiles.deleteBundle(recording.wav) }

    /// Capture files no live recording uses were left by a process that died: they join this list.
    @discardableResult
    func recoverOrphans(captureDir: URL, isBusy: (URL) -> Bool) -> Int {
        let files = (try? manager.contentsOfDirectory(at: captureDir, includingPropertiesForKeys: nil)) ?? []
        var recovered = 0
        for file in files {
            switch file.pathExtension {
            case "wav":
                if !isBusy(file), adopt(file) { recovered += 1 }
            case "json":
                let audio = file.deletingPathExtension().appendingPathExtension("wav")
                if !manager.fileExists(atPath: audio.path), !isBusy(audio) { try? manager.removeItem(at: file) }
            default:
                break
            }
        }
        return recovered
    }

    private func adopt(_ orphan: URL) -> Bool {
        if WavFormat.pcmBytes(fileLength: WavFormat.fileLength(orphan)) == 0 {
            RecordingFiles.deleteBundle(orphan)
            return false
        }
        let meta = (RecordingFiles.readMeta(orphan) ?? RecordingMeta()).named(at: modified(orphan))
        try? WavFormat.finalizeHeader(orphan)
        return keep(orphan, meta) != nil
    }

    private func entry(_ wav: URL) -> PendingRecording {
        PendingRecording(
            id: wav.deletingPathExtension().lastPathComponent,
            wav: wav,
            meta: RecordingFiles.readMeta(wav) ?? RecordingMeta(),
            durationMs: WavFormat.durationMs(pcmBytes: WavFormat.pcmBytes(fileLength: WavFormat.fileLength(wav))),
            recordedAt: modified(wav))
    }

    private func modified(_ url: URL) -> Date {
        ((try? manager.attributesOfItem(atPath: url.path))?[.modificationDate] as? Date) ?? Date()
    }

    private func freeFile(for id: String) -> URL {
        var candidate = dir.appendingPathComponent("\(id).wav")
        var suffix = 1
        while manager.fileExists(atPath: candidate.path)
            || manager.fileExists(atPath: RecordingFiles.sidecar(of: candidate).path) {
            candidate = dir.appendingPathComponent("\(id)_\(suffix).wav")
            suffix += 1
        }
        return candidate
    }
}

// MARK: - The user's folder

/// The picked folder, or the hymn sub-folder of it, resolved at save time; nil when it cannot be used now.
final class FolderSink {
    let rootUri: String
    let root: URL
    let folder: URL
    let path: [String]
    /// Ends the folder's access (a security-scoped grant on the iPhone): it must last until the save is done.
    var onClose: (() -> Void)?
    private let manager = FileManager.default

    private init(rootUri: String, root: URL, folder: URL, path: [String]) {
        self.rootUri = rootUri
        self.root = root
        self.folder = folder
        self.path = path
    }

    static func open(rootUri: String, root: URL, target: RecordingTarget) -> FolderSink? {
        let manager = FileManager.default
        var isDirectory: ObjCBool = false
        guard manager.fileExists(atPath: root.path, isDirectory: &isDirectory), isDirectory.boolValue,
              manager.isWritableFile(atPath: root.path)
        else { return nil }
        var current = root
        var names: [String] = []
        for (index, segment) in target.folderSegments.enumerated() {
            let prefix = index == target.folderSegments.count - 1 ? target.matchPrefix : nil
            let children = ((try? manager.contentsOfDirectory(
                at: current, includingPropertiesForKeys: [.isDirectoryKey], options: [.skipsHiddenFiles])) ?? [])
                .filter { (try? $0.resourceValues(forKeys: [.isDirectoryKey]).isDirectory) == true }
                .sorted { $0.lastPathComponent < $1.lastPathComponent }
            if let existing = RecordingTarget.pickFolder(children, segment: segment, prefix: prefix,
                                                         name: { $0.lastPathComponent }) {
                current = existing
            } else {
                let created = current.appendingPathComponent(segment, isDirectory: true)
                guard (try? manager.createDirectory(at: created, withIntermediateDirectories: false)) != nil else {
                    return nil
                }
                current = created
            }
            names.append(current.lastPathComponent)
        }
        return FolderSink(rootUri: rootUri, root: root, folder: current, path: names)
    }

    /// Done with the folder: lets go of its access, once.
    func close() {
        let release = onClose
        onClose = nil
        release?()
    }

    /// Copies [source] in as [name] (or `name (1)`, …), then checks the size; nil leaves nothing behind.
    func writeVerified(name: String, source: URL) -> URL? {
        let target = freeName(name)
        let expected = WavFormat.fileLength(source)
        guard (try? manager.copyItem(at: source, to: target)) != nil else {
            try? manager.removeItem(at: target)
            return nil
        }
        guard WavFormat.fileLength(target) == expected else {
            try? manager.removeItem(at: target)
            return nil
        }
        return target
    }

    /// The «πρόσφατες» entry, as the Android `SafRecordingSink.toEntry`.
    func entry(for file: URL, format: RecordingFormat, now: Date = Date()) -> [String: Any] {
        let name = file.lastPathComponent
        let modified = ((try? manager.attributesOfItem(atPath: file.path))?[.modificationDate] as? Date) ?? now
        let updated = Int64(modified.timeIntervalSince1970 * 1000)
        let created = FinishedSaves.creationLikeTimestamp(name) ?? updated
        let joined = path.joined(separator: "/")
        return [
            "rootUri": rootUri,
            "uri": file.absoluteString,
            "name": name,
            "mimeType": format.mimeType,
            "parentUri": folder.absoluteString,
            "relativePath": joined.isEmpty ? name : "\(joined)/\(name)",
            "parentRelativePath": joined.isEmpty ? "/" : "/\(joined)",
            "createdTs": created,
            "updatedTs": updated,
        ]
    }

    private func freeName(_ name: String) -> URL {
        var candidate = folder.appendingPathComponent(name)
        let stem = (name as NSString).deletingPathExtension
        let ext = (name as NSString).pathExtension
        var suffix = 1
        while manager.fileExists(atPath: candidate.path) {
            candidate = folder.appendingPathComponent("\(stem) (\(suffix)).\(ext)")
            suffix += 1
        }
        return candidate
    }
}

// MARK: - Saving

enum SaveOutcome {
    case saved(file: URL, entry: [String: Any], format: RecordingFormat, fellBackFrom: RecordingFormat?)
    case keptPending(PendingRecording, fellBackFrom: RecordingFormat?)
    case failed
}

/// `RecordingSaver`: transcode first, then copy and verify, and only then delete the capture. A failed
/// transcode saves the WAV instead; a folder that does not end up with a verified file sends it to the
/// pending list.
final class RecordingSaver {
    typealias Transcoder = (_ source: URL, _ output: URL, _ format: RecordingFormat) -> Bool

    private let transcode: Transcoder
    private let pending: PendingStore
    private let workDir: URL

    init(transcode: @escaping Transcoder, pending: PendingStore, workDir: URL) {
        self.transcode = transcode
        self.pending = pending
        self.workDir = workDir
    }

    func save(_ wav: URL, _ meta: RecordingMeta, format: RecordingFormat, sink: FolderSink?) -> SaveOutcome {
        guard FileManager.default.fileExists(atPath: wav.path) else { return .failed }
        let modified = ((try? FileManager.default.attributesOfItem(atPath: wav.path))?[.modificationDate] as? Date)
            ?? Date()
        let named = meta.named(at: modified)
        guard (try? WavFormat.finalizeHeader(wav)) != nil else {
            return keepInApp(wav, named, fellBackFrom: nil)
        }
        let encoded = format == .WAV ? nil : encode(wav, format)
        defer { if let encoded { try? FileManager.default.removeItem(at: encoded) } }
        let fellBackFrom = format != .WAV && encoded == nil ? format : nil
        let savedFormat = encoded != nil ? format : .WAV
        let name = "\(named.baseName ?? RecordingFiles.baseName(for: modified)).\(savedFormat.fileExtension)"
        if let sink, let written = sink.writeVerified(name: name, source: encoded ?? wav) {
            RecordingFiles.deleteBundle(wav)
            return .saved(file: written, entry: sink.entry(for: written, format: savedFormat),
                          format: savedFormat, fellBackFrom: fellBackFrom)
        }
        return keepInApp(wav, named, fellBackFrom: fellBackFrom)
    }

    private func encode(_ wav: URL, _ format: RecordingFormat) -> URL? {
        guard (try? FileManager.default.createDirectory(at: workDir, withIntermediateDirectories: true)) != nil else {
            return nil
        }
        let output = workDir.appendingPathComponent("recording_encoded_\(UUID().uuidString).\(format.fileExtension)")
        if transcode(wav, output, format), WavFormat.fileLength(output) > 0 { return output }
        try? FileManager.default.removeItem(at: output)
        return nil
    }

    private func keepInApp(_ wav: URL, _ meta: RecordingMeta, fellBackFrom: RecordingFormat?) -> SaveOutcome {
        guard let kept = pending.keep(wav, meta) else { return .failed }
        return .keptPending(kept, fellBackFrom: fellBackFrom)
    }
}

/// Android's encoders' place on the iPhone: `AVAudioFile` writes FLAC, ADTS AAC and M4A from the WAV.
enum AudioTranscoder {
    static func transcode(_ source: URL, _ output: URL, _ format: RecordingFormat) -> Bool {
        let formatId: AudioFormatID
        switch format {
        case .FLAC: formatId = kAudioFormatFLAC
        case .AAC, .M4A: formatId = kAudioFormatMPEG4AAC
        default: return false
        }
        do {
            let input = try AVAudioFile(forReading: source, commonFormat: .pcmFormatInt16, interleaved: false)
            var settings: [String: Any] = [
                AVFormatIDKey: formatId,
                AVSampleRateKey: input.fileFormat.sampleRate,
                AVNumberOfChannelsKey: Int(input.fileFormat.channelCount),
            ]
            if format == .FLAC {
                settings[AVLinearPCMBitDepthKey] = 16
            } else {
                settings[AVEncoderBitRateKey] = 128_000
            }
            let writer = try AVAudioFile(forWriting: output, settings: settings,
                                         commonFormat: .pcmFormatInt16, interleaved: false)
            guard let buffer = AVAudioPCMBuffer(pcmFormat: input.processingFormat, frameCapacity: 8192) else {
                return false
            }
            while input.framePosition < input.length {
                try input.read(into: buffer)
                if buffer.frameLength == 0 { break }
                try writer.write(from: buffer)
            }
            return true
        } catch {
            try? FileManager.default.removeItem(at: output)
            return false
        }
    }
}

// MARK: - Finished saves

/// Saves the TypeScript «πρόσφατες» list has not taken yet, in `UserDefaults` under `recorder_native.`
/// (decision of 2026-12-04, as on Android): taken by event or at the next start, then acknowledged by id.
final class FinishedSaves {
    static let key = "recorder_native.finished_saves"
    private static let maxEntries = 300
    private static let lock = NSLock()
    private let defaults: UserDefaults

    init(defaults: UserDefaults = .standard) { self.defaults = defaults }

    func add(_ entry: [String: Any]) -> [String: Any] {
        var stored = entry
        stored["id"] = UUID().uuidString
        Self.lock.lock()
        defer { Self.lock.unlock() }
        write(Array((read() + [stored]).suffix(Self.maxEntries)))
        return stored
    }

    func list() -> [[String: Any]] {
        Self.lock.lock()
        defer { Self.lock.unlock() }
        return read()
    }

    func ack(_ ids: [String]) {
        guard !ids.isEmpty else { return }
        Self.lock.lock()
        defer { Self.lock.unlock() }
        write(read().filter { !ids.contains($0["id"] as? String ?? "") })
    }

    private func read() -> [[String: Any]] {
        guard let raw = defaults.string(forKey: Self.key), let data = raw.data(using: .utf8),
              let array = (try? JSONSerialization.jsonObject(with: data)) as? [Any]
        else { return [] }
        return array.compactMap { $0 as? [String: Any] }
    }

    private func write(_ entries: [[String: Any]]) {
        guard let data = try? JSONSerialization.data(withJSONObject: entries),
              let text = String(data: data, encoding: .utf8)
        else { return }
        defaults.set(text, forKey: Self.key)
    }

    /// The time in `recording_yyyyMMdd_HHmmss.<ext>`, as on Android.
    static func creationLikeTimestamp(_ fileName: String) -> Int64? {
        guard let match = fileName.range(of: #"^recording_\d{8}_\d{6}\.[^.]+$"#, options: .regularExpression),
              match.lowerBound == fileName.startIndex
        else { return nil }
        let token = String(fileName.dropFirst("recording_".count).prefix(15))
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyyMMdd_HHmmss"
        return formatter.date(from: token).map { Int64($0.timeIntervalSince1970 * 1000) }
    }
}

// MARK: - The session

enum RecorderPhase: String { case IDLE, RECORDING, PAUSED, SAVING, ERROR }

enum RecordingEvent: Equatable {
    case saved(fileName: String, fellBackFrom: RecordingFormat?)
    case keptInApp(name: String)
    case saveFailed
    case startFailed
}

struct SessionState: Equatable {
    var phase: RecorderPhase = .IDLE
    var target: RecordingTarget?
    /// Recorded time before the current stretch.
    var elapsedBeforeMs = 0
    /// The monotonic clock (ms) when the current RECORDING stretch began.
    var recordingSince: Int?
    var lastEvent: RecordingEvent?

    var isActive: Bool { phase == .RECORDING || phase == .PAUSED || phase == .SAVING }

    func elapsedMs(at now: Int) -> Int { elapsedBeforeMs + (recordingSince.map { max(0, now - $0) } ?? 0) }
}

/// The microphone writing into a capture WAV; `RecorderPlugin.swift` has the real one, the tests a fake.
protocol CaptureHandle: AnyObject {
    /// Paused: the microphone is let go of and nothing is written; false again takes it back.
    func setPaused(_ paused: Bool) throws
    /// Stops for good and closes the file. Never deletes anything.
    func halt()
}

/// The one recording of the process, as the Android `RecordingSession`: a page only shows it and
/// forwards taps. What deletes audio: a verified save, the user's «Απόρριψη» or «Διαγραφή», and a
/// capture file without a single sample.
final class RecorderSession {
    typealias OpenCapture = (_ wav: URL, _ onFailure: @escaping () -> Void) throws -> CaptureHandle

    private let captureDir: URL
    private let pending: PendingStore
    private let saver: RecordingSaver
    private let openCapture: OpenCapture
    private let openSink: (RecordingMeta) -> FolderSink?
    private let selectedFormat: () -> RecordingFormat
    private let clock: () -> Int
    private let wallClock: () -> Date
    private let saveQueue: DispatchQueue

    private let lock = NSLock()
    private var busy = Set<URL>()
    private var capture: (handle: CaptureHandle, wav: URL, meta: RecordingMeta)?
    private var current = SessionState()
    private var pendingList: [PendingRecording] = []
    private var busyIds = Set<String>()

    /// Every change of the state or of the pending list, on any thread.
    var onChange: ((SessionState, [PendingRecording], Set<String>) -> Void)?
    /// A recording that reached the folder: its queued «πρόσφατες» entry.
    var onFinishedSave: (([String: Any]) -> Void)?

    private let finishedSaves: FinishedSaves

    init(captureDir: URL, pending: PendingStore, saver: RecordingSaver, finishedSaves: FinishedSaves,
         openCapture: @escaping OpenCapture, openSink: @escaping (RecordingMeta) -> FolderSink?,
         selectedFormat: @escaping () -> RecordingFormat, clock: @escaping () -> Int,
         wallClock: @escaping () -> Date = Date.init,
         saveQueue: DispatchQueue = DispatchQueue(label: "lbm-recording-save", qos: .userInitiated)) {
        self.captureDir = captureDir
        self.pending = pending
        self.saver = saver
        self.finishedSaves = finishedSaves
        self.openCapture = openCapture
        self.openSink = openSink
        self.selectedFormat = selectedFormat
        self.clock = clock
        self.wallClock = wallClock
        self.saveQueue = saveQueue
    }

    var state: SessionState { locked { current } }
    var pendingRecordings: [PendingRecording] { locked { pendingList } }
    var pendingBusyIds: Set<String> { locked { busyIds } }

    /// False when a recording is already in progress, or the microphone could not be opened.
    func start(_ target: RecordingTarget) -> Bool {
        lock.lock()
        if capture != nil || current.isActive {
            lock.unlock()
            return false
        }
        let wav = freeCaptureFile()
        busy.insert(wav)
        lock.unlock()
        do {
            try FileManager.default.createDirectory(at: captureDir, withIntermediateDirectories: true)
            guard FileManager.default.createFile(atPath: wav.path, contents: WavFormat.header(pcmBytes: 0)) else {
                throw CocoaError(.fileWriteUnknown)
            }
            let meta = RecordingMeta(target: target)
            RecordingFiles.writeMeta(wav, meta)
            var handle: CaptureHandle?
            handle = try openCapture(wav) { [weak self] in
                guard let self, let failed = handle else { return }
                self.stopAfterFailure(failed)
            }
            lock.lock()
            capture = (handle!, wav, meta)
            current = SessionState(phase: .RECORDING, target: target, recordingSince: clock())
            lock.unlock()
            publish()
            return true
        } catch {
            RecordingFiles.deleteBundle(wav)
            lock.lock()
            busy.remove(wav)
            current = SessionState(phase: .ERROR, lastEvent: .startFailed)
            lock.unlock()
            publish()
            return false
        }
    }

    func pause() {
        lock.lock()
        guard let capture, current.phase == .RECORDING else {
            lock.unlock()
            return
        }
        try? capture.handle.setPaused(true)
        current.elapsedBeforeMs = current.elapsedMs(at: clock())
        current.recordingSince = nil
        current.phase = .PAUSED
        lock.unlock()
        publish()
    }

    /// False when the microphone could not be taken back (another app holds it): the recording stays paused.
    @discardableResult
    func resume() -> Bool {
        lock.lock()
        guard let capture, current.phase == .PAUSED else {
            lock.unlock()
            return false
        }
        guard (try? capture.handle.setPaused(false)) != nil else {
            lock.unlock()
            return false
        }
        current.phase = .RECORDING
        current.recordingSince = clock()
        lock.unlock()
        publish()
        return true
    }

    /// Stops and saves; the save ends in IDLE (saved) or ERROR (kept in the app, or failed).
    @discardableResult
    func stop() -> Bool {
        lock.lock()
        guard current.phase == .RECORDING || current.phase == .PAUSED, let stopped = capture else {
            lock.unlock()
            return false
        }
        capture = nil
        current.elapsedBeforeMs = current.elapsedMs(at: clock())
        current.recordingSince = nil
        current.phase = .SAVING
        lock.unlock()
        publish()
        saveQueue.async { [self] in
            stopped.handle.halt()
            let meta = stopped.meta.named(at: wallClock())
            RecordingFiles.writeMeta(stopped.wav, meta)
            let outcome = saveInto(stopped.wav, meta)
            lock.lock()
            busy.remove(stopped.wav)
            current = SessionState(phase: Self.phaseAfter(outcome), lastEvent: Self.event(of: outcome))
            lock.unlock()
            refreshPending()
        }
        return true
    }

    /// The user's «Απόρριψη»: the microphone is free before this returns.
    @discardableResult
    func discard() -> Bool {
        lock.lock()
        guard current.phase == .RECORDING || current.phase == .PAUSED, let dropped = capture else {
            lock.unlock()
            return false
        }
        capture = nil
        dropped.handle.halt()
        current = SessionState()
        lock.unlock()
        publish()
        saveQueue.async { [self] in
            RecordingFiles.deleteBundle(dropped.wav)
            _ = locked { busy.remove(dropped.wav) }
        }
        return true
    }

    /// «Αποθήκευση» on a pending recording: the folder and the format of now.
    @discardableResult
    func savePending(_ id: String) -> Bool {
        guard let recording = claim(id) else { return false }
        saveQueue.async { [self] in
            let outcome = saveInto(recording.wav, recording.meta.named(at: recording.recordedAt))
            lock.lock()
            busy.remove(recording.wav)
            if current.isActive {
                current.lastEvent = Self.event(of: outcome)
            } else {
                current.phase = Self.phaseAfter(outcome)
                current.lastEvent = Self.event(of: outcome)
            }
            lock.unlock()
            refreshPending()
        }
        return true
    }

    @discardableResult
    func deletePending(_ id: String) -> Bool {
        guard let recording = claim(id) else { return false }
        saveQueue.async { [self] in
            _ = pending.delete(recording)
            _ = locked { busy.remove(recording.wav) }
            refreshPending()
        }
        return true
    }

    /// Once per process, before anything records: capture files a dead process left join the pending list.
    func recoverOrphans() {
        saveQueue.async { [self] in
            pending.recoverOrphans(captureDir: captureDir) { file in locked { busy.contains(file) } }
            refreshPending()
        }
    }

    /// Waits for the saves queued so far (tests).
    func drain() { saveQueue.sync {} }

    // MARK: Internals

    private func saveInto(_ wav: URL, _ meta: RecordingMeta) -> SaveOutcome {
        // The folder stays open until the file is written and checked, and only then lets go.
        let sink = openSink(meta)
        defer { sink?.close() }
        let outcome = saver.save(wav, meta, format: selectedFormat(), sink: sink)
        if case let .saved(_, entry, _, _) = outcome {
            onFinishedSave?(finishedSaves.add(entry))
        }
        return outcome
    }

    private func stopAfterFailure(_ failed: CaptureHandle) {
        let same = locked { capture?.handle === failed }
        if same { stop() }
    }

    /// Marks it busy and says so before its save is queued, so the save's own news always comes after.
    private func claim(_ id: String) -> PendingRecording? {
        lock.lock()
        guard let recording = pendingList.first(where: { $0.id == id }), !busy.contains(recording.wav) else {
            lock.unlock()
            return nil
        }
        busy.insert(recording.wav)
        busyIds.insert(id)
        lock.unlock()
        publish()
        return recording
    }

    private func refreshPending() {
        let list = pending.list()
        lock.lock()
        pendingList = list
        busyIds = Set(list.filter { busy.contains($0.wav) }.map(\.id))
        lock.unlock()
        publish()
    }

    private func publish() {
        let snapshot = locked { (current, pendingList, busyIds) }
        onChange?(snapshot.0, snapshot.1, snapshot.2)
    }

    private func freeCaptureFile() -> URL {
        var stamp = Int(wallClock().timeIntervalSince1970 * 1000)
        var file = captureDir.appendingPathComponent("capture_\(stamp).wav")
        while FileManager.default.fileExists(atPath: file.path) || busy.contains(file) {
            stamp += 1
            file = captureDir.appendingPathComponent("capture_\(stamp).wav")
        }
        return file
    }

    private func locked<T>(_ body: () -> T) -> T {
        lock.lock()
        defer { lock.unlock() }
        return body()
    }

    private static func phaseAfter(_ outcome: SaveOutcome) -> RecorderPhase {
        if case .saved = outcome { return .IDLE }
        return .ERROR
    }

    private static func event(of outcome: SaveOutcome) -> RecordingEvent {
        switch outcome {
        case let .saved(file, _, _, fellBackFrom):
            return .saved(fileName: file.lastPathComponent, fellBackFrom: fellBackFrom)
        case let .keptPending(recording, _):
            return .keptInApp(name: recording.baseName)
        case .failed:
            return .saveFailed
        }
    }
}

// MARK: - The microphone file

/// Appends PCM to a capture WAV whose empty header the session wrote; the sizes are filled in at save.
final class CaptureWriter {
    private let handle: FileHandle
    private let lock = NSLock()
    private var closed = false

    init(wav: URL) throws {
        handle = try FileHandle(forWritingTo: wav)
        try handle.seekToEnd()
    }

    /// False when the storage refused the bytes (full, gone): the capture then stops and saves.
    func append(_ data: Data) -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard !closed else { return true }
        return (try? handle.write(contentsOf: data)) != nil
    }

    func close() {
        lock.lock()
        defer { lock.unlock() }
        guard !closed else { return }
        closed = true
        try? handle.synchronize()
        try? handle.close()
    }
}
