package com.johnchourp.learnbyzantinemusic.app.files

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import androidx.documentfile.provider.DocumentFile
import com.johnchourp.learnbyzantinemusic.app.recorder.RecordingFormatOption
import java.util.ArrayDeque

enum class RenameOutcome { SUCCESS, NAME_EXISTS, REMOVED, FAILED }

enum class DeleteOutcome { SUCCESS, REMOVED, FAILED }

/** A document of the folder as the index needs it; which ones are kept, and their times, is TypeScript's call. */
data class ScannedEntry(
    val uri: Uri,
    val parentUri: Uri,
    val relativePath: String,
    val name: String,
    val isDirectory: Boolean,
    val mimeType: String?,
    val lastModified: Long,
)

data class ScanResult(val readable: Boolean, val rootDocUri: Uri, val rootName: String?, val entries: List<ScannedEntry>, val errors: Int)

/** Where a renamed or moved document is now. */
data class DocumentInfo(val uri: Uri, val mimeType: String?, val lastModified: Long)

/**
 * The manager's work on the user's folder through SAF (ClickUp 1amndjntq9a, PR 3), from the native
 * `RecordingDocumentOps` and `RecordingsRepository`: rename with its copy-and-delete fallback, folder rename, new
 * folder, delete and move. The index itself is TypeScript's (`recordings-index.ts`); this only lists the folder.
 */
object RecordingFileOps {
    /**
     * Every folder and file below [rootUri], breadth first, as the native `RecordingsIndexer`. One query per folder
     * reads the name, type and time of all its children, instead of a query per child through `DocumentFile`.
     */
    fun scan(context: Context, rootUri: Uri): ScanResult {
        val rootDocUri = normalizeDirectoryUri(rootUri)
        val root = runCatching { DocumentFile.fromTreeUri(context, rootUri) }.getOrNull()
        // Reading the root's children is the test of access: a lost grant or a gone folder fails it, and the index
        // is then left as it is, as the native `canRead` check left it.
        val rootChildren = if (root == null || !root.exists() || !root.isDirectory) {
            null
        } else {
            runCatching { listChildren(context, rootUri, rootDocUri) }.getOrNull()
        }
        if (root == null || rootChildren == null) return ScanResult(false, rootDocUri, null, emptyList(), 1)
        val entries = mutableListOf<ScannedEntry>()
        var errors = 0
        val queue = ArrayDeque<Pair<Uri, String>>()
        queue.add(rootDocUri to "")
        while (queue.isNotEmpty()) {
            val (folderUri, folderPath) = queue.removeFirst()
            val children = if (folderUri == rootDocUri) {
                rootChildren
            } else {
                runCatching { listChildren(context, rootUri, folderUri) }.getOrElse {
                    errors += 1
                    emptyList()
                }
            }
            for (child in children) {
                val relativePath = if (folderPath.isBlank()) child.name else "$folderPath/${child.name}"
                entries.add(child.copy(parentUri = folderUri, relativePath = relativePath))
                if (child.isDirectory) queue.add(child.uri to relativePath)
            }
        }
        return ScanResult(true, rootDocUri, root.name, entries, errors)
    }

