package app.dailybacklog.nativekit.logic

import java.io.ByteArrayOutputStream
import java.io.File

/*
 * A WebP with real RIFF chunks around the made-up picture of MadeUpPictures.kt, so that what a
 * test's codec writes is read as a picture again.
 */

private val ISO = Charsets.ISO_8859_1

/** After the RIFF header, the image chunk's header and the picture's size. */
private const val ALPHA_AT = 28

/** Four bytes, smallest first. */
internal fun le32(value: Long): ByteArray = ByteArray(4) { (value shr (8 * it)).toByte() }

/** [claimed] is the length the header states; [padded] adds the byte after an odd length. */
internal fun chunk(
    name: String,
    data: ByteArray,
    claimed: Long = data.size.toLong(),
    padded: Boolean = true,
): ByteArray {
    val pad = ByteArray(if (padded) data.size % 2 else 0)
    return name.toByteArray(ISO) + le32(claimed) + data + pad
}

internal fun riff(
    vararg chunks: ByteArray,
    claimed: Long? = null,
): ByteArray {
    val body = ByteArrayOutputStream()
    body.write("WEBP".toByteArray(ISO))
    chunks.forEach(body::write)
    return "RIFF".toByteArray(ISO) + le32(claimed ?: body.size().toLong()) + body.toByteArray()
}

/** [flags] as in a real WebP's VP8X chunk: 0x02 animated, 0x04 XMP, 0x08 EXIF. */
internal fun vp8x(flags: Int): ByteArray =
    chunk("VP8X", ByteArray(10).also { it[0] = flags.toByte() })

internal fun picture(
    width: Int = 20,
    height: Int = 20,
    solid: Box? = Box(0, 0, width, height),
): ByteArray {
    val shape = shape(width, height, solid)
    return chunk("VP8L", shape.copyOfRange(32, shape.size))
}

internal fun webp(
    width: Int = 20,
    height: Int = 20,
    solid: Box? = Box(0, 0, width, height),
    flags: Int? = null,
): ByteArray {
    val image = picture(width, height, solid)
    return if (flags == null) riff(image) else riff(vp8x(flags), image)
}

/** As [MadeUpCodec], but what it writes is a [webp] with the drawn pixels. */
internal class WebpCodec(
    private val made: MadeUpCodec = MadeUpCodec(),
) : PictureCodec by made {
    override fun decode(
        file: File,
        sample: Int,
    ): Raster? =
        made.decode(file, sample)?.let { source ->
            object : Raster by source {
                override fun writeWebp(
                    box: Box,
                    size: PictureSize,
                    target: File,
                ) {
                    val bytes = webp(size.width, size.height, null)
                    val row = IntArray(source.width)
                    for (y in 0 until size.height) {
                        source.readRow(box.top + y * box.height / size.height, row)
                        for (x in 0 until size.width) {
                            val alpha = row[box.left + x * box.width / size.width] ushr 24
                            bytes[ALPHA_AT + y * size.width + x] = alpha.toByte()
                        }
                    }
                    target.writeBytes(bytes)
                }
            }
        }
}
