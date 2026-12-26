package app.dailybacklog.nativekit.sounds

import android.content.ContentResolver
import app.dailybacklog.nativekit.logic.SoundImport
import app.dailybacklog.nativekit.logic.SoundJson
import app.dailybacklog.nativekit.module.SoundCommands
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit

private const val WAIT_S = 5L

/** Play and stop never run on the thread the module shares with publish and readActions. */
class SoundPreviewQueueTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private fun commands(previews: java.util.concurrent.Executor) =
        SoundCommands(
            FakeApp(temporary.root),
            SoundChecker(object : ContentResolver(null) {}, SoundImport(temporary.root) { 900L }),
            previews = previews,
        )

    @Test
    fun playAndStopReturnAtOnceAndAnswerInOrderOnTheirOwnThread() {
        val queue = Executors.newSingleThreadExecutor()
        val release = CountDownLatch(1)
        queue.execute { release.await() }
        val answers = LinkedBlockingQueue<String>()
        val commands = commands(queue)

        commands.play("not json", { answers += it }, { answers += it.code })
        commands.stop({ answers += it }, { answers += it.code })

        assertTrue("both wait behind what is held", answers.isEmpty())
        release.countDown()
        assertEquals("ERR_BAD_PAYLOAD", answers.poll(WAIT_S, TimeUnit.SECONDS))
        assertEquals(SoundJson.writeStopped(false), answers.poll(WAIT_S, TimeUnit.SECONDS))
        queue.shutdown()
    }

    @Test
    fun theModuleHandsPlayAndStopAPromise() {
        val source =
            File(
                System.getProperty("user.dir") ?: ".",
                "src/main/java/app/dailybacklog/nativekit/module/BacklogNativeModule.kt",
            ).readText()

        assertTrue(source.contains("sounds.play(json, promise::resolve, promise::reject)"))
        assertTrue(source.contains("sounds.stop(promise::resolve, promise::reject)"))
        assertTrue(source.contains("SoundCommands.stopPreview()"))
    }
}
