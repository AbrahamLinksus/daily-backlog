package app.dailybacklog.nativekit.sounds

import android.content.ContentResolver
import android.net.Uri
import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.SoundImportResult
import app.dailybacklog.nativekit.logic.SoundProblem
import app.dailybacklog.nativekit.logic.SoundWorkers
import app.dailybacklog.nativekit.module.SoundCommands
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Future
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

private const val FOLDER = "packs/00000000-0000-4000-8000-000000000001/sounds"
private const val WAIT_S = 5L

/**
 * [SoundWorkers] whose caller's time limit runs out when a test opens [expire], not by the clock.
 * Without [expire] the limit is the real one. [finished] opens when a piece of work has ended.
 */
private class TestWorkers(
    threads: Int,
) : SoundWorkers(threads) {
    var expire: CountDownLatch? = null
    val finished = CountDownLatch(1)

    override fun <T> start(work: () -> T): Future<T>? {
        val limit = expire
        val job =
            super.start {
                try {
                    work()
                } finally {
                    finished.countDown()
                }
            } ?: return null
        return if (limit == null) {
            job
        } else {
            object : Future<T> by job {
                override fun get(
                    timeout: Long,
                    unit: TimeUnit,
                ): T {
                    check(limit.await(WAIT_S, TimeUnit.SECONDS))
                    throw TimeoutException()
                }
            }
        }
    }
}

