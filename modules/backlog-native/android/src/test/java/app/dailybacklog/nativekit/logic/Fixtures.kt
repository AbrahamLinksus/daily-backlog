package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import java.io.File
import java.time.ZoneOffset

/** Fake task ids and alarms for the tests. */
const val TASK = "00000000-0000-4000-8000-000000000001"
const val OTHER = "00000000-0000-4000-8000-000000000002"

/** 2026-12-24T12:00Z */
const val NOON = 1_798_113_600_000L
const val MINUTE = 60_000L

val AT_NOON = PhoneTime(NOON, ZoneOffset.UTC)

/** The JSON files TypeScript tests read too, found from the module's folder upwards. */
fun sharedFixture(name: String): JSONObject {
    val start = File(System.getProperty("user.dir") ?: ".").absoluteFile
    val file =
        generateSequence(start) { it.parentFile }
            .map { File(it, "tests/fixtures/shared/$name") }
            .first { it.isFile }
    return JSONObject(file.readText())
}

fun plan(
    id: String,
    due: Long = NOON + MINUTE,
    taskId: String? = TASK,
    kind: AlarmKind = AlarmKind.TASK,
    taskTime: String? = "12:00",
) = AlarmPlan(
    id = id,
    kind = kind,
    taskId = taskId,
    due = AlarmWhen.Epoch(due),
    title = "Water the plants",
    text = "It's time.",
    openUrl = "dailybacklog://today",
    buttons = AlarmButtons("Done", "Snooze for 1h", "Move to tomorrow"),
    taskTime = taskTime,
)

fun action(
    kind: ActionKind,
    seq: Long = 0,
    taskId: String = TASK,
    at: Long = NOON,
) = RecordedAction("action-$seq", seq, kind, taskId, at, "2026-12-24", ActionSource.NOTIFICATION)

/** An alarm that rang and is on screen. */
fun rangAlarm(
    plan: AlarmPlan,
    rungAt: Long = plan.due.triggerAt(ZoneOffset.UTC),
) = Alarm(plan, AlarmState.SHOWN, rung = true, rungAt = rungAt)
