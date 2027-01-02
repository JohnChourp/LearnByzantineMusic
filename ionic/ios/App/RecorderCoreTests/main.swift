import FileProvider
import Foundation
import PDFKit

// The iPhone recorder's core (`App/RecorderCore.swift`), run on the Mac (ClickUp 1amndjntq9a, PR 2b):
//   swiftc -o <out> ios/App/App/RecorderCore.swift ios/App/RecorderCoreTests/main.swift && <out>
// `scripts/verify-local.mjs` runs it, with the other code that needs no iPhone; Android's JVM tests cover the same rules.

var failures = 0
var passed = 0

func check(_ condition: @autoclosure () -> Bool, _ message: String, line: Int = #line) {
    if condition() {
        passed += 1
    } else {
        failures += 1
        print("FAIL line \(line): \(message)")
    }
}

func scratch() -> URL {
    let dir = FileManager.default.temporaryDirectory.appendingPathComponent("recorder-core-\(UUID().uuidString)")
    try! FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
    return dir
}

func pcm(ms: Int) -> Data {
    let samples = WavFormat.sampleRate * ms / 1000
    var data = Data(capacity: samples * 2)
    for index in 0..<samples {
        let value = Int16(sin(Double(index) * 2 * .pi * 440 / Double(WavFormat.sampleRate)) * 8000)
        withUnsafeBytes(of: value.littleEndian) { data.append(contentsOf: $0) }
    }
    return data
}

/// A microphone that writes what the test feeds it.
final class FakeCapture: CaptureHandle {
    let writer: CaptureWriter
    var paused = false
    var halted = false
    var failPause = false
    let onFailure: () -> Void

    init(wav: URL, onFailure: @escaping () -> Void) throws {
        writer = try CaptureWriter(wav: wav)
        self.onFailure = onFailure
    }

    func feed(_ data: Data) {
        if !paused, !halted { _ = writer.append(data) }
    }

    func setPaused(_ paused: Bool) throws {
        if failPause, !paused { throw CocoaError(.featureUnsupported) }
        self.paused = paused
    }

    func halt() {
        halted = true
        writer.close()
    }
}

final class Rig {
    let root = scratch()
    lazy var folder = root.appendingPathComponent("Picked", isDirectory: true)
    lazy var pending = PendingStore(dir: root.appendingPathComponent("recordings_pending"))
    lazy var captureDir = root.appendingPathComponent("recordings_capture")
    let defaults: UserDefaults
    var format: RecordingFormat = .WAV
    var folderUsable = true
    var transcodeWorks = true
    /// Runs when the conversion ends, before the file is copied into the folder.
    var afterTranscode: (() -> Void)?
    var now = 0
    var captures: [FakeCapture] = []
    /// The folder's grant: open from `openSink` until the session closes the sink.
    var accessOpen = false
    var filesWhenClosed: [Int] = []
    var states: [(SessionState, [PendingRecording], Set<String>)] = []
    var finished: [[String: Any]] = []
    lazy var session: RecorderSession = {
        let saver = RecordingSaver(
            transcode: { [unowned self] source, output, format in
                defer { afterTranscode?() }
                return transcodeWorks && AudioTranscoder.transcode(source, output, format)
            },
            pending: pending, workDir: root.appendingPathComponent("work"))
        let session = RecorderSession(
            captureDir: captureDir, pending: pending, saver: saver, finishedSaves: FinishedSaves(defaults: defaults),
            openCapture: { [unowned self] wav, onFailure in
                let capture = try FakeCapture(wav: wav, onFailure: onFailure)
                captures.append(capture)
                return capture
            },
            openSink: { [unowned self] meta in
                guard folderUsable,
                      let sink = FolderSink.open(rootUri: "file:///picked", root: folder, target: meta.target)
                else { return nil }
                accessOpen = true
                sink.onClose = { [unowned self] in
                    check(accessOpen, "the grant is let go of once")
                    accessOpen = false
                    filesWhenClosed.append(files(in: folder).count)
                }
                return sink
            },
            selectedFormat: { [unowned self] in format },
            clock: { [unowned self] in now },
            wallClock: { Date(timeIntervalSince1970: 1_796_400_000) })
        session.onFinishedSave = { [unowned self] entry in finished.append(entry) }
        session.onChange = { [unowned self] state, pending, busy in states.append((state, pending, busy)) }
        return session
    }()

    init() {
        defaults = UserDefaults(suiteName: "recorder-core-\(UUID().uuidString)")!
        try! FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    }

    func files(in dir: URL) -> [String] {
        ((try? FileManager.default.contentsOfDirectory(atPath: dir.path)) ?? []).sorted()
    }

    func record(ms: Int, target: RecordingTarget = RecordingTarget()) {
        check(session.start(target), "starts")
        captures.last!.feed(pcm(ms: ms))
        check(session.stop(), "stops")
        session.drain()
    }
}

// MARK: Formats and names