/** A chosen file that never arrives (docs/LLD.md section 8.7, CONVENTIONS section 5). */
class SoundStuckTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val release = CountDownLatch(1)
    private val workers = TestWorkers(2)
    private val notes = mutableListOf<String>()
    private val refused = SoundImportResult.Refused(SoundProblem.NOT_AUDIO)
    private val wav =
        ByteArray(100).also { "RIFF\u0000\u0000\u0000\u0000WAVE".toByteArray().copyInto(it) }

    @After
    fun letTheStuckThreadsGo() = release.countDown()

    private fun importer(decode: (File) -> Long? = { 900L }) =
        SoundImport(temporary.root, NEVER_MS, workers, { notes += it }, decode)

    private fun good(): SoundImportResult {
        workers.expire = null
        return importer().save(FOLDER) { ByteArrayInputStream(wav) }
    }

    /** The latch the stuck call opens; the limit of the next save runs out then. */
    private fun limitAtStuck() = CountDownLatch(1).also { workers.expire = it }

    private fun names() = temporary.root.walk().filter { it != temporary.root }.map { it.name }.toList()

    /** Ignores interrupts, as a call stuck in another app does. */
    private fun hang(reached: CountDownLatch) {
        reached.countDown()
        while (release.count > 0) {
            try {
                release.await()
            } catch (_: InterruptedException) {
                continue
            }
        }
    }

    private fun neverOpens(reached: CountDownLatch): InputStream {
        hang(reached)
        return ByteArrayInputStream(wav)
    }

    /**
     * A stream stuck in its read until it is closed. A close from any thread but the reading one,
     * so the closing thread's, then does [onOtherClose].
     */
    private fun stuckRead(
        reached: CountDownLatch,
        closed: CountDownLatch,
        onOtherClose: () -> Unit = {},
    ) = object : InputStream() {
        private var reader: Thread? = null

        override fun read(): Int {
            reader = Thread.currentThread()
            reached.countDown()
            closed.await()
            throw IOException("closed")
        }

        override fun close() {
            closed.countDown()
            if (Thread.currentThread() !== reader) onOtherClose()
        }
    }

    @Test
    fun aFileThatNeverOpensIsRefusedLeavesNothingAndTheNextImportWorks() {
        val reached = limitAtStuck()

        assertEquals(refused, importer().save(FOLDER) { neverOpens(reached) })
        assertEquals(emptyList<String>(), names())
        assertEquals(listOf("sound not read: time limit"), notes)

        assertTrue(good() is SoundImportResult.Saved)
    }

    @Test
    fun theOldSoundStaysAndALateFileIsNeverStored() {
        val one = TestWorkers(1)
        val old = good() as SoundImportResult.Saved
        val before = names()
        val reached = CountDownLatch(1)
        one.expire = reached
        val slow =
            SoundImport(temporary.root, NEVER_MS, one) {
                hang(reached)
                900L
            }

        assertEquals(refused, slow.save(FOLDER) { ByteArrayInputStream(wav.copyOf(120)) })
        release.countDown()
        // The whole of the given up work has run, so anything it would store is there now.
        assertTrue(one.finished.await(WAIT_S, TimeUnit.SECONDS))

        assertEquals(before, names())
        assertEquals(wav.size.toLong(), File(temporary.root, old.file).length())
    }

    @Test
    fun theStreamOfAStuckReadIsClosed() {
        val closed = CountDownLatch(1)
        val reached = limitAtStuck()

        assertEquals(refused, importer().save(FOLDER) { stuckRead(reached, closed) })

        assertTrue(closed.await(WAIT_S, TimeUnit.SECONDS))
        assertEquals(emptyList<String>(), names())
    }

    @Test
    fun aCloseThatThrowsAnythingIsNotLeftUncaught() {
        listOf(IllegalStateException("made up"), OutOfMemoryError("made up")).forEach { thrown ->
            val closer = LinkedBlockingQueue<Thread>()
            val uncaught = mutableListOf<Throwable>()
            val before = Thread.getDefaultUncaughtExceptionHandler()
            Thread.setDefaultUncaughtExceptionHandler { _, error -> uncaught += error }
            try {
                val reached = limitAtStuck()
                val stream =
                    stuckRead(reached, CountDownLatch(1)) {
                        closer += Thread.currentThread()
                        throw thrown
                    }

                assertEquals(refused, importer().save(FOLDER) { stream })
                val thread = requireNotNull(closer.poll(WAIT_S, TimeUnit.SECONDS))
                thread.join(TimeUnit.SECONDS.toMillis(WAIT_S))

                assertEquals(emptyList<Throwable>(), uncaught)
            } finally {
                Thread.setDefaultUncaughtExceptionHandler(before)
            }
        }
    }

    @Test
    fun stuckThreadsAreBoundedAndThenEveryImportIsRefusedAtOnce() {
        var opened = 0

        repeat(5) {
            val reached = limitAtStuck()
            val result =
                importer().save(FOLDER) {
                    synchronized(this) { opened++ }
                    neverOpens(reached)
                }

            assertEquals(refused, result)
        }

        assertEquals(2, synchronized(this) { opened })
        assertEquals(emptyList<String>(), names())
        assertEquals(3, notes.count { it == "sound not read: no free thread" })
        assertEquals(emptyList<String>(), notes.filter { "packs" in it || ".wav" in it })
    }

    @Test
    fun aThreadThatHasJustFinishedIsNeverRefused() {
        val full = SoundWorkers()
        val stuck = List(2) { full.start { hang(CountDownLatch(1)) } }

        val refusals =
            (1..2_000).count {
                full.start { it }?.get(WAIT_S, TimeUnit.SECONDS) == null
            }

        assertEquals(0, refusals)
        assertEquals(2, stuck.filterNotNull().size)
    }

    @Test
    fun anErrorWhileReadingIsARefusalThatLeavesTheOldSound() {
        val old = good() as SoundImportResult.Saved
        val before = names()
        val failing = importer { throw OutOfMemoryError("made up") }

        assertEquals(refused, failing.save(FOLDER) { ByteArrayInputStream(wav.copyOf(120)) })

        assertEquals(before, names())
        assertEquals(wav.size.toLong(), File(temporary.root, old.file).length())
        assertEquals(listOf("sound not read: OutOfMemoryError"), notes)
    }

    @Test
    fun anErrorOnTheSavingThreadStillAnswersWithTheSoundError() {
        val importer =
            SoundImport(temporary.root, NEVER_MS, workers, { throw OutOfMemoryError("made up") }) {
                throw OutOfMemoryError("made up")
            }
        val resolver =
            object : ContentResolver(null) {
                // Final on a phone, open in the jar the tests run against.
                @Suppress("OVERRIDING_FINAL_MEMBER")
                override fun openInputStream(uri: Uri): InputStream = ByteArrayInputStream(wav)
            }
        val commands = SoundCommands(FakeApp(temporary.root), SoundChecker(resolver, importer))
        val answers = LinkedBlockingQueue<String>()

        commands.save("content://made.up/1", FOLDER, { answers += it }, { answers += it.code })

        assertEquals("ERR_SOUND", answers.poll(WAIT_S, TimeUnit.SECONDS))
        assertEquals(emptyList<String>(), names())
    }

    @Test
    fun savingReturnsAtOnceAndAnswersLater() {
        val expire = limitAtStuck()
        val resolver =
            object : ContentResolver(null) {
                // Final on a phone, open in the jar the tests run against.
                @Suppress("OVERRIDING_FINAL_MEMBER")
                override fun openInputStream(uri: Uri): InputStream = neverOpens(CountDownLatch(1))
            }
        val commands =
            SoundCommands(FakeApp(temporary.root), SoundChecker(resolver, importer()))
        val answers = LinkedBlockingQueue<String>()

        commands.save("content://made.up/1", FOLDER, { answers += it }, { answers += "failed" })

        assertTrue(answers.isEmpty())
        expire.countDown()
        assertTrue(answers.poll(WAIT_S, TimeUnit.SECONDS).orEmpty().contains("not_audio"))
        commands.save("content://made.up/1", "packs", { answers += it }, { answers += "failed" })
        assertEquals("failed", answers.poll(WAIT_S, TimeUnit.SECONDS))
    }
}