    private fun listChildren(context: Context, treeUri: Uri, folderUri: Uri): List<ScannedEntry> {
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(
            treeUri,
            DocumentsContract.getDocumentId(folderUri),
        )
        val projection = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_LAST_MODIFIED,
        )
        val cursor = context.contentResolver.query(childrenUri, projection, null, null, null)
            ?: error("no cursor for $folderUri")
        return cursor.use {
            buildList {
                while (it.moveToNext()) {
                    val id = it.getString(0) ?: continue
                    val name = it.getString(1) ?: continue
                    val mimeType = it.getString(2)
                    add(
                        ScannedEntry(
                            uri = DocumentsContract.buildDocumentUriUsingTree(treeUri, id),
                            parentUri = folderUri,
                            relativePath = name,
                            name = name,
                            isDirectory = mimeType == DocumentsContract.Document.MIME_TYPE_DIR,
                            mimeType = mimeType,
                            lastModified = if (it.isNull(3)) 0L else it.getLong(3),
                        ),
                    )
                }
            }
        }
    }

    /** `createFolder`: false for a blank name, a name already there, or a folder that cannot take it. */
    fun createFolder(context: Context, parentUri: Uri, rawName: String): Boolean {
        val parent = resolveDirectory(context, parentUri) ?: return false
        val name = sanitizeName(rawName)
        if (name.isBlank() || parent.findFile(name) != null) return false
        return runCatching { parent.createDirectory(name) }.getOrNull() != null
    }

    /**
     * A folder's rename: no fallback, a folder is never copied. Through `DocumentsContract.renameDocument`, not the
     * native `fromSingleUri(…).renameTo`: a single-document `DocumentFile` throws from `renameTo` on every provider,
     * so the native manager could never rename a folder (found by `ManagerOperationsTest`, PR 3).
     */
    fun renameFolder(context: Context, sourceUri: Uri, parentUri: Uri, targetName: String): RenameOutcome {
        val parent = resolveDirectory(context, parentUri) ?: return RenameOutcome.FAILED
        if (parent.findFile(targetName) != null) return RenameOutcome.NAME_EXISTS
        val source = DocumentFile.fromSingleUri(context, sourceUri) ?: return RenameOutcome.REMOVED
        if (!source.exists()) return RenameOutcome.REMOVED
        val renamed = runCatching {
            DocumentsContract.renameDocument(context.contentResolver, sourceUri, targetName)
        }.getOrNull()
        return if (renamed != null) RenameOutcome.SUCCESS else RenameOutcome.FAILED
    }

    /**
     * The native `renameFileWithFallback`, unchanged: a provider that refuses the rename gets a copy under the new
     * name and the source deleted; a source that cannot be deleted takes the copy away again, so no duplicate stays.
     */
    fun renameFileWithFallback(context: Context, sourceUri: Uri, parentFolderUri: Uri, targetName: String): RenameOutcome {
        // fromTreeUri throws for a single-document URI rather than returning null (native ClickUp 869f4tpt9).
        val parentFolder = runCatching { DocumentFile.fromTreeUri(context, parentFolderUri) }.getOrNull()
            ?: runCatching { DocumentFile.fromSingleUri(context, parentFolderUri) }.getOrNull()
            ?: return RenameOutcome.FAILED
        if (!parentFolder.exists() || !parentFolder.isDirectory) return RenameOutcome.FAILED
        if (parentFolder.findFile(targetName) != null) return RenameOutcome.NAME_EXISTS

        val sourceDocument = DocumentFile.fromSingleUri(context, sourceUri) ?: return RenameOutcome.FAILED
        if (!sourceDocument.exists() || !sourceDocument.isFile) return RenameOutcome.REMOVED

        if (runCatching { sourceDocument.renameTo(targetName) }.getOrDefault(false)) return RenameOutcome.SUCCESS

        val sourceMimeType = sourceDocument.type ?: mimeTypeOfFileName(sourceDocument.name)
        val targetDocument = parentFolder.createFile(sourceMimeType ?: "application/octet-stream", targetName)
            ?: return RenameOutcome.FAILED
        val copied = runCatching {
            val input = context.contentResolver.openInputStream(sourceUri) ?: error("source_input_stream_not_available")
            input.use { source ->
                val output = context.contentResolver.openOutputStream(targetDocument.uri, "w")
                    ?: error("target_output_stream_not_available")
                output.use { target -> source.copyTo(target) }
            }
        }.isSuccess
        if (!copied) {
            runCatching { targetDocument.delete() }
            return RenameOutcome.FAILED
        }
        if (!runCatching { sourceDocument.delete() }.getOrDefault(false)) {
            runCatching { targetDocument.delete() }
            return RenameOutcome.FAILED
        }
        return RenameOutcome.SUCCESS
    }

    /** The document now named [name] in [parentUri], after a rename. */
    fun findInFolder(context: Context, parentUri: Uri, name: String): DocumentInfo? {
        val document = resolveDirectory(context, parentUri)?.findFile(name) ?: return null
        return DocumentInfo(document.uri, document.type, runCatching { document.lastModified() }.getOrDefault(0L))
    }

    fun delete(context: Context, uri: Uri): DeleteOutcome {
        val document = DocumentFile.fromSingleUri(context, uri) ?: return DeleteOutcome.REMOVED
        if (!document.exists()) return DeleteOutcome.REMOVED
        if (runCatching { document.delete() }.getOrDefault(false)) return DeleteOutcome.SUCCESS
        val stillExists = runCatching { document.exists() }.getOrDefault(true)
        return if (!stillExists) DeleteOutcome.REMOVED else DeleteOutcome.FAILED
    }

    /** `DocumentsContract.moveDocument`; the guards (same folder, into itself) are checked in TypeScript first. */
    fun move(context: Context, sourceUri: Uri, sourceParentUri: Uri, targetUri: Uri): DocumentInfo? {
        val moved = runCatching {
            DocumentsContract.moveDocument(context.contentResolver, sourceUri, sourceParentUri, targetUri)
        }.getOrNull() ?: return null
        val document = DocumentFile.fromSingleUri(context, moved)
        return DocumentInfo(moved, document?.type, document?.lastModified()?.takeIf { it > 0L } ?: System.currentTimeMillis())
    }

    /** A tree URI as the document URI of its root, the form every child's `parentUri` has. */
    fun normalizeDirectoryUri(uri: Uri): Uri {
        if (!DocumentsContract.isTreeUri(uri)) return uri
        return runCatching {
            DocumentsContract.buildDocumentUriUsingTree(uri, DocumentsContract.getTreeDocumentId(uri))
        }.getOrDefault(uri)
    }

    private fun resolveDirectory(context: Context, uri: Uri): DocumentFile? {
        val asTree = runCatching { DocumentFile.fromTreeUri(context, uri) }.getOrNull()
        if (asTree != null && asTree.exists() && asTree.isDirectory) return asTree
        val asSingle = runCatching { DocumentFile.fromSingleUri(context, normalizeDirectoryUri(uri)) }.getOrNull()
        if (asSingle != null && asSingle.exists() && asSingle.isDirectory) return asSingle
        return null
    }

    fun sanitizeName(rawName: String): String = rawName.trim().replace("/", "_")

    private fun mimeTypeOfFileName(name: String?): String? {
        val extension = name?.substringAfterLast('.', "")?.lowercase() ?: return null
        return RecordingFormatOption.entries.firstOrNull { it.extension == extension }?.mimeType
    }
}