check(RecordingFormat.forRecording(nil) == .FLAC, "nothing stored records FLAC")
check(RecordingFormat.forRecording("wav") == .WAV, "stored names are case-insensitive")
check(RecordingFormat.forRecording("MP3") == .M4A && RecordingFormat.forRecording("OPUS") == .M4A,
      "MP3 and opus record as M4A")
check(RecordingFormat.forRecording("ogg") == .FLAC, "unknown records FLAC")
check(RecordingTarget.matchesPrefix("01 Άγιος", "01 ") && RecordingTarget.matchesPrefix("01", "01 "),
      "a prefix matches a renamed folder and the bare code")
check(!RecordingTarget.matchesPrefix("011", "01 ") && !RecordingTarget.matchesPrefix("x", "  "), "but not others")
check(RecordingTarget.pickFolder(["01 old", "01 new"], segment: "01 new", prefix: "01 ", name: { $0 }) == "01 new",
      "an exact name wins over a prefix")
check(FinishedSaves.creationLikeTimestamp("recording_20261204_163652.wav") != nil, "a recording name has a time")
check(FinishedSaves.creationLikeTimestamp("take.wav") == nil, "another name has none")
check(WavFormat.durationMs(pcmBytes: WavFormat.bytesPerSecond * 3) == 3000, "3 s of PCM is 3000 ms")

// MARK: A recording into the folder

do {
    let rig = Rig()
    rig.record(ms: 1000)
    check(rig.session.state.phase == .IDLE, "saved ends in IDLE")
    check(!rig.accessOpen && rig.filesWhenClosed == [1], "the folder's grant lasts until the file is written")
    let names = rig.files(in: rig.folder)
    check(names == ["recording_20261204_100000.wav"] || names.count == 1, "one WAV in the folder: \(names)")
    check(rig.files(in: rig.captureDir).isEmpty, "the capture is gone once verified")
    check(rig.finished.count == 1, "one finished save queued")
    let entry = rig.finished.first ?? [:]
    check(entry["rootUri"] as? String == "file:///picked" && entry["parentRelativePath"] as? String == "/",
          "the entry names the root")
    check(FinishedSaves(defaults: rig.defaults).list().count == 1, "and stays queued until acknowledged")
    FinishedSaves(defaults: rig.defaults).ack([entry["id"] as? String ?? ""])
    check(FinishedSaves(defaults: rig.defaults).list().isEmpty, "acknowledged, it leaves the queue")
    let wav = rig.folder.appendingPathComponent(names.first ?? "")
    check(WavFormat.fileLength(wav) == WavFormat.headerSize + WavFormat.bytesPerSecond, "the whole second is there")
    rig.record(ms: 200)
    check(rig.files(in: rig.folder).count == 2, "a second save the same second gets its own name")
}

// MARK: Formats encode, or fall back to WAV

for format in [RecordingFormat.FLAC, .AAC, .M4A] {
    let rig = Rig()
    rig.format = format
    rig.record(ms: 1500)
    let names = rig.files(in: rig.folder)
    check(names.count == 1 && names[0].hasSuffix(".\(format.fileExtension)"), "\(format) saved: \(names)")
    if case let .saved(_, fellBackFrom)? = rig.session.state.lastEvent {
        check(fellBackFrom == nil, "\(format) did not fall back")
    } else {
        check(false, "\(format) ended saved")
    }
}

do {
    let rig = Rig()
    rig.format = .FLAC
    rig.transcodeWorks = false
    rig.record(ms: 500)
    check(rig.files(in: rig.folder).first?.hasSuffix(".wav") == true, "a failed transcode saves the WAV")
    check(rig.session.state.lastEvent == .saved(fileName: rig.files(in: rig.folder).first ?? "", fellBackFrom: .FLAC),
          "and says it fell back from FLAC")
}

// MARK: The folder cannot take it: kept in the app, saved later

do {
    let rig = Rig()
    rig.folderUsable = false
    rig.record(ms: 800, target: RecordingTarget(folderSegments: ["Ύμνοι", "01 Νέος"], matchPrefix: "01 ", label: "Ύμνος"))
    check(rig.session.state.phase == .ERROR, "kept in the app ends in ERROR")
    let kept = rig.session.pendingRecordings
    check(kept.count == 1 && kept.first?.meta.target.label == "Ύμνος", "one pending, with its hymn")
    check(kept.first?.durationMs == 800, "its duration: \(kept.first?.durationMs ?? -1)")
    check(rig.files(in: rig.folder).isEmpty, "nothing half-written in the folder")
    try! FileManager.default.createDirectory(
        at: rig.folder.appendingPathComponent("Ύμνοι/01 Παλιός", isDirectory: true), withIntermediateDirectories: true)
    rig.folderUsable = true
    check(rig.session.savePending(kept[0].id), "save accepted")
    check(!rig.session.savePending(kept[0].id), "a second tap while it runs is refused")
    rig.session.drain()
    check(rig.session.pendingRecordings.isEmpty, "saved, it leaves the pending list")
    check(rig.states.last.map { $0.1.isEmpty && $0.2.isEmpty } == true,
          "the last news is the save's, not the earlier «busy»")
    check(rig.files(in: rig.folder.appendingPathComponent("Ύμνοι/01 Παλιός")).count == 1,
          "into the renamed hymn folder, found by its prefix")
    check(rig.session.state.phase == .IDLE, "and the error clears")
}

