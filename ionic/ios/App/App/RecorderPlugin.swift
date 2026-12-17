import AVFoundation
import Capacitor
import UIKit
import UniformTypeIdentifiers

/// The recorder for the iPhone (ClickUp 1amndjntq9a, PR 2b): the same `Recorder` plugin as on Android
/// (`src/app/audio/native/recorder.ts`), over the session of `RecorderCore.swift`.
///
/// - **Microphone.** `AVAudioEngine`'s input, converted to 16-bit mono 44.1 kHz and appended to the capture
///   WAV. The `audio` background mode keeps it recording with the screen locked; the system's microphone
///   indicator is all iOS shows (decision of 2026-12-04, no Live Activity).
/// - **Interruptions** (a call, Siri) pause the recording, and it stays paused until the user resumes
///   (decision of 2026-12-04): a call never ends up in the take.
/// - **Folder.** The user picks one in Files; a security-scoped bookmark keeps it, under the folder's URL,
///   which is what the page stores as `recordings_folder_tree_uri`, as the tree URI on Android.
@objc(RecorderPlugin)
public class RecorderPlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "RecorderPlugin"
    public let jsName = "Recorder"
    public let pluginMethods: [CAPPluginMethod] = [
        "getState", "start", "pause", "resume", "stop", "discard", "savePending", "deletePending", "pickFolder",
        "folderStatus", "openFolder", "takeFinishedSaves", "ackFinishedSaves",
    ].map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    private var session: RecorderSession { RecorderSessions.shared }
    private var pickCall: CAPPluginCall?

    override public func load() {
        RecorderSessions.plugin = self
        _ = RecorderSessions.shared
    }

    fileprivate func sessionChanged(_ state: SessionState, _ pending: [PendingRecording], _ busy: Set<String>) {
        notifyListeners("state", data: Self.snapshot(state, pending, busy))
    }

    fileprivate func finishedSave(_ entry: [String: Any]) {
        notifyListeners("finishedSave", data: entry)
    }

    @objc func getState(_ call: CAPPluginCall) {
        call.resolve(Self.snapshot(session.state, session.pendingRecordings, session.pendingBusyIds))
    }

    /// The microphone first; refused, rejected with `MIC_DENIED`.
    @objc func start(_ call: CAPPluginCall) {
        let target = RecordingTarget(
            folderSegments: (call.getArray("folderSegments") ?? []).compactMap { $0 as? String }
                .filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty },
            matchPrefix: call.getString("matchPrefix").flatMap { $0.trimmingCharacters(in: .whitespaces).isEmpty ? nil : $0 },
            label: call.getString("label").flatMap { $0.trimmingCharacters(in: .whitespaces).isEmpty ? nil : $0 })
        AVAudioSession.sharedInstance().requestRecordPermission { [weak self] granted in
            DispatchQueue.main.async {
                guard let self else { return }
                guard granted else {
                    call.reject("The microphone permission was not granted", "MIC_DENIED")
                    return
                }
                call.resolve(["started": self.session.start(target), "foregroundService": false])
            }
        }
    }

    @objc func pause(_ call: CAPPluginCall) {
        session.pause()
        call.resolve()
    }

    @objc func resume(_ call: CAPPluginCall) {
        session.resume()
        call.resolve()
    }

    @objc func stop(_ call: CAPPluginCall) {
        call.resolve(["stopping": session.stop()])
    }

    @objc func discard(_ call: CAPPluginCall) {
        call.resolve(["discarded": session.discard()])
    }

    @objc func savePending(_ call: CAPPluginCall) {
        guard let id = pendingId(call) else { return }
        call.resolve(["accepted": session.savePending(id)])
    }

    @objc func deletePending(_ call: CAPPluginCall) {
        guard let id = pendingId(call) else { return }
        call.resolve(["accepted": session.deletePending(id)])
    }

    /// Files' folder picker; the page stores the returned `uri` as `recordings_folder_tree_uri`.
    @objc func pickFolder(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let presenter = self.bridge?.viewController else {
                call.reject("No screen to show the folder picker on")
                return
            }
            // One picker at a time: a second tap while it opens is answered, not left waiting.
            guard self.pickCall == nil else {
                call.resolve(["cancelled": true])
                return
            }
            self.pickCall = call
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.folder])
            picker.delegate = self
            picker.allowsMultipleSelection = false
            presenter.present(picker, animated: true)
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let call = pickCall else { return }
        pickCall = nil
        guard let url = urls.first else {
            call.resolve(["cancelled": true])
            return
        }
        // A folder deleted in Files (still in Recently Deleted) is refused, as the notes' picker does.
        guard !NotesSnapshots.isInTrash(url), FolderBookmarks.remember(url) else {
            call.reject("The folder permission could not be kept", "FOLDER_PERMISSION")
            return
        }
        var info = FolderBookmarks.info(uri: url.absoluteString)
        info["cancelled"] = false
        call.resolve(info)
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        pickCall?.resolve(["cancelled": true])
        pickCall = nil
    }

    /// Whether the stored folder can be written now, as a save would find it.
    @objc func folderStatus(_ call: CAPPluginCall) {
        guard let uri = RecorderSessions.folderUri() else {
            call.resolve(["usable": false])
            return
        }
        call.resolve(FolderBookmarks.info(uri: uri))
    }

    /// «Άνοιγμα φακέλου»: Android opens the folder in another app; the iPhone opens Files at it. Resolves `{ opened }`,
    /// false when no folder is stored, it is no longer usable (as `folderStatus` judges it: the page then asks for a
    /// folder) or Files did not open.
    @objc func openFolder(_ call: CAPPluginCall) {
        guard let uri = RecorderSessions.folderUri(),
              FolderBookmarks.info(uri: uri)["usable"] as? Bool == true,
              let target = FolderBookmarks.withAccess(uri: uri, { $0.flatMap(RecordingFileOps.filesAppURL(for:)) })
        else {
            call.resolve(["opened": false])
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(target, options: [:]) { opened in call.resolve(["opened": opened]) }
        }
    }

    @objc func takeFinishedSaves(_ call: CAPPluginCall) {
        call.resolve(["entries": FinishedSaves().list()])
    }

    @objc func ackFinishedSaves(_ call: CAPPluginCall) {
        FinishedSaves().ack((call.getArray("ids") ?? []).compactMap { $0 as? String })
        call.resolve()
    }

    private func pendingId(_ call: CAPPluginCall) -> String? {
        let id = call.getString("id")
        guard let id, session.pendingRecordings.contains(where: { $0.id == id }) else {
            call.reject("No pending recording \(id ?? "")", "NOT_FOUND")
            return nil
        }
        return id
    }

    /// What the page shows, in the shape of the Android plugin's snapshot.
    static func snapshot(_ state: SessionState, _ pending: [PendingRecording], _ busy: Set<String>) -> [String: Any] {
        let target: Any = state.target.map { target -> [String: Any] in
            ["folderSegments": target.folderSegments, "matchPrefix": target.matchPrefix ?? NSNull(),
             "label": target.label ?? NSNull()]
        } ?? NSNull()
        let lastEvent: Any
        switch state.lastEvent {
        case let .saved(fileName, fellBackFrom)?:
            lastEvent = ["kind": "saved", "fileName": fileName, "fellBackFrom": fellBackFrom.map { $0.rawValue as Any } ?? NSNull()]
        case let .keptInApp(name)?:
            lastEvent = ["kind": "keptInApp", "name": name]
        case .saveFailed?:
            lastEvent = ["kind": "saveFailed"]
        case .startFailed?:
            lastEvent = ["kind": "startFailed"]
        case nil:
            lastEvent = NSNull()
        }
        return [
            "phase": state.phase.rawValue,
            "elapsedMs": state.elapsedMs(at: RecorderSessions.monotonicMs()),
            "running": state.recordingSince != nil,
            "target": target,
            "lastEvent": lastEvent,
            "pending": pending.map { recording -> [String: Any] in
                [
                    "id": recording.id,
                    "baseName": recording.baseName,
                    "durationMs": recording.durationMs,
                    "recordedAt": Int64(recording.recordedAt.timeIntervalSince1970 * 1000),
                    "label": recording.meta.target.label ?? NSNull(),
                    "busy": busy.contains(recording.id),
                ]
            },
        ]
    }
}

