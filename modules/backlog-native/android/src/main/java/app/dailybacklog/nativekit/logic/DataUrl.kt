package app.dailybacklog.nativekit.logic

import java.io.Closeable
import java.io.File
import java.io.OutputStream

private const val MAX_HEADER = 64
private const val SKIPPED = " \t\r\n"
private val HEADER = Regex("data:([a-zA-Z0-9.+/-]+);base64")

/**
 * A `data:<type>;base64,...` string, decoded into [target] as it is read. Nothing is written for
 * a type that [accepts] refuses, or beyond [maxBytes].
 */
internal class DataUrl(
    private val target: File,
    private val maxBytes: Long,
    private val accepts: (String) -> Boolean,
) : ByteSink,
    Closeable {
    private val header = StringBuilder()
    private var output: OutputStream? = null
    private var broken = false
    private var written = 0L
    private var bits = 0
    private var digits = 0L
    private var padding = 0

    override fun put(byte: Int) {
        if (broken) return
        if (output != null) decode(byte.toChar()) else readHeader(byte.toChar())
    }

    /** True if the whole string was a data URL of an accepted type, with something in it. */
    fun finish(): Boolean {
        close()
        val tail = (digits % 4).toInt()
        val padded = padding == 0 || (padding <= 2 && (digits + padding) % 4 == 0L)
        return !broken && written > 0 && tail != 1 && padded
    }

    override fun close() {
        output?.close()
    }

    private fun readHeader(char: Char) {
        if (char != ',') {
            header.append(char)
            broken = header.length > MAX_HEADER
            return
        }
        val type = HEADER.matchEntire(header)?.groupValues?.get(1)
        if (type != null && accepts(type)) {
            output = target.outputStream().buffered()
        } else {
            broken = true
        }
    }

    private fun decode(char: Char) {
        if (SKIPPED.indexOf(char) >= 0) return
        if (char == '=') {
            padding++
            return
        }
        val value = valueOf(char)
        if (value < 0 || padding > 0) {
            broken = true
            return
        }
        bits = (bits shl 6) or value
        digits++
        val held = ((digits % 4).toInt() * 6) % 8
        if (digits % 4 != 1L) write((bits shr held) and 0xFF)
    }

    private fun write(byte: Int) {
        if (++written > maxBytes) {
            broken = true
            return
        }
        output?.write(byte)
    }

    private fun valueOf(char: Char): Int =
        when (char) {
            in 'A'..'Z' -> char - 'A'
            in 'a'..'z' -> char - 'a' + 26
            in '0'..'9' -> char - '0' + 52
            '+' -> 62
            '/' -> 63
            else -> -1
        }
}