do {
    let rig = Rig()
    rig.folderUsable = false
    rig.record(ms: 300)
    let id = rig.session.pendingRecordings.first?.id ?? ""
    check(rig.session.deletePending(id), "delete accepted")
    rig.session.drain()
    check(rig.session.pendingRecordings.isEmpty && rig.files(in: rig.pending.dir).isEmpty, "deleted, audio and sidecar")
}

// The folder is deleted in Files while a recording is being saved (ClickUp 1amndjnwkda): Files moves it to `.Trash`.
for segments in [[], ["Ύμνοι", "01 Νέος"]] {
    let rig = Rig()
    rig.format = .FLAC
    let folder = rig.folder
    let trash = rig.root.appendingPathComponent(".Trash", isDirectory: true)
    try! FileManager.default.createDirectory(at: trash, withIntermediateDirectories: true)
    let deleted = trash.appendingPathComponent("Picked", isDirectory: true)
    rig.afterTranscode = { try! FileManager.default.moveItem(at: folder, to: deleted) }
    rig.record(ms: 500, target: RecordingTarget(folderSegments: segments))
    check(!rig.accessOpen && rig.filesWhenClosed == [0], "the save had the folder open: \(segments)")
    check(rig.session.pendingRecordings.count == 1 && rig.finished.isEmpty, "the recording is kept in the app: \(segments)")
    let inTrash = (try? FileManager.default.subpathsOfDirectory(atPath: deleted.path)) ?? []
    check(!inTrash.contains { $0.hasSuffix(".flac") || $0.hasSuffix(".wav") }, "and none goes to the trash: \(inTrash)")
}

// MARK: Pause, resume, discard, failures

do {
    let rig = Rig()
    check(rig.session.start(RecordingTarget()), "starts")
    check(!rig.session.start(RecordingTarget()), "a second start is refused")
    rig.now = 1000
    rig.session.pause()
    check(rig.session.state.phase == .PAUSED && rig.session.state.elapsedBeforeMs == 1000, "paused at 1 s")
    rig.captures[0].feed(pcm(ms: 500))
    rig.now = 5000
    check(rig.session.state.elapsedMs(at: rig.now) == 1000, "the timer stands while paused")
    rig.captures[0].failPause = true
    check(!rig.session.resume() && rig.session.state.phase == .PAUSED, "no microphone: it stays paused")
    rig.captures[0].failPause = false
    check(rig.session.resume() && rig.session.state.phase == .RECORDING, "resumed")
    check(rig.session.discard(), "discarded")
    rig.session.drain()
    check(rig.session.state == SessionState() && rig.files(in: rig.captureDir).isEmpty, "nothing left of it")
    check(rig.files(in: rig.folder).isEmpty, "and nothing saved")
}

do {
    let rig = Rig()
    check(rig.session.start(RecordingTarget()), "starts")
    rig.captures[0].feed(pcm(ms: 400))
    rig.captures[0].onFailure()
    rig.session.drain()
    check(rig.session.state.phase == .IDLE && rig.files(in: rig.folder).count == 1,
          "a microphone failure stops and saves what was captured")
}

// MARK: A process that died mid-recording

do {
    let rig = Rig()
    try! FileManager.default.createDirectory(at: rig.captureDir, withIntermediateDirectories: true)
    let orphan = rig.captureDir.appendingPathComponent("capture_1.wav")
    FileManager.default.createFile(atPath: orphan.path, contents: WavFormat.header(pcmBytes: 0) + pcm(ms: 600))
    RecordingFiles.writeMeta(orphan, RecordingMeta(target: RecordingTarget(label: "Ύμνος")))
    let empty = rig.captureDir.appendingPathComponent("capture_2.wav")
    FileManager.default.createFile(atPath: empty.path, contents: WavFormat.header(pcmBytes: 0))
    rig.session.recoverOrphans()
    rig.session.drain()
    let kept = rig.session.pendingRecordings
    check(kept.count == 1 && kept[0].meta.target.label == "Ύμνος" && kept[0].durationMs == 600,
          "the orphan joins the pending list with its hymn")
    check(kept.first?.meta.baseName?.hasPrefix("recording_") == true, "named by when it was written")
    check(rig.files(in: rig.captureDir).isEmpty, "the empty capture is dropped, the other moved")
    let header = (try? Data(contentsOf: kept[0].wav))?.prefix(44) ?? Data()
    check(header == WavFormat.header(pcmBytes: WavFormat.bytesPerSecond * 600 / 1000), "its header was rewritten")
}


// MARK: - The manager's file operations (PR 3): the five Android SAF rename scenarios, then the rest

struct Refused: Error {}