/// The process's one session, wired to the microphone, the encoders and the picked folder.
enum RecorderSessions {
    /// The plugin while the WebView lives, told of every change and every finished save.
    static weak var plugin: RecorderPlugin?

    static let shared: RecorderSession = {
        let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        let pending = PendingStore(dir: support.appendingPathComponent("recordings_pending", isDirectory: true))
        let saver = RecordingSaver(
            transcode: AudioTranscoder.transcode, pending: pending,
            workDir: FileManager.default.temporaryDirectory.appendingPathComponent("recordings_work", isDirectory: true))
        let session = RecorderSession(
            captureDir: support.appendingPathComponent("recordings_capture", isDirectory: true),
            pending: pending, saver: saver, finishedSaves: FinishedSaves(),
            openCapture: { wav, onFailure in try MicrophoneCapture(wav: wav, onFailure: onFailure) },
            // The folder's grant lasts until the session closes the sink, after the file is written and checked.
            openSink: { meta in
                // No folder, or one deleted in Files: the recording is kept in the app until a folder is picked.
                guard let uri = folderUri(), let access = FolderBookmarks.openRecordings(uri: uri) else { return nil }
                guard let sink = FolderSink.open(rootUri: uri, root: access.url, target: meta.target) else {
                    access.release()
                    return nil
                }
                sink.onClose = access.release
                return sink
            },
            selectedFormat: {
                RecordingFormat.forRecording(UserDefaults.standard.string(forKey: "lbm_device.recordings_output_format"))
            },
            clock: monotonicMs)
        session.onChange = { state, pending, busy in plugin?.sessionChanged(state, pending, busy) }
        session.onFinishedSave = { entry in plugin?.finishedSave(entry) }
        session.recoverOrphans()
        return session
    }()

