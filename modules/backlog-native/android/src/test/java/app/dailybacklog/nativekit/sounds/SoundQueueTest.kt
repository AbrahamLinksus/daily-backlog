package app.dailybacklog.nativekit.sounds

import android.app.FakeAlarmManager
import android.app.FakePhoneNotifications
import android.content.ContentResolver
import android.net.Uri
import app.dailybacklog.nativekit.alarms.AlarmScheduler
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.logic.SoundWorkers
import app.dailybacklog.nativekit.module.ReminderCommands
import app.dailybacklog.nativekit.module.SoundCommands
import app.dailybacklog.nativekit.store.TestPhone
import app.dailybacklog.nativekit.store.fiveOpen
import app.dailybacklog.nativekit.widget.WidgetAlarms
import app.dailybacklog.nativekit.widget.WidgetRedraw
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.InputStream
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger

private const val FOLDER = "packs/00000000-0000-4000-8000-000000000001/sounds"

/** For what is held on purpose and must be given up. */
private const val SHORT_MS = 200L
private const val WAIT_S = 5L

/**
 * A save held in open, copy or decode, against everything else the module does
 * (docs/LLD.md sections 8.7 and 13.6).
 */
class SoundQueueTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val held = mutableListOf<Held>()
    private val module = Executors.newSingleThreadExecutor()
    private val savesThread = Executors.newSingleThreadExecutor()

    @After
    fun letEverythingGo() {
        held.forEach { it.release.countDown() }
        module.shutdown()
        savesThread.shutdown()
    }

    private fun hold(stage: Stage) = Held(stage).also { held += it }

    private fun reminders(): ReminderCommands {
        val app = FakeApp(temporary.root)
        val store = TestPhone().store
        val android = FakePhoneNotifications()
        return ReminderCommands(
            store,
            AlarmScheduler(app, store, FakeAlarmManager()),
            ReminderNotices(android),
            WidgetRedraw(app, store, null, WidgetAlarms(app, FakeAlarmManager())),
            SoundChannels(app, android, store),
        )
    }

    private fun soundsJson(hash: String): JSONObject {
        val sound = JSONObject().put("kind", "file").put("hash", hash)
        sound.put("path", "$FOLDER/$hash.wav")
        return JSONObject().put("on", true).put("byState", JSONObject().put("started", sound))
    }

    private fun publishJson(hash: String) =
        JSONObject()
            .put("version", 1)
            .put("storeSeq", 1_000L)
            .put("seenActionSeq", 0L)
            .put("ackActionIds", JSONArray())
            .put("alarms", JSONArray())
            .put("quietPast", false)
            .put("alarmStyle", "whileIdle")
            .put("snapshot", fiveOpen())
            .put(
                "sounds",
                soundsJson(hash),
            ).toString()

    private fun publishAndReadFinishWhileSaveIsHeld(stage: Stage) {
        val workers = SoundWorkers()
        temporary.importer(workers).save(FOLDER) { ByteArrayInputStream(wav()) }
        val hold = hold(stage)
        val resolver =
            object : ContentResolver(null) {
                // Final on a phone, open in the jar the tests run against.
                @Suppress("OVERRIDING_FINAL_MEMBER")
                override fun openInputStream(uri: Uri): InputStream = stream(hold, wav(120))
            }
        val commands =
            SoundCommands(
                FakeApp(temporary.root),
                SoundChecker(resolver, temporary.importer(workers, hold = hold)),
                savesThread,
            )
        val reminders = reminders()
        val answers = LinkedBlockingQueue<String>()
        val json = publishJson(sha(wav()))

        // One thread, as the module's: the save first, then what must not wait for it.
        module.submit { commands.save("content://made.up/1", FOLDER, { answers += it }, { answers += "failed" }) }
        assertTrue(hold.reached.await(WAIT_S, TimeUnit.SECONDS))
        val published = module.submit<String> { reminders.publish(json) }.get(WAIT_S, TimeUnit.SECONDS)
        val actions = module.submit<String> { reminders.readActions() }.get(WAIT_S, TimeUnit.SECONDS)

        assertEquals("ok", JSONObject(published).getString("result"))
        assertEquals(0, JSONObject(actions).getJSONArray("actions").length())
        assertTrue("the save is still held", answers.isEmpty())
        hold.release.countDown()
        assertTrue(answers.poll(WAIT_S, TimeUnit.SECONDS).orEmpty().contains(sha(wav(120))))
    }

    @Test
    fun publishAndReadActionsFinishWhileASaveIsHeldInOpen() = publishAndReadFinishWhileSaveIsHeld(Stage.OPEN)

    @Test
    fun publishAndReadActionsFinishWhileASaveIsHeldInCopy() = publishAndReadFinishWhileSaveIsHeld(Stage.COPY)

    @Test
    fun publishAndReadActionsFinishWhileASaveIsHeldInDecode() = publishAndReadFinishWhileSaveIsHeld(Stage.DECODE)

    @Test
    fun twoSavesAtOnceRunOneAfterTheOtherAndEachKeepsItsOwnFile() {
        val workers = SoundWorkers()
        val hold = hold(Stage.COPY)
        val opened = AtomicInteger()
        val resolver =
            object : ContentResolver(null) {
                // Final on a phone, open in the jar the tests run against.
                @Suppress("OVERRIDING_FINAL_MEMBER")
                override fun openInputStream(uri: Uri): InputStream =
                    if (opened.incrementAndGet() == 1) stream(hold, wav(120)) else ByteArrayInputStream(wav(130))
            }
        val checker = SoundChecker(resolver, temporary.importer(workers))
        val first = LinkedBlockingQueue<String>()
        val second = LinkedBlockingQueue<String>()

        // The default queue, shared by every instance of the module.
        SoundCommands(FakeApp(temporary.root), checker)
            .save("content://made.up/1", FOLDER, { first += it }, { first += "failed" })
        assertTrue(hold.reached.await(WAIT_S, TimeUnit.SECONDS))
        SoundCommands(FakeApp(temporary.root), checker)
            .save("content://made.up/2", FOLDER, { second += it }, { second += "failed" })
        assertNull(second.poll(SHORT_MS, TimeUnit.MILLISECONDS))
        assertEquals(1, opened.get())
        hold.release.countDown()

        assertTrue(first.poll(WAIT_S, TimeUnit.SECONDS).orEmpty().contains(sha(wav(120))))
        assertTrue(second.poll(WAIT_S, TimeUnit.SECONDS).orEmpty().contains(sha(wav(130))))
        val files = File(temporary.root, FOLDER).listFiles().orEmpty()
        assertEquals(setOf("${sha(wav(120))}.wav", "${sha(wav(130))}.wav"), files.map { it.name }.toSet())
        files.forEach { assertEquals(it.nameWithoutExtension, sha(it.readBytes())) }
    }
}
