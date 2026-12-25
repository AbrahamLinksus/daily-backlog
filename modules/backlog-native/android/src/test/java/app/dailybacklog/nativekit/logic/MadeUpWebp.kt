package app.dailybacklog.nativekit.logic

import java.io.File

/*
 * The made-up picture of MadeUpPictures.kt under a WebP's first bytes, so that what a test's codec
 * writes is read as a picture again.
 */

private val ISO = Charsets.ISO_8859_1
private const val ALPHA_AT = 40

private val STILL_HEAD = "RIFF\u0000\u0000\u0000\u0000WEBPVP8L".toByteArray(ISO)

/** [flags] as in a real WebP's VP8X chunk: 0x02 animated, 0x04 XMP, 0x08 EXIF. */
internal fun webpHead(flags: Int): ByteArray =
    "RIFF\u0000\u0000\u0000\u0000WEBPVP8X\u0000\u0000\u0000\u0000".toByteArray(ISO) + flags.toByte()

internal fun webp(
    width: Int = 20,
    height: Int = 20,
    solid: Box? = Box(0, 0, width, height),
    head: ByteArray = STILL_HEAD,
): ByteArray = shape(width, height, solid, head)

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
