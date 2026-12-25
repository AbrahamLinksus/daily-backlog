package app.dailybacklog.nativekit.pictures

import android.content.ContentResolver
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import app.dailybacklog.nativekit.logic.ChosenFolder
import app.dailybacklog.nativekit.logic.NewDocument
import java.io.IOException
import java.io.OutputStream

/** A type no storage app adds an ending to, so the file gets exactly the name asked for. */
private const val ANY_TYPE = "application/octet-stream"

/**
 * A folder picked in Android's folder picker. The pick itself allows the writing, so no
 * permission is needed.
 */
internal class DocumentFolder(
    private val resolver: ContentResolver,
    private val picked: Uri,
) : ChosenFolder {
    /** A folder inside the picked one is named by a document id, the picked one by the tree's. */
    private val id: String =
        if ("document" in picked.pathSegments) {
            DocumentsContract.getDocumentId(picked)
        } else {
            DocumentsContract.getTreeDocumentId(picked)
        }

    override fun names(): List<String> {
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(picked, id)
        val columns = arrayOf(Document.COLUMN_DISPLAY_NAME)
        val cursor =
            resolver.query(children, columns, null, null, null)
                ?: throw IOException("folder not listed")
        return cursor.use {
            generateSequence { if (it.moveToNext()) it.getString(0).orEmpty() else null }.toList()
        }
    }

    override fun create(name: String): NewDocument {
        val folder = DocumentsContract.buildDocumentUriUsingTree(picked, id)
        val made =
            DocumentsContract.createDocument(resolver, folder, ANY_TYPE, name)
                ?: throw IOException("file not made")
        return PickedDocument(resolver, made)
    }
}

private class PickedDocument(
    private val resolver: ContentResolver,
    private var uri: Uri,
) : NewDocument {
    override fun output(): OutputStream =
        resolver.openOutputStream(uri, "wt") ?: throw IOException("file not opened")

    override fun rename(newName: String) {
        uri = DocumentsContract.renameDocument(resolver, uri, newName)
            ?: throw IOException("file not renamed")
    }

    override fun delete() {
        DocumentsContract.deleteDocument(resolver, uri)
    }
}
