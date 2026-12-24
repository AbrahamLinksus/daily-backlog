package app.dailybacklog.nativekit.store

import android.content.Context
import android.content.ContextWrapper
import app.dailybacklog.nativekit.logic.ActionDecision
import app.dailybacklog.nativekit.logic.AlarmPlan
import app.dailybacklog.nativekit.logic.AlarmState
import app.dailybacklog.nativekit.logic.AlarmStyleChoice
import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.NOON
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.PhoneTime
import app.dailybacklog.nativekit.logic.PublishPayload
import app.dailybacklog.nativekit.logic.PublishResult
import app.dailybacklog.nativekit.logic.WidgetModel
import app.dailybacklog.nativekit.logic.sharedFixture
import org.json.JSONObject
import java.time.ZoneOffset

internal class TestContext : ContextWrapper(null) {
    override fun getApplicationContext(): Context = this
}

/** The made-up five task day of the shared widget cases. */
internal fun fiveOpen(): JSONObject =
    sharedFixture("widget-cases.json").getJSONObject("snapshots").getJSONObject("fiveOpen")

internal fun id(n: Int) = "00000000-0000-4000-8000-00000000000$n"

/** The shared day with task [n] published as done. */
internal fun done(n: Int): JSONObject {
    val json = fiveOpen()
    val rows = json.getJSONArray("days").getJSONObject(0).getJSONArray("rows")
    (0 until rows.length())
        .map(rows::getJSONObject)
        .first { it.getString("taskId") == id(n) }
        .put("done", true)
    return json
}

/** The real [NativeStore] over an in-memory database, emptied for each test. Times are UTC. */
internal class TestPhone {
    private val db = NativeDb.of(TestContext())
    val store = NativeStore(db)
    private var taps = 0
    private var storeSeq = 0L

    init {
        db.write { rows ->
            listOf("actions", "alarms", "undo", "kv").forEach { rows.delete(it, null, null) }
        }
    }

    fun publish(
        snapshot: JSONObject = fiveOpen(),
        alarms: List<AlarmPlan> = emptyList(),
        ack: List<String> = emptyList(),
        seen: Long = 0,
        atMs: Long = NOON,
    ): PublishResult {
        val payload =
            PublishPayload(
                ++storeSeq,
                seen,
                ack,
                alarms,
                false,
                AlarmStyleChoice.ALARM_CLOCK,
                snapshot.toString(),
                "{}",
            )
        return store.publish(payload, time(atMs)).result
    }

    /** A tap on the tick of task [n], drawn filled if [drawnDone], [afterMs] after noon. */
    fun tap(
        n: Int,
        drawnDone: Boolean,
        afterMs: Long = 0,
    ): ActionDecision? =
        store.widgetTap(WidgetTap("tap-${++taps}", id(n), drawnDone), time(NOON + afterMs))

    fun model(afterMs: Long = 0): WidgetModel =
        store.widgetState().model(Now.at(NOON + afterMs, ZoneOffset.UTC))

    fun row(
        n: Int,
        afterMs: Long = 0,
    ): ModelRow = model(afterMs).rows.first { it.taskId == id(n) }

    fun order(afterMs: Long = 0): List<String> = model(afterMs).rows.map { it.taskId.takeLast(1) }

    fun states(): Map<String, AlarmState> = store.alarms().associate { it.plan.id to it.state }

    fun time(atMs: Long) = PhoneTime(atMs, ZoneOffset.UTC)
}
