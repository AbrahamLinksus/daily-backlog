package app.dailybacklog.nativekit.sounds

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import android.util.Log
import app.dailybacklog.nativekit.logic.SoundFolder
import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.SoundImportResult
import app.dailybacklog.nativekit.logic.SoundProblem
import java.io.IOException
import java.io.InputStream

private const val TAG = "BacklogNative"

/** `SoundTools.save`: the checks of docs/LLD.md section 8.7 on the file the owner picked. */
internal class SoundChecker(
    private val resolver: ContentResolver,
    private val importer: SoundImport,
) {
    /**
     * A file that cannot be read counts as one that cannot be played, whatever the app serving it
     * throws. A wrong [folder] is our own mistake, and is thrown.
     */
    fun save(
        uri: String,
        folder: String,
    ): SoundImportResult {
        require(SoundFolder.isFolder(folder)) { "not a sound folder" }
        return try {
            importer.save(folder) { open(Uri.parse(uri)) }
        } catch (error: IOException) {
            unreadable(error)
        } catch (error: RuntimeException) {
            unreadable(error)
        }
    }

    private fun open(uri: Uri): InputStream = resolver.openInputStream(uri) ?: throw IOException()

    private fun unreadable(error: Exception): SoundImportResult {
        Log.w(TAG, "sound not saved: ${error.javaClass.simpleName}")
        return SoundImportResult.Refused(SoundProblem.NOT_AUDIO)
    }

    companion object {
        fun of(context: Context): SoundChecker {
            val app = context.applicationContext
            return SoundChecker(
                app.contentResolver,
                SoundImport(
                    app.filesDir,
                    note = { Log.w(TAG, it) },
                    decodedMs = SoundDecoder::lengthMs,
                ),
            )
        }
    }
}
