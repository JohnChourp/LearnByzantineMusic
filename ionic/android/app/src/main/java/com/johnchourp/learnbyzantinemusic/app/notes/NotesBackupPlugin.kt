package com.johnchourp.learnbyzantinemusic.app.notes

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.activity.result.ActivityResult
import androidx.documentfile.provider.DocumentFile
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.johnchourp.learnbyzantinemusic.app.openPicker
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * The folder of the notes' backups (ClickUp 1amndjntq9e, PR 2), from the native `NotesActivity`, `NotesRepository` and
 * `NotesBackupManager`; its TypeScript side is `src/app/notes/notes-backup-plugin.ts`, and the iPhone's is
 * `ios/App/App/NotesBackupPlugin.swift`. The page keeps the folder's `uri` and passes it to every call; what a
 * snapshot holds is decided there too.
 *
 * File work runs on one background thread, in the order asked: a slow folder never holds the WebView's thread, and
 * two snapshots never cross.
 */
@CapacitorPlugin(name = "NotesBackup")
class NotesBackupPlugin : Plugin() {
    private val worker: ExecutorService = Executors.newSingleThreadExecutor()
    private val snapshots by lazy { NotesSnapshots(File(context.filesDir, "notes_pending_snapshots")) }

    /** What was asked still runs: a snapshot of the text saved on the way out reaches the folder. */
    override fun handleOnDestroy() {
        worker.shutdown()
        super.handleOnDestroy()
    }

    /** The system folder picker, opened at [uri]'s folder when there is one, with a kept read and write grant. */
    @PluginMethod
    fun pickFolder(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
            Intent.FLAG_GRANT_READ_URI_PERMISSION or
                Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
                Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
        )
        uriOf(call)?.let { intent.putExtra(DocumentsContract.EXTRA_INITIAL_URI, it) }
        openPicker(call, intent, "folderPicked")
    }

    @ActivityCallback
    private fun folderPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        val taken = runCatching { context.contentResolver.takePersistableUriPermission(uri, READ_WRITE) }
        if (taken.isFailure) {
            call.reject("The folder permission could not be kept", "FOLDER_PERMISSION")
            return
        }
        run(call) { call.resolve(folderInfo(uri).put("cancelled", false)) }
    }

    /** The folder [uri] as it is now, and how many snapshots wait in the app. */
    @PluginMethod
    fun status(call: PluginCall) = run(call) {
        val uri = uriOf(call)
        val info = if (uri == null) JSObject().put("granted", false).put("name", JSONObject.NULL) else folderInfo(uri)
        call.resolve(info.put("pending", snapshots.pendingCount()))
    }

    @PluginMethod
    fun backUp(call: PluginCall) = run(call) {
        val name = call.getString("name")
        val text = call.getString("text")
        if (name == null || text == null) {
            call.reject("A name or text is missing", "BAD_ARGUMENTS")
            return@run
        }
        inFolder(call) { folder, whyNoFolder -> snapshots.backUp(folder, whyNoFolder, name, text) }
    }

    @PluginMethod
    fun syncPending(call: PluginCall) = run(call) { inFolder(call, snapshots::syncPending) }

    /** The system file picker, and the text of the file chosen. Rejected with `READ_FAILED` when it cannot be read. */
    @PluginMethod
    fun pickBackup(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/json", "text/plain", "*/*"))
        openPicker(call, intent, "backupPicked")
    }

    @ActivityCallback
    private fun backupPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        run(call) {
            val text = runCatching { context.contentResolver.openInputStream(uri)?.use(::readText) }.getOrNull()
            if (text == null) {
                call.reject("The file could not be read", "READ_FAILED")
            } else {
                call.resolve(JSObject().put("cancelled", false).put("text", text))
            }
        }
    }

    private fun folderInfo(uri: Uri): JSObject {
        val granted = context.contentResolver.persistedUriPermissions.any {
            it.uri == uri && it.isReadPermission && it.isWritePermission
        }
        val folder = if (granted) usableFolder(uri) else null
        return JSObject()
            .put("uri", uri.toString())
            .put("granted", granted)
            .put("name", runCatching { folder?.name }.getOrNull() ?: JSONObject.NULL)
    }

    private fun usableFolder(uri: Uri): DocumentFile? = runCatching {
        DocumentFile.fromTreeUri(context, uri)?.takeIf { it.exists() && it.isDirectory && it.canWrite() }
    }.getOrNull()

    private fun inFolder(call: PluginCall, work: (SnapshotFolder?, String) -> BackupOutcome) {
        val uri = uriOf(call)
        val folder = uri?.let(::usableFolder)
        val whyNoFolder = if (uri == null) "backup_folder_not_selected" else "backup_folder_not_accessible"
        val outcome = work(folder?.let(::snapshotsInto), whyNoFolder)
        call.resolve(
            JSObject()
                .put("written", outcome.written)
                .put("queued", outcome.queued)
                .put("synced", outcome.synced)
                .put("error", outcome.error ?: JSONObject.NULL)
                .put("pending", outcome.pending)
                .put("name", runCatching { folder?.name }.getOrNull() ?: JSONObject.NULL),
        )
    }

    /** The provider names a second file of the same name apart by itself. */
    private fun snapshotsInto(folder: DocumentFile) = SnapshotFolder { name, text ->
        val file = runCatching { folder.createFile("application/json", name) }.getOrNull()
            ?: return@SnapshotFolder "backup_file_create_failed"
        val written = runCatching {
            val output = context.contentResolver.openOutputStream(file.uri, "w") ?: error("open_output_stream_failed")
            output.use { it.write(text.toByteArray(Charsets.UTF_8)) }
        }
        if (written.isSuccess) return@SnapshotFolder null
        runCatching { file.delete() }
        "backup_file_write_failed"
    }

    private fun readText(input: InputStream): String {
        val bytes = ByteArrayOutputStream()
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) return bytes.toString("UTF-8")
            bytes.write(buffer, 0, count)
            check(bytes.size() <= MAX_BACKUP_BYTES) { "too_large" }
        }
    }

    private fun uriOf(call: PluginCall): Uri? = call.getString("uri")?.takeIf { it.isNotBlank() }?.let(Uri::parse)

    private fun run(call: PluginCall, body: () -> Unit) {
        worker.execute {
            try {
                body()
            } catch (error: Exception) {
                call.reject(error.message ?: "NotesBackup failed", error)
            }
        }
    }

    private companion object {
        const val READ_WRITE = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION

        /** No backup of written notes comes near it: a film picked by mistake must not fill the memory. */
        const val MAX_BACKUP_BYTES = 32 * 1024 * 1024
    }
}
