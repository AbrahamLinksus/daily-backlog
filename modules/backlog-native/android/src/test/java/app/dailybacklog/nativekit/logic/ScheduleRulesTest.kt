package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Test

private const val DAY = 24 * 60 * MINUTE

class ScheduleRulesTest {
    private fun summary(
        id: String,
        due: Long,
        kind: AlarmKind = AlarmKind.MORNING,
    ) = Alarm(plan(id, due = due, taskId = null, kind = kind), AlarmState.ARMED)

    @Test
    fun scheduleArmsTheNearestFiftyAndCancelsTheRest() {
        val alarms = (1..51).map { Alarm(plan("$it", due = NOON + it), AlarmState.ARMED) }

        val schedule = ScheduleRules.schedule(alarms, setOf("1", "51", "gone"), AT_NOON)

        assertEquals((1..50).map { "$it" }, schedule.arm.map { it.plan.id })
        assertEquals(setOf("51", "gone"), schedule.cancel)
    }

    @Test
    fun aSummaryFromAnEarlierDayIsNotArmed() {
        val yesterday = summary("morning", NOON - DAY)
        val evening = summary("evening", NOON - DAY, AlarmKind.EVENING)
        val today = summary("today", NOON - MINUTE)
        val task = Alarm(plan("task", due = NOON - DAY), AlarmState.ARMED)

        val schedule =
            ScheduleRules.schedule(listOf(yesterday, evening, today, task), emptySet(), AT_NOON)

        assertEquals(listOf("task", "today"), schedule.arm.map { it.plan.id })
    }

    @Test
    fun aDateSetAheadAndBackLeavesTheSkippedSummaryArmed() {
        val stored = listOf(summary("morning", NOON + MINUTE))
        val ahead = PhoneTime(NOON + 14 * DAY, AT_NOON.zone)

        val skipped = ScheduleRules.schedule(stored, setOf("morning"), ahead)
        val back = ScheduleRules.schedule(stored, emptySet(), AT_NOON)

        assertEquals(emptyList<Alarm>(), skipped.arm)
        assertEquals(setOf("morning"), skipped.cancel)
        assertEquals(listOf("morning"), back.arm.map { it.plan.id })
    }

    @Test
    fun aSummaryOfAPastDayRingsOnlyWithinAnHourOfItsTime() {
        val midnight = NOON - 12 * 60 * MINUTE
        val evening = summary("evening", midnight - 5 * MINUTE, AlarmKind.EVENING)
        val inTime = PhoneTime(midnight + 55 * MINUTE, AT_NOON.zone)
        val tooLate = PhoneTime(midnight + 55 * MINUTE + 1, AT_NOON.zone)

        assertEquals(AlarmRules.fired(evening, inTime.nowMs), ScheduleRules.ring(evening, inTime))
        assertEquals(null, ScheduleRules.ring(evening, tooLate))
    }

    @Test
    fun aSummaryOfTodayAndATaskRingHoweverLate() {
        val today = summary("today", NOON - 3 * 60 * MINUTE)
        val task = Alarm(plan("task", due = NOON - DAY), AlarmState.ARMED)

        listOf(today, task).forEach {
            assertEquals(AlarmRules.fired(it, NOON), ScheduleRules.ring(it, AT_NOON))
        }
    }

    @Test
    fun anAlarmThatIsNotDueOrNotArmedDoesNotRing() {
        val early = Alarm(plan("a", due = NOON + 1), AlarmState.ARMED)
        val held = Alarm(plan("b", due = NOON), AlarmState.HELD)

        listOf(early, held).forEach { assertEquals(null, ScheduleRules.ring(it, AT_NOON)) }
    }

    @Test
    fun theIdsSavedBeforeArmingCoverTheCancelledAndTheNewOnes() {
        val alarms = listOf(Alarm(plan("new"), AlarmState.ARMED))

        val schedule = ScheduleRules.schedule(alarms, setOf("old"), AT_NOON)

        assertEquals(listOf("old", "new"), schedule.beforeArming)
    }

    @Test
    fun testAlarmAlwaysHasTheSameIdAndNoTask() {
        val alarm = ScheduleRules.testAlarm(plan("random"))

        assertEquals(AlarmIds.TEST, alarm.plan.id)
        assertEquals(AlarmKind.TEST, alarm.plan.kind)
        assertEquals(null, alarm.plan.taskId)
        assertEquals(AlarmState.ARMED, alarm.state)
    }

    @Test
    fun armedIdsReadBackAndAnUnreadableValueIsEmpty() {
        assertEquals(setOf("a", "b"), readIds(writeIds(listOf("a", "b"))))
        assertEquals(emptySet<String>(), readIds("not a list"))
    }
}
