package com.johnchourp.learnbyzantinemusic.app.settings

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.johnchourp.learnbyzantinemusic.app.openPicker
import java.io.InputStreamReader
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * The two system pickers of the «Δεδομένα μάθησης» file (ClickUp 1amndjntq9f, PR 3), from the native
 * `SaveLearningDataFile`, `OpenLearningDataFile` and `SettingsActivity`; its TypeScript side is
 * `src/app/settings/learning-data-files.ts`, and the iPhone's is `ios/App/App/LearningDataFilesPlugin.swift`. What the
 * file holds is decided there: here only the bytes move.
 *
 * Both pickers open in [folder], the notes' backup folder, when the learner has one, so the file lands next to the
 * notes' snapshots; otherwise Android chooses where they open.
 */
@CapacitorPlugin(name = "LearningDataFiles")
class LearningDataFilesPlugin : Plugin() {
    private val worker: ExecutorService = Executors.newSingleThreadExecutor()

    override fun handleOnDestroy() {
        worker.shutdown()
        super.handleOnDestroy()
    }

    /** «Save as»: `ACTION_CREATE_DOCUMENT` for a JSON file named `fileName`, then `text` written to it. */
    @PluginMethod
    fun save(call: PluginCall) {
        val fileName = call.getString("fileName")
        if (fileName.isNullOrBlank() || call.getString("text") == null) {
            call.reject("A file name or text is missing", "BAD_ARGUMENTS")
            return
        }
        val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(MIME_TYPE)
            .putExtra(Intent.EXTRA_TITLE, fileName)
        startingIn(intent, call)
        openPicker(call, intent, "savePicked")
    }

    @ActivityCallback
    private fun savePicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        val bytes = call.getString("text").orEmpty().toByteArray(Charsets.UTF_8)
        worker.execute {
            // Some providers refuse "wt"; the picker created a new, empty document, so "w" is as good.
            val written = runCatching { writeTo(uri, "wt", bytes) }.recoverCatching { writeTo(uri, "w", bytes) }
                .getOrDefault(false)
            call.resolve(JSObject().put("cancelled", false).put("written", written))
        }
    }

    /** «Open»: `ACTION_OPEN_DOCUMENT` for one file, and its text. Rejected with `READ_FAILED` when it cannot be read. */
    @PluginMethod
    fun open(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            // Some file managers label a .json file text/plain or give it no type at all.
            .setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf(MIME_TYPE, "text/plain", "*/*"))
        startingIn(intent, call)
        openPicker(call, intent, "openPicked")
    }

    @ActivityCallback
    private fun openPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        worker.execute {
            val text = runCatching { readAtMost(uri) }.getOrNull()
            if (text == null) {
                call.reject("The file could not be read", "READ_FAILED")
            } else {
                call.resolve(JSObject().put("cancelled", false).put("text", text))
            }
        }
    }

    /** Throws when [mode] gives no stream too, so that the caller's fallback runs in both cases. */
    private fun writeTo(uri: Uri, mode: String, bytes: ByteArray): Boolean {
        val stream = context.contentResolver.openOutputStream(uri, mode) ?: error("No stream for mode $mode")
        stream.use { it.write(bytes) }
        return true
    }

    /** The file's text, cut one character past the import's limit so the import refuses a huge one. */
    private fun readAtMost(uri: Uri): String? =
        context.contentResolver.openInputStream(uri)?.let { InputStreamReader(it, Charsets.UTF_8) }?.use { reader ->
            val buffer = CharArray(MAX_CHARS + 1)
            var length = 0
            while (length < buffer.size) {
                val read = reader.read(buffer, length, buffer.size - length)
                if (read < 0) break
                length += read
            }
            String(buffer, 0, length)
        }

    /** The notes' folder as the place a picker opens in; a folder that is gone is simply not used. */
    private fun startingIn(intent: Intent, call: PluginCall) {
        val tree = call.getString("folder")?.takeIf { it.isNotBlank() }?.let(Uri::parse) ?: return
        runCatching { DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree)) }
            .getOrNull()
            ?.let { intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, it) }
    }

    private companion object {
        const val MIME_TYPE = "application/json"

        /** `LEARNING_DATA_MAX_CHARS` of `learning-data-file.ts`, the native `LearningDataFile.MAX_CHARS`. */
        const val MAX_CHARS = 1_000_000
    }
}
