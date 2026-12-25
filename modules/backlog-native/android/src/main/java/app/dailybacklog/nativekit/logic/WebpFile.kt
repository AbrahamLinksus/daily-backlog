package app.dailybacklog.nativekit.logic

import java.io.File
import java.io.RandomAccessFile

private const val RIFF_HEAD = 12L
private const val CHUNK_HEAD = 8L

/** The chunks of a still picture. EXIF and XMP notes are chunks too, and not among them. */
private val STILL = setOf("VP8X", "ICCP", "ALPH", "VP8 ", "VP8L")

/**
 * Whether a WebP from a pack may be stored byte for byte: small enough for the widget and the
 * notifications to read, whole, and with nothing in it but the picture. Only the headers of its
 * chunks are read. The file is untrusted, so every stated length is held against the real one.
 */
internal object WebpFile {
    fun isPlain(file: File): Boolean {
        val length = file.length()
        if (!NoticeRules.isReadable(length) || length < RIFF_HEAD) return false
        return RandomAccessFile(file, "r").use { isWhole(it, length) }
    }

    private fun isWhole(
        input: RandomAccessFile,
        length: Long,
    ): Boolean {
        if (name(input) != "RIFF" || size(input) != length - CHUNK_HEAD) return false
        if (name(input) != "WEBP") return false
        var at = RIFF_HEAD
        while (at <= length - CHUNK_HEAD) {
            input.seek(at)
            if (name(input) !in STILL) return false
            val size = size(input)
            // At least the header further each time, and never past what a Long holds.
            at += CHUNK_HEAD + size + size % 2
        }
        return at == length
    }

    private fun name(input: RandomAccessFile): String {
        val bytes = ByteArray(4)
        input.readFully(bytes)
        return String(bytes, Charsets.ISO_8859_1)
    }

    /** Four bytes, smallest first, without a sign. */
    private fun size(input: RandomAccessFile): Long =
        Integer.reverseBytes(input.readInt()).toLong() and 0xFFFF_FFFFL
}
