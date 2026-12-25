package app.dailybacklog.nativekit.logic

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream

/** A pack file that is not taken. The reason never holds anything read from the file. */
class PackRefusedException(
    reason: String,
    cause: Throwable? = null,
) : Exception(reason, cause)

/** Takes the content of a string, as UTF-8, one byte at a time. */
internal fun interface ByteSink {
    fun put(byte: Int)
}

private const val MAX_DEPTH = 32
private const val MAX_KEY = 64
private const val MAX_NUMBER = 64
private const val END = -1
private const val SPACES = " \t\r\n"
private const val NUMBER_CHARS = "+-.eE0123456789"
private val NUMBER = Regex("-?(0|[1-9][0-9]*)(\\.[0-9]+)?([eE][+-]?[0-9]+)?")
private val BOM = byteArrayOf(0xEF.toByte(), 0xBB.toByte(), 0xBF.toByte())

/**
 * Reads JSON as it arrives, so that no string is ever held whole unless the caller asks for it.
 * The input is untrusted: it is refused beyond [maxBytes], beyond [MAX_DEPTH] levels, and on
 * anything that is not JSON.
 */
internal class JsonStream(
    private val input: InputStream,
    private val maxBytes: Long,
) {
    private val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
    private var end = 0
    private var at = 0
    private var total = 0L

    /** The first byte of the next value, without taking it. */
    fun token(): Int {
        var byte = peek()
        while (byte != END && SPACES.indexOf(byte.toChar()) >= 0) {
            at++
            byte = peek()
        }
        return byte
    }

    fun skipByteOrderMark() {
        if (peek() != (BOM[0].toInt() and 0xFF)) return
        BOM.forEach { if (next() != (it.toInt() and 0xFF)) damaged() }
    }

    fun requireEnd() {
        if (token() != END) damaged()
    }

    /** [member] must take the value of the key it is given. */
    fun readObject(member: (String) -> Unit) {
        expect('{')
        if (tryTake('}')) return
        do {
            val key = readText(MAX_KEY)
            expect(':')
            member(key)
        } while (tryTake(','))
        expect('}')
    }

    /** The string, cut off after [maxBytes] bytes; all of it is read either way. */
    fun readText(maxBytes: Int): String {
        val kept = ByteArrayOutputStream()
        readString { if (kept.size() < maxBytes) kept.write(it) }
        return kept.toString(Charsets.UTF_8.name())
    }

    fun readString(sink: ByteSink) {
        expect('"')
        while (true) {
            val byte = next()
            when {
                byte == '"'.code -> return
                byte == '\\'.code -> escape(sink)
                byte < ' '.code -> damaged()
                else -> sink.put(byte)
            }
        }
    }

    /** True or false; anything else is damage. */
    fun readFlag(): Boolean {
        val isTrue = token() == 't'.code
        literal(if (isTrue) "true" else "false")
        return isTrue
    }

    fun readNumber(): Double {
        token()
        val text = StringBuilder()
        while (peek() != END && NUMBER_CHARS.indexOf(peek().toChar()) >= 0) {
            if (text.length >= MAX_NUMBER) damaged()
            text.append(next().toChar())
        }
        if (!NUMBER.matches(text)) damaged()
        return text.toString().toDouble()
    }

    /** Reads a value nobody wants. */
    fun skip(depth: Int = 0) {
        if (depth > MAX_DEPTH) damaged()
        when (token()) {
            '"'.code -> readString { }
            '{'.code -> readObject { skip(depth + 1) }
            '['.code -> skipArray(depth + 1)
            't'.code, 'f'.code -> readFlag()
            'n'.code -> literal("null")
            else -> readNumber()
        }
    }

    /** Takes a `null`, if that is what comes. */
    fun tryNull(): Boolean {
        if (token() != 'n'.code) return false
        literal("null")
        return true
    }

    private fun skipArray(depth: Int) {
        expect('[')
        if (tryTake(']')) return
        do {
            skip(depth)
        } while (tryTake(','))
        expect(']')
    }

    private fun escape(sink: ByteSink) {
        when (val byte = next()) {
            '"'.code, '\\'.code, '/'.code -> sink.put(byte)
            'b'.code -> sink.put('\b'.code)
            'f'.code -> sink.put(0x0C)
            'n'.code -> sink.put('\n'.code)
            'r'.code -> sink.put('\r'.code)
            't'.code -> sink.put('\t'.code)
            'u'.code -> unicode(sink)
            else -> damaged()
        }
    }

    private fun unicode(sink: ByteSink) {
        val first = hexUnit().toChar()
        val text =
            if (first.isHighSurrogate()) {
                if (next() != '\\'.code || next() != 'u'.code) damaged()
                val second = hexUnit().toChar()
                if (!second.isLowSurrogate()) damaged()
                "$first$second"
            } else {
                first.toString()
            }
        text.toByteArray(Charsets.UTF_8).forEach { sink.put(it.toInt() and 0xFF) }
    }

    private fun hexUnit(): Int {
        var value = 0
        repeat(4) {
            val digit = Character.digit(next().toChar(), 16)
            if (digit < 0) damaged()
            value = value * 16 + digit
        }
        return value
    }

    private fun literal(word: String) = word.forEach { if (next() != it.code) damaged() }

    private fun expect(char: Char) {
        if (!tryTake(char)) damaged()
    }

    private fun tryTake(char: Char): Boolean {
        if (token() != char.code) return false
        at++
        return true
    }

    private fun next(): Int {
        val byte = peek()
        if (byte == END) damaged()
        at++
        return byte
    }

    private fun peek(): Int {
        if (at == end && !fill()) return END
        return buffer[at].toInt() and 0xFF
    }

    private fun fill(): Boolean {
        var count = read()
        var empty = 0
        while (count == 0) {
            if (++empty >= MAX_EMPTY_READS) throw PackRefusedException("file not readable")
            count = read()
        }
        if (count < 0) return false
        total += count
        if (total > maxBytes) throw PackRefusedException("file too large")
        at = 0
        end = count
        return true
    }

    private fun read(): Int =
        try {
            input.read(buffer)
        } catch (error: IOException) {
            throw PackRefusedException("file not readable", error)
        } catch (error: RuntimeException) {
            // The stream is another app's code.
            throw PackRefusedException("file not readable", error)
        }

    private fun damaged(): Nothing = throw PackRefusedException("damaged file")
}
