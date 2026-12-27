package app.dailybacklog.nativekit.sounds

import android.app.FakePhoneNotifications
import android.app.NotificationChannel
import android.app.NotificationManager
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.logic.AlarmStyleChoice
import app.dailybacklog.nativekit.logic.CharacterState
import app.dailybacklog.nativekit.logic.NoticePicture
import app.dailybacklog.nativekit.logic.NoticeRules
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.PublishPayload
import app.dailybacklog.nativekit.notify.ReminderNotifier
import app.dailybacklog.nativekit.store.TestPhone
import app.dailybacklog.nativekit.store.fiveOpen
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.security.MessageDigest
import java.time.LocalDate
import java.time.ZoneId

private const val PACK = "00000000-0000-4000-8000-000000000001"
private const val TASK = "00000000-0000-4000-8000-000000000009"
private const val NOTHING = "nothing_done"

/**
 * From the published sounds to the posted notification (docs/LLD.md section 13.6): the real store,
 * channels and notifier over stand-ins for Android's notifications.
 */
class SoundPostingTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val phone = TestPhone()
    private val android = FakePhoneNotifications()
    private var seq = 100L

    private val channels by lazy { SoundChannels(FakeApp(temporary.root), android, phone.store) }

    private fun notifier(on: SoundChannels = channels) =
        ReminderNotifier(FakeApp(temporary.root), android, ReminderNotices(android)) { on.current() }

    private val plan = reminderPlan(TASK)

    /** A stored file made here, and its published `Sound`. */
    private fun file(text: String): JSONObject {
        val bytes = text.toByteArray()
        val hash =
            MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }
        val path = "packs/$PACK/sounds/$hash.wav"
        File(temporary.root, path).apply { parentFile?.mkdirs() }.writeBytes(bytes)
        return JSONObject().put("kind", "file").put("path", path).put("hash", hash)
    }

    private fun channelOf(sound: JSONObject) = "snd_${NOTHING}_${sound.getString("hash").take(16)}"

    private fun sounds(
        byState: Map<String, JSONObject>,
        on: Boolean = true,
    ) = JSONObject().put("on", on).put("packId", PACK).put("byState", JSONObject(byState)).toString()

    /** Today's five open tasks, with [done] of them finished, and these sounds. */
    private fun publish(
        sounds: String,
        done: Int = 0,
        gaveUp: Boolean = false,
    ) {
        val today = LocalDate.now().toString()
        val snapshot = fiveOpen()
        val day = snapshot.getJSONArray("days").getJSONObject(0).put("day", today)
        repeat(done) { day.getJSONArray("rows").getJSONObject(it).put("done", true) }
        if (gaveUp) snapshot.put("gaveUpOn", today)
        phone.store.publish(
            PublishPayload(
                ++seq,
                0,
                emptyList(),
                emptyList(),
                false,
                AlarmStyleChoice.ALARM_CLOCK,
                snapshot.toString(),
                sounds,
            ),
            phone.time(System.currentTimeMillis()),
        )
        channels.update(sounds)
    }

    private fun postedOn(on: SoundChannels = channels): String? {
        notifier(on).show(plan)
        return android.shown[TASK]?.channelId
    }

    @Test
    fun theReminderGoesOnTheChannelOfTheStateNow() {
        val byState = CharacterState.entries.associate { it.wire to crew(it.wire) }
        val expected = mapOf(0 to NOTHING, 5 to "all_done")

        expected.forEach { (done, state) ->
            publish(sounds(byState), done)

            assertEquals("snd_${state}_crew1", postedOn())
        }
        publish(sounds(byState), gaveUp = true)
        assertEquals("snd_given_up_crew1", postedOn())
    }

    @Test
    fun aReminderSetAtNoneOfFiveDoneThatFiresAtFourPicksStatePictureAndSoundThen() {
        val byState = CharacterState.entries.associate { it.wire to crew(it.wire) }
        publish(sounds(byState), done = 0) // The reminder is set here.
        publish(sounds(byState), done = 4)

        assertEquals("snd_nearly_there_crew1", postedOn())
        val now = Now.at(System.currentTimeMillis(), ZoneId.systemDefault())
        val model = phone.store.widgetState().model(now)
        assertEquals(NoticePicture.Crew(CharacterState.NEARLY_THERE), NoticeRules.picture(model))
    }

    @Test
    fun aNewChannelPlaysThePackFileThroughTheProviderAsANotification() {
        val sound = file("one")
        publish(sounds(mapOf(NOTHING to sound)))

        val channel = android.channels.getValue(channelOf(sound))

        assertEquals(
            "content://$APP.sounds/$PACK/${sound.getString("hash")}",
            channel.sound.toString(),
        )
        assertEquals(5, channel.audioAttributes.usage)
        assertEquals(NotificationManager.IMPORTANCE_HIGH, channel.importance)
        assertEquals(true, channel.shouldVibrate())
    }

    @Test
    fun aSoundDeletedWhileItsChannelExistsPostsOnReminders() {
        val sound = file("one")
        publish(sounds(mapOf(NOTHING to sound)))
        assertEquals(channelOf(sound), postedOn())

        File(temporary.root, sound.getString("path")).delete()

        assertEquals("reminders", postedOn())
        assertEquals(true, channelOf(sound) in android.channels)
    }

    @Test
    fun aDamagedEmptyOrUnreadableFilePostsOnReminders() {
        val sound = file("one")
        publish(sounds(mapOf(NOTHING to sound)))
        val stored = File(temporary.root, sound.getString("path"))

        stored.writeBytes(ByteArray(0))
        assertEquals("reminders", postedOn())
        stored.delete()
        stored.mkdir()
        assertEquals("reminders", postedOn())
    }

    @Test
    fun aMissingStateAnUnknownStateAndBrokenSoundsPostOnReminders() {
        listOf(
            sounds(emptyMap()),
            sounds(mapOf("celebrating" to crew("all_done"))),
            sounds(mapOf(NOTHING to crew("celebrating"))),
            sounds(mapOf(NOTHING to JSONObject().put("kind", "stream"))),
            "{}",
            "not json",
        ).forEach {
            publish(it)

            assertEquals(it, "reminders", postedOn())
        }
        assertEquals(emptySet<String>(), android.channels.keys.filter { it.startsWith("snd_") }.toSet())
    }

    @Test
    fun anUnreadableSnapshotPostsOnReminders() {
        publish(sounds(mapOf(NOTHING to crew(NOTHING))))
        phone.store.publish(
            PublishPayload(
                ++seq,
                0,
                emptyList(),
                emptyList(),
                false,
                AlarmStyleChoice.ALARM_CLOCK,
                "broken",
                sounds(mapOf(NOTHING to crew(NOTHING))),
            ),
            phone.time(System.currentTimeMillis()),
        )

        assertEquals("reminders", postedOn())
    }

    @Test
    fun aToneMissingFromTheBuildPostsOnReminders() {
        publish(sounds(mapOf(NOTHING to crew(NOTHING))))
        val lost = SoundChannels(FakeApp(temporary.root, tonesInBuild = false), android, phone.store)

        assertEquals("reminders", postedOn(lost))
    }

    @Test
    fun aChannelAndroidWillNotMakeOrPostOnFallsBackToReminders() {
        android.channelCreationFails = true
        publish(sounds(mapOf(NOTHING to crew(NOTHING))))
        assertEquals("reminders", postedOn())

        android.channelCreationFails = false
        android.refused += "snd_${NOTHING}_crew1"

        assertEquals("reminders", postedOn())
        notifier().confirm(TASK, "Moved")
        assertEquals("confirmations", android.shown[TASK]?.channelId)
    }

    @Test
    fun theSwitchOffUsesRemindersAndOnAgainUsesTheOwnersChannel() {
        val byState = mapOf(NOTHING to crew(NOTHING))
        publish(sounds(byState))
        val id = "snd_${NOTHING}_crew1"
        val owners = android.channels.getValue(id)

        publish(sounds(byState, on = false))

        assertEquals("reminders", postedOn())
        assertEquals(owners, android.channels[id])
        publish(sounds(byState))
        assertEquals(id, postedOn())
        assertEquals(owners, android.channels[id])
    }

    @Test
    fun aSilencedCategoryStaysSilencedWhenItsSoundIsReplaced() {
        val old = file("one")
        publish(sounds(mapOf(NOTHING to old)))
        android.channels[channelOf(old)] =
            NotificationChannel(
                channelOf(old),
                "n",
                NotificationManager.IMPORTANCE_NONE,
            )

        val new = file("two")
        publish(sounds(mapOf(NOTHING to new)))

        val made = android.channels.getValue(channelOf(new))
        assertEquals(NotificationManager.IMPORTANCE_NONE, made.importance)
        assertEquals(false, made.shouldVibrate())
        assertNull(android.channels[channelOf(old)])
        // The owner turned this category off: it is not moved to the default one.
        assertEquals(channelOf(new), postedOn())
    }

    @Test
    fun aVibrationTurnedOffStaysOffWhenTheOldChannelHasAPattern() {
        val old = file("one")
        publish(sounds(mapOf(NOTHING to old)))
        android.channels.getValue(channelOf(old)).apply {
            vibrationPattern = longArrayOf(0, 100)
            enableVibration(false)
        }

        val new = file("two")
        publish(sounds(mapOf(NOTHING to new)))

        assertEquals(false, android.channels.getValue(channelOf(new)).shouldVibrate())
    }

    @Test
    fun replacingTwiceQuicklyKeepsAShowingChannelAndItsNotification() {
        val first = file("one")
        publish(sounds(mapOf(NOTHING to first)))
        assertEquals(channelOf(first), postedOn())

        val second = file("two")
        val third = file("three")
        publish(sounds(mapOf(NOTHING to second)))
        publish(sounds(mapOf(NOTHING to third)))

        assertEquals(channelOf(first), android.shown[TASK]?.channelId)
        assertEquals(
            setOf(channelOf(first), channelOf(third)),
            android.channels.keys.filter { it.startsWith("snd_") }.toSet(),
        )
        assertEquals(channelOf(third), postedOn())
    }

    private fun crew(name: String) = JSONObject().put("kind", "crew").put("name", name)
}