func folderWith(_ files: [String: String]) -> URL {
    let root = scratch()
    for (path, text) in files {
        let url = root.appendingPathComponent(path)
        try! FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try! Data(text.utf8).write(to: url)
    }
    return root
}

func listing(_ folder: URL) -> [String] {
    ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).sorted()
}

func text(_ url: URL) -> String? { (try? Data(contentsOf: url)).map { String(decoding: $0, as: UTF8.self) } }

do { // Still there: on the phone, or only in iCloud Drive (its placeholder); gone otherwise.
    let root = folderWith(["here.flac": "x", ".evicted.flac.icloud": "placeholder"])
    let ops = RecordingFileOps()
    check(ops.exists(root.appendingPathComponent("here.flac")), "a recording on the phone is there")
    check(ops.exists(root.appendingPathComponent("evicted.flac")), "one kept only in iCloud Drive is there too")
    check(!ops.exists(root.appendingPathComponent("deleted.flac")), "a deleted one is not")
}

do { // Source gone: REMOVED, and no empty ghost under the new name.
    let root = folderWith([:])
    let (outcome, _) = RecordingFileOps().rename(
        source: root.appendingPathComponent("vanished.m4a"), parent: root, name: "renamed.m4a", isFolder: false)
    check(outcome == .REMOVED, "a vanished recording is REMOVED, not FAILED")
    check(listing(root).isEmpty, "and nothing is left behind")
}

do { // Target name taken: NAME_EXISTS before anything is touched.
    let root = folderWith(["source.m4a": "mine", "taken.m4a": "the other recording"])
    let (outcome, _) = RecordingFileOps().rename(
        source: root.appendingPathComponent("source.m4a"), parent: root, name: "taken.m4a", isFolder: false)
    check(outcome == .NAME_EXISTS, "a taken name is refused")
    check(text(root.appendingPathComponent("taken.m4a")) == "the other recording", "the other file is untouched")
    check(text(root.appendingPathComponent("source.m4a")) == "mine", "and the source too")
    let (caseOnly, _) = RecordingFileOps().rename(
        source: root.appendingPathComponent("source.m4a"), parent: root, name: "Source.m4a", isFolder: false)
    check(caseOnly == .SUCCESS && listing(root).contains("Source.m4a"), "a change of case only is a rename")
}

do { // Parent not a folder, or gone: FAILED, nothing created.
    let root = folderWith(["source.m4a": "left alone", "not_a_folder.m4a": "x"])
    let source = root.appendingPathComponent("source.m4a")
    let (asFile, _) = RecordingFileOps().rename(
        source: source, parent: root.appendingPathComponent("not_a_folder.m4a"), name: "renamed.m4a", isFolder: false)
    check(asFile == .FAILED && listing(root).count == 2, "a file as the parent is refused")
    let (missing, _) = RecordingFileOps().rename(
        source: source, parent: root.appendingPathComponent("gone"), name: "renamed.m4a", isFolder: false)
    check(missing == .FAILED && text(source) == "left alone", "a missing parent is refused")
}

do { // The system will not move it: copy under the new name, then delete the source.
    let root = folderWith(["source.m4a": "the original recording bytes"])
    var ops = RecordingFileOps()
    ops.moveItem = { _, _ in throw Refused() }
    let (outcome, target) = ops.rename(
        source: root.appendingPathComponent("source.m4a"), parent: root, name: "renamed.m4a", isFolder: false)
    check(outcome == .SUCCESS && target?.lastPathComponent == "renamed.m4a", "the fallback renames")
    check(listing(root) == ["renamed.m4a"], "exactly one file remains, under the new name")
    check(text(root.appendingPathComponent("renamed.m4a")) == "the original recording bytes", "with its bytes")
}

do { // The copy worked but the source will not go: the copy is taken back, FAILED.
    let root = folderWith(["source.m4a": "must not end up twice"])
    var ops = RecordingFileOps()
    ops.moveItem = { _, _ in throw Refused() }
    ops.removeItem = { url in
        if url.lastPathComponent == "source.m4a" { throw Refused() }
        try FileManager.default.removeItem(at: url)
    }
    let (outcome, _) = ops.rename(
        source: root.appendingPathComponent("source.m4a"), parent: root, name: "renamed.m4a", isFolder: false)
    check(outcome == .FAILED, "a source that stays is FAILED")
    check(listing(root) == ["source.m4a"], "and no duplicate is left")
}

