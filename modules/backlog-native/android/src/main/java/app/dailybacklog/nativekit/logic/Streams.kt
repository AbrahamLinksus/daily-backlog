package app.dailybacklog.nativekit.logic

import java.io.IOException
import java.io.InputStream

/** A stream that gives nothing this often in a row will never give more. */
internal const val MAX_EMPTY_READS = 100

/**
 * `use`, but an error on closing is ignored: the file has been read by then, and closing is
 * another app's code.
 */
internal fun <T> InputStream.thenClose(work: (InputStream) -> T): T =
    try {
        work(this)
    } finally {
        try {
            close()
        } catch (_: IOException) {
            // Nothing is left to do with it.
        } catch (_: RuntimeException) {
            // Nothing is left to do with it.
        }
    }
