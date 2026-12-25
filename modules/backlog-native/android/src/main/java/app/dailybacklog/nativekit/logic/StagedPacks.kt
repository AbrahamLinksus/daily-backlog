package app.dailybacklog.nativekit.logic

import java.io.File

private const val PREFIX = "backlog-pack-"
private const val ENDING = ".tmp"

/**
 * The whole copies of pack files being saved. One that no running save holds was left by an app
 * that died; it can be up to 40 MB and holds the owner's pictures, so it is removed.
 */
internal object StagedPacks {
    private val inUse = mutableSetOf<File>()

    @Synchronized
    fun create(scratch: File): File =
        File.createTempFile(PREFIX, ENDING, scratch).also { inUse += it }

    @Synchronized
    fun remove(staged: File) {
        staged.delete()
        inUse -= staged
    }

    @Synchronized
    fun clearLeftovers(scratch: File) {
        scratch
            .listFiles()
            .orEmpty()
            .filter { it.name.startsWith(PREFIX) && it.name.endsWith(ENDING) && it !in inUse }
            .forEach { it.delete() }
    }
}
