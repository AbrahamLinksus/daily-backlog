package app.dailybacklog.nativekit.logic

import java.time.Instant
import java.time.LocalDate

/**
 * What to hand to Android now: [arm] is set, and [cancel] holds ids armed earlier that no longer
 * belong.
 */
data class Schedule(
    val arm: List<Alarm>,
    val cancel: Set<String>,
) {
    /**
     * Every id Android may hold while this is carried out. Saved first, so that a crash halfway
     * leaves nothing that can no longer be cancelled.
     */
    val beforeArming: List<String> get() = cancel.toList() + arm.map { it.plan.id }
}

/** When the stored alarms are armed (docs/LLD.md section 13.2). */
object ScheduleRules {
    fun schedule(
        alarms: List<Alarm>,
        armedBefore: Set<String>,
        time: PhoneTime,
    ): Schedule {
        // A summary of a past day is only left out: the clock may be set back again.
        val current = alarms.filterNot { isOfPastDay(it.plan, time) }
        val arm = AlarmRules.nearest(current, time.zone)
        return Schedule(arm, armedBefore - arm.map { it.plan.id }.toSet())
    }

    /**
     * The alarm as rung, or null to leave it as it is: not armed, not due yet (its time has
     * changed since Android got it), or a summary of a past day delivered over an hour late.
     */
    fun ring(
        alarm: Alarm,
        time: PhoneTime,
    ): Alarm? {
        val late = time.nowMs - alarm.plan.due.triggerAt(time.zone)
        val tooOld = late > AlarmRules.LATE_LIMIT_MS && isOfPastDay(alarm.plan, time)
        val rings = alarm.state == AlarmState.ARMED && late >= 0 && !tooOld
        return if (rings) AlarmRules.fired(alarm, time.nowMs) else null
    }

    /** A morning or evening summary belongs to its own day. */
    private fun isOfPastDay(
        plan: AlarmPlan,
        time: PhoneTime,
    ): Boolean {
        val summary = plan.kind == AlarmKind.MORNING || plan.kind == AlarmKind.EVENING
        return summary && dayOf(plan.due.triggerAt(time.zone), time) < dayOf(time.nowMs, time)
    }

    /** The test reminder has one fixed id and no task, so a new one replaces the last. */
    fun testAlarm(plan: AlarmPlan): Alarm {
        val test =
            plan.copy(id = AlarmIds.TEST, kind = AlarmKind.TEST, taskId = null, taskTime = null)
        return Alarm(test, AlarmState.ARMED)
    }

    private fun dayOf(
        epochMs: Long,
        time: PhoneTime,
    ): LocalDate = Instant.ofEpochMilli(epochMs).atZone(time.zone).toLocalDate()
}
