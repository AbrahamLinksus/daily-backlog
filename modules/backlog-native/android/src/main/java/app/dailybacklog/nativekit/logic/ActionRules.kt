package app.dailybacklog.nativekit.logic

import java.time.LocalDate

/** What the owner sees after a tap. */
sealed interface Reply {
    /** The notification closes. */
    data object Close : Reply

    /** "I'll remind you in an hour". */
    data object Snoozed : Reply

    /** "Already done" (D-61). */
    data object AlreadyDone : Reply

    /** The moved line of [day] in the widget snapshot. */
    data class Moved(
        val day: String,
    ) : Reply

    /** A widget tick: only the widget is redrawn. */
    data object Redraw : Reply
}

sealed interface UndoChange {
    data object None : UndoChange

    data class Start(
        val taskId: String,
        val untilMs: Long,
    ) : UndoChange

    data class Clear(
        val taskId: String,
    ) : UndoChange
}

/** [action] is what to save (null: nothing), [alarms] are the changed or new alarm rows. */
data class ActionDecision(
    val action: RecordedAction?,
    val reply: Reply,
    val alarms: List<Alarm> = emptyList(),
    val undo: UndoChange = UndoChange.None,
)

/** What a tap does inside Kotlin, before any JavaScript runs (docs/LLD.md sections 7.4, 13.2). */
object ActionRules {
    const val SNOOZE_MS = 3_600_000L
    const val UNDO_MS = 5_000L

    /**
     * The kind a tap on a widget tick means: a second tap inside the undo time reverses the
     * first. [rowDone] is the saved state; a row that is open again (reopened in the app) is
     * ticked. Null means the row is settled.
     */
    fun widgetKind(
        rowDone: Boolean,
        undoUntilMs: Long?,
        nowMs: Long,
    ): ActionKind? =
        when {
            !rowDone -> ActionKind.COMPLETE
            undoUntilMs != null && undoUntilMs - nowMs in 1..UNDO_MS -> ActionKind.REOPEN
            else -> null
        }

    fun widgetTap(
        action: RecordedAction,
        alarms: List<Alarm>,
        time: PhoneTime,
    ): ActionDecision {
        val own = alarms.filter { it.plan.taskId == action.taskId }
        if (action.kind == ActionKind.REOPEN) {
            val released =
                own.filter { it.state == AlarmState.HELD }.map { AlarmRules.release(it, time) }
            return ActionDecision(action, Reply.Redraw, released, UndoChange.Clear(action.taskId))
        }
        val undo = UndoChange.Start(action.taskId, action.at + UNDO_MS)
        return ActionDecision(action, Reply.Redraw, holdArmed(own), undo)
    }

    /**
     * A button on the notification of [alarmId]. Null means the tap is ignored: a second tap on
     * the same alarm, or an alarm that is no longer planned. A test reminder only closes.
     * Snooze and Tomorrow on a task that is already done say so (D-61): nothing is saved for
     * the drain, so the widget does not move the row. On a day [calledOff], Snooze arms
     * nothing but is still saved, so that "Keep going after all" can bring it back.
     */
    fun notificationTap(
        action: RecordedAction,
        alarmId: String,
        alarms: List<Alarm>,
        taskDone: Boolean = false,
        calledOff: Boolean = false,
    ): ActionDecision? {
        val tapped = alarms.firstOrNull { it.plan.id == alarmId } ?: return null
        if (tapped.state != AlarmState.SHOWN) return null
        val moot = taskDone && action.kind != ActionKind.COMPLETE
        if (tapped.plan.taskId == null || moot) {
            val reply = if (tapped.plan.taskId == null) Reply.Close else Reply.AlreadyDone
            return ActionDecision(null, reply, listOf(AlarmRules.hold(tapped)))
        }
        val own = alarms.filter { it.plan.taskId == action.taskId }
        val held = holdArmed(own) + AlarmRules.hold(tapped)
        // Snooze leaves the planned time alone: only an older snooze is superseded.
        val snoozes = own.filter { it.plan.kind == AlarmKind.SNOOZE }
        return when (action.kind) {
            ActionKind.COMPLETE -> ActionDecision(action, Reply.Close, held)
            ActionKind.SNOOZE -> {
                val superseded = holdArmed(snoozes) + AlarmRules.hold(tapped)
                if (calledOff) {
                    ActionDecision(action, Reply.Close, superseded)
                } else {
                    snooze(action, tapped.plan, superseded)
                }
            }
            ActionKind.TOMORROW -> tomorrow(action, tapped.plan, held)
            ActionKind.REOPEN -> null
        }
    }

    private fun holdArmed(alarms: List<Alarm>): List<Alarm> =
        alarms.filter { it.state == AlarmState.ARMED }.map(AlarmRules::hold)

    private fun snooze(
        action: RecordedAction,
        tapped: AlarmPlan,
        held: List<Alarm>,
    ): ActionDecision {
        val at = action.at + SNOOZE_MS
        val plan =
            tapped.copy(
                id = AlarmIds.snooze(action.taskId, at),
                kind = AlarmKind.SNOOZE,
                due = AlarmWhen.Epoch(at),
            )
        return ActionDecision(action, Reply.Snoozed, held + Alarm(plan, AlarmState.ARMED))
    }

    private fun tomorrow(
        action: RecordedAction,
        tapped: AlarmPlan,
        held: List<Alarm>,
    ): ActionDecision {
        val day = LocalDate.parse(action.tapDay).plusDays(1).toString()
        val moved =
            tapped.taskTime?.let { time ->
                val wall = "${day}T$time"
                val plan =
                    tapped.copy(
                        id = AlarmIds.task(action.taskId, wall),
                        kind = AlarmKind.TASK,
                        due = AlarmWhen.Wall(wall),
                    )
                Alarm(plan, AlarmState.ARMED)
            }
        return ActionDecision(action, Reply.Moved(day), held + listOfNotNull(moved))
    }
}