do { // Scan, new folder, folder rename, move, delete, and the folder boundary.
    let root = folderWith(["Hymn/recording_20250101_101010.flac": "a", "top.m4a": "b", ".hidden": "c"])
    let scan = RecordingFileOps().scan(root: root)
    let byPath = Dictionary(uniqueKeysWithValues: scan.entries.map { ($0.relativePath, $0) })
    check(scan.readable && Set(byPath.keys) == ["Hymn", "Hymn/recording_20250101_101010.flac", "top.m4a"],
          "the scan lists folders and files, not hidden ones")
    check(byPath["Hymn"]?.parent == root && byPath["Hymn"]?.isDirectory == true, "the root's children have it as parent")
    check(byPath["Hymn/recording_20250101_101010.flac"]?.parent.absoluteString == byPath["Hymn"]?.url.absoluteString,
          "a child's parent is its folder's uri")
    check(byPath["top.m4a"]?.mimeType == "audio/mp4" && byPath["Hymn"]?.mimeType == nil, "files have a type")
    check(!RecordingFileOps().scan(root: root.appendingPathComponent("gone")).readable, "a gone folder is unreadable")

    let ops = RecordingFileOps()
    check(ops.createFolder(parent: root, rawName: " New/Folder "), "a folder is created, sanitized")
    check(!ops.createFolder(parent: root, rawName: "New_Folder") && !ops.createFolder(parent: root, rawName: "  "),
          "a taken or blank name is refused")
    let moved = ops.move(root.appendingPathComponent("top.m4a"), into: root.appendingPathComponent("New_Folder"))
    check(moved?.lastPathComponent == "top.m4a" && listing(root.appendingPathComponent("New_Folder")) == ["top.m4a"],
          "a file moves into a folder")
    check(ops.move(root.appendingPathComponent("New_Folder/top.m4a"), into: root.appendingPathComponent("New_Folder")) == nil,
          "a move onto its own name is refused")
    let (folderRename, _) = ops.rename(source: root.appendingPathComponent("New_Folder", isDirectory: true),
                                       parent: root, name: "Renamed", isFolder: true)
    check(folderRename == .SUCCESS && listing(root.appendingPathComponent("Renamed")) == ["top.m4a"], "a folder renames")
    let take = root.appendingPathComponent("Renamed/top.m4a")
    check(ops.delete(take) == .SUCCESS && ops.delete(take) == .REMOVED, "delete, then REMOVED")
    check(RecordingFileOps.contains(root: root, root.appendingPathComponent("Hymn/x.flac"))
          && !RecordingFileOps.contains(root: root.appendingPathComponent("Hymn"), root.appendingPathComponent("Hymnal"))
          && !RecordingFileOps.contains(root: root, root.appendingPathComponent("../elsewhere")),
          "only the picked folder is in reach")
}

do { // The cached copy for the player, opening and sharing (PR 4a).
    let root = scratch()
    let caches = scratch()
    let source = root.appendingPathComponent("Ήχος α' hymn.flac")
    try! Data("abc".utf8).write(to: source)
    let at = Date(timeIntervalSince1970: 1_700_000_000)
    check(RecordingFileOps.cacheFileName("Ήχος α' hymn.flac", now: at) == "________hymn_1700000000000.flac",
          "the copy's name keeps only safe letters, then the time and the extension")
    check(RecordingFileOps.cacheFileName(String(repeating: "a", count: 60), now: at) == String(repeating: "a", count: 48) + "_1700000000000",
          "a long name is cut to 48, and a name without extension gets none")
    let ops = RecordingFileOps()
    let copy = ops.cachedCopy(of: source, in: caches, folder: "open", now: at)
    check(copy.flatMap(text) == "abc" && copy?.deletingLastPathComponent().lastPathComponent == "open", "the copy is in the folder")
    for index in 1...4 { _ = ops.cachedCopy(of: source, in: caches, folder: "open", keep: 3, now: at.addingTimeInterval(Double(index))) }
    check(listing(caches.appendingPathComponent("open")).count == 3, "only the newest copies stay")
    check(ops.cachedCopy(of: root.appendingPathComponent("gone.flac"), in: caches, folder: "open") == nil, "a gone file has no copy")
}

do { // «Άνοιγμα φακέλου»: the Files app at the picked folder.
    let folder = URL(fileURLWithPath: "/private/var/mobile/Ηχογραφήσεις μου", isDirectory: true)
    check(RecordingFileOps.filesAppURL(for: folder)?.absoluteString
          == "shareddocuments://" + folder.absoluteString.dropFirst("file://".count),
          "the Files address is the folder's own path, encoded as in its file URL")
    check(RecordingFileOps.filesAppURL(for: URL(string: "https://example.com/folder")!) == nil, "only a file URL has one")
}

