package com.johnchourp.learnbyzantinemusic.app.recorder

import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

/**
 * **«Άνοιγμα φακέλου» (ClickUp 1amndjntq9a).** The intents of the native `openFolderInExternalExplorer`: the picked
 * tree as the document of its own root, viewed as a folder, then the system picker opened at it, both with the
 * folder's read, write and prefix grants.
 */
@RunWith(AndroidJUnit4::class)
class FolderOpenerTest {
    private val tree = Uri.parse("content://com.android.externalstorage.documents/tree/primary%3ARecordings")
    private val grants = Intent.FLAG_GRANT_READ_URI_PERMISSION or
        Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
        Intent.FLAG_GRANT_PREFIX_URI_PERMISSION

    @Test
    fun thePickedTreeOpensAsTheDocumentOfItsRoot() {
        assertEquals(
            Uri.parse(
                "content://com.android.externalstorage.documents/tree/primary%3ARecordings/document/primary%3ARecordings",
            ),
            FolderOpener.folderDocumentUri(tree),
        )
        val notATree = Uri.parse("content://elsewhere/recordings")
        assertEquals(notATree, FolderOpener.folderDocumentUri(notATree))
    }

    @Suppress("DEPRECATION")
    @Test
    fun theViewAndThePickerCarryTheFolderAndItsGrants() {
        val folder = FolderOpener.folderDocumentUri(tree)

        val view = FolderOpener.viewIntent(folder)
        assertEquals(Intent.ACTION_VIEW, view.action)
        assertEquals(folder, view.data)
        assertEquals(DocumentsContract.Document.MIME_TYPE_DIR, view.type)
        assertEquals(folder, view.getParcelableExtra<Uri>(DocumentsContract.EXTRA_INITIAL_URI))
        assertTrue(view.flags and grants == grants)

        val picker = FolderOpener.pickerIntent(folder)
        assertEquals(Intent.ACTION_OPEN_DOCUMENT_TREE, picker.action)
        assertEquals(folder, picker.getParcelableExtra<Uri>(DocumentsContract.EXTRA_INITIAL_URI))
        assertTrue(picker.flags and grants == grants)
    }
}