    /// `recordings_folder_tree_uri` of `lbm_device`, as Capacitor Preferences keeps it on iOS.
    static func folderUri() -> String? {
        let raw = UserDefaults.standard.string(forKey: "lbm_device.recordings_folder_tree_uri")
        guard let raw, !raw.trimmingCharacters(in: .whitespaces).isEmpty else { return nil }
        return raw
    }

    static func monotonicMs() -> Int { Int(ProcessInfo.processInfo.systemUptime * 1000) }
}

/// Security-scoped bookmarks of the folders the user picked, keyed by the folder's URL.
enum FolderBookmarks {
    private static let key = "recorder_native.folder_bookmarks"
    /// The plugins change the bookmarks from queues of their own: one change at a time, or one is lost.
    private static let lock = NSLock()

    private static func all() -> [String: Data] {
        UserDefaults.standard.dictionary(forKey: key) as? [String: Data] ?? [:]
    }

    private static func change(_ body: (inout [String: Data]) -> Void) {
        lock.lock()
        defer { lock.unlock() }
        var bookmarks = all()
        body(&bookmarks)
        UserDefaults.standard.set(bookmarks, forKey: key)
    }

    /// Called inside the picker's grant: keeps a bookmark for later launches.
    static func remember(_ url: URL) -> Bool {
        let accessing = url.startAccessingSecurityScopedResource()
        defer { if accessing { url.stopAccessingSecurityScopedResource() } }
        guard let data = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) else {
            return false
        }
        change { $0[url.absoluteString] = data }
        return true
    }

    /// Whether [uri] was picked and kept, wherever it is now.
    static func isKept(_ uri: String) -> Bool { all()[uri] != nil }

    static func forget(uri: String) { change { $0[uri] = nil } }

    /// The folder of [uri], open for reading and writing until `release` is called; nil when it cannot be resolved.
    static func open(uri: String) -> (url: URL, release: () -> Void)? { try? resolve(uri: uri) }

    /// As [open], and says why not: a file that is gone, or a provider that does not answer.
    static func resolve(uri: String) throws -> (url: URL, release: () -> Void) {
        guard let data = all()[uri] else { throw CocoaError(.fileNoSuchFile) }
        var stale = false
        let url = try URL(resolvingBookmarkData: data, options: [], relativeTo: nil, bookmarkDataIsStale: &stale)
        let accessing = url.startAccessingSecurityScopedResource()
        if stale, let fresh = try? url.bookmarkData(options: [], includingResourceValuesForKeys: nil, relativeTo: nil) {
            // Not over one forgotten, or picked again, meanwhile.
            change { if $0[uri] == data { $0[uri] = fresh } }
        }
        return (url, { if accessing { url.stopAccessingSecurityScopedResource() } })
    }

    /// As [open], for the recordings' folder: one deleted in Files counts as no folder. Its bookmark follows it to
    /// `.Trash`, where it can still be written, and what is saved there goes when Recently Deleted is emptied.
    static func openRecordings(uri: String) -> (url: URL, release: () -> Void)? {
        guard let access = open(uri: uri) else { return nil }
        guard !NotesSnapshots.isInTrash(access.url) else {
            access.release()
            return nil
        }
        return access
    }

    /// Runs [body] with the folder of [uri] open for reading and writing; nil when it cannot be resolved.
    static func withAccess<T>(uri: String, _ body: (URL?) -> T) -> T {
        guard let access = open(uri: uri) else { return body(nil) }
        defer { access.release() }
        return body(access.url)
    }

    /// Whether the folder of [uri] can be written; one deleted in Files cannot.
    static func info(uri: String) -> [String: Any] {
        withAccess(uri: uri) { url -> [String: Any] in
            guard let url else { return ["uri": uri, "name": NSNull(), "usable": false] }
            var isDirectory: ObjCBool = false
            let usable = !NotesSnapshots.isInTrash(url)
                && FileManager.default.fileExists(atPath: url.path, isDirectory: &isDirectory)
                && isDirectory.boolValue && FileManager.default.isWritableFile(atPath: url.path)
            return ["uri": uri, "name": url.lastPathComponent, "usable": usable]
        }
    }
}

