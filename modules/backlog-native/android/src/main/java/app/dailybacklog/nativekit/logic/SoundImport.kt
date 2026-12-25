package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.security.MessageDigest
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

enum class SoundType(
    override val wire: String,
    /** How the sound is named in a pack file (docs/LLD.md section 8.7). */
    val mimeType: String,
) : Wired {
    MP3("mp3", "audio/mpeg"),
    M4A("m4a", "audio/mp4"),
    OGG("ogg", "audio/ogg"),
    WAV("wav", "audio/wav"),
}

enum class SoundProblem(
    override val wire: String,
) : Wired {
    NOT_AUDIO("not_audio"),
    TOO_LARGE("too_large"),
    TOO_LONG("too_long"),
}

sealed interface SoundImportResult {
    data class Saved(
        val file: String,
        val hash: String,
        val type: SoundType,
        val bytes: Long,
        val durationMs: Long,
    ) : SoundImportResult

    data class Refused(
        val problem: SoundProblem,
    ) : SoundImportResult
}

private class Copy(
    val bytes: Long,
    val hash: String,
)

/**
 * Copies a chosen file into a pack's sound folder, checking it in the order of docs/LLD.md section
 * 8.7: size, type, playable, length. The file is untrusted: it is named after its own hash, and a
 * refused or half copied one is removed. The pack size check needs the whole pack, so it is the
 * caller's.
 *
 * Another app serves the file, so opening, copying and decoding run on [workers] under [limitMs].
 * Whatever is given up is refused as unplayable, and only the calling thread ever stores a file.
 */
class SoundImport(
    private val root: File,
    private val limitMs: Long = LIMIT_MS,
    private val workers: SoundWorkers = SoundWorkers.shared,
    /** Hears why a file was given up. Never a name or a path. */
    private val note: (String) -> Unit = {},
    private val decodedMs: (File) -> Long?,
) {
    /** [folder] is `packs/<packId>/sounds`; [open] gives the chosen file. */
    fun save(
        folder: String,
        open: () -> InputStream,
    ): SoundImportResult {
        require(SoundFolder.isFolder(folder)) { "not a sound folder" }
        val target = File(root, folder)
        val made = generateSequence(target) { it.parentFile }.takeWhile { !it.exists() }.toList()
        if (!target.isDirectory && !target.mkdirs()) throw IOException("no sound folder")
        removeLeftovers(target)
        val temporary = File.createTempFile(TEMPORARY, ".tmp", target)
        var kept = false
        try {
            val result = check(folder, temporary, open)
            kept = result is SoundImportResult.Saved
            return result
        } finally {
            temporary.delete()
            // Only empty folders can be deleted, and only those made here are tried.
            if (!kept) made.forEach { it.delete() }
        }
    }

    private fun check(
        folder: String,
        temporary: File,
        open: () -> InputStream,
    ): SoundImportResult {
        val chosen = ChosenFile(open)
        val result =
            temporary.outputStream().use { output ->
                await(chosen) { examine(folder, temporary, output, chosen) }
            }
        if (result is SoundImportResult.Saved) store(temporary, File(root, result.file))
        return result
    }

    private fun await(
        chosen: ChosenFile,
        work: () -> SoundImportResult,
    ): SoundImportResult {
        val job = workers.start(work) ?: return givenUp("no free thread")
        return try {
            job.get(limitMs, TimeUnit.MILLISECONDS)
        } catch (_: TimeoutException) {
            job.cancel(true)
            chosen.giveUp()
            givenUp("time limit")
        } catch (error: ExecutionException) {
            // An Error, such as out of memory on a bad file, is a refusal like any other.
            val cause = error.cause
            if (cause is Exception) throw cause
            givenUp(cause?.javaClass?.simpleName ?: "unknown error")
        }
    }

    private fun givenUp(reason: String): SoundImportResult {
        note("sound not read: $reason")
        return refused(SoundProblem.NOT_AUDIO)
    }

    /** Runs on a worker, and writes to [output] and nowhere else. */
    private fun examine(
        folder: String,
        temporary: File,
        output: OutputStream,
        chosen: ChosenFile,
    ): SoundImportResult {
        val copy =
            chosen.open().use { copy(it, output) } ?: return refused(SoundProblem.TOO_LARGE)
        val type = typeOf(temporary) ?: return refused(SoundProblem.NOT_AUDIO)
        val length = decodedMs(temporary) ?: return refused(SoundProblem.NOT_AUDIO)
        if (length > MAX_MS) return refused(SoundProblem.TOO_LONG)
        val file = "$folder/${copy.hash}.${type.wire}"
        return SoundImportResult.Saved(file, copy.hash, type, copy.bytes, length)
    }

    /** Same name means same content, unless the old copy was damaged: replace it either way. */
    private fun store(
        temporary: File,
        target: File,
    ) {
        if (temporary.renameTo(target)) return
        target.delete()
        if (!temporary.renameTo(target)) throw IOException("sound not stored")
    }

    /** Null as soon as more than [MAX_BYTES] have been read. */
    private fun copy(
        input: InputStream,
        output: OutputStream,
    ): Copy? {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        var total = 0L
        while (true) {
            val count = input.read(buffer)
            if (count < 0) return Copy(total, digest.digest().hex())
            total += count
            if (total > MAX_BYTES) return null
            digest.update(buffer, 0, count)
            output.write(buffer, 0, count)
        }
    }

    /** By the first bytes only: the name and the stated type are not trusted. */
    private fun typeOf(file: File): SoundType? {
        val head = ByteArray(HEAD)
        val count = file.inputStream().use { it.read(head) }
        if (count < HEAD) return null
        val text = String(head, Charsets.ISO_8859_1)
        return when {
            text.startsWith("ID3") || isMp3Frame(head) -> SoundType.MP3
            text.startsWith("ftyp", startIndex = 4) -> SoundType.M4A
            text.startsWith("OggS") -> SoundType.OGG
            text.startsWith("RIFF") && text.startsWith("WAVE", startIndex = 8) -> SoundType.WAV
            else -> null
        }
    }

    /** An MPEG audio frame of layer III: eleven set bits, a real version, layer bits 01. */
    private fun isMp3Frame(head: ByteArray): Boolean {
        val first = head[0].toInt() and 0xFF
        val second = head[1].toInt() and 0xFF
        return first == 0xFF &&
            second and 0xE0 == 0xE0 &&
            second and 0x18 != 0x08 &&
            second and 0x06 == 0x02
    }

    /** A copy cut short by the app being closed. Calls run one at a time, so none is in use. */
    private fun removeLeftovers(folder: File) {
        folder
            .listFiles()
            .orEmpty()
            .filter { it.name.startsWith(TEMPORARY) }
            .forEach { it.delete() }
    }

    private fun refused(problem: SoundProblem) = SoundImportResult.Refused(problem)

    companion object {
        const val MAX_BYTES = 2_000_000L

        /** Ten seconds, and 0.1 s for the padding encoders add. */
        const val MAX_MS = 10_100L

        /** For opening, copying and decoding together; a file may first have to be fetched. */
        const val LIMIT_MS = 15_000L
        private const val HEAD = 12
        private const val TEMPORARY = ".new-"
    }
}
