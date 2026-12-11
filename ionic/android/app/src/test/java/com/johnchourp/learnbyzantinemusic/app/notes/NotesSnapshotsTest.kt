package com.johnchourp.learnbyzantinemusic.app.notes

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** The native `NotesBackupManager`'s queue; the iPhone's twin is in `ios/App/RecorderCoreTests/main.swift`. */
class NotesSnapshotsTest {
    @get:Rule
    val temp = TemporaryFolder()

    private val pendingDir by lazy { File(temp.root, "notes_pending_snapshots") }
    private val snapshots by lazy { NotesSnapshots(pendingDir) }
    private val written = mutableListOf<Pair<String, String>>()
    private val works = SnapshotFolder { name, text -> written += name to text; null }
    private val full = SnapshotFolder { _, _ -> "backup_file_write_failed" }

    private fun backUp(folder: SnapshotFolder?, name: String) = snapshots.backUp(folder, "backup_folder_not_accessible", name, "text of $name")

    @Test
    fun `a snapshot goes to the folder and nothing waits`() {
        assertEquals(BackupOutcome(written = true, queued = false, synced = 0, error = null, pending = 0), backUp(works, "1.json"))
        assertEquals(listOf("1.json" to "text of 1.json"), written)
    }

    @Test
    fun `without a usable folder or with a full one it waits, and the next run sends it`() {
        assertEquals(BackupOutcome(false, queued = true, synced = 0, error = "backup_folder_not_accessible", pending = 1), backUp(null, "1.json"))
        assertEquals(BackupOutcome(false, queued = true, synced = 0, error = "backup_file_write_failed", pending = 2), backUp(full, "2.json"))
        assertEquals(BackupOutcome(true, queued = false, synced = 2, error = null, pending = 0), backUp(works, "3.json"))
        assertEquals(listOf("3.json", "1.json", "2.json"), written.map { it.first })
    }

    @Test
    fun `the waiting ones are sent oldest first, up to the one that fails`() {
        listOf("b.json" to 1_000L, "a.json" to 2_000L, "c.json" to 3_000L).forEach { (name, at) ->
            backUp(null, name)
            File(pendingDir, name).setLastModified(at)
        }
        val fillsUp = SnapshotFolder { name, text -> if (written.size == 2) "backup_file_write_failed" else works.write(name, text) }
        assertEquals(BackupOutcome(false, false, synced = 2, error = "backup_file_write_failed", pending = 1), snapshots.syncPending(fillsUp, ""))
        assertEquals(listOf("b.json", "a.json"), written.map { it.first })
        assertEquals(listOf("c.json"), pendingDir.list()?.toList())
    }

    @Test
    fun `nothing waiting is no error, and a half one is neither sent nor kept`() {
        assertEquals(BackupOutcome(false, false, synced = 0, error = null, pending = 0), snapshots.syncPending(works, ""))
        pendingDir.mkdirs()
        File(pendingDir, "half.json.tmp").writeText("{")
        assertEquals(0, snapshots.syncPending(works, "").pending)
        assertTrue(written.isEmpty())
        assertEquals(emptyList<String>(), pendingDir.list()?.toList())
    }

    @Test
    fun `a snapshot that can neither be written nor wait says so`() {
        pendingDir.writeText("a file where the folder should be")
        assertEquals(BackupOutcome(false, queued = false, synced = 0, error = "pending_snapshot_write_failed", pending = 0), backUp(null, "1.json"))
    }
}
