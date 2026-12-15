package com.johnchourp.learnbyzantinemusic.app.files

import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * The recordings folder for the manager (ClickUp 1amndjntq9a, PR 3); its TypeScript side is
 * `src/app/audio/native/recording-files.ts`, and the iPhone's is `ios/App/App/RecordingFilesPlugin.swift`.
 *
 * Every call runs on one background thread, in the order it came: a scan never sees a rename half done, and SAF's
 * slow providers never hold the WebView's thread.
 */
@CapacitorPlugin(name = "RecordingFiles")
class RecordingFilesPlugin : Plugin() {
    private val worker: ExecutorService = Executors.newSingleThreadExecutor()
    /** `exists` only reads, so it does not queue behind the worker's scans (natively it runs on the IO pool). */
    private val checker: ExecutorService = Executors.newSingleThreadExecutor()

    override fun handleOnDestroy() {
        worker.shutdown()
        checker.shutdown()
        super.handleOnDestroy()
    }

    @PluginMethod
    fun scan(call: PluginCall) = run(call) {
        val result = RecordingFileOps.scan(context, uriOf(call, "rootUri") ?: return@run reject(call))
        val entries = JSArray()
        result.entries.forEach { entry ->
            entries.put(
                JSObject()
                    .put("uri", entry.uri.toString())
                    .put("parentUri", entry.parentUri.toString())
                    .put("relativePath", entry.relativePath)
                    .put("name", entry.name)
                    .put("isDirectory", entry.isDirectory)
                    .put("mimeType", entry.mimeType ?: JSONObject.NULL)
                    .put("lastModified", entry.lastModified),
            )
        }
        call.resolve(
            JSObject()
                .put("readable", result.readable)
                .put("rootDocUri", result.rootDocUri.toString())
                .put("rootName", result.rootName ?: JSONObject.NULL)
                .put("entries", entries)
                .put("errors", result.errors),
        )
    }

    @PluginMethod
    fun createFolder(call: PluginCall) = run(call) {
        val parent = uriOf(call, "parentUri") ?: return@run reject(call)
        call.resolve(JSObject().put("created", RecordingFileOps.createFolder(context, parent, call.getString("name") ?: "")))
    }

    @PluginMethod
    fun rename(call: PluginCall) = run(call) {
        val uri = uriOf(call, "uri") ?: return@run reject(call)
        val parent = uriOf(call, "parentUri") ?: return@run reject(call)
        val name = call.getString("name") ?: return@run reject(call)
        val outcome = if (call.getBoolean("isDirectory", false) == true) {
            RecordingFileOps.renameFolder(context, uri, parent, name)
        } else {
            RecordingFileOps.renameFileWithFallback(context, uri, parent, name)
        }
        val answer = JSObject().put("outcome", outcome.name)
        if (outcome == RenameOutcome.SUCCESS) RecordingFileOps.findInFolder(context, parent, name)?.let { answer.putInfo(it) }
        call.resolve(answer)
    }

    @PluginMethod
    fun move(call: PluginCall) = run(call) {
        val uri = uriOf(call, "uri") ?: return@run reject(call)
        val parent = uriOf(call, "parentUri") ?: return@run reject(call)
        val target = uriOf(call, "targetUri") ?: return@run reject(call)
        val moved = RecordingFileOps.move(context, uri, parent, target)
        val answer = JSObject().put("moved", moved != null)
        moved?.let { answer.putInfo(it) }
        call.resolve(answer)
    }

    @PluginMethod
    fun delete(call: PluginCall) = run(call) {
        val uri = uriOf(call, "uri") ?: return@run reject(call)
        call.resolve(JSObject().put("outcome", RecordingFileOps.delete(context, uri).name))
    }

    /** Whether the recording is still there, as natively (`checkRecordingExists`). Resolves `{ exists }`. */
    @PluginMethod
    fun exists(call: PluginCall) = run(call, checker) {
        val uri = uriOf(call, "uri") ?: return@run reject(call)
        val exists = runCatching { DocumentFile.fromSingleUri(context, uri)?.exists() == true }.getOrDefault(false)
        call.resolve(JSObject().put("exists", exists))
    }

    /**
     * Another app opens the recording, through the chooser (PR 4a): the document first, then a copy, made only when no
     * app takes the document. Resolves `{ opened }`.
     */
    @PluginMethod
    fun openExternally(call: PluginCall) = run(call) {
        val uri = uriOf(call, "uri") ?: return@run reject(call)
        val name = call.getString("name") ?: return@run reject(call)
        val mimeType = call.getString("mimeType")
        val title = call.getString("title") ?: ""
        val opened = { value: Boolean -> call.resolve(JSObject().put("opened", value)) }
        activity.runOnUiThread {
            if (RecordingOpener.openWithChooser(activity, uri, name, mimeType, title)) return@runOnUiThread opened(true)
            val queued = runCatching {
                worker.execute {
                    val cached = runCatching { RecordingOpener.cachedCopy(activity, uri, name) }.getOrNull()
                    activity.runOnUiThread {
                        opened(cached != null && RecordingOpener.openWithChooser(activity, cached, name, mimeType, title))
                    }
                }
            }
            if (queued.isFailure) opened(false)
        }
    }

    /** The share sheet with a copy of the recording, never the folder's URI (PR 4a). Resolves `{ shared }`. */
    @PluginMethod
    fun share(call: PluginCall) = run(call) {
        val uri = uriOf(call, "uri") ?: return@run reject(call)
        val name = call.getString("name") ?: return@run reject(call)
        val cached = runCatching { RecordingOpener.cachedCopy(activity, uri, name) }.getOrNull()
        if (cached == null) {
            call.resolve(JSObject().put("shared", false))
            return@run
        }
        activity.runOnUiThread {
            val shared = RecordingOpener.share(activity, cached, name, call.getString("mimeType"), call.getString("title") ?: "")
            call.resolve(JSObject().put("shared", shared))
        }
    }

    private fun run(call: PluginCall, executor: ExecutorService = worker, body: () -> Unit) {
        executor.execute {
            try {
                body()
            } catch (error: Exception) {
                call.reject(error.message ?: "RecordingFiles failed", error)
            }
        }
    }

    private fun uriOf(call: PluginCall, key: String): Uri? =
        call.getString(key)?.takeIf { it.isNotBlank() }?.let(Uri::parse)

    private fun reject(call: PluginCall) = call.reject("A uri or name is missing", "BAD_ARGUMENTS")

    private fun JSObject.putInfo(info: DocumentInfo) {
        put("uri", info.uri.toString())
        put("mimeType", info.mimeType ?: JSONObject.NULL)
        put("lastModified", info.lastModified)
    }
}
