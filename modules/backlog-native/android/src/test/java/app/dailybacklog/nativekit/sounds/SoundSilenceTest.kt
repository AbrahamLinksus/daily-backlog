package app.dailybacklog.nativekit.sounds

import android.app.FakePhoneNotifications
import android.content.ContextWrapper
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.logic.AlarmWhen
import app.dailybacklog.nativekit.logic.MissedSounds
import app.dailybacklog.nativekit.logic.NoticeLock
import app.dailybacklog.nativekit.logic.PhoneTime
import app.dailybacklog.nativekit.logic.plan
import app.dailybacklog.nativekit.notify.ReminderNotifier
import app.dailybacklog.nativekit.store.TestPhone
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.time.ZoneOffset

/** Sound work never holds up a notification, and never gives a confirmation a sound. */
class SoundSilenceTest {
    @get:Rule
    val temporary = TemporaryFolder()

    @Test
    fun aConfirmationAndroidRefusesIsNeverRetriedOnAChannelWithSound() {
        val android = FakePhoneNotifications().apply { refused += "confirmations" }
        val notifier = ReminderNotifier(FakeApp(temporary.root), android, ReminderNotices(android))

        assertThrows(SecurityException::class.java) { notifier.confirm("made-up", "Moved") }

        assertNull(android.shown["made-up"])
    }

    @Test
    fun theFilesAreReadBeforeTheNoticeLockIsTaken() {
        val hash = "a".repeat(64)
        val path = "packs/00000000-0000-4000-8000-000000000001/sounds/$hash.wav"
        var heldWhileReading: Boolean? = null
        val app =
            object : ContextWrapper(null) {
                override fun getFilesDir(): File {
                    heldWhileReading = Thread.holdsLock(NoticeLock)
                    return File("none")
                }
            }
        val sounds =
            """{"on":true,"byState":{"started":{"kind":"file","path":"$path","hash":"$hash"}}}"""

        SoundChannels(app, FakePhoneNotifications(), TestPhone().store).update(sounds)

        assertEquals(false, heldWhileReading)
    }

    @Test
    fun aMissedCheckThatCannotBeWorkedOutLetsTheNotificationSound() {
        val bad = plan("r").copy(due = AlarmWhen.Wall("bad"))

        assertEquals(false, MissedSounds().quiet(bad, PhoneTime(0, ZoneOffset.UTC)))
    }
}
