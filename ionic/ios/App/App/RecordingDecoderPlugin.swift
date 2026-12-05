import AVFoundation
import Capacitor
import Foundation

/// «Ανάλυση φθόγγων» on the iPhone (ClickUp 1amndjntq9a, PR 4b): decodes a saved recording to a mono 16-bit WAV at
/// 22050 Hz in the caches, which TypeScript reads and analyses (`src/app/audio/native/recording-decoder.ts`). The
/// same `RecordingDecoder` plugin as on Android, from the native `RecordingDecoder.kt`.
///
/// - The source is read inside the picked folder's bookmark, as the player's copy.
/// - `AVAudioFile` + `AVAudioConverter` (downmixed to mono, resampled) in chunks, on a background queue: the whole
///   recording is never held in memory. No audio at all is a failed decode, as natively.
/// - Errors are rejections, never a crash: `NOT_READABLE` (no access, or the file cannot be opened) or
///   `DECODE_FAILED`.
@objc(RecordingDecoderPlugin)
public class RecordingDecoderPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RecordingDecoderPlugin"
    public let jsName = "RecordingDecoder"
    public let pluginMethods: [CAPPluginMethod] = ["decode", "discard"]
        .map { CAPPluginMethod(name: $0, returnType: CAPPluginReturnPromise) }

    static let sampleRate = 22_050
    private static let folder = "recording_analysis"
    /// A decoded file left this long (an analysis that never finished) is removed on the next decode.
    private static let staleAfter: TimeInterval = 3_600
    private static let chunkFrames: AVAudioFrameCount = 4_096

    private let worker = DispatchQueue(label: "recording-decoder", qos: .userInitiated)

    private enum DecodeError: Error {
        case notReadable
        case failed(String)
    }

    @objc func decode(_ call: CAPPluginCall) {
        guard let uri = call.getString("uri"), let source = URL(string: uri), source.isFileURL else {
            return call.reject("A uri is missing", "BAD_ARGUMENTS")
        }
        let rootUri = call.getString("rootUri")
        worker.async {
            do {
                let dir = try Self.workDir()
                RecordingFileOps().pruneStale(in: dir, olderThan: Self.staleAfter)
                let output = dir.appendingPathComponent("pcm_\(UUID().uuidString).wav")
                let samples = try Self.withAccess(to: source, rootUri: rootUri) { readable in
                    try Self.decode(readable, to: output)
                }
                call.resolve(["path": output.absoluteString, "sampleRate": Self.sampleRate, "samples": samples])
            } catch DecodeError.notReadable {
                call.reject("The recording cannot be read", "NOT_READABLE")
            } catch DecodeError.failed(let reason) {
                call.reject("The recording cannot be decoded: \(reason)", "DECODE_FAILED")
            } catch {
                call.reject("The recording cannot be decoded: \(error.localizedDescription)", "DECODE_FAILED")
            }
        }
    }

    @objc func discard(_ call: CAPPluginCall) {
        guard let path = call.getString("path"), let url = URL(string: path), url.isFileURL else {
            return call.reject("A path is missing", "BAD_ARGUMENTS")
        }
        worker.async {
            // Only a file this plugin wrote: never anything outside its own folder, nor the folder itself.
            if let dir = try? Self.workDir(), RecordingFileOps.contains(root: dir, url),
               url.standardizedFileURL.path != dir.standardizedFileURL.path {
                try? FileManager.default.removeItem(at: url)
            }
            call.resolve()
        }
    }

    private static func workDir() throws -> URL {
        let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
        let dir = caches.appendingPathComponent(folder, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        } catch {
            throw DecodeError.failed("no cache folder")
        }
        return dir
    }

    /// Runs [body] with [source] readable: inside the picked folder's bookmark when there is one, else as it is.
    private static func withAccess<T>(to source: URL, rootUri: String?, _ body: (URL) throws -> T) throws -> T {
        guard let rootUri, let access = FolderBookmarks.open(uri: rootUri) else { return try body(source) }
        defer { access.release() }
        guard RecordingFileOps.contains(root: access.url, source) else { throw DecodeError.notReadable }
        return try body(source)
    }

    /// Writes [source] to [output] as mono 16-bit PCM at [sampleRate]; the frames written. Removes [output] on failure.
    private static func decode(_ source: URL, to output: URL) throws -> Int {
        let file: AVAudioFile
        do {
            file = try AVAudioFile(forReading: source)
        } catch {
            throw DecodeError.notReadable
        }
        let inputFormat = file.processingFormat
        guard let outputFormat = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: Double(sampleRate),
                                               channels: 1, interleaved: true),
              let converter = AVAudioConverter(from: inputFormat, to: outputFormat),
              let input = AVAudioPCMBuffer(pcmFormat: inputFormat, frameCapacity: chunkFrames)
        else { throw DecodeError.failed("no converter") }
        converter.downmix = true
        let ratio = Double(sampleRate) / inputFormat.sampleRate
        guard let converted = AVAudioPCMBuffer(pcmFormat: outputFormat,
                                               frameCapacity: AVAudioFrameCount(Double(chunkFrames) * ratio) + 1_024)
        else { throw DecodeError.failed("no buffer") }

        guard FileManager.default.createFile(atPath: output.path, contents: RecordingFileOps.monoWavHeader(sampleRate: sampleRate, samples: 0)),
              let handle = try? FileHandle(forWritingTo: output)
        else { throw DecodeError.failed("no output file") }
        var written = 0
        do {
            defer { try? handle.close() }
            try handle.seekToEnd()
            var ended = false
            var readFailed = false
            while true {
                converted.frameLength = 0
                var conversionError: NSError?
                let status = converter.convert(to: converted, error: &conversionError) { _, inputStatus in
                    if ended || file.framePosition >= file.length {
                        ended = true
                        inputStatus.pointee = .endOfStream
                        return nil
                    }
                    do {
                        try file.read(into: input, frameCount: chunkFrames)
                    } catch {
                        readFailed = true
                        ended = true
                        inputStatus.pointee = .endOfStream
                        return nil
                    }
                    if input.frameLength == 0 {
                        ended = true
                        inputStatus.pointee = .endOfStream
                        return nil
                    }
                    inputStatus.pointee = .haveData
                    return input
                }
                if status == .error || readFailed {
                    throw DecodeError.failed(conversionError?.localizedDescription ?? "read failed")
                }
                let frames = Int(converted.frameLength)
                if frames > 0, let channel = converted.int16ChannelData?[0] {
                    try handle.write(contentsOf: Data(bytes: channel, count: frames * 2))
                    written += frames
                }
                if status == .endOfStream || (status == .inputRanDry && ended) { break }
            }
            guard written > 0 else { throw DecodeError.failed("no audio") }
            try handle.seek(toOffset: 0)
            try handle.write(contentsOf: RecordingFileOps.monoWavHeader(sampleRate: sampleRate, samples: written))
        } catch {
            try? FileManager.default.removeItem(at: output)
            throw error is DecodeError ? error : DecodeError.failed(error.localizedDescription)
        }
        return written
    }
}
