package app.dailybacklog.nativekit.folders

import android.content.ContentResolver
import android.content.res.AssetFileDescriptor
import android.database.Cursor
import android.net.Uri
import android.os.CancellationSignal
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import app.dailybacklog.nativekit.logic.Documents
import app.dailybacklog.nativekit.logic.FolderCall
import app.dailybacklog.nativekit.logic.FolderEntry
import app.dailybacklog.nativekit.logic.FolderPage
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/**
 * A folder picked in Android's folder picker, and the files in it, through Android's own document
 * columns. The pick itself allows all of this, so no permission is needed.
 */
internal class AndroidDocuments(
    private val resolver: ContentResolver,
) : Documents {
    override fun writable(
        folder: String,
        call: FolderCall,
    ): Boolean {
        val picked = Uri.parse(folder)
        val document = DocumentsContract.buildDocumentUriUsingTree(picked, idOf(picked))
        return row(document, call, Document.COLUMN_MIME_TYPE, Document.COLUMN_FLAGS) {
            val flags = it.getInt(it.getColumnIndexOrThrow(Document.COLUMN_FLAGS))
            it.text(Document.COLUMN_MIME_TYPE) == Document.MIME_TYPE_DIR &&
                flags and Document.FLAG_DIR_SUPPORTS_CREATE != 0
        }
    }

    override fun page(
        folder: String,
        call: FolderCall,
    ): FolderPage {
        val picked = Uri.parse(folder)
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(picked, idOf(picked))
        val cursor =
            query(
                children,
                call,
                Document.COLUMN_DOCUMENT_ID,
                Document.COLUMN_DISPLAY_NAME,
                Document.COLUMN_MIME_TYPE,
            )
        var handedOn = false
        try {
            val entries =
                generateSequence { if (cursor.moveToNext()) entry(picked, cursor) else null }
                    .toList()
            val extras = cursor.extras
            val page =
                FolderPage(
                    entries,
                    loading = extras?.getBoolean(DocumentsContract.EXTRA_LOADING) == true,
                    failed = extras?.getString(DocumentsContract.EXTRA_ERROR) != null,
                    onClose = cursor::close,
                )
            handedOn = true
            return page
        } finally {
            if (!handedOn) cursor.close()
        }
    }

    override fun create(
        folder: String,
        name: String,
        type: String,
    ): String {
        val picked = Uri.parse(folder)
        val parent = DocumentsContract.buildDocumentUriUsingTree(picked, idOf(picked))
        val made =
            DocumentsContract.createDocument(resolver, parent, type, name)
                ?: throw IOException("file not made")
        return made.toString()
    }

    override fun entry(
        address: String,
        call: FolderCall,
    ): FolderEntry =
        row(Uri.parse(address), call, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE) {
            FolderEntry(
                address,
                it.text(Document.COLUMN_DISPLAY_NAME),
                it.text(Document.COLUMN_MIME_TYPE) == Document.MIME_TYPE_DIR,
            )
        }

    override fun size(
        address: String,
        call: FolderCall,
    ): Long? =
        row(Uri.parse(address), call, Document.COLUMN_SIZE) {
            val column = it.getColumnIndexOrThrow(Document.COLUMN_SIZE)
            if (it.isNull(column)) null else it.getLong(column)
        }

    override fun input(
        address: String,
        call: FolderCall,
    ): InputStream {
        val stream = open(address, "r", call).createInputStream()
        call.onGiveUp(stream::close)
        return stream
    }

    override fun output(
        address: String,
        call: FolderCall,
    ): OutputStream {
        // "wt" truncates: a plain write can leave the end of a longer file behind.
        val file = open(address, "wt", call)
        val stream = file.createOutputStream()
        // Told as a failure, so the storage app need not keep the half that was written.
        call.onGiveUp { file.parcelFileDescriptor.closeWithError("given up") }
        return stream
    }

    private fun open(
        address: String,
        mode: String,
        call: FolderCall,
    ): AssetFileDescriptor =
        resolver.openAssetFileDescriptor(Uri.parse(address), mode, signal(call))
            ?: throw IOException("file not opened")

    private fun signal(call: FolderCall): CancellationSignal =
        CancellationSignal().also { call.onGiveUp(it::cancel) }

    override fun delete(address: String): Boolean =
        DocumentsContract.deleteDocument(resolver, Uri.parse(address))

    /** A folder inside the picked one is named by a document id, the picked one by the tree's. */
    private fun idOf(picked: Uri): String =
        if ("document" in picked.pathSegments) {
            DocumentsContract.getDocumentId(picked)
        } else {
            DocumentsContract.getTreeDocumentId(picked)
        }

    private fun entry(
        picked: Uri,
        cursor: Cursor,
    ): FolderEntry {
        val id = cursor.text(Document.COLUMN_DOCUMENT_ID)
        return FolderEntry(
            DocumentsContract.buildDocumentUriUsingTree(picked, id).toString(),
            cursor.text(Document.COLUMN_DISPLAY_NAME),
            cursor.text(Document.COLUMN_MIME_TYPE) == Document.MIME_TYPE_DIR,
        )
    }

    private fun Cursor.text(column: String): String =
        getString(getColumnIndexOrThrow(column)).orEmpty()

    private fun query(
        uri: Uri,
        call: FolderCall,
        vararg columns: String,
    ): Cursor =
        resolver.query(uri, arrayOf(*columns), null, null, null, signal(call))
            ?: throw IOException("folder not listed")

    /** What [read] makes of the one row about a document. Fails if there is none. */
    private fun <T> row(
        uri: Uri,
        call: FolderCall,
        vararg columns: String,
        read: (Cursor) -> T,
    ): T =
        query(uri, call, *columns).use {
            if (!it.moveToFirst()) throw FileNotFoundException("document not found")
            read(it)
        }
}
