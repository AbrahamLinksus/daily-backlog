package app.dailybacklog.nativekit.logic

import java.io.DataInputStream
import java.io.EOFException
import java.io.File
import java.io.InputStream

/** Alpha above this is part of the character (docs/LLD.md section 13.2). */
private const val SOLID_ALPHA = 8
private const val MAX_SIDE = 16_384
private const val MAX_PIXELS = 64_000_000L

/** An animated file is shown as it is, so its canvas has to be small enough to play. */
private const val MAX_ANIMATED_SIDE = 4_096
private const val MAX_ANIMATED_PIXELS = 4_000_000L

/** What is decoded into memory at once: four bytes each, so 48 MB. */
private const val DECODE_PIXELS = 12_000_000L
private const val TARGET_SIDE = 1_000
private const val HEAD = 32
private const val WEBP_ANIMATED = 0x02
private const val WEBP_NOTES = 0x0C

enum class PictureKind(
    val extension: String,
) {
    PNG("png"),
    WEBP("webp"),
    JPEG("jpg"),
    GIF("gif"),
}

data class PictureSize(
    val width: Int,
    val height: Int,
)

data class Box(
    val left: Int,
    val top: Int,
    val width: Int,
    val height: Int,
)

/** [box] holds every pixel of the character; null for an empty picture. */
data class AlphaScan(
    val box: Box?,
    val cutOff: Boolean,
    val seeThrough: Boolean,
)

object PictureRules {
    /** By the first bytes only: the name and the stated type are not trusted. */
    fun kindOf(file: File): PictureKind? {
        val head = ByteArray(HEAD)
        val count = file.inputStream().use { it.read(head) }.coerceAtLeast(0)
        val text = String(head, 0, count, Charsets.ISO_8859_1)
        return when {
            text.startsWith("\u0089PNG\r\n\u001a\n") -> PictureKind.PNG
            text.startsWith("\u00ff\u00d8\u00ff") -> PictureKind.JPEG
            text.startsWith("GIF87a") || text.startsWith("GIF89a") -> PictureKind.GIF
            text.startsWith("RIFF") && text.startsWith("WEBP", 8) -> PictureKind.WEBP
            else -> null
        }
    }

    /** Checked before anything is decoded. */
    fun isAllowed(
        size: PictureSize,
        animated: Boolean,
    ): Boolean {
        val side = if (animated) MAX_ANIMATED_SIDE else MAX_SIDE
        val pixels = if (animated) MAX_ANIMATED_PIXELS else MAX_PIXELS
        return size.width in 1..side &&
            size.height in 1..side &&
            size.width.toLong() * size.height <= pixels
    }

    /** The power of two to decode by, so that the picture fits in memory. */
    fun sampleFor(size: PictureSize): Int {
        var sample = 1
        while ((size.width / sample).toLong() * (size.height / sample) > DECODE_PIXELS) sample *= 2
        return sample
    }

    /** The longer side at most 1000; a smaller picture is not enlarged. */
    fun scaled(
        width: Int,
        height: Int,
    ): PictureSize {
        val longer = maxOf(width, height)
        if (longer <= TARGET_SIDE) return PictureSize(width, height)
        return PictureSize(
            (width * TARGET_SIDE / longer).coerceAtLeast(1),
            (height * TARGET_SIDE / longer).coerceAtLeast(1),
        )
    }

    /** One row at a time, so that no second copy of the picture is made. */
    fun scan(raster: Raster): AlphaScan {
        val row = IntArray(raster.width)
        var left = raster.width
        var right = -1
        var top = -1
        var bottom = -1
        var seeThrough = false
        for (y in 0 until raster.height) {
            raster.readRow(y, row)
            for (x in row.indices) {
                if ((row[x] ushr 24) <= SOLID_ALPHA) {
                    seeThrough = true
                    continue
                }
                if (x < left) left = x
                if (x > right) right = x
                if (top < 0) top = y
                bottom = y
            }
        }
        if (right < 0) return AlphaScan(null, cutOff = false, seeThrough = seeThrough)
        val box = Box(left, top, right - left + 1, bottom - top + 1)
        // The bottom does not count: a character stands on it.
        val cutOff = top == 0 || left == 0 || right == raster.width - 1
        return AlphaScan(box, cutOff, seeThrough)
    }

    /** True if a WebP says it carries EXIF or XMP notes: where, when or how it was made. */
    fun hasNotes(file: File): Boolean =
        file.inputStream().buffered().use { hasWebpFlag(it, WEBP_NOTES) }

    /** A GIF with a second frame, or a WebP that says it is animated. */
    fun isAnimated(
        file: File,
        kind: PictureKind,
    ): Boolean =
        file.inputStream().buffered().use {
            when (kind) {
                PictureKind.GIF -> hasTwoFrames(DataInputStream(it))
                PictureKind.WEBP -> hasWebpFlag(it, WEBP_ANIMATED)
                else -> false
            }
        }

    /** The flags of a WebP's VP8X chunk; a plain WebP has none. */
    private fun hasWebpFlag(
        input: InputStream,
        flag: Int,
    ): Boolean {
        val head = ByteArray(21)
        if (input.read(head) < head.size) return false
        return String(head, 12, 4, Charsets.ISO_8859_1) == "VP8X" && head[20].toInt() and flag != 0
    }

    private fun hasTwoFrames(input: DataInputStream): Boolean {
        var frames = 0
        try {
            skip(input, 10)
            val flags = input.readUnsignedByte()
            skip(input, 2 + colourTable(flags))
            while (frames < 2) {
                when (input.readUnsignedByte()) {
                    0x21 -> skip(input, 1).also { skipBlocks(input) }
                    0x2C -> {
                        skip(input, 8)
                        skip(input, colourTable(input.readUnsignedByte()) + 1)
                        skipBlocks(input)
                        frames++
                    }
                    else -> return false
                }
            }
        } catch (_: EOFException) {
            return false
        }
        return true
    }

    private fun colourTable(flags: Int): Int =
        if (flags and 0x80 == 0) 0 else 3 * (2 shl (flags and 0x07))

    private fun skipBlocks(input: DataInputStream) {
        var length = input.readUnsignedByte()
        while (length > 0) {
            skip(input, length)
            length = input.readUnsignedByte()
        }
    }

    private fun skip(
        input: DataInputStream,
        count: Int,
    ) = repeat(count) { input.readByte() }
}
