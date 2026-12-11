package com.johnchourp.learnbyzantinemusic.app.lectern

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.system.ErrnoException
import android.system.Os
import android.system.OsConstants
import android.util.Log
import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * One PDF open in the lectern (ClickUp 1amndjntq9e, PR 3), read with the platform's `PdfRenderer`; from the native
 * `LecternDocument.kt`. Each page is drawn into a JPEG in [directory], which the WebView loads; the last few stay, so
 * a page drawn ahead is there when it is turned to.
 *
 * **Opening ([open]).** The file is read once for its SHA-256 ([LecternFileKey]), which names its page → ήχος map. A
 * provider that hands out a pipe, which cannot seek, has the PDF copied into [directory] first. A password, a damaged
 * file or a lost grant is an [Opened.Failed], never a crash.
 *
 * `PdfRenderer` is not thread-safe: every call here comes from this document's own thread (`LecternPdfPlugin`).
 */
internal class LecternDocument private constructor(
    private val descriptor: ParcelFileDescriptor,
    private val renderer: PdfRenderer,
    private val directory: File,
    val sha256Hex: String,
) {
    val pageCount: Int = renderer.pageCount
    private val drawn = DrawnPages(KEPT_PAGES)

    /** The image of page [pageIndex], [targetWidthPx] wide on white, or null when it cannot be drawn. */
    fun render(pageIndex: Int, targetWidthPx: Int): File? {
        if (pageIndex !in 0 until pageCount) return null
        val file = File(directory, "page-$pageIndex-$targetWidthPx.jpg")
        if (drawn.has(file) && file.exists()) return file
        return try {
            draw(pageIndex, targetWidthPx, file)
            drawn.add(file).forEach { it.delete() }
            file
        } catch (failure: Exception) {
            Log.w(TAG, "page $pageIndex could not be drawn", failure)
            file.delete()
            null
        } catch (_: OutOfMemoryError) {
            Log.w(TAG, "page $pageIndex is too large to draw")
            file.delete()
            null
        }
    }

    private fun draw(pageIndex: Int, targetWidthPx: Int, file: File) {
        renderer.openPage(pageIndex).use { page ->
            val (width, height) = LecternRenderSize.forPage(page.width, page.height, targetWidthPx)
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            try {
                // PdfRenderer draws only what the page paints: the paper is ours.
                bitmap.eraseColor(Color.WHITE)
                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                // Gone when the phone's cache was cleared while the PDF was open.
                directory.mkdirs()
                val written = FileOutputStream(file).use { bitmap.compress(Bitmap.CompressFormat.JPEG, JPEG_QUALITY, it) }
                if (!written) throw IOException("the page image was not written")
            } finally {
                bitmap.recycle()
            }
        }
    }

    fun close() {
        runCatching { renderer.close() }
        runCatching { descriptor.close() }
        directory.deleteRecursively()
    }

    sealed interface Opened {
        data class Ready(val document: LecternDocument) : Opened
        data class Failed(val failure: LecternOpenFailure) : Opened
    }

    companion object {
        private const val TAG = "LbmLectern"

        /** The page on the screen and its neighbours, at two widths. */
        private const val KEPT_PAGES = 6
        private const val JPEG_QUALITY = 92

        /** Opens [uri]; its images, and its copy if it needs one, go into [directory], which is this PDF's alone. */
        fun open(context: Context, uri: Uri, directory: File): Opened {
            val opened = try {
                if (directory.isDirectory || directory.mkdirs()) {
                    openDirectly(context, uri, directory) ?: openCopy(context, uri, directory)
                } else {
                    Opened.Failed(LecternOpenFailure.UNREADABLE)
                }
            } catch (failure: Exception) {
                Log.w(TAG, "could not open the PDF", failure)
                Opened.Failed(LecternOpenFailure.UNREADABLE)
            }
            if (opened !is Opened.Ready) directory.deleteRecursively()
            return opened
        }

        /** The provider's own file, or null when it cannot seek. */
        private fun openDirectly(context: Context, uri: Uri, directory: File): Opened? {
            val descriptor = try {
                context.contentResolver.openFileDescriptor(uri, "r")
            } catch (failure: Exception) {
                return Opened.Failed(LecternOpenFailure.whileReading(failure))
            } ?: return Opened.Failed(LecternOpenFailure.UNREADABLE)
            // A regular file has a size; a pipe or a socket reports -1 and cannot seek.
            if (descriptor.statSize < 0) {
                runCatching { descriptor.close() }
                return null
            }
            val sha = try {
                // A dup shares the file offset, so it is put back at the start for PdfRenderer.
                ParcelFileDescriptor.AutoCloseInputStream(descriptor.dup()).use(LecternFileKey::sha256Hex)
                    .also { Os.lseek(descriptor.fileDescriptor, 0L, OsConstants.SEEK_SET) }
            } catch (_: ErrnoException) {
                // It has a size but will not seek.
                runCatching { descriptor.close() }
                return null
            } catch (failure: IOException) {
                runCatching { descriptor.close() }
                return Opened.Failed(LecternOpenFailure.whileReading(failure))
            }
            return parse(descriptor, directory, sha)
        }

        private fun openCopy(context: Context, uri: Uri, directory: File): Opened {
            val copy = File(directory, "copy.pdf")
            val sha = try {
                val input = context.contentResolver.openInputStream(uri)
                    ?: return Opened.Failed(LecternOpenFailure.UNREADABLE)
                input.use { stream -> FileOutputStream(copy).use { LecternFileKey.copyAndHash(stream, it) } }
            } catch (failure: Exception) {
                return Opened.Failed(LecternOpenFailure.whileReading(failure))
            }
            return parse(ParcelFileDescriptor.open(copy, ParcelFileDescriptor.MODE_READ_ONLY), directory, sha)
                ?: Opened.Failed(LecternOpenFailure.DAMAGED)
        }

        /** Null when the descriptor turns out not to seek. Closes it unless the document took it. */
        private fun parse(descriptor: ParcelFileDescriptor, directory: File, sha: String): Opened? {
            val renderer = try {
                PdfRenderer(descriptor)
            } catch (_: IllegalArgumentException) {
                // PdfRenderer's own words for a descriptor it cannot seek.
                runCatching { descriptor.close() }
                return null
            } catch (failure: Exception) {
                Log.w(TAG, "PdfRenderer refused the file", failure)
                runCatching { descriptor.close() }
                return Opened.Failed(LecternOpenFailure.whileParsing(failure))
            }
            val document = LecternDocument(descriptor, renderer, directory, sha)
            if (document.pageCount > 0) return Opened.Ready(document)
            document.close()
            return Opened.Failed(LecternOpenFailure.DAMAGED)
        }
    }
}
