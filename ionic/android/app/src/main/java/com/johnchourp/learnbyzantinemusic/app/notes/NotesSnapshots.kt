package com.johnchourp.learnbyzantinemusic.app.notes

import java.io.File

/** The folder the user picked; [write] leaves either the whole file or nothing. */
fun interface SnapshotFolder {
    /** Null when [text] is in a new file of the folder, else why it is not (the native `notes_last_sync_error`). */
    fun write(name: String, text: String): String?
}

/** One run of the backup: what reached the folder, and what still waits in the app. */
data class BackupOutcome(
    /** This run's own snapshot is in the folder, or waits in the app. False on both: only the database holds it. */
    val written: Boolean,
    val queued: Boolean,
    /** Waiting snapshots that reached the folder now. */
    val synced: Int,
    /** Why the last write failed; null when nothing waits because of an error. */
    val error: String?,
    val pending: Int,
)

/**
 * The notes' backup files, ported from the native `NotesBackupManager` (ClickUp 1amndjntq9e, PR 2): a snapshot per
 * change goes into the picked folder; one that cannot waits in [pendingDir], and every later run tries it again,
 * oldest first. The iPhone's twin is `ios/App/App/NotesSnapshots.swift`.
 *
 * [pendingDir] is the native app's own `filesDir/notes_pending_snapshots`, so what waited there before the update is
 * still sent. Pure `java.io`, tested on the JVM.
 */
class NotesSnapshots(private val pendingDir: File) {

    fun pendingCount(): Int = pendingFiles().size

    /** Writes [text] as [name], or keeps it in the app, and then sends what waits. [folder] is null when unusable. */
    fun backUp(folder: SnapshotFolder?, whyNoFolder: String, name: String, text: String): BackupOutcome {
        val written = (if (folder == null) whyNoFolder else folder.write(name, text)) == null
        val queued = !written && queue(name, text)
        val sent = syncPending(folder, whyNoFolder)
        return sent.copy(
            written = written,
            queued = queued,
            error = if (written || queued) sent.error else "pending_snapshot_write_failed",
        )
    }

    /** Sends the waiting snapshots, oldest first, up to the first that fails. */
    fun syncPending(folder: SnapshotFolder?, whyNoFolder: String): BackupOutcome {
        // Every one that was being queued is whole by now: these are from an app that was killed half-way.
        pendingDir.listFiles { file -> file.name.endsWith(UNFINISHED) }?.forEach(File::delete)
        var synced = 0
        var error = if (folder == null) whyNoFolder else null
        if (folder != null) {
            for (file in pendingFiles().sortedWith(compareBy({ it.lastModified() }, { it.name }))) {
                val text = runCatching { file.readText(Charsets.UTF_8) }.getOrNull()
                error = if (text == null) "pending_snapshot_read_failed" else folder.write(file.name, text)
                if (error == null && !file.delete()) error = "pending_snapshot_cleanup_failed"
                if (error != null) break
                synced++
            }
        }
        return BackupOutcome(written = false, queued = false, synced = synced, error = error, pending = pendingCount())
    }

    /** Under another name first: an app killed half-way leaves no half snapshot to be sent. */
    private fun queue(name: String, text: String): Boolean {
        val unfinished = File(pendingDir, name + UNFINISHED)
        val queued = runCatching {
            pendingDir.mkdirs()
            unfinished.writeText(text, Charsets.UTF_8)
            check(unfinished.renameTo(File(pendingDir, name)))
        }.isSuccess
        if (!queued) unfinished.delete()
        return queued
    }

    private fun pendingFiles(): List<File> =
        pendingDir.listFiles { file -> file.isFile && file.name.endsWith(".json") }.orEmpty().toList()

    private companion object {
        const val UNFINISHED = ".tmp"
    }
}
