package app.dailybacklog.nativekit.pictures

import android.content.ContentResolver
import android.net.Uri
import android.provider.DocumentsContract
import app.dailybacklog.nativekit.folders.AndroidDocuments
import app.dailybacklog.nativekit.logic.ChosenFolder
import app.dailybacklog.nativekit.logic.FolderCall
import app.dailybacklog.nativekit.logic.NewDocument
import java.io.IOException
import java.io.OutputStream

/** A type no storage app adds an ending to, so the file gets exactly the name asked for. */
private const val ANY_TYPE = "application/octet-stream"

/** The folder a pack is saved to, picked in Android's folder picker. */
internal class DocumentFolder(
    private val resolver: ContentResolver,
    picked: Uri,
) : ChosenFolder {
    private val documents = AndroidDocuments(resolver)
    private val folder = picked.toString()

    override fun names(): List<String> {
        val page = documents.page(folder, FolderCall())
        page.close()
        return page.entries.map { it.name }
    }

    override fun create(name: String): NewDocument =
        PickedDocument(resolver, documents, documents.create(folder, name, ANY_TYPE))
}

private class PickedDocument(
    private val resolver: ContentResolver,
    private val documents: AndroidDocuments,
    private var address: String,
) : NewDocument {
    override fun output(): OutputStream = documents.output(address, FolderCall())

    override fun rename(newName: String) {
        val renamed =
            DocumentsContract.renameDocument(resolver, Uri.parse(address), newName)
                ?: throw IOException("file not renamed")
        address = renamed.toString()
    }

    override fun delete(): Boolean = documents.delete(address)
}
