package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.IOException
import java.io.InputStream

private const val STAGING = ".staging"

data class PackPicture(
    val picture: SavedPicture,
    val mirror: Boolean,
)

data class ImportedPack(
    val name: String,
    val pictures: Map<CharacterState, PackPicture>,
    val sounds: Map<CharacterState, SoundImportResult.Saved>,
    val soundsDropped: Int,
)

/**
 * Turns a pack file into the new folder `packs/<packId>`: pictures in it, sounds in `sounds/`.
 * It either succeeds or removes the folder (docs/LLD.md section 8.5).
 */
class PackImport(
    private val root: File,
    private val pictures: PictureImport,
    private val sounds: SoundImport,
    private val maxBytes: Long = PackReader.MAX_BYTES,
    /** Hears why a sound was dropped. Never a name or a path. */
    private val note: (String) -> Unit = {},
) {
    fun import(
        folder: String,
        open: () -> InputStream,
    ): ImportedPack {
        require(PictureImport.isPackFolder(folder)) { "not a pack folder" }
        val target = File(root, folder)
        require(target.list().isNullOrEmpty()) { "the pack folder is not new" }
        val staging = File(target, STAGING)
        var kept = false
        try {
            if (!staging.mkdirs()) throw IOException("no pack folder")
            val staged = opened(open).thenClose { PackReader(staging, maxBytes).read(it) }
            val result = store(folder, staged)
            kept = true
            return result
        } finally {
            staging.deleteRecursively()
            if (!kept) target.deleteRecursively()
        }
    }

    private fun opened(open: () -> InputStream): InputStream =
        try {
            open()
        } catch (error: IOException) {
            throw PackRefusedException("file not readable", error)
        } catch (error: RuntimeException) {
            throw PackRefusedException("file not readable", error)
        }

    private fun store(
        folder: String,
        staged: StagedPack,
    ): ImportedPack {
        val saved = staged.states.mapNotNull { (state, it) -> picture(folder, state, it) }.toMap()
        val kept = mutableMapOf<CharacterState, SoundImportResult.Saved>()
        var dropped = staged.states.values.count { it.badSound }
        staged.states.forEach { (state, it) ->
            val file = it.sound ?: return@forEach
            val sound = sound(folder, file)
            if (sound == null) dropped++ else kept[state] = sound
        }
        if (saved.isEmpty() && kept.isEmpty()) throw PackRefusedException("nothing usable")
        return ImportedPack(staged.name, saved, kept, dropped)
    }

    private fun picture(
        folder: String,
        state: CharacterState,
        staged: StagedState,
    ): Pair<CharacterState, PackPicture>? {
        val file = staged.image ?: return null
        val saved =
            try {
                pictures.save(file, folder, state.wire, fromPack = true)
            } catch (error: PictureRejectedException) {
                throw PackRefusedException("bad picture", error)
            }
        return state to PackPicture(saved, staged.mirror)
    }

    /**
     * The checks of a chosen sound, section 8.7. Null drops it: the sound is bad. An
     * [IOException] is our own storage failing, so it ends the import.
     */
    private fun sound(
        folder: String,
        file: File,
    ): SoundImportResult.Saved? =
        try {
            sounds.save("$folder/sounds") { file.inputStream() } as? SoundImportResult.Saved
        } catch (error: RuntimeException) {
            note("sound dropped: ${error.javaClass.simpleName}")
            null
        }
}
