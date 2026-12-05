package com.johnchourp.learnbyzantinemusic.app.analysis

import android.net.Uri
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * «Ανάλυση φθόγγων» (ClickUp 1amndjntq9a, PR 4b): a recording decoded to a mono 16-bit WAV at 22050 Hz in the cache,
 * which TypeScript reads and analyses (`src/app/audio/native/recording-decoder.ts`). The iPhone's twin is
 * `ios/App/App/RecordingDecoderPlugin.swift`.
 *
 * - `decode({ rootUri, uri, name })` resolves `{ path, sampleRate, samples }`, `path` a `file://` URL; it rejects
 *   with `NOT_READABLE` when the recording cannot be read, `DECODE_FAILED` when it does not decode.
 * - `cancel({ id })` stops the decode [id] (rejected with `CANCELLED`), running or still waiting its turn.
 * - `discard({ path })` removes a WAV of the cache, and nothing outside it.
 *
 * One decode at a time, on a background thread: a long recording never holds the WebView's thread.
 */
@CapacitorPlugin(name = "RecordingDecoder")
class RecordingDecoderPlugin : Plugin() {
    private val worker: ExecutorService = Executors.newSingleThreadExecutor()
    private val cancelled: MutableSet<String> = ConcurrentHashMap.newKeySet()

    override fun handleOnDestroy() {
        worker.shutdown()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun decode(call: PluginCall) {
        val uri = call.getString("uri")?.takeIf { it.isNotBlank() }?.let(Uri::parse)
            ?: return call.reject("A uri is missing", "BAD_ARGUMENTS")
        val name = call.getString("name").orEmpty()
        val id = call.getString("id").orEmpty()
        worker.execute {
            try {
                val decoded = RecordingDecoder.decodeToWav(context, uri, name, isCancelled = { id in cancelled })
                call.resolve(
                    JSObject()
                        .put("path", Uri.fromFile(decoded.file).toString())
                        .put("sampleRate", RecordingDecoder.SAMPLE_RATE)
                        .put("samples", decoded.samples),
                )
            } catch (stopped: DecodeCancelledException) {
                call.reject("decode_cancelled", "CANCELLED")
            } catch (unreadable: RecordingNotReadableException) {
                call.reject(unreadable.message ?: "recording_not_readable", "NOT_READABLE", unreadable)
            } catch (failure: Exception) {
                call.reject(failure.message ?: "decode_failed", "DECODE_FAILED", failure)
            } finally {
                cancelled.remove(id)
            }
        }
    }

    /** Marks [id] stopped at once (not queued behind it): the decode notices it between two buffers. */
    @PluginMethod
    fun cancel(call: PluginCall) {
        call.getString("id")?.takeIf { it.isNotBlank() }?.let(cancelled::add)
        call.resolve()
    }

    @PluginMethod
    fun discard(call: PluginCall) {
        val path = call.getString("path")?.let(Uri::parse)?.path
            ?: return call.reject("A path is missing", "BAD_ARGUMENTS")
        worker.execute {
            val file = File(path).canonicalFile
            val directory = RecordingDecoder.cacheDirectory(context).canonicalFile
            if (file.parentFile == directory) file.delete()
            call.resolve()
        }
    }
}
