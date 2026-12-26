package app.dailybacklog.nativekit.logic

import java.io.IOException
import java.io.InputStream
import java.io.OutputStream

/** A listing, loading included, ends within this; a call is given up a little later. */
private const val LISTING_MS = 25_000L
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
    val complete get() = !loading && !failed

    fun close() = onClose()
}

data class FolderListing(
    val files: List<FolderEntry>,
    val complete: Boolean,
)

/** What a storage app does with the documents of a picked folder. Any call can fail or hang. */
interface Documents {
    /** Whether new files can be made in it. Fails if the folder is not there. */
    fun writable(
        folder: String,
        call: FolderCall,
    ): Boolean

    fun page(
        folder: String,
        call: FolderCall,
    ): FolderPage

    /** The address of the new file. The storage app may give it another name. */
    fun create(
        folder: String,
        name: String,
        type: String,
    ): String

    /** The name and type of the document at this address, as they are now. */
    fun entry(
        address: String,
        call: FolderCall,
    ): FolderEntry

    /** Null if the storage app does not say. */
    fun size(
        address: String,
        call: FolderCall,
    ): Long?

    fun input(
        address: String,
        call: FolderCall,
    ): InputStream

    /** Replaces all of the file. */
    fun output(
        address: String,
        call: FolderCall,
    ): OutputStream

    /** False if the file is still there. */
    fun delete(address: String): Boolean
}

/** The backup folder (docs/LLD.md section 10). Files are worked with by address, not by name. */
class BackupFolder(
    private val documents: Documents,
    private val now: () -> Long = { System.nanoTime() / 1_000_000 },
    private val pause: (Long) -> Unit = { Thread.sleep(it) },
) {
    /** Files being written or removed, also by calls that were given up and have not returned. */
    private val unfinished = mutableSetOf<String>()

    fun usable(
        folder: String,
        call: FolderCall = FolderCall(),
    ): Boolean {
        if (!documents.writable(folder, call)) return false
        val page = documents.page(folder, call)
        page.close()
        return !page.failed
    }

    fun list(
        folder: String,
        call: FolderCall = FolderCall(),
    ): FolderListing {
        val until = now() + LISTING_MS
        // A folder that is gone can list as empty, so it is asked for first.
        documents.writable(folder, call)
        val page = latestPage(folder, call, until)
        page.close()
        val files = page.entries.filterNot { it.isFolder }
        return FolderListing(files, complete = page.complete)
    }

    /** A new, empty file of exactly [name]; if it cannot be made, none is left. */
    fun create(
        folder: String,
        name: String,
        call: FolderCall = FolderCall(),
    ): String {
        documents.writable(folder, call)
        call.check()
        val made = documents.create(folder, name, BACKUP_TYPE)
        var kept = false
        try {
            if (documents.entry(made, call).name != name) throw IOException("file not made")
            // Some storage apps hand back the file that has the name already.
            if (!isEmpty(made, call)) throw IOException("file not new")
            kept = true
            return made
        } finally {
            if (!kept) discard(made, call)
        }
    }

    /** Fails while a change to the file is unfinished: what it reads now may not stay. */
    fun read(
        address: String,
        call: FolderCall = FolderCall(),
    ): String {
        if (synchronized(unfinished) { address in unfinished }) throw IOException("file busy")
        return documents.input(address, call).use {
            String(it.readAtMost(MAX_BYTES), Charsets.UTF_8)
        }
    }

    fun write(
        address: String,
        text: String,
        call: FolderCall = FolderCall(),
    ) = changing(address) {
        // Before the open too, as opening empties the file.
        call.check()
        documents.output(address, call).use {
            call.check()
            it.write(text.toByteArray(Charsets.UTF_8))
        }
    }

    /** Removes the file only while it has [name] and is no folder. One already gone is fine. */
    fun remove(
        folder: String,
        address: String,
        name: String,
        call: FolderCall = FolderCall(),
    ) = changing(address) {
        try {
            // Looked up now: since the listing the file may have been renamed or replaced.
            val entry = documents.entry(address, call)
            if (entry.name != name || entry.isFolder) throw IOException("file changed")
            call.check()
            if (!documents.delete(address)) throw IOException("file not removed")
        } catch (error: IOException) {
            if (!isGone(folder, address, call)) throw error
        } catch (error: RuntimeException) {
            if (!isGone(folder, address, call)) throw error
        }
    }

    /** True only if a complete listing of the folder has nothing at the address. */
    private fun isGone(
        folder: String,
        address: String,
        call: FolderCall,
    ): Boolean {
        val page = latestPage(folder, call, now() + LISTING_MS)
        page.close()
        return page.complete && page.entries.none { it.address == address }
    }

    /** Asks again while the folder says it is loading and another answer would be in time. */
    private fun latestPage(
        folder: String,
        call: FolderCall,
        until: Long,
    ): FolderPage {
        call.check()
        var asked = now()
        var page = documents.page(folder, call)
        var took = now() - asked
        var handedOn = false
        try {
            while (page.loading && now() + ASK_AGAIN_MS + took < until) {
                pause(ASK_AGAIN_MS)
                call.check()
                asked = now()
                val next = documents.page(folder, call)
                page.close()
                page = next
                took = now() - asked
            }
            handedOn = true
            return page
        } finally {
            if (!handedOn) page.close()
        }
    }

    private fun <T> changing(
        address: String,
        work: () -> T,
    ): T {
        if (!synchronized(unfinished) { unfinished.add(address) }) throw IOException("file busy")
        try {
            return work()
        } finally {
            synchronized(unfinished) { unfinished.remove(address) }
        }
    }

    private fun isEmpty(
        address: String,
        call: FolderCall,
    ): Boolean =
        documents.size(address, call)?.let { it == 0L }
            ?: documents.input(address, call).use { it.read() < 0 }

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
     * Removes the file [create] has just made, only if it is empty. The failure to make the file
     * is the error to report, so one here is left alone.
     */
    private fun discard(
        made: String,
        call: FolderCall,
    ) {
        try {
            if (isEmpty(made, call)) {
                call.check()
                documents.delete(made)
            }
        } catch (_: IOException) {
            // The file stays.
        } catch (_: RuntimeException) {
            // The same, from a storage app that fails in another way.
        }
    }
}
