package app.dailybacklog.nativekit.module

import android.content.Context
import android.util.Log
import app.dailybacklog.nativekit.logic.PackRefusedException
import app.dailybacklog.nativekit.logic.PictureJson
import app.dailybacklog.nativekit.logic.PictureRejectedException
import app.dailybacklog.nativekit.pictures.PictureFiles
import expo.modules.kotlin.exception.CodedException
import java.util.concurrent.Executor
import java.util.concurrent.Executors

private const val TAG = "BacklogNative"

/**
 * `PictureTools` (docs/LLD.md section 13.1): each call returns at once and answers with JSON
 * text. They run one at a time on a thread of their own: only one large picture is in memory,
 * and a slow file never holds up a publish.
 */
internal class PictureCommands(
    private val files: PictureFiles,
    private val queue: Executor = PictureCommands.queue,
) {
    fun inspect(
        uri: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { PictureJson.writeReport(files.inspect(uri)) }

    fun save(
        uri: String,
        folder: String,
        name: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { PictureJson.writeSaved(files.save(uri, folder, name)) }

    fun importPack(
        uri: String,
        folder: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { PictureJson.writePack(files.importPack(uri, folder)) }

    fun includedPacks(
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(done, failed) { PictureJson.writeIncluded(files.includedPacks()) }

    private fun answer(
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
        work: () -> String,
    ) = queue.answer(
        CodedException("ERR_PICTURE", "the picture or pack cannot be stored", null),
        done,
        failed,
    ) { refusing(work) }

    private fun refusing(work: () -> String): String =
        try {
            work()
        } catch (error: PackRefusedException) {
            Log.w(TAG, "pack refused: ${error.message}")
            throw CodedException("ERR_NOT_A_PACK", "not a character pack", null)
        } catch (error: PictureRejectedException) {
            Log.w(TAG, "picture refused: ${error.message}")
            throw CodedException("ERR_BAD_PICTURE", "the picture cannot be used", null)
        }

    companion object {
        /** The one thread of the pictures, shared with [PackCommands]. */
        val queue: Executor =
            Executors.newSingleThreadExecutor { Thread(it, "pictures").apply { isDaemon = true } }

        fun of(context: Context): PictureCommands = PictureCommands(PictureFiles.of(context))
    }
}
