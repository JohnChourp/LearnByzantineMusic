package com.johnchourp.learnbyzantinemusic.app.files

import android.app.Activity
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import com.johnchourp.learnbyzantinemusic.app.recorder.RecordingFormatOption
import java.io.File
import java.io.IOException
import java.util.Locale

/**
 * Opens a recording in another app or shares it, from the native `RecordingExternalOpener.kt` (ClickUp 1amndjntq9a,
 * PR 4a). The copy is made by [copyToOpenCache] on a background thread; the choosers start on the main thread.
 *
 * **Sharing never offers the folder's own URI**, only a copy in the app's cache behind its FileProvider: the app a
 * user shares to may keep the URI, and a SAF tree URI would carry a handle to the whole folder. Opening may try the
 * real document first, as natively, since the chooser there is a short-lived view grant; the copy is made only when
 * no app takes the document.
 */
internal object RecordingOpener {
    private const val OPEN_CACHE_DIRECTORY = "byz_recordings_open"
    private const val MAX_CACHE_FILES = 32

    /** The cached copy behind the app's FileProvider; throws when the copy fails. */
    fun cachedCopy(activity: Activity, sourceUri: Uri, fileName: String): Uri =
        FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", copyToOpenCache(activity, sourceUri, fileName))

    /**
     * Offers [target] to the apps that can view it, with its own MIME type and then the generic audio one; false when
     * none can, so the caller tries the copy next. Main thread.
     */
    fun openWithChooser(activity: Activity, target: Uri, fileName: String, mimeType: String?, title: String): Boolean {
        val mimes = linkedSetOf<String>().apply {
            resolveMimeType(fileName, mimeType)?.takeIf { it.isNotBlank() }?.let(::add)
            add("audio/*")
        }
        return mimes.any { mime -> tryOpenChooser(activity, target, mime, title) }
    }

    /** The share sheet with the cached copy only. Main thread. */
    fun share(activity: Activity, cachedUri: Uri, fileName: String, mimeType: String?, title: String): Boolean {
        val send = Intent(Intent.ACTION_SEND).apply {
            type = resolveMimeType(fileName, mimeType) ?: "audio/*"
            putExtra(Intent.EXTRA_STREAM, cachedUri)
            // The file name is the only metadata that travels; no absolute path, no SAF URI.
            putExtra(Intent.EXTRA_SUBJECT, fileName)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            clipData = ClipData.newRawUri(fileName, cachedUri)
        }
        return runCatching {
            activity.startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION))
        }.isSuccess
    }

    private fun tryOpenChooser(activity: Activity, target: Uri, mime: String, title: String): Boolean {
        val view = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(target, mime)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_GRANT_PREFIX_URI_PERMISSION)
            clipData = ClipData.newRawUri("recording", target)
        }
        // A chooser opens even when no app can take the intent, so it alone says nothing: the handlers do (the
        // manifest's <queries> makes them visible).
        val handlers = runCatching { activity.packageManager.queryIntentActivities(view, 0) }.getOrDefault(emptyList())
        if (handlers.isEmpty()) return false
        handlers.forEach { info ->
            runCatching { activity.grantUriPermission(info.activityInfo.packageName, target, Intent.FLAG_GRANT_READ_URI_PERMISSION) }
        }
        return runCatching {
            activity.startActivity(
                Intent.createChooser(view, title).apply {
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_GRANT_PREFIX_URI_PERMISSION)
                    clipData = ClipData.newRawUri("recording", target)
                },
            )
        }.isSuccess
    }

    private fun copyToOpenCache(activity: Activity, sourceUri: Uri, fileName: String): File {
        val dir = File(activity.cacheDir, OPEN_CACHE_DIRECTORY).apply {
            if (!exists() && !mkdirs()) throw IOException("Could not create open cache directory.")
        }
        dir.listFiles()?.sortedByDescending { it.lastModified() }?.drop(MAX_CACHE_FILES)?.forEach { runCatching { it.delete() } }
        val target = File(dir, cacheFileName(fileName))
        val input = activity.contentResolver.openInputStream(sourceUri) ?: throw IOException("Could not open source recording stream.")
        input.use { source -> target.outputStream().use { source.copyTo(it) } }
        return target
    }

    private fun resolveMimeType(fileName: String, mimeType: String?): String? =
        if (!mimeType.isNullOrBlank() && mimeType != "application/octet-stream") mimeType
        else RecordingFormatOption.resolveMimeTypeByFileName(fileName)

    internal fun cacheFileName(fileName: String, now: Long = System.currentTimeMillis()): String {
        val extension = fileName.substringAfterLast('.', "").trim().lowercase(Locale.ROOT)
        val base = fileName.substringBeforeLast('.', fileName).trim().ifBlank { "recording" }
            .replace(Regex("[^a-zA-Z0-9._-]"), "_").take(48).ifBlank { "recording" }
        return if (extension.isBlank()) "${base}_$now" else "${base}_$now.$extension"
    }
}
