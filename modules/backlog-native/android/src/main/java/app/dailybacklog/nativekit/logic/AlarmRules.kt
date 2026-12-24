package app.dailybacklog.nativekit.logic

import java.time.ZoneId

enum class PublishResult(
    override val wire: String,
) : Wired {
    OK("ok"),
    NEWER_ACTIONS("newer_actions"),
    OLDER_STORE("older_store"),
}

/**
 * What the database holds when a publish arrives. [actions] are those not yet acknowledged, and
 * [undo] maps a task id to the end of its undo time.
 */
data class NativeState(
    val actions: List<RecordedAction>,
    val lastStoreSeq: Long?,
    val alarms: List<Alarm>,
    val undo: Map<String, Long> = emptyMap(),
)

/** [alarms] replaces the stored set and [cancelTags] lists notifications to remove, when OK. */
data class PublishDecision(
    val result: PublishResult,
    val alarms: List<Alarm> = emptyList(),
    val cancelTags: Set<String> = emptySet(),
)

/** The publish rules of docs/LLD.md section 13.2, and what follows from them for one alarm. */
object AlarmRules {
    const val LATE_LIMIT_MS = 3_600_000L
    const val ARM_LIMIT = 50

    fun publish(
        state: NativeState,
        payload: PublishPayload,
        time: PhoneTime,
    ): PublishDecision {
        val refusal = refusal(state, payload)
        if (refusal != null) return PublishDecision(refusal)
        val known = state.alarms.associateBy { it.plan.id }
        val planned = payload.alarms.map { replace(known[it.id], it, payload.quietPast, time) }
        val alarms = planned + pendingTests(state.alarms, planned)
        val cancel = cancelTags(state.alarms, alarms)
        val remembered = recentlyRung(state.alarms, alarms, time)
        val waiting = heldForUndo(state, alarms + remembered, time)
        return PublishDecision(PublishResult.OK, alarms + remembered + waiting, cancel)
    }

    /** The alarm has just rung. */
    fun fired(
        alarm: Alarm,
        atMs: Long,
    ): Alarm = alarm.copy(state = AlarmState.SHOWN, rung = true, rungAt = atMs)

    fun hold(alarm: Alarm): Alarm = alarm.copy(state = AlarmState.HELD)

    /** Gives a held alarm back: quiet if it already rang or is over an hour late. */
    fun release(
        alarm: Alarm,
        time: PhoneTime,
    ): Alarm =
        when {
            alarm.rung -> alarm.copy(state = AlarmState.SHOWN)
            else -> fresh(alarm.plan, quietPast = false, time = time)
        }

    /** The armed alarms to hand to Android, nearest first. */
    fun nearest(
        alarms: List<Alarm>,
        zone: ZoneId,
    ): List<Alarm> =
        alarms
            .filter { it.state == AlarmState.ARMED }
            .sortedBy { it.plan.due.triggerAt(zone) }
            .take(ARM_LIMIT)

    private fun refusal(
        state: NativeState,
        payload: PublishPayload,
    ): PublishResult? {
        val acknowledged = payload.ackActionIds.toSet()
        val unseen = state.actions.any { it.seq > payload.seenActionSeq && it.id !in acknowledged }
        val last = state.lastStoreSeq
        return when {
            unseen -> PublishResult.NEWER_ACTIONS
            last != null && payload.storeSeq < last -> PublishResult.OLDER_STORE
            else -> null
        }
    }

    private fun replace(
        old: Alarm?,
        plan: AlarmPlan,
        quietPast: Boolean,
        time: PhoneTime,
    ): Alarm =
        when {
            old == null -> fresh(plan, quietPast, time)
            old.state == AlarmState.SHOWN || old.rung ->
                Alarm(plan, AlarmState.SHOWN, rung = true, rungAt = old.rungAt)
            old.state == AlarmState.ARMED && old.plan.due == plan.due -> Alarm(plan, AlarmState.ARMED)
            else -> fresh(plan, quietPast, time)
        }

    /**
     * A time still ahead is armed. A passed one is armed too (so it rings at once) if at most an
     * hour late and not [quietPast]; otherwise it counts as shown.
     */
    private fun fresh(
        plan: AlarmPlan,
        quietPast: Boolean,
        time: PhoneTime,
    ): Alarm {
        val late = time.nowMs - plan.due.triggerAt(time.zone)
        val silent = late > 0 && (quietPast || late > LATE_LIMIT_MS)
        return if (silent) {
            Alarm(plan, AlarmState.SHOWN, rung = true)
        } else {
            Alarm(plan, AlarmState.ARMED)
        }
    }

    /**
     * A test reminder is never in the plan, so a publish keeps one that is waiting or on screen.
     * Its button tap holds it, and the next publish then drops it.
     */
    private fun pendingTests(
        old: List<Alarm>,
        planned: List<Alarm>,
    ): List<Alarm> {
        val ids = planned.map { it.plan.id }.toSet()
        return old.filter {
            it.plan.kind == AlarmKind.TEST && it.state != AlarmState.HELD && it.plan.id !in ids
        }
    }

    /**
     * A tag's notification belongs to the alarm that rang last (a planned one if two tie). It is
     * removed only if that alarm is still shown and has left the plan; a tapped one is held, so
     * its confirmation stays.
     */
    private fun cancelTags(
        old: List<Alarm>,
        planned: List<Alarm>,
    ): Set<String> {
        val ids = planned.map { it.plan.id }.toSet()
        val latest = compareBy<Alarm> { it.rungAt }.thenBy { it.plan.id in ids }
        return old
            .filter { it.rungAt != null }
            .groupBy { it.plan.notificationTag }
            .filterValues { alarms ->
                val onScreen = alarms.maxWith(latest)
                onScreen.state == AlarmState.SHOWN && onScreen.plan.id !in ids
            }.keys
    }

    /**
     * Task and snooze reminders that rang under an hour ago and left the plan, kept as held so
     * that an undo or a reopen never rings them again.
     */
    private fun recentlyRung(
        old: List<Alarm>,
        planned: List<Alarm>,
        time: PhoneTime,
    ): List<Alarm> {
        val ids = planned.map { it.plan.id }.toSet()
        return old
            .filter { it.rung && it.plan.id !in ids }
            .filter { it.plan.kind == AlarmKind.TASK || it.plan.kind == AlarmKind.SNOOZE }
            .filter { time.nowMs - it.plan.due.triggerAt(time.zone) < LATE_LIMIT_MS }
            .map(::hold)
    }

    /**
     * Held alarms of a task still inside its undo time, so that undo can give them back. They
     * stay held, and the first publish after that time drops them.
     */
    private fun heldForUndo(
        state: NativeState,
        kept: List<Alarm>,
        time: PhoneTime,
    ): List<Alarm> {
        val ids = kept.map { it.plan.id }.toSet()
        return state.alarms.filter {
            val until = state.undo[it.plan.taskId]
            val undoable = until != null && until - time.nowMs in 1..ActionRules.UNDO_MS
            undoable && it.state == AlarmState.HELD && it.plan.id !in ids
        }
    }
}
