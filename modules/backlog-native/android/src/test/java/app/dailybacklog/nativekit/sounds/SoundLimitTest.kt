package app.dailybacklog.nativekit.sounds

import app.dailybacklog.nativekit.logic.SoundImportResult
import app.dailybacklog.nativekit.logic.SoundProblem
import app.dailybacklog.nativekit.logic.SoundWorkers
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.Future
import java.util.concurrent.TimeUnit

private const val FOLDER = "packs/00000000-0000-4000-8000-000000000001/sounds"

/** For what is held on purpose and must be given up. */
private const val SHORT_MS = 200L
private const val WAIT_S = 5L

/** The time limit on a save held in open, copy or decode (docs/LLD.md section 8.7). */
class SoundLimitTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val held = mutableListOf<Held>()
    private val module = Executors.newSingleThreadExecutor()
    private val refused = SoundImportResult.Refused(SoundProblem.NOT_AUDIO)

    @After
    fun letEverythingGo() {
        held.forEach { it.release.countDown() }
        module.shutdown()
    }

    private fun hold(stage: Stage) = Held(stage).also { held += it }

    private fun stuckSave(
        workers: SoundWorkers,
        hold: Held,
        bytes: ByteArray = wav(120),
    ) = temporary.importer(workers, SHORT_MS, hold).save(FOLDER) { stream(hold, bytes) }

    private fun good(
        workers: SoundWorkers,
        bytes: ByteArray = wav(),
    ) = temporary.importer(workers).save(FOLDER) { ByteArrayInputStream(bytes) }

    /** Every file and folder, with each file's size. */
    private fun tree() =
        temporary.root
            .walk()
            .map {
                val size = if (it.isFile) it.length() else -1
                "${it.relativeTo(temporary.root).invariantSeparatorsPath} $size"
            }
            .sorted()
            .toList()

    /** Returns once [count] threads of [workers] can all be taken at the same time. */
    private fun awaitFree(
        workers: SoundWorkers,
        count: Int,
    ) {
        val end = System.nanoTime() + TimeUnit.SECONDS.toNanos(WAIT_S)
        while (System.nanoTime() < end) {
            val gate = CountDownLatch(1)
            val jobs = mutableListOf<Future<Boolean>>()
            repeat(count) { workers.start { gate.await(WAIT_S, TimeUnit.SECONDS) }?.let(jobs::add) }
            gate.countDown()
            jobs.forEach { it.get(WAIT_S, TimeUnit.SECONDS) }
            if (jobs.size == count) return
            Thread.sleep(5)
        }
        throw AssertionError("threads not freed")
    }

    private fun heldSaveIsGivenUpAndItsLateFinishChangesNothing(stage: Stage) {
        val workers = SoundWorkers(1)
        good(workers)
        val before = tree()
        val hold = hold(stage)

        assertEquals(refused, stuckSave(workers, hold))
        assertEquals(before, tree())

        hold.release.countDown()
        awaitFree(workers, 1)
        assertEquals(before, tree())
        // A stream that arrives after the limit is closed and never read.
        if (stage == Stage.OPEN) assertEquals(0, hold.reads.get())
        assertTrue(hold.closed.await(WAIT_S, TimeUnit.SECONDS))
    }

    @Test
    fun aSaveHeldInOpenPastTheLimitIsNotAudioAndItsLateFinishChangesNothing() =
        heldSaveIsGivenUpAndItsLateFinishChangesNothing(Stage.OPEN)

    @Test
    fun aSaveHeldInCopyPastTheLimitIsNotAudioAndItsLateFinishChangesNothing() =
        heldSaveIsGivenUpAndItsLateFinishChangesNothing(Stage.COPY)

    @Test
    fun aSaveHeldInDecodePastTheLimitIsNotAudioAndItsLateFinishChangesNothing() =
        heldSaveIsGivenUpAndItsLateFinishChangesNothing(Stage.DECODE)

    @Test
    fun aNewSaveWorksAfterOneAndTwoStuckReadsAndTheFourthIsRefusedWhileThreeAreStuck() {
        val workers = SoundWorkers()
        val old = good(workers) as SoundImportResult.Saved

        assertEquals(refused, stuckSave(workers, hold(Stage.COPY)))
        assertTrue(good(workers, wav(130)) is SoundImportResult.Saved)
        assertEquals(refused, stuckSave(workers, hold(Stage.OPEN)))
        awaitFree(workers, 1)
        assertTrue(good(workers, wav(140)) is SoundImportResult.Saved)
        assertEquals(refused, stuckSave(workers, hold(Stage.DECODE)))
        assertTrue(held.all { it.reached.count == 0L })
        val before = tree()
        var opened = false

        // A limit never reached: the answer can only come from having no free thread.
        val fourth =
            module
                .submit<SoundImportResult> {
                    temporary.importer(workers).save(FOLDER) {
                        opened = true
                        ByteArrayInputStream(wav(150))
                    }
                }.get(WAIT_S, TimeUnit.SECONDS)

        assertEquals(refused, fourth)
        assertEquals(false, opened)
        assertEquals(before, tree())
        assertEquals(wav().size.toLong(), File(temporary.root, old.file).length())
        held.forEach { it.release.countDown() }
        awaitFree(workers, 3)
        assertEquals(before, tree())
        assertTrue(good(workers, wav(150)) is SoundImportResult.Saved)
    }
}
