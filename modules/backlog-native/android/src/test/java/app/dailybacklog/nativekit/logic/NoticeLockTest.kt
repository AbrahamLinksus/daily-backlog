package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class NoticeLockTest {
    private val saved = ActionDecision(action(ActionKind.SNOOZE), Reply.Snoozed)
    private val held = mutableMapOf<String, Boolean>()

    private fun note(step: String) {
        held[step] = Thread.holdsLock(NoticeLock)
    }

    @Test
    fun aSecondChangeWaitsForTheFirstToFinish() {
        val inside = CountDownLatch(1)
        val release = CountDownLatch(1)
        val second = CountDownLatch(1)
        val first =
            thread {
                NoticeLock.hold {
                    inside.countDown()
                    release.await()
                }
            }
        inside.await()
        val other = thread { NoticeLock.hold { second.countDown() } }

        assertFalse(second.await(100, TimeUnit.MILLISECONDS))
        release.countDown()
        assertTrue(second.await(5, TimeUnit.SECONDS))
        first.join()
        other.join()
    }

    @Test
    fun aTapHoldsTheLockForTheSaveAndTheScreenOnly() {
        TapSteps.run(
            save = { saved.also { note("save") } },
            show = { note("show") },
            drain = { note("drain") },
            arm = { note("arm") },
        )

        val expected = mapOf("save" to true, "show" to true, "arm" to false, "drain" to false)
        assertEquals(expected, held)
    }

    @Test
    fun aFailedScreenUpdateStillArmsAndDrains() {
        runCatching {
            TapSteps.run({ saved }, { error("read") }, { note("drain") }, { note("arm") })
        }

        assertEquals(listOf("arm", "drain"), held.keys.toList())
    }

    @Test
    fun theAlarmTheTapAndThePublishAllTakeTheLock() {
        val main = File(System.getProperty("user.dir") ?: ".", "src/main/java")
        val kit = File(main, "app/dailybacklog/nativekit")
        val users =
            listOf("alarms/AlarmReceiver.kt", "logic/TapSteps.kt", "module/ReminderCommands.kt")

        users.forEach {
            assertTrue(it, File(kit, it).readText().contains("NoticeLock.hold"))
        }
    }
}
