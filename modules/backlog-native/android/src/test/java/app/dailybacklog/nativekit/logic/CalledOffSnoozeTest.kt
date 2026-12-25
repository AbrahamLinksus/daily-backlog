package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Test

class CalledOffSnoozeTest {
    private val snoozed =
        rangAlarm(plan("snooze:old", kind = AlarmKind.SNOOZE)).copy(state = AlarmState.ARMED)

    private fun tap(
        kind: ActionKind,
        calledOff: Boolean,
    ) = ActionRules.notificationTap(
        action(kind),
        "a",
        listOf(rangAlarm(plan("a")), snoozed),
        calledOff = calledOff,
    )

    @Test
    fun snoozeOnACalledOffDayArmsNothingSaysNothingAndIsSaved() {
        val decision = requireNotNull(tap(ActionKind.SNOOZE, calledOff = true))

        assertEquals(Reply.Close, decision.reply)
        assertEquals(action(ActionKind.SNOOZE), decision.action)
        assertEquals(
            mapOf("snooze:old" to AlarmState.HELD, "a" to AlarmState.HELD),
            decision.alarms.associate { it.plan.id to it.state },
        )
    }

    @Test
    fun theOtherButtonsDoNotChangeOnACalledOffDay() {
        listOf(ActionKind.COMPLETE, ActionKind.TOMORROW).forEach {
            assertEquals(tap(it, calledOff = false), tap(it, calledOff = true))
        }
    }
}
