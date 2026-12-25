package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING

private const val NEW = ".new-"
private const val OLD = ".old-"

/** A file to put at [target], written by [fill]. */
internal class NewFile(
    val target: File,
    val fill: (File) -> Unit,
)

private class Move(
    val target: File,
    val temporary: File,
    var backup: File? = null,
)

/**
 * Puts [files], all in [folder], in place together. All are written under temporary names before
 * any is renamed, and a rename replaces its target in one step. If a later rename fails, the
 * targets renamed before it get their old content back. Only the app being killed between two
 * renames can leave a new file beside an old one.
 */
internal object FileSwap {
    fun replace(
        folder: File,
        files: List<NewFile>,
    ) {
        val made = !folder.exists()
        if (!folder.isDirectory && !folder.mkdirs()) throw IOException("no pack folder")
        removeLeftovers(folder)
        val moves = mutableListOf<Move>()
        var kept = false
        try {
            files.forEach {
                val move = Move(it.target, File.createTempFile(NEW, ".tmp", folder))
                moves += move
                it.fill(move.temporary)
            }
            // The last one needs no backup: nothing can fail after its rename.
            moves.dropLast(1).forEach { backUp(folder, it) }
            rename(moves)
            kept = true
        } finally {
            moves.forEach {
                it.temporary.delete()
                it.backup?.delete()
            }
            // Only an empty folder can be deleted.
            if (!kept && made) folder.delete()
        }
    }

    private fun backUp(
        folder: File,
        move: Move,
    ) {
        if (!move.target.isFile) return
        val backup = File.createTempFile(OLD, ".tmp", folder)
        move.backup = backup
        move.target.copyTo(backup, overwrite = true)
    }

    private fun rename(moves: List<Move>) {
        var done = 0
        try {
            moves.forEach {
                move(it.temporary, it.target)
                done++
            }
        } finally {
            if (done < moves.size) moves.take(done).forEach(::putBack)
        }
    }

    private fun putBack(move: Move) {
        val backup = move.backup
        if (backup == null) move.target.delete() else move(backup, move.target)
    }

    private fun move(
        from: File,
        to: File,
    ) {
        Files.move(from.toPath(), to.toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
    }

    /** Left by the app being killed. Calls run one at a time, so none is in use. */
    private fun removeLeftovers(folder: File) {
        folder
            .listFiles()
            .orEmpty()
            .filter { it.name.startsWith(NEW) || it.name.startsWith(OLD) }
            .forEach { it.delete() }
    }
}
