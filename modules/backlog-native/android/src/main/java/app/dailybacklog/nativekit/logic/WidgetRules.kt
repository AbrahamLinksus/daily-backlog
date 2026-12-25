package app.dailybacklog.nativekit.logic

import java.time.Instant
import java.time.LocalTime
import java.time.ZonedDateTime

/** The saved state the widget is drawn from, read in one transaction. */
data class WidgetState(
    val snapshotJson: String?,
    val actions: List<RecordedAction>,
    val undo: Map<String, Long>,
) {
    fun model(now: Now): WidgetModel =
        WidgetModel.build(SnapshotJson.readOrNull(snapshotJson), actions, undo, now)

    /** Whether [day] is the one the stored snapshot says was called off. */
    fun isCalledOff(day: String): Boolean = SnapshotJson.readOrNull(snapshotJson)?.gaveUpOn == day

    /**
     * Whether the task counts as done: the last tick or reopen not yet applied, else the
     * published row. A task the snapshot does not list counts as open.
     */
    fun isDone(taskId: String): Boolean {
        val last =
            actions
                .sortedBy { it.seq }
                .lastOrNull {
                    it.taskId == taskId &&
                        (it.kind == ActionKind.COMPLETE || it.kind == ActionKind.REOPEN)
                }
        if (last != null) return last.kind == ActionKind.COMPLETE
        val days = SnapshotJson.readOrNull(snapshotJson)?.days.orEmpty()
        return days.any { day -> day.rows.any { it.taskId == taskId && it.done } }
    }
}

/** What the widget decides apart from its contents (docs/LLD.md sections 7.4, 7.5). */
object WidgetRules {
    /** A row ticked for good: a tap on its tick opens the app instead of reversing it. */
    fun isSettled(row: ModelRow): Boolean = row.done && !row.undoable

    /**
     * What a tap on a tick means, or null to change nothing. [drawnDone] is the tick the owner
     * saw. If the saved row already differs from it (a second tap before the redraw, a late
     * picture, a row that has gone), the tap must not turn the tick into something unseen.
     */
    fun tickKind(
        drawnDone: Boolean,
        row: ModelRow?,
        undoUntilMs: Long?,
        nowMs: Long,
    ): ActionKind? =
        row
            ?.takeIf { it.done == drawnDone }
            ?.let { ActionRules.widgetKind(it.done, undoUntilMs, nowMs) }

    /** The height Android gives for a widget; it says 0 when it has none. */
    fun heightDp(reported: Int): Int? = reported.takeIf { it > 0 }

    /**
     * The first moment today at which the phone's clock is past the minute [clock], which lies
     * ahead or is running now. A minute the clocks skip is over when they jump.
     */
    fun minuteOver(
        time: PhoneTime,
        clock: String,
    ): Long {
        val now = Instant.ofEpochMilli(time.nowMs).atZone(time.zone)
        val next = now.toLocalDate().atTime(LocalTime.parse(clock)).plusMinutes(1)
        val jump = time.zone.rules.getTransition(next)?.takeIf { it.isGap }
        // In the hour that comes twice, the offset in force now picks the pass we are in.
        val over = jump?.instant ?: ZonedDateTime.ofLocal(next, time.zone, now.offset).toInstant()
        return over.toEpochMilli()
    }

    /** The start of the next day in the phone's zone, when the widget shows the next entry. */
    fun nextMidnight(time: PhoneTime): Long =
        Instant
            .ofEpochMilli(time.nowMs)
            .atZone(time.zone)
            .toLocalDate()
            .plusDays(1)
            .atStartOfDay(time.zone)
            .toInstant()
            .toEpochMilli()
}