/// The microphone into a capture WAV: the input node's tap, converted to 16-bit mono 44.1 kHz.
final class MicrophoneCapture: CaptureHandle {
    private let engine = AVAudioEngine()
    private let writer: CaptureWriter
    private let onFailure: () -> Void
    private let outputFormat = AVAudioFormat(
        commonFormat: .pcmFormatInt16, sampleRate: Double(WavFormat.sampleRate), channels: 1, interleaved: true)!
    /// The tap reads these on the audio thread; the main thread and the save queue write them.
    private let flags = NSLock()
    private var converter: AVAudioConverter?
    private var paused = false
    private var failed = false
    /// The audio system restarted: this engine is dead and must not be touched again.
    private var engineGone = false
    private var observers: [NSObjectProtocol] = []

    init(wav: URL, onFailure: @escaping () -> Void) throws {
        writer = try CaptureWriter(wav: wav)
        self.onFailure = onFailure
        do {
            try Self.activateSession()
            try installTap()
            try engine.start()
        } catch {
            // Nothing records: the file is closed and the audio others were playing comes back.
            engine.inputNode.removeTap(onBus: 0)
            writer.close()
            Self.deactivateSession()
            throw error
        }
        let center = NotificationCenter.default
        // A call or Siri: paused, until the user resumes (decision of 2026-12-04).
        observers.append(center.addObserver(
            forName: AVAudioSession.interruptionNotification, object: nil, queue: .main
        ) { notification in
            let raw = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
            if raw == AVAudioSession.InterruptionType.began.rawValue { RecorderSessions.shared.pause() }
        })
        // Headphones or Bluetooth came or went and the engine stopped itself: paused too, and the resume
        // listens again in the input's new format.
        observers.append(center.addObserver(
            forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main
        ) { [weak self] _ in
            guard let self, !self.engine.isRunning else { return }
            RecorderSessions.shared.pause()
        })
        // The audio system restarted: the engine is gone, so what was captured is saved.
        observers.append(center.addObserver(
            forName: AVAudioSession.mediaServicesWereResetNotification, object: nil, queue: .main
        ) { [weak self] _ in self?.engineWasReset() })
    }

