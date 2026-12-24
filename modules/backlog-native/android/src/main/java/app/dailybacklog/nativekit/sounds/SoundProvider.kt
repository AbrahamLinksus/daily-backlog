package app.dailybacklog.nativekit.sounds

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.Binder
import android.os.ParcelFileDescriptor
import android.os.Process
import app.dailybacklog.nativekit.logic.SoundCallers
import app.dailybacklog.nativekit.logic.SoundFolder
import app.dailybacklog.nativekit.logic.SoundType
import java.io.File
import java.io.FileNotFoundException

private const val TITLE = "title"
private const val TITLE_TEXT = "Character sound"
private const val READ_ONLY = "read only"

/**
 * Lets Android's sound player read a pack sound at `content://<app>.sounds/<packId>/<hash>`.
 * Exported, so every call checks who is asking. Nothing can be listed, written or deleted.
 */
class SoundProvider : ContentProvider() {
    override fun onCreate(): Boolean = true

    override fun openFile(
        uri: Uri,
        mode: String,
    ): ParcelFileDescriptor {
        requireAllowedCaller()
        if (mode != "r") throw SecurityException(READ_ONLY)
        val file = soundAt(uri) ?: throw FileNotFoundException("no such sound")
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    /** The title only, whatever columns are asked for. */
    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?,
    ): Cursor {
        requireAllowedCaller()
        val cursor = MatrixCursor(arrayOf(TITLE))
        if (soundAt(uri) != null) cursor.addRow(arrayOf(TITLE_TEXT))
        return cursor
    }

    override fun getType(uri: Uri): String? {
        requireAllowedCaller()
        return when (soundAt(uri)?.extension) {
            SoundType.MP3.wire -> "audio/mpeg"
            SoundType.M4A.wire -> "audio/mp4"
            SoundType.OGG.wire -> "audio/ogg"
            SoundType.WAV.wire -> "audio/wav"
            else -> null
        }
    }

    override fun insert(
        uri: Uri,
        values: ContentValues?,
    ): Uri? = throw UnsupportedOperationException(READ_ONLY)

    override fun update(
        uri: Uri,
        values: ContentValues?,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int = throw UnsupportedOperationException(READ_ONLY)

    override fun delete(
        uri: Uri,
        selection: String?,
        selectionArgs: Array<out String>?,
    ): Int = throw UnsupportedOperationException(READ_ONLY)

    private fun soundAt(uri: Uri): File? {
        val root = context?.filesDir ?: return null
        val parts = uri.pathSegments
        return if (parts.size == 2) SoundFolder.find(root, parts[0], parts[1]) else null
    }

    private fun requireAllowedCaller() {
        val uid = Binder.getCallingUid()
        val manager = context?.packageManager
        val allowed =
            SoundCallers.allowed(uid, Process.myUid()) {
                // An app that calls a provider is visible to it, so its packages can be read.
                manager?.getPackagesForUid(uid)?.toList().orEmpty()
            }
        if (!allowed) throw SecurityException("not allowed")
    }
}
