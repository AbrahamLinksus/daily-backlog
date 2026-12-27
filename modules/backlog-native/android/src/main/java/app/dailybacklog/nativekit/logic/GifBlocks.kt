package app.dailybacklog.nativekit.logic

import java.io.DataInputStream
import java.io.IOException
import java.io.InputStream

/** How much is passed over at a time; a longer run, as a full colour table, takes several. */
private const val STEP = 512

/**
 * A walk over the blocks of a GIF, without decoding it. [cutShort] means that the file cannot be
 * walked: it ends in the middle of a block, or after the note that announces a frame. A missing
 * end mark alone is not counted: a file cut between two frames looks the same. Nothing is thrown.
 */
internal class GifBlocks private constructor(
    private val input: DataInputStream,
) {
    var frames = 0
        private set

    var cutShort = false
        private set

    private val passed = ByteArray(STEP)

    /** A frame's note has been read, and its frame not yet. */
    private var announced = false

    private fun walk() {
        try {
            skip(10)
            val flags = input.readUnsignedByte()
            skip(2 + colourTable(flags))
            while (block()) Unit
        } catch (_: IOException) {
            // The end of the file among them.
            cutShort = true
        } catch (_: RuntimeException) {
            // The file is untrusted: whatever goes wrong, it is not usable.
            cutShort = true
        }
    }

    /** False after the last block: the end of the file, the end mark or anything unknown. */
    private fun block(): Boolean {
        when (input.read()) {
            -1 -> {
                cutShort = announced
                return false
            }
            0x21 -> {
                extension(input.readUnsignedByte())
                skipData()
            }
            0x2C -> {
                skip(8)
                skip(colourTable(input.readUnsignedByte()) + 1)
                skipData()
                frames++
                announced = false
            }
            else -> return false
        }
        return true
    }

    /** A graphic control announces what is drawn next; plain text is drawn too. */
    private fun extension(label: Int) {
        if (label == 0xF9) announced = true
        if (label == 0x01) announced = false
    }

    private fun colourTable(flags: Int): Int =
        if (flags and 0x80 == 0) 0 else 3 * (2 shl (flags and 0x07))

    private fun skipData() {
        var length = input.readUnsignedByte()
        while (length > 0) {
            skip(length)
            length = input.readUnsignedByte()
        }
    }

    private fun skip(count: Int) {
        var left = count
        while (left > 0) {
            val step = minOf(left, passed.size)
            input.readFully(passed, 0, step)
            left -= step
        }
    }

    companion object {
        fun read(input: InputStream): GifBlocks = GifBlocks(DataInputStream(input)).apply { walk() }
    }
}
