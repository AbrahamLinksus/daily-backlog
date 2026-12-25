package app.dailybacklog.nativekit.logic

import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** How long a folder that says it is still loading is given, and how often it is asked. */
private const val LOADING_MS = 20_000L
private const val ASK_AGAIN_MS = 500L
private const val MAX_BYTES = 10 * 1024 * 1024
private const val BACKUP_TYPE = "application/json"

/** One entry of a folder, as Android's document columns give it. */
data class FolderEntry(
    val address: String,
    val name: String,
    val isFolder: Boolean,
)

/** One answer of a folder to "what is in you". Some answer before they have everything. */
class FolderPage(
    val entries: List<FolderEntry>,
    val loading: Boolean,
    val failed: Boolean,
    /** Held open while waiting, as a storage app may stop loading once nobody listens. */
    private val onClose: () -> Unit,
) {
    fun close() = onClose()
}

data class FolderListing(
    val files: List<FolderEntry>,
    val complete: Boolean,
)

/** What a storage app does with the documents of a picked folder. Any call can fail or hang. */
interface Documents {
    /** Whether new files can be made in it. Fails if the folder is not there. */
    fun writable(folder: String): Boolean

    fun page(folder: String): FolderPage

    /** The address of the new file. The storage app may give it another name. */
    fun create(
        folder: String,
        name: String,
        type: String,
    ): String

    fun name(address: String): String

    /** Null if the storage app does not say. */
    fun size(address: String): Long?

    fun input(address: String): InputStream

    /** Replaces all of the file. */
    fun output(address: String): OutputStream

    /** False if the file is still there. */
    fun delete(address: String): Boolean
}

/** The backup folder (docs/LLD.md section 10). Files are worked with by address, not by name. */
class BackupFolder(
    private val documents: Documents,
    private val now: () -> Long = { System.nanoTime() / 1_000_000 },
    private val pause: (Long) -> Unit = { Thread.sleep(it) },
) {
    fun usable(folder: String): Boolean {
        if (!documents.writable(folder)) return false
        val page = documents.page(folder)
        page.close()
        return !page.failed
    }

    fun list(folder: String): FolderListing {
        // A folder that is gone can list as empty, so it is asked for first.
        documents.writable(folder)
        val until = now() + LOADING_MS
        var page = documents.page(folder)
        try {
            while (page.loading && now() < until) {
                pause(ASK_AGAIN_MS)
                val next = documents.page(folder)
                page.close()
                page = next
            }
            val files = page.entries.filterNot { it.isFolder }
            return FolderListing(files, complete = !page.loading && !page.failed)
        } finally {
            page.close()
        }
    }

    /** A new, empty file of exactly [name]; if it cannot be made, none is left. */
    fun create(
        folder: String,
        name: String,
    ): String {
        documents.writable(folder)
        val made = documents.create(folder, name, BACKUP_TYPE)
        var kept = false
        try {
            if (documents.name(made) != name) throw IOException("file not made")
            kept = true
            return made
        } finally {
            if (!kept) discard(made)
        }
    }

    fun read(address: String): String =
        documents.input(address).use {
            String(it.readAtMost(MAX_BYTES), Charsets.UTF_8)
        }

    fun write(
        address: String,
        text: String,
    ) = documents.output(address).use { it.write(text.toByteArray(Charsets.UTF_8)) }

    fun remove(address: String) {
        if (!documents.delete(address)) throw IOException("file not removed")
    }

    private fun InputStream.readAtMost(limit: Int): ByteArray {
        val bytes = java.io.ByteArrayOutputStream()
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        while (true) {
            val count = read(buffer)
            if (count < 0) return bytes.toByteArray()
            if (bytes.size() + count > limit) throw IOException("file too large")
            bytes.write(buffer, 0, count)
        }
    }

    /**
     * Removes the file [create] has just made under another name, unless it has something in it.
     * The failure to make the file is the error to report, so one here is left alone.
     */
    private fun discard(made: String) {
        try {
            if ((documents.size(made) ?: 0L) == 0L) documents.delete(made)
        } catch (_: IOException) {
            // An empty file stays. Its name is not one of ours.
        } catch (_: RuntimeException) {
            // The same, from a storage app that fails in another way.
        }
    }
}
