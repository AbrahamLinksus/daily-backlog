package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.IOException
import java.io.OutputStream

private const val PART = ".part"
private const val PACK_END = ".pack.json"
private val NOT_IN_A_NAME = Regex("[\\\\/:*?\"<>|\\p{Cntrl}]")

/** The folder the owner picked for a saved file. */
interface ChosenFolder {
    fun names(): List<String>

    /** A new, empty file; an existing one is never touched. */
    fun create(name: String): NewDocument
}

/** A file this app has just made in a [ChosenFolder]. */
interface NewDocument {
    fun output(): OutputStream

    fun rename(newName: String)

    /** False if the file is still there. */
    fun delete(): Boolean
}

/**
 * Saves a pack as a file. It is first written whole in [scratch], then copied into the chosen
 * folder as `<name>.part` and only then given its name. So a save that fails, or that the end of
 * the app cuts off, leaves no file that looks like a whole pack.
 */
class PackExport(
    private val root: File,
    private val scratch: File,
    private val maxBytes: Long = PackReader.MAX_BYTES,
    /** Hears why a part file stayed behind. Never a name or a path. */
    private val note: (String) -> Unit = {},
) {
    fun export(
        manifest: PackManifest,
        folder: ChosenFolder,
        fileName: String,
    ) {
        StagedPacks.clearLeftovers(scratch)
        val staged = StagedPacks.create(scratch)
        try {
            PackWriter(root, maxBytes).write(manifest, staged)
            put(staged, folder, NOT_IN_A_NAME.replace(fileName, "_"))
        } finally {
            StagedPacks.remove(staged)
        }
    }

    private fun put(
        staged: File,
        folder: ChosenFolder,
        name: String,
    ) {
        val document = folder.create("$name$PART")
        var kept = false
        try {
            document.output().use { output ->
                staged.inputStream().use { it.copyTo(output) }
            }
            document.rename(free(name, folder.names()))
            kept = true
        } finally {
            if (!kept) discard(document)
        }
    }

    /** [name], or with " (2)" and so on before its ending. The phone's storage ignores case. */
    private fun free(
        name: String,
        taken: List<String>,
    ): String {
        val used = taken.map { it.lowercase() }.toSet()
        val ending =
            if (name.endsWith(PACK_END, ignoreCase = true)) name.takeLast(PACK_END.length) else ""
        val base = name.dropLast(ending.length)
        return generateSequence(2) { it + 1 }
            .map { "$base ($it)$ending" }
            .let { sequenceOf(name) + it }
            .first { it.lowercase() !in used }
    }

    /** The save has already failed, and that is the error to report. */
    private fun discard(document: NewDocument) {
        try {
            if (!document.delete()) note("part file left")
        } catch (error: IOException) {
            note("part file left: ${error.javaClass.simpleName}")
        } catch (error: RuntimeException) {
            note("part file left: ${error.javaClass.simpleName}")
        }
    }
}
