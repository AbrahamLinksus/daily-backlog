package app.dailybacklog.nativekit.module

import android.content.Context
import app.dailybacklog.nativekit.folders.AndroidDocuments
import app.dailybacklog.nativekit.logic.BackupFolder
import app.dailybacklog.nativekit.logic.FolderJson
import app.dailybacklog.nativekit.logic.SoundWorkers
import expo.modules.kotlin.exception.CodedException
import java.io.IOException
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

private const val THREADS = 4
private const val LIMIT_MS = 30_000L

/**
 * `NativeFolderApi` (src/adapters/native/nativeModule.ts). A storage app may answer late or
 * never, so each call runs on one of a few threads of its own and is given up after a time limit.
 * A stuck one stays taken until it returns; other work of the app never waits for it.
 */
internal class FolderCommands(
    private val folder: BackupFolder,
    private val waiting: Executor = waits,
    private val workers: SoundWorkers = threads,
    private val limitMs: Long = LIMIT_MS,
) {
    fun check(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { FolderJson.writeUsable(folder.usable(uri)) }

    fun list(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { FolderJson.writeListing(folder.list(uri)) }

    fun create(
        uri: String,
        name: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { FolderJson.writeMade(folder.create(uri, name)) }

    fun read(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { FolderJson.writeText(folder.read(uri)) }

    fun write(
        uri: String,
        text: String,
        done: (Unit) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { folder.write(uri, text) }

    fun delete(
        uri: String,
        done: (Unit) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { folder.remove(uri) }

    private fun <T : Any> answer(
        done: (T) -> Unit,
        failed: (CodedException) -> Unit,
        work: () -> T,
    ) = waiting.answer(
        CodedException("ERR_FOLDER", "the folder cannot be used", null),
        done,
        failed,
    ) {
        val job = workers.start(work) ?: throw IOException("folder busy")
        try {
            job.get(limitMs, TimeUnit.MILLISECONDS)
        } catch (error: ExecutionException) {
            throw error.cause ?: error
        }
    }

    companion object {
        private val waits =
            Executors.newCachedThreadPool { Thread(it, "folder-waits").apply { isDaemon = true } }

        /** The same bounded workers as for chosen sound files, in a set of their own. */
        private val threads = SoundWorkers(THREADS)

        fun of(context: Context): FolderCommands {
            val documents = AndroidDocuments(context.applicationContext.contentResolver)
            return FolderCommands(BackupFolder(documents))
        }
    }
}