do { // The analysis's decoded WAV and its cache (PR 4b).
    let header = RecordingFileOps.monoWavHeader(sampleRate: 22_050, samples: 1_000)
    func u32(_ at: Int) -> UInt32 { header[at..<at + 4].enumerated().reduce(0) { $0 | UInt32($1.element) << (8 * $1.offset) } }
    func u16(_ at: Int) -> UInt16 { UInt16(header[at]) | UInt16(header[at + 1]) << 8 }
    check(header.count == 44 && String(decoding: header[0..<4], as: UTF8.self) == "RIFF"
          && String(decoding: header[8..<16], as: UTF8.self) == "WAVEfmt " && String(decoding: header[36..<40], as: UTF8.self) == "data",
          "the WAV header has its RIFF, fmt and data marks")
    check(u32(4) == 2_036 && u32(16) == 16 && u16(20) == 1 && u16(22) == 1 && u32(24) == 22_050 && u32(28) == 44_100
          && u16(32) == 2 && u16(34) == 16 && u32(40) == 2_000,
          "mono 16-bit PCM at 22050 Hz, with its sizes in little-endian")
    let dir = scratch()
    let now = Date(timeIntervalSince1970: 1_700_000_000)
    let manager = FileManager.default
    for (name, age) in [("old.wav", 3_700.0), ("new.wav", 60.0)] {
        let file = dir.appendingPathComponent(name)
        try! Data("x".utf8).write(to: file)
        try! manager.setAttributes([.modificationDate: now.addingTimeInterval(-age)], ofItemAtPath: file.path)
    }
    check(RecordingFileOps().pruneStale(in: dir, olderThan: 3_600, now: now) == 1 && listing(dir) == ["new.wav"],
          "only decoded files older than an hour are removed")
}

do { // The notes' backup files (1amndjntq9e), as `NotesSnapshotsTest.kt` has them on Android.
    let folder = scratch()
    let pending = scratch().appendingPathComponent("notes_pending_snapshots", isDirectory: true)
    let snapshots = NotesSnapshots(pendingDir: pending)
    let gone = folder.appendingPathComponent("gone", isDirectory: true)
    func backUp(_ folder: URL?, _ name: String) -> BackupOutcome {
        snapshots.backUp(folder: folder, whyNoFolder: "backup_folder_not_accessible", name: name, text: "text of \(name)")
    }
    check(backUp(folder, "1.json") == BackupOutcome(written: true, queued: false, synced: 0, error: nil, pending: 0)
          && text(folder.appendingPathComponent("1.json")) == "text of 1.json", "a snapshot goes to the folder")
    check(backUp(nil, "2.json") == BackupOutcome(written: false, queued: true, synced: 0, error: "backup_folder_not_accessible", pending: 1),
          "without a folder it waits")
    check(backUp(gone, "0.json") == BackupOutcome(written: false, queued: true, synced: 0, error: "backup_file_write_failed", pending: 2),
          "a folder that refuses it leaves it waiting")
    for (name, at) in [("2.json", 1_000.0), ("0.json", 2_000.0)] {
        try! FileManager.default.setAttributes(
            [.modificationDate: Date(timeIntervalSince1970: at)], ofItemAtPath: pending.appendingPathComponent(name).path)
    }
    check(snapshots.syncPending(folder: gone, whyNoFolder: "").pending == 2, "a failed sync loses nothing")
    check(backUp(folder, "3.json") == BackupOutcome(written: true, queued: false, synced: 2, error: nil, pending: 0)
          && listing(folder).sorted() == ["0.json", "1.json", "2.json", "3.json"], "the next run sends what waited")
    check(backUp(folder, "1.json").written && text(folder.appendingPathComponent("1.json")) == "text of 1.json"
          && listing(folder).contains("1_1.json"), "a file of the same name is never written over")
    check(snapshots.syncPending(folder: folder, whyNoFolder: "")
          == BackupOutcome(written: false, queued: false, synced: 0, error: nil, pending: 0), "nothing waiting is no error")
    check(NotesSnapshots.isInTrash(folder.appendingPathComponent(".Trash/Notes", isDirectory: true))
          && !NotesSnapshots.isInTrash(folder.appendingPathComponent("Trash", isDirectory: true)), "a deleted folder is known")
    check(NotesSnapshots.placeOfTrash(folder.appendingPathComponent(".Trash/Notes"))?.path == folder.path, "and where its trash is")
    let blocked = scratch().appendingPathComponent("file")
    try! Data("x".utf8).write(to: blocked)
    check(NotesSnapshots(pendingDir: blocked).backUp(folder: nil, whyNoFolder: "", name: "1.json", text: "t").error
          == "pending_snapshot_write_failed", "a snapshot that cannot even wait says so")
}

