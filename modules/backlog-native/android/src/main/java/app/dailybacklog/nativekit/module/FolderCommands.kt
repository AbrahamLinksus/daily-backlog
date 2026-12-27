package app.dailybacklog.nativekit.module

import android.content.Context
import app.dailybacklog.nativekit.folders.AndroidDocuments
import app.dailybacklog.nativekit.logic.BackupFolder
import app.dailybacklog.nativekit.logic.FolderCall
import app.dailybacklog.nativekit.logic.FolderJson
import app.dailybacklog.nativekit.logic.FolderThreads
import expo.modules.kotlin.exception.CodedException
import java.io.IOException
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executor
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

private const val LIMIT_MS = 30_000L

/**
 * `NativeFolderApi` (src/adapters/native/nativeModule.ts). A storage app may answer late or
 * never, so each call runs on one of a few threads of its own and is given up after a time limit,
 * after which it changes nothing. Other work of the app never waits for it.
 */
internal class FolderCommands(
    private val folder: BackupFolder,
    private val waiting: Executor = waits,
    private val threads: FolderThreads = shared,
    private val limitMs: Long = LIMIT_MS,
) {
    fun check(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(uri, done, failed) { FolderJson.writeUsable(folder.usable(uri, it)) }

    fun list(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(uri, done, failed) { FolderJson.writeListing(folder.list(uri, it)) }

    fun create(
        uri: String,
        name: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(uri, done, failed) { FolderJson.writeMade(folder.create(uri, name, it)) }

    fun read(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(uri, done, failed) { FolderJson.writeText(folder.read(uri, it)) }

    fun write(
        uri: String,
        text: String,
        done: (Unit) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(uri, done, failed) { folder.write(uri, text, it) }

    fun delete(
        folderUri: String,
        uri: String,
        name: String,
        done: (Unit) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(uri, done, failed) { folder.remove(folderUri, uri, name, it) }

    private fun <T : Any> answer(
        uri: String,
        done: (T) -> Unit,
        failed: (CodedException) -> Unit,
        work: (FolderCall) -> T,
    ) = waiting.answer(
        CodedException("ERR_FOLDER", "the folder cannot be used", null),
        done,
        failed,
    ) {
        val call = FolderCall()
        val job = threads.start(uri) { work(call) } ?: throw IOException("folder busy")
        try {
            job.get(limitMs, TimeUnit.MILLISECONDS)
        } catch (error: TimeoutException) {
            call.giveUp()
            throw error
        } catch (error: ExecutionException) {
            throw error.cause ?: error
        }
    }

    companion object {
        private val waits =
            Executors.newCachedThreadPool { Thread(it, "folder-waits").apply { isDaemon = true } }

        private val shared = FolderThreads()

        private var instance: FolderCommands? = null

        /** One for the process: it knows which files a stuck call is still changing. */
        @Synchronized
        fun of(context: Context): FolderCommands =
            instance ?: FolderCommands(
                BackupFolder(AndroidDocuments(context.applicationContext.contentResolver)),
            ).also { instance = it }
    }
}
