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

private const val TAG = "BacklogNative"

/**
 * `PictureTools.exportPack` (docs/LLD.md section 13.1). It runs on the pictures' thread, so no
 * picture changes while it is read.
 */
internal class PackCommands(
    private val export: PackExport,
    private val folders: (String) -> ChosenFolder,
    private val queue: Executor = PictureCommands.queue,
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
        fun of(context: Context): PackCommands {
            val app = context.applicationContext
            val export = PackExport(app.filesDir, app.cacheDir, note = { Log.w(TAG, it) })
            return PackCommands(export, { DocumentFolder(app.contentResolver, Uri.parse(it)) })
        }
    }
}
