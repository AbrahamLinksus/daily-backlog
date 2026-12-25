package app.dailybacklog.nativekit.module

import android.content.Context
import android.net.Uri
import android.util.Log
import app.dailybacklog.nativekit.logic.ChosenFolder
import app.dailybacklog.nativekit.logic.PackExport
import app.dailybacklog.nativekit.logic.PictureJson
import app.dailybacklog.nativekit.pictures.DocumentFolder
import expo.modules.kotlin.exception.CodedException
import java.util.concurrent.Executor
import java.util.concurrent.Executors

private const val TAG = "BacklogNative"

/**
 * `PictureTools.exportPack` (docs/LLD.md section 13.1). Saves run one at a time on a thread of
 * their own: a cloud folder that hangs holds up later saves, and no other picture work. Stored
 * files are replaced whole, so one read here is never half written.
 */
internal class PackCommands(
    private val export: PackExport,
    private val folders: (String) -> ChosenFolder,
    private val queue: Executor = saveQueue,
) {
    fun export(
        json: String,
        folderUri: String,
        fileName: String,
        done: (Unit) -> Unit,
        failed: (CodedException) -> Unit,
    ) = queue.answer(
        CodedException("ERR_PICTURE", "the pack cannot be saved", null),
        done,
        failed,
    ) {
        val manifest = accepted { PictureJson.readManifest(json) }
        export.export(manifest, folders(folderUri), fileName)
    }

    companion object {
        private val saveQueue =
            Executors.newSingleThreadExecutor { Thread(it, "pack-saves").apply { isDaemon = true } }

        fun of(context: Context): PackCommands {
            val app = context.applicationContext
            val export = PackExport(app.filesDir, app.cacheDir, note = { Log.w(TAG, it) })
            return PackCommands(export, { DocumentFolder(app.contentResolver, Uri.parse(it)) })
        }
    }
}
