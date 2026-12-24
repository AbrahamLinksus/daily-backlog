package app.dailybacklog.nativekit.sounds

import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.SoundWorkers
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicInteger

/** Long enough never to be reached: only a latch ends what is held. */
internal const val NEVER_MS = 60_000L

internal enum class Stage { OPEN, COPY, DECODE }

/** A chosen file held at one [Stage] until a test lets it go. */
internal class Held(
    val stage: Stage,
) {
    val reached = CountDownLatch(1)
    val release = CountDownLatch(1)
    val closed = CountDownLatch(1)
    val reads = AtomicInteger()

    /** Ignores interrupts and closing, as a call stuck in another app can. */
    fun at(here: Stage) {
        if (here != stage) return
        reached.countDown()
        while (release.count > 0) {
            try {
                release.await()
            } catch (_: InterruptedException) {
                continue
            }
        }
    }
}

internal fun wav(size: Int = 100) =
    ByteArray(size).also { "RIFF\u0000\u0000\u0000\u0000WAVE".toByteArray().copyInto(it) }

internal fun sha(bytes: ByteArray) =
    MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

internal fun stream(
    hold: Held,
    bytes: ByteArray,
): InputStream {
    hold.at(Stage.OPEN)
    return object : ByteArrayInputStream(bytes) {
        override fun read(
            b: ByteArray,
            off: Int,
            len: Int,
        ): Int {
            hold.reads.incrementAndGet()
            hold.at(Stage.COPY)
            return super.read(b, off, len)
        }

        override fun close() = hold.closed.countDown()
    }
}

internal fun TemporaryFolder.importer(
    workers: SoundWorkers,
    limitMs: Long = NEVER_MS,
    hold: Held? = null,
) = SoundImport(root, limitMs, workers) {
    hold?.at(Stage.DECODE)
    900L
}
