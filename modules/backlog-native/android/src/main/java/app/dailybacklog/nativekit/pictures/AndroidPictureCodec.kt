// The androidx library would be a new package; the platform's reader is used for JPEG only.
@file:SuppressLint("ExifInterface")

package app.dailybacklog.nativekit.pictures

import android.annotation.SuppressLint
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.os.Build
import app.dailybacklog.nativekit.logic.Box
import app.dailybacklog.nativekit.logic.PictureCodec
import app.dailybacklog.nativekit.logic.PictureKind
import app.dailybacklog.nativekit.logic.PictureRules
import app.dailybacklog.nativekit.logic.PictureSize
import app.dailybacklog.nativekit.logic.Raster
import java.io.File
import java.io.IOException

private const val QUALITY = 90

/** Android's own picture reading and writing. */
internal object AndroidPictureCodec : PictureCodec {
    override fun bounds(file: File): PictureSize? {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(file.path, options)
        if (options.outWidth <= 0 || options.outHeight <= 0) return null
        return PictureSize(options.outWidth, options.outHeight)
    }

    override fun decode(
        file: File,
        sample: Int,
    ): Raster? {
        val options =
            BitmapFactory.Options().apply {
                inSampleSize = sample
                inPreferredConfig = Bitmap.Config.ARGB_8888
            }
        val bitmap = BitmapFactory.decodeFile(file.path, options) ?: return null
        return BitmapRaster(upright(file, bitmap))
    }

    /** A phone's photo is often stored on its side, with a note saying so. */
    private fun upright(
        file: File,
        bitmap: Bitmap,
    ): Bitmap {
        val turn = turnOf(file) ?: return bitmap
        val turned =
            Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, turn, true)
        if (turned !== bitmap) bitmap.recycle()
        return turned
    }

    private fun turnOf(file: File): Matrix? {
        // Only photos carry the note, and the file is untrusted: nothing else is parsed for it.
        if (PictureRules.kindOf(file) != PictureKind.JPEG) return null
        val orientation =
            try {
                ExifInterface(file.path).getAttributeInt(
                    ExifInterface.TAG_ORIENTATION,
                    ExifInterface.ORIENTATION_NORMAL,
                )
            } catch (_: IOException) {
                return null
            } catch (_: RuntimeException) {
                // Android's parser on a hostile file: the picture is still usable without a note.
                return null
            }
        val (degrees, flip) =
            when (orientation) {
                ExifInterface.ORIENTATION_FLIP_HORIZONTAL -> 0f to true
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f to false
                ExifInterface.ORIENTATION_FLIP_VERTICAL -> 180f to true
                ExifInterface.ORIENTATION_TRANSPOSE -> 90f to true
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f to false
                ExifInterface.ORIENTATION_TRANSVERSE -> 270f to true
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f to false
                else -> return null
            }
        return Matrix().apply {
            postRotate(degrees)
            if (flip) postScale(-1f, 1f)
        }
    }
}

private class BitmapRaster(
    private val bitmap: Bitmap,
) : Raster {
    override val width: Int = bitmap.width
    override val height: Int = bitmap.height

    override fun readRow(
        y: Int,
        row: IntArray,
    ) = bitmap.getPixels(row, 0, width, 0, y, width, 1)

    override fun writeWebp(
        box: Box,
        size: PictureSize,
        target: File,
    ) {
        val cut = Bitmap.createBitmap(bitmap, box.left, box.top, box.width, box.height)
        val scaled = Bitmap.createScaledBitmap(cut, size.width, size.height, true)
        try {
            target.outputStream().use {
                if (!scaled.compress(webp(), QUALITY, it)) throw IOException("not written")
            }
        } finally {
            // Both calls may hand back the bitmap they were given.
            if (scaled !== cut && scaled !== bitmap) scaled.recycle()
            if (cut !== bitmap) cut.recycle()
        }
    }

    override fun release() = bitmap.recycle()

    @Suppress("DEPRECATION")
    private fun webp(): Bitmap.CompressFormat =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            Bitmap.CompressFormat.WEBP_LOSSY
        } else {
            Bitmap.CompressFormat.WEBP
        }
}