// The lectern's PDFs (`App/LecternPdf.swift`, ClickUp 1amndjntq9e): the rules of Android's `LecternPdfRulesTest` and
// `LecternFileKeyTest`, and real PDFs made here.
do {
    let size = LecternRenderSize.forPage
    check(size(595, 842, 1080) == (1080, 1528) && size(842, 595, 1080) == (1080, 763), "a page as wide as it is shown")
    for (width, height, shown) in [(595.0, 842.0, 2960), (2480, 3508, 2560), (100, 20_000, 1080)] {
        let (w, h) = size(width, height, shown)
        check(w * h <= 4_000_000 && abs(Double(h) / Double(w) - height / width) <= height / width * 0.01, "the cap keeps the shape")
    }
    check(size(0, 0, 1080) == (1080, 1080) && size(595, 842, 0).width == 1, "a size whatever the page says")

    let dir = scratch()
    /// A PDF whose pages are white with a black square in their bottom left corner, of 100 by 200 points.
    func pdf(_ name: String, pages: Int = 1, options: [CFString: Any] = [:]) -> URL {
        let url = dir.appendingPathComponent(name)
        var box = CGRect(x: 0, y: 0, width: 100, height: 200)
        let context = CGContext(url as CFURL, mediaBox: &box, options as CFDictionary)!
        for _ in 0..<pages {
            context.beginPDFPage(nil)
            context.fill(CGRect(x: 0, y: 0, width: 50, height: 50))
            context.endPDFPage()
        }
        context.closePDF()
        return url
    }
    func opened(_ url: URL) -> (pdf: LecternPdf?, failure: LecternOpenFailure?, directory: URL) {
        let directory = dir.appendingPathComponent(UUID().uuidString)
        do { return (try LecternPdf.open(url, directory: directory), nil, directory) } catch {
            return (nil, error as? LecternOpenFailure, directory)
        }
    }
    /// Which corners of an image are black: top left, top right, bottom left, bottom right; and its size.
    func corners(_ url: URL?) -> String {
        guard let url, let source = CGImageSourceCreateWithURL(url as CFURL, nil),
              let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { return "none" }
        let bitmap = NSBitmapImageRep(cgImage: image)
        let (w, h) = (image.width, image.height)
        let dark = [(5, 5), (w - 5, 5), (5, h - 5), (w - 5, h - 5)].map { x, y in
            bitmap.colorAt(x: x, y: y)!.brightnessComponent < 0.5 ? "1" : "0"
        }
        return "\(w)x\(h) " + dark.joined()
    }

    let book = pdf("book.pdf", pages: 9)
    let (document, _, directory) = opened(book)
    check(document?.pageCount == 9 && document?.sha256Hex == LecternPdf.sha256(of: book), "a PDF opens, named by its bytes")
    check(corners(document?.render(0, targetWidth: 400)) == "400x800 0010", "a page is drawn upright, on white")
    let first = document?.render(0, targetWidth: 400)
    for page in 1...5 { _ = document?.render(page, targetWidth: 400) }
    _ = document?.render(0, targetWidth: 400)
    _ = document?.render(6, targetWidth: 400)
    check(listing(directory).filter { $0.hasSuffix(".jpg") }.count == 6 && FileManager.default.fileExists(atPath: first!.path)
          && !listing(directory).contains("page-1-400.jpg"), "the last pages asked for stay")
    check(document?.render(9, targetWidth: 400) == nil && document?.render(-1, targetWidth: 400) == nil, "no page past the ends")
    try! FileManager.default.removeItem(at: book)
    check(document?.render(8, targetWidth: 400) != nil, "a file deleted while it is open is still read")
    try! FileManager.default.removeItem(at: directory)
    check(corners(document?.render(8, targetWidth: 400)) == "400x800 0010", "a cache cleared while it is open costs no page")
    document?.close()
    check(!FileManager.default.fileExists(atPath: directory.path), "closing leaves nothing behind")

    // Turned on its side, and cut to a box that does not start at zero.
    let turned = PDFDocument(url: pdf("turned.pdf"))!
    turned.page(at: 0)!.rotation = 90
    turned.write(to: dir.appendingPathComponent("turned.pdf"))
    check(corners(opened(dir.appendingPathComponent("turned.pdf")).pdf?.render(0, targetWidth: 400)) == "400x200 1000", "a turned page")
    let cut = PDFDocument(url: pdf("cut.pdf"))!
    cut.page(at: 0)!.setBounds(CGRect(x: 30, y: 0, width: 60, height: 60), for: .cropBox)
    cut.write(to: dir.appendingPathComponent("cut.pdf"))
    check(corners(opened(dir.appendingPathComponent("cut.pdf")).pdf?.render(0, targetWidth: 300)) == "300x300 0010", "a cut page")

    let locked = pdf("locked.pdf", options: [kCGPDFContextUserPassword: "a", kCGPDFContextOwnerPassword: "b"])
    check(opened(locked).failure == .passwordProtected, "a password is said")
    let noPassword = pdf("owner.pdf", options: [kCGPDFContextOwnerPassword: "b"])
    check(opened(noPassword).pdf != nil, "a PDF that only restricts printing opens")
    let notPdf = dir.appendingPathComponent("not.pdf")
    try! Data("a hymn".utf8).write(to: notPdf)
    check(opened(notPdf).failure == .damaged, "not a PDF")
    check(LecternPdf.sha256(of: notPdf)?.count == 64, "64 hex digits")
    try! Data("abc".utf8).write(to: notPdf)
    check(LecternPdf.sha256(of: notPdf) == "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", "it is SHA-256")
    let missing = opened(dir.appendingPathComponent("missing.pdf"))
    check(LecternOpenFailure.whileReading(NSError(domain: NSFileProviderErrorDomain, code: -1005)) == .notFound, "a file deleted for good is gone")
    check(LecternOpenFailure.whileReading(NSError(domain: NSFileProviderErrorDomain, code: -1004)) == .unreadable, "a provider that does not answer is not a missing file")
    check(missing.failure == .notFound && !FileManager.default.fileExists(atPath: missing.directory.path), "a file that is gone")
}

