package app.dailybacklog.nativekit.logic

import java.io.ByteArrayOutputStream
import java.io.DataOutputStream
import java.io.File
import java.util.Base64

/*
 * Plain shapes and tones made here. A made-up picture is a PNG signature, its size, and one byte of
 * alpha for each pixel; [MadeUpCodec] reads it where Android would read a real picture.
 */

internal const val PACK_ID = "00000000-0000-4000-8000-000000000001"
internal const val PACK_FOLDER = "packs/$PACK_ID"

private const val PNG_HEAD = "\u0089PNG\r\n\u001a\n"

/** A [width] by [height] picture, see-through except for the [solid] rectangle. */
internal fun shape(
    width: Int = 20,
    height: Int = 20,
    solid: Box? = Box(5, 5, 10, 10),
    head: ByteArray = PNG_HEAD.toByteArray(Charsets.ISO_8859_1),
    carried: Int = width * height,
): ByteArray {
    val bytes = ByteArrayOutputStream()
    DataOutputStream(bytes).apply {
        write(head)
        write(ByteArray(32 - head.size))
        writeInt(width)
        writeInt(height)
        val alpha = ByteArray(carried)
        solid?.let { box ->
            for (y in box.top until box.top + box.height) {
                for (x in box.left until box.left + box.width) alpha[y * width + x] = -1
            }
        }
        write(alpha)
    }
    return bytes.toByteArray()
}

/** A plain silent WAV header and [size] bytes in all. */
internal fun tone(size: Int = 100): ByteArray =
    ByteArray(size).also { "RIFF\u0000\u0000\u0000\u0000WAVE".toByteArray().copyInto(it) }

internal fun dataUrl(
    bytes: ByteArray,
    type: String = "image/png",
): String = "data:$type;base64,${Base64.getEncoder().encodeToString(bytes)}"

/** Where a made-up picture's size is: in a WebP, at the start of its image chunk. */
private fun sizeAt(bytes: ByteArray): Int? {
    val text = String(bytes, Charsets.ISO_8859_1)
    if (!text.startsWith("RIFF")) return 32
    return text.indexOf("VP8L").takeIf { it >= 0 }?.plus(8)
}

/** Writes what it was asked to draw, so that a test can read it back. */
internal class MadeUpCodec : PictureCodec {
    val samples = mutableListOf<Int>()

    override fun bounds(file: File): PictureSize? {
        val bytes = file.readBytes()
        val start = sizeAt(bytes) ?: return null
        if (bytes.size < start + 8) return null
        fun number(at: Int) = (at until at + 4).fold(0) { sum, i -> sum * 256 + (bytes[i].toInt() and 0xFF) }
        return PictureSize(number(start), number(start + 4))
    }

    override fun decode(
        file: File,
        sample: Int,
    ): Raster? {
        samples += sample
        val size = bounds(file) ?: return null
        val bytes = file.readBytes()
        val alphaAt = requireNotNull(sizeAt(bytes)) + 8
        if (bytes.size - alphaAt < size.width * size.height) return null
        return object : Raster {
            override val width = size.width / sample
            override val height = size.height / sample

            override fun readRow(
                y: Int,
                row: IntArray,
            ) {
                for (x in 0 until width) {
                    val alpha = bytes[alphaAt + y * sample * size.width + x * sample].toInt() and 0xFF
                    row[x] = alpha shl 24
                }
            }

            override fun writeWebp(
                box: Box,
                size: PictureSize,
                target: File,
            ) = target.writeText("${box.left},${box.top},${box.width},${box.height} ${size.width}x${size.height}")
        }
    }
}
