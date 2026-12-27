package app.dailybacklog.nativekit.pictures

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.os.Build
import app.dailybacklog.nativekit.logic.Box
import app.dailybacklog.nativekit.logic.PictureCodec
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

    /**
     * `ImageDecoder` throws on a picture that is cut off or damaged, where `BitmapFactory` hands
     * over the half it could read. It also turns a photo the way its note says.
     */
    override fun decode(
        file: File,
        sample: Int,
    ): Raster? =
        try {
            val source = ImageDecoder.createSource(file)
            val bitmap =
                ImageDecoder.decodeBitmap(source) { decoder, _, _ ->
                    decoder.setTargetSampleSize(sample)
                    // Its pixels are read below, which a hardware bitmap does not allow.
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                }
            BitmapRaster(bitmap)
        } catch (_: IOException) {
            null
        } catch (_: RuntimeException) {
            // Android's decoder on a hostile file.
            null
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
