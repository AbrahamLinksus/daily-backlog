package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.InputStream
import java.security.MessageDigest

/**
 * Where pack sounds are kept: `packs/<packId>/sounds/<hash>.<type>` under the app's private
 * folder (docs/LLD.md section 8.7). Only these exact forms are ever turned into a file, so
 * nothing outside a pack's sound folder can be named.
 */
object SoundFolder {
    private const val ID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-" +
        "[0-9a-fA-F]{12}"
    private const val HASH = "[0-9a-f]{64}"
    private val TYPES = SoundType.entries.joinToString("|") { it.wire }
    private val PACK_ID = Regex(ID)
    private val HASH_ONLY = Regex(HASH)
    private val FOLDER = Regex("packs/($ID)/sounds")
    private val FILE = Regex("packs/($ID)/sounds/($HASH)\\.($TYPES)")

    fun isFolder(path: String): Boolean = FOLDER.matches(path)

    /** Null unless [path] has the exact form of a stored sound. */
    fun typeOf(path: String): SoundType? =
        FILE.matchEntire(path)?.let { found ->
            SoundType.entries.find { it.wire == found.groupValues[3] }
        }

    /** Null unless [path] has the exact form of a stored sound named after [hash]. */
    fun stored(
        path: String,
        hash: String,
    ): Sound.Stored? =
        FILE
            .matchEntire(path)
            ?.takeIf { it.groupValues[2] == hash }
            ?.let { Sound.Stored(it.groupValues[1], hash, path) }

    /**
     * The file of [hash] in the pack, or else in another pack: the name is the file's own hash, so
     * it is the same sound. A channel keeps the address it was made with, even once another pack
     * with the same sound has taken it over.
     */
    fun find(
        root: File,
        packId: String,
        hash: String,
    ): File? {
        if (!PACK_ID.matches(packId) || !HASH_ONLY.matches(hash)) return null
        val packs = File(root, "packs")
        val others = packs.list().orEmpty().filter(PACK_ID::matches).sorted()
        return (listOf(packId) + others)
            .asSequence()
            .flatMap { id -> SoundType.entries.map { File(packs, "$id/sounds/$hash.${it.wire}") } }
            .firstOrNull { it.isFile }
    }

    /** The quick check before posting: there, readable and unchanged. Nothing is decoded. */
    fun isIntact(
        root: File,
        sound: Sound.Stored,
    ): Boolean {
        val file = File(root, sound.path)
        return file.isFile && file.inputStream().use(::hashOf) == sound.hash
    }

    private fun hashOf(input: InputStream): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
        while (true) {
            val count = input.read(buffer)
            if (count < 0) return digest.digest().hex()
            digest.update(buffer, 0, count)
        }
    }
}

internal fun ByteArray.hex(): String = joinToString("") { "%02x".format(it) }
