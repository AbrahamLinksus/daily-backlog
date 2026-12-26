package app.dailybacklog.nativekit.logic

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

internal const val MADE_UP_FOLDER = "content://made.up.cloud/tree/a1"

/** One folder of a storage app, in memory, with the ways it can misbehave. */
internal class FakeDocuments : Documents {
    private class Entry(
        var name: String,
        var bytes: ByteArray,
        var isFolder: Boolean,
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
    var deletes = 0

    /** What a "new" file already holds, as when a storage app hands back an old one. */
    var createsWith = ""
    var opened = 0
    var closed = 0

    /** Run inside the call, where a real storage app can hang or a caller give up. */
    var onWritable: () -> Unit = {}
    var onPage: () -> Unit = {}
    var onCreate: () -> Unit = {}
    var onEntry: () -> Unit = {}
    var onOutput: () -> Unit = {}
    var onDelete: () -> Unit = {}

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

    fun rename(
        address: String,
        name: String,
    ) {
        entry(address).name = name
    }

    fun turnIntoFolder(address: String) {
        entry(address).isFolder = true
    }

    fun vanish(address: String) {
        disk.remove(address)
    }

    fun texts(): List<String> = disk.values.filterNot { it.isFolder }.map { String(it.bytes) }

    fun names(): List<String> = disk.values.map { it.name }

    override fun writable(
        folder: String,
        call: FolderCall,
    ): Boolean {
        onWritable()
        if (gone) throw IOException("made up")
        return !readOnly
    }

    override fun page(
        folder: String,
        call: FolderCall,
    ): FolderPage {
        onPage()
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
        onCreate()
        lastType = type
        return add(renamesTo ?: name, createsWith)
    }

    override fun entry(
        address: String,
        call: FolderCall,
    ): FolderEntry {
        onEntry()
        if (cannotTellName) throw IOException("made up")
        val entry = entry(address)
        return FolderEntry(address, entry.name, entry.isFolder)
    }

    override fun size(
        address: String,
        call: FolderCall,
    ): Long? = if (sizeUnknown) null else entry(address).bytes.size.toLong()

    override fun input(
        address: String,
        call: FolderCall,
    ): InputStream = entry(address).bytes.inputStream()

    /** As "wt" does: opening empties the file, and closing keeps what was written. */
    override fun output(
        address: String,
        call: FolderCall,
    ): OutputStream {
        val entry = entry(address)
        onOutput()
        entry.bytes = ByteArray(0)
        opened++
        return object : ByteArrayOutputStream() {
            override fun close() {
                entry.bytes = toByteArray()
                closed++
            }
        }
    }

    override fun delete(address: String): Boolean {
        onDelete()
        deletes++
        entry(address)
        if (!refusesToDelete) disk.remove(address)
        return !refusesToDelete
    }

    private fun entry(address: String) = disk[address] ?: throw IOException("made up")
}
