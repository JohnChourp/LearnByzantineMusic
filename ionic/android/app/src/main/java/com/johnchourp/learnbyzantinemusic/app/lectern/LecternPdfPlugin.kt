package com.johnchourp.learnbyzantinemusic.app.lectern

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.johnchourp.learnbyzantinemusic.app.openPicker
import java.io.File
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONObject

/**
 * The user's own PDFs (ClickUp 1amndjntq9e, PR 3), from the native `LecternActivity` and `LecternDocument`; its
 * TypeScript side is `src/app/lectern/lectern-pdf-plugin.ts`, and the iPhone's is `ios/App/App/LecternPdfPlugin.swift`.
 * The picker, the lasting read grants, and one open PDF whose pages are drawn into images.
 *
 * Each PDF has a thread of its own, as natively: one still coming down from the cloud holds back no other.
 */
@CapacitorPlugin(name = "LecternPdf")
class LecternPdfPlugin : Plugin() {

    private class OpenPdf(val thread: ExecutorService, var document: LecternDocument? = null)

    /** By the number each got when it was asked for. Touched only under its own lock. */
    private val pdfs = LinkedHashMap<Int, OpenPdf>()
    private var lastNumber = 0

    /** For the picked file's name: a cloud provider that takes its time holds back no other plugin. */
    private val names: ExecutorService = Executors.newSingleThreadExecutor()

    /** The images of every open PDF; emptied first, of what a killed app left there. */
    private val images by lazy { File(context.cacheDir, "lectern").apply { deleteRecursively() } }

    override fun handleOnDestroy() {
        synchronized(pdfs) { pdfs.keys.toList() }.forEach(::closePdf)
        names.shutdown()
        super.handleOnDestroy()
    }

    /** The system picker for one PDF: its `uri`, and its `title`, null when its provider names none. */
    @PluginMethod
    fun pick(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(PDF_MIME_TYPE)
        openPicker(call, intent, "pdfPicked")
    }

    @ActivityCallback
    private fun pdfPicked(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            call.resolve(JSObject().put("cancelled", true))
            return
        }
        names.execute {
            val picked = JSObject().put("cancelled", false).put("uri", uri.toString())
            call.resolve(picked.put("title", displayName(uri) ?: JSONObject.NULL))
        }
    }

    /** Takes a lasting read grant on `uri`; `kept` is false when its provider gives none. */
    @PluginMethod
    fun keep(call: PluginCall) {
        val uri = uriOf(call) ?: return
        val kept = runCatching { context.contentResolver.takePersistableUriPermission(uri, READ) }.isSuccess
        call.resolve(JSObject().put("kept", kept))
    }

    /** Gives the grant back. Harmless when there is none. */
    @PluginMethod
    fun release(call: PluginCall) {
        val uri = uriOf(call) ?: return
        runCatching { context.contentResolver.releasePersistableUriPermission(uri, READ) }
        call.resolve()
    }

    /**
     * Opens `uri`: `document`, `pageCount` and `sha256`, or the `failure`. The one opened before it is closed: a page
     * that was loaded again never came to close its own.
     */
    @PluginMethod
    fun open(call: PluginCall) {
        val uri = uriOf(call) ?: return
        val pdf = OpenPdf(Executors.newSingleThreadExecutor { Thread(it, "LecternPdf") })
        val number = synchronized(pdfs) { (++lastNumber).also { pdfs[it] = pdf } }
        pdf.thread.execute {
            when (val opened = LecternDocument.open(context, uri, File(images, UUID.randomUUID().toString()))) {
                is LecternDocument.Opened.Failed -> {
                    closePdf(number)
                    call.resolve(JSObject().put("failure", opened.failure.name))
                }
                is LecternDocument.Opened.Ready -> {
                    pdf.document = opened.document
                    synchronized(pdfs) { pdfs.keys.filter { it < number } }.forEach(::closePdf)
                    val ready = JSObject().put("document", number).put("pageCount", opened.document.pageCount)
                    call.resolve(ready.put("sha256", opened.document.sha256Hex))
                }
            }
        }
    }

    /** The image of one page: its `path`, or null when the page cannot be drawn or its PDF is closed. */
    @PluginMethod
    fun render(call: PluginCall) {
        val pageIndex = call.getInt("pageIndex")
        val width = call.getInt("width")
        if (pageIndex == null || width == null) {
            call.reject("A page or width is missing", "BAD_ARGUMENTS")
            return
        }
        val draw = { pdf: OpenPdf? ->
            call.resolve(JSObject().put("path", pdf?.document?.render(pageIndex, width)?.path ?: JSONObject.NULL))
        }
        // Handed over under the lock: after `closePdf` the thread takes nothing more.
        val taken = synchronized(pdfs) { pdfs[call.getInt("document")]?.also { pdf -> pdf.thread.execute { draw(pdf) } } }
        if (taken == null) draw(null)
    }

    @PluginMethod
    fun close(call: PluginCall) {
        call.getInt("document")?.let(::closePdf)
        call.resolve()
    }

    /** Closes the PDF after what its thread still does, then ends the thread. */
    private fun closePdf(number: Int) {
        synchronized(pdfs) {
            val pdf = pdfs.remove(number) ?: return
            pdf.thread.execute { pdf.document?.close() }
            pdf.thread.shutdown()
        }
    }

    /** The provider's name for the file, or null. */
    private fun displayName(uri: Uri): String? = runCatching {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) cursor.getString(0) else null
        }
    }.getOrNull()?.takeIf { it.isNotBlank() }

    private fun uriOf(call: PluginCall): Uri? {
        val uri = call.getString("uri")?.takeIf { it.isNotBlank() }?.let(Uri::parse)
        if (uri == null) call.reject("A uri is missing", "BAD_ARGUMENTS")
        return uri
    }

    private companion object {
        const val PDF_MIME_TYPE = "application/pdf"
        const val READ = Intent.FLAG_GRANT_READ_URI_PERMISSION
    }
}
