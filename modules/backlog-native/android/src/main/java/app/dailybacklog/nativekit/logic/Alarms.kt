package app.dailybacklog.nativekit.logic

import java.time.LocalDateTime
import java.time.ZoneId

enum class AlarmKind(
    override val wire: String,
) : Wired {
    TASK("task"),
    SNOOZE("snooze"),
    MORNING("morning"),
    EVENING("evening"),
    TEST("test"),
}

enum class AlarmState(
    override val wire: String,
) : Wired {
    ARMED("armed"),
    HELD("held"),
    SHOWN("shown"),
}

sealed interface AlarmWhen {
    /** 'YYYY-MM-DDTHH:MM' in the phone's zone. */
    data class Wall(
        val wall: String,
    ) : AlarmWhen

    data class Epoch(
        val epochMs: Long,
    ) : AlarmWhen

    /** A wall time inside a daylight-saving gap moves forward by the gap. */
    fun triggerAt(zone: ZoneId): Long =
        when (this) {
            is Wall -> LocalDateTime.parse(wall).atZone(zone).toInstant().toEpochMilli()
            is Epoch -> epochMs
        }
}

data class AlarmButtons(
    val done: String,
    val snooze: String,
    val tomorrow: String,
)

data class AlarmPlan(
    val id: String,
    val kind: AlarmKind,
    val taskId: String?,
    val due: AlarmWhen,
    val title: String,
    val text: String,
    val openUrl: String,
    val buttons: AlarmButtons?,
    val taskTime: String?,
) {
    /** One notification per task; summaries are told apart by their id. */
    val notificationTag: String get() = taskId ?: id
}

/**
 * A planned alarm and what happened to it. [rung] records that it was already shown (or passed
 * silently), so a held alarm that comes back does not ring a second time. [rungAt] is when it
 * really rang, null if it never did: only such an alarm can have a notification on screen.
 */
data class Alarm(
    val plan: AlarmPlan,
    val state: AlarmState,
    val rung: Boolean = false,
    val rungAt: Long? = null,
)

data class PhoneTime(
    val nowMs: Long,
    val zone: ZoneId,
)

/** The same ids TypeScript builds (tests/fixtures/shared/alarm-ids.json). */
object AlarmIds {
    const val TEST = "test"

    fun task(
        taskId: String,
        wall: String,
    ): String = "task:$taskId:$wall"

    fun snooze(
        taskId: String,
        epochMs: Long,
    ): String = "snooze:$taskId:$epochMs"
}
