package app.dailybacklog.nativekit.module

import android.content.Context
import android.util.Log
import app.dailybacklog.nativekit.logic.SoundJson
import app.dailybacklog.nativekit.sounds.SoundChecker
import app.dailybacklog.nativekit.sounds.SoundPreview
import expo.modules.kotlin.exception.CodedException
import java.util.concurrent.Executor
import java.util.concurrent.Executors

private const val TAG = "BacklogNative"

/** `SoundTools` (docs/LLD.md section 13.1): each call takes and gives JSON text. */
internal class SoundCommands(
    private val context: Context,
    private val checker: SoundChecker,
    private val saves: Executor = saveQueue,
    private val previews: Executor = previewQueue,
) {
    /**
     * Returns at once. [folder] is `packs/<packId>/sounds`, under the app's private folder. Saves
     * run one at a time on their own thread, so a slow file never holds up a publish or the
     * reading of taps, which share the module's thread.
     */
    fun save(
        uri: String,
        folder: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(saves, "the sound cannot be saved", done, failed) {
        SoundJson.writeImport(checker.save(uri, folder))
    }

    /** Returns at once: preparing a player may be slow, and has a thread of its own. */
    fun play(
        json: String,
        done: (String) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(previews, "the sound cannot be played", done, failed) {
        val sound = accepted { SoundJson.readSound(json) }
        SoundJson.writePlayed(SoundPreview.play(context, sound))
    }

    /** After any [play] still waiting, on the same thread. */
    fun stop(
        done: (Unit) -> Unit,
        failed: (CodedException) -> Unit,
    ) = answer(previews, "the sound cannot be stopped", done, failed) { SoundPreview.stop() }

    /**
     * Runs [work] on [queue] and always answers, once. An uncaught throwable there, an Error too,
     * would end the app and leave the caller waiting.
     */
    private fun <T : Any> answer(
        queue: Executor,
        problem: String,
        done: (T) -> Unit,
        failed: (CodedException) -> Unit,
        work: () -> T,
    ) = queue.execute {
        var refusal = CodedException("ERR_SOUND", problem, null)
        val result =
            try {
                work()
            } catch (error: CodedException) {
                refusal = error
                null
            } catch (error: Throwable) {
                // By type only: the message could name the owner's file.
                Log.w(TAG, "$problem: ${error.javaClass.simpleName}")
                null
            }
        if (result == null) failed(refusal) else done(result)
    }

    companion object {
        private val saveQueue = queue("sound-saves")
        private val previewQueue = queue("sound-preview")

        private fun queue(name: String) =
            Executors.newSingleThreadExecutor { Thread(it, name).apply { isDaemon = true } }

        /** When the module goes: never waits for a player that is stuck. */
        fun stopPreview() = previewQueue.execute { SoundPreview.stop() }

        fun of(context: Context): SoundCommands {
            val app = context.applicationContext
            return SoundCommands(app, SoundChecker.of(app))
        }
    }
}
