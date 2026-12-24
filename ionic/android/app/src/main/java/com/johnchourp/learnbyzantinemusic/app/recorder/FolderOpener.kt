package com.johnchourp.learnbyzantinemusic.app.recorder

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import com.johnchourp.learnbyzantinemusic.app.showingPhoneStorage

/**
 * «Άνοιγμα φακέλου»: the recordings folder in another app, from the native `RecordingsActivity.openFolderInExternalExplorer`
 * (ClickUp 1amndjntq9a). A chooser over the folder as a document; when that cannot start, the system folder picker
 * opened at it. Main thread.
 */
internal object FolderOpener {
    private const val GRANTS = Intent.FLAG_GRANT_READ_URI_PERMISSION or
        Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
        Intent.FLAG_GRANT_PREFIX_URI_PERMISSION

    /** False when neither could start: the page says that no app was found. */
    fun open(activity: Activity, treeUri: Uri, title: String): Boolean {
        val folder = folderDocumentUri(treeUri)
        if (runCatching { activity.startActivity(Intent.createChooser(viewIntent(folder), title)) }.isSuccess) return true
        return runCatching { activity.startActivity(pickerIntent(folder).showingPhoneStorage()) }.isSuccess
    }

    /** The picked tree as the document of its own root, as natively; the tree itself when it is not one. */
    fun folderDocumentUri(treeUri: Uri): Uri = runCatching {
        DocumentsContract.buildDocumentUriUsingTree(treeUri, DocumentsContract.getTreeDocumentId(treeUri))
    }.getOrElse { treeUri }

    fun viewIntent(folder: Uri): Intent = Intent(Intent.ACTION_VIEW).apply {
        setDataAndType(folder, DocumentsContract.Document.MIME_TYPE_DIR)
        putExtra(DocumentsContract.EXTRA_INITIAL_URI, folder)
        addFlags(GRANTS)
    }

    fun pickerIntent(folder: Uri): Intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
        putExtra(DocumentsContract.EXTRA_INITIAL_URI, folder)
        addFlags(GRANTS)
    }
}