// The keys of the lectern's reader (`App/LecternKeys.swift`): the key rules of Android's `LecternKeysTest`.
do {
    let turn = { (usage: Int) in LecternKeys.turn(usage: usage, shift: false) }
    check([0x4E, 0x4F, 0x51, 0x2C].map(turn) == [1, 1, 1, 1], "Page Down, the right and the down arrow, and space go on")
    check([0x4B, 0x50, 0x52].map(turn) == [-1, -1, -1], "Page Up, the left and the up arrow go back")
    check(LecternKeys.turn(usage: 0x2C, shift: true) == -1, "Shift+space goes back")
    check([0x04, 0x28, 0x29, 0x2B, 0x4A, 0x4D, 0x80, 0x81].map(turn).allSatisfy { $0 == nil }, "every other key is the system's")
}

// The απήχημα over the background ison (`App/IsonTone.swift`, ClickUp 1amndjnxxwj): the rules of Android's `IsonWithTonesTest`.
do {
    let rate = 48_000.0, pa = 220 * pow(2, 12.0 / 72), vou = 220 * pow(2, 22.0 / 72)
    let sound = { (timbre: String) in
        IsonWithTones(ison: IsonTone(frequencyHz: pa, timbre: timbre, sampleRate: rate), timbre: timbre, sampleRate: rate)
    }
    func play(_ sound: IsonWithTones, _ count: Int) -> [Float] {
        var out = [Float](repeating: 0, count: count)
        out.withUnsafeMutableBufferPointer { sound.render(into: $0.baseAddress!, count: count) }
        return out
    }
    let rms = { (samples: [Float]) in sqrt(samples.reduce(0) { $0 + Double($1) * Double($1) } / Double(samples.count)) }
    let largestStep = { (samples: [Float]) in zip(samples, samples.dropFirst()).map { abs($1 - $0) }.max()! }

    for timbre in ["CLEAN", "SOFT", "CRYSTAL"] {
        // Every start a little further along the ison's wave, of 194 samples: 20 of them go all around it.
        let doubled = (0..<20).allSatisfy { after in
            let alone = sound(timbre), both = sound(timbre)
            _ = play(alone, 4_096 + after * 10)
            _ = play(both, 4_096 + after * 10)
            both.start(frequencyHz: pa)
            _ = play(alone, 1_024)
            _ = play(both, 1_024)
            return abs(rms(play(both, 8_192)) / rms(play(alone, 8_192)) - 2) < 0.001
        }
        check(doubled, "\(timbre): a syllable on the ison's φθόγγος doubles it, whenever it starts")

        let alone = sound(timbre), faded = sound(timbre)
        _ = play(alone, 20_000)
        _ = play(faded, 4_096)
        faded.start(frequencyHz: vou)
        let steepest = largestStep(play(faded, 20_000 - 4_096))
        faded.release()
        let fade = Int(rate * IsonWithTones.releaseMs / 1000) + 1
        check(largestStep(play(faded, fade)) <= steepest * 1.02, "\(timbre): it fades without a jump")
        _ = play(alone, fade)
        check(play(faded, 4_096) == play(alone, 4_096), "\(timbre): and leaves the ison as it was")

        faded.start(frequencyHz: vou)
        let whole = Int(rate * (IsonWithTones.longestMs + IsonWithTones.releaseMs) / 1000) + 1
        _ = play(alone, whole)
        check(rms(Array(play(faded, whole).prefix(Int(rate * 1.1)).suffix(4_096))) > 1.3 * rms(play(sound(timbre), 4_096)),
              "\(timbre): the longest syllable sounds whole")
        check(play(faded, 4_096) == play(alone, 4_096), "\(timbre): one that nobody ends, ends by itself")

        let turn = Int((rate / pa).rounded())
        for to in ["CLEAN", "SOFT", "CRYSTAL"] where to != timbre {
            // Every change a little further along the ison's wave, as above.
            let smooth = (0..<20).allSatisfy { after in
                let changed = sound(timbre)
                _ = play(changed, 4_096 + after * 10)
                let before = play(changed, 4_096)
                changed.changeTimbre(frequencyHz: pa, timbre: to)
                let change = Array(before.suffix(turn)) + play(changed, 1_024), then = play(changed, 4_096)
                let levels = stride(from: 0, through: change.count - turn, by: turn / 2).map { rms(Array(change[$0..<$0 + turn])) }
                return largestStep(change) <= 1.02 * max(largestStep(before), largestStep(then))
                    && levels.min()! > 0.95 * min(rms(before), rms(then)) && levels.max()! < 1.05 * max(rms(before), rms(then))
            }
            check(smooth, "\(timbre) to \(to): the ison crosses over without a jump or a hole, whenever it changes")
        }
    }
}

print("RecorderCore: \(passed) passed, \(failures) failed")
exit(failures == 0 ? 0 : 1)
