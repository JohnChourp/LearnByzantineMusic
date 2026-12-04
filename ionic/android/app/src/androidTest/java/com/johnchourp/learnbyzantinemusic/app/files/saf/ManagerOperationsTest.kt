package com.johnchourp.learnbyzantinemusic.app.files.saf

import android.provider.DocumentsContract
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.johnchourp.learnbyzantinemusic.app.files.DeleteOutcome
import com.johnchourp.learnbyzantinemusic.app.files.RecordingFileOps
import com.johnchourp.learnbyzantinemusic.app.files.RenameOutcome
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

/**
 * **Scenario: the manager's own operations through SAF (ClickUp 1amndjntq9a, PR 3).**
 *
 * The scan must give every document the URI and parent URI a later operation is called with: the root's children
 * have the root's document URI as parent, which is what `normalizeDirectoryUri` makes of the tree URI. A scan that
 * got this wrong would list the folder and then fail every move and rename in it.
 */
@RunWith(AndroidJUnit4::class)
class ManagerOperationsTest {
    private val context get() = SafTestFixture.context

    @Test
    fun theScanListsFoldersAndFilesWithTheirPathsAndParents() {
        val root = SafTestFixture.freshRoot("scan")
        File(root, "Hymn").mkdirs()
        SafTestFixture.writeFile(File(root, "Hymn"), "recording_20250101_101010.flac")
        SafTestFixture.writeFile(root, "top.m4a")

        val result = RecordingFileOps.scan(context, SafTestFixture.treeUri())

        assertTrue(result.readable)
        assertEquals(RecordingFileOps.normalizeDirectoryUri(SafTestFixture.treeUri()), result.rootDocUri)
        val byPath = result.entries.associateBy { it.relativePath }
        assertEquals(setOf("Hymn", "Hymn/recording_20250101_101010.flac", "top.m4a"), byPath.keys)
        val hymn = byPath.getValue("Hymn")
        assertTrue(hymn.isDirectory)
        assertEquals(result.rootDocUri, hymn.parentUri)
        assertEquals(hymn.uri, byPath.getValue("Hymn/recording_20250101_101010.flac").parentUri)
        assertEquals(0, result.errors)
    }

    @Test
    fun aFolderIsCreatedOnceAndABlankOrTakenNameIsRefused() {
        val root = SafTestFixture.freshRoot("create")
        val parent = SafTestFixture.treeUri()

        assertTrue(RecordingFileOps.createFolder(context, parent, " New/Folder "))
        assertTrue(File(root, "New_Folder").isDirectory)
        assertFalse(RecordingFileOps.createFolder(context, parent, "New_Folder"))
        assertFalse(RecordingFileOps.createFolder(context, parent, "   "))
    }

    @Test
    fun aFileMovesIntoAnotherFolderAndAFolderIsRenamed() {
        val root = SafTestFixture.freshRoot("move")
        File(root, "Target").mkdirs()
        SafTestFixture.writeFile(root, "take.m4a")
        val scan = RecordingFileOps.scan(context, SafTestFixture.treeUri())
        val file = scan.entries.single { it.name == "take.m4a" }
        val target = scan.entries.single { it.name == "Target" }

        val moved = RecordingFileOps.move(context, file.uri, file.parentUri, target.uri)

        assertNotNull(moved)
        assertTrue(File(root, "Target/take.m4a").exists())
        assertFalse(File(root, "take.m4a").exists())
        assertEquals(
            RenameOutcome.SUCCESS,
            RecordingFileOps.renameFolder(context, target.uri, target.parentUri, "Renamed"),
        )
        assertTrue(File(root, "Renamed/take.m4a").exists())
    }

    @Test
    fun aDeletedFileIsGoneAndASecondDeleteSaysRemoved() {
        val root = SafTestFixture.freshRoot("delete")
        SafTestFixture.writeFile(root, "gone.m4a")
        val uri = SafTestFixture.documentUri("gone.m4a")

        assertEquals(DeleteOutcome.SUCCESS, RecordingFileOps.delete(context, uri))
        assertFalse(File(root, "gone.m4a").exists())
        assertEquals(DeleteOutcome.REMOVED, RecordingFileOps.delete(context, uri))
        // The document URI form a tree grant hands out works the same.
        assertTrue(DocumentsContract.isDocumentUri(context, uri))
    }
}