    deinit {
        observers.forEach(NotificationCenter.default.removeObserver)
    }

    func setPaused(_ paused: Bool) throws {
        if paused {
            let gone = locked { () -> Bool in
                self.paused = true
                return engineGone
            }
            if !gone { engine.pause() }
        } else {
            guard !locked({ engineGone }) else { throw CocoaError(.featureUnsupported) }
            try Self.activateSession()
            // The input may have changed while paused (a route change): the tap follows its format now.
            engine.stop()
            try installTap()
            try engine.start()
            locked { self.paused = false }
        }
    }

    func halt() {
        let gone = locked { () -> Bool in
            paused = true
            return engineGone
        }
        if !gone {
            engine.inputNode.removeTap(onBus: 0)
            engine.stop()
        }
        writer.close()
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
        Self.deactivateSession()
    }

    private func installTap() throws {
        let input = engine.inputNode
        input.removeTap(onBus: 0)
        let inputFormat = input.outputFormat(forBus: 0)
        guard inputFormat.sampleRate > 0, inputFormat.channelCount > 0,
              let converter = AVAudioConverter(from: inputFormat, to: outputFormat)
        else { throw CocoaError(.featureUnsupported) }
        locked { self.converter = converter }
        input.installTap(onBus: 0, bufferSize: 4096, format: inputFormat) { [weak self] buffer, _ in
            self?.write(buffer)
        }
    }

    private static func activateSession() throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try session.setActive(true)
    }

    private static func deactivateSession() {
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
    }

    private func write(_ buffer: AVAudioPCMBuffer) {
        guard let converter = locked({ paused || failed ? nil : self.converter }) else { return }
        let ratio = outputFormat.sampleRate / buffer.format.sampleRate
        let capacity = AVAudioFrameCount(Double(buffer.frameLength) * ratio) + 64
        guard let out = AVAudioPCMBuffer(pcmFormat: outputFormat, frameCapacity: capacity) else { return }
        var given = false
        var error: NSError?
        converter.convert(to: out, error: &error) { _, status in
            if given {
                status.pointee = .noDataNow
                return nil
            }
            given = true
            status.pointee = .haveData
            return buffer
        }
        guard error == nil, out.frameLength > 0, let samples = out.int16ChannelData else { return }
        let data = Data(bytes: samples[0], count: Int(out.frameLength) * 2)
        if !writer.append(data) { fail() }
    }

    /// `NSLock.withLock` is iOS 16; the app supports 15.
    private func locked<T>(_ body: () -> T) -> T {
        flags.lock()
        defer { flags.unlock() }
        return body()
    }

    private func engineWasReset() {
        locked { engineGone = true }
        fail()
    }

    /// Once: from the audio thread (storage refused) or the main thread (audio system reset).
    private func fail() {
        let first = locked { () -> Bool in
            guard !failed else { return false }
            failed = true
            return true
        }
        if first { onFailure() }
    }
}
