package app.dailybacklog.nativekit.logic

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

internal const val MADE_UP_FOLDER = "content://made.up.cloud/tree/a1"

/** One folder of a storage app, in memory, with the ways it can misbehave. */
internal class FakeDocuments : Documents {
    private class Entry(
        val name: String,
        var bytes: ByteArray,
        val isFolder: Boolean,
    )

    private val disk = linkedMapOf<String, Entry>()
    private var made = 0

    var readOnly = false
    var gone = false

    /** This many answers still say "loading" and hold only the first entry. */
    var loadingAnswers = 0
    var saysItFailed = false

    /** What a new file is called instead of the name asked for. */
    var renamesTo: String? = null
    var sizeUnknown = false
    var cannotTellName = false
    var refusesToDelete = false
    var queries = 0
    var open = 0
    var lastType = ""

    fun add(
        name: String,
        text: String = "",
        isFolder: Boolean = false,
    ): String {
        made++
        val address = "content://made.up.cloud/document/$made"
        disk[address] = Entry(name, text.toByteArray(), isFolder)
        return address
    }

    fun texts(): List<String> = disk.values.filterNot { it.isFolder }.map { String(it.bytes) }

    fun names(): List<String> = disk.values.map { it.name }

    override fun writable(folder: String): Boolean {
        if (gone) throw IOException("made up")
        return !readOnly
    }

    override fun page(folder: String): FolderPage {
        queries++
        open++
        val loading = loadingAnswers > 0
        if (loading) loadingAnswers--
        val entries = disk.map { (address, it) -> FolderEntry(address, it.name, it.isFolder) }
        return FolderPage(if (loading) entries.take(1) else entries, loading, saysItFailed) {
            open--
        }
    }

    override fun create(
        folder: String,
        name: String,
        type: String,
    ): String {
        lastType = type
        return add(renamesTo ?: name)
    }

    override fun name(address: String): String {
        if (cannotTellName) throw IOException("made up")
        return entry(address).name
    }

    override fun size(address: String): Long? =
        if (sizeUnknown) null else entry(address).bytes.size.toLong()

    override fun input(address: String): InputStream = entry(address).bytes.inputStream()

    override fun output(address: String): OutputStream {
        val entry = entry(address)
        return object : ByteArrayOutputStream() {
            override fun close() {
                entry.bytes = toByteArray()
            }
        }
    }

    override fun delete(address: String): Boolean {
        entry(address)
        if (!refusesToDelete) disk.remove(address)
        return !refusesToDelete
    }

    private fun entry(address: String) = disk[address] ?: throw IOException("made up")
}
