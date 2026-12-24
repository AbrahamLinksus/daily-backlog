package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Repeated, out of order and calendar edge taps (docs/LLD.md sections 7.4, 13.2). */
class TapEdgeTest {
    private val shown = Alarm(plan("tapped", due = NOON - MINUTE), AlarmState.SHOWN, rung = true)

    private fun merged(
        alarms: List<Alarm>,
        decision: ActionDecision?,
    ): List<Alarm> =
        (alarms + decision?.alarms.orEmpty()).associateBy { it.plan.id }.values.toList()

    private fun tap(
        kind: ActionKind,
        alarms: List<Alarm>,
        day: String = "2026-12-24",
    ) = ActionRules.notificationTap(action(kind).copy(tapDay = day), "tapped", alarms)

    @Test
    fun everyButtonDeliveredTwiceActsOnce() {
        listOf(ActionKind.COMPLETE, ActionKind.SNOOZE, ActionKind.TOMORROW).forEach {
            val after = merged(listOf(shown), tap(it, listOf(shown)))

            assertNull(it.wire, tap(it, after))
        }
    }

    @Test
    fun aButtonBeforeItsAlarmRangIsIgnored() {
        assertNull(tap(ActionKind.COMPLETE, listOf(shown.copy(state = AlarmState.ARMED))))
    }

    @Test
    fun reopenIsNotANotificationButton() {
        assertNull(tap(ActionKind.REOPEN, listOf(shown)))
    }

    @Test
    fun tomorrowCrossesMonthYearAndLeapDayEnds() {
        val days =
            mapOf(
                "2026-12-31" to "2027-01-01",
                "2027-02-28" to "2027-03-01",
                "2028-02-28" to "2028-02-29",
                "2027-04-30" to "2027-05-01",
            )

        days.forEach { (tapDay, next) ->
            val decision = tap(ActionKind.TOMORROW, listOf(shown), tapDay)

            assertEquals(Reply.Moved(next), decision?.reply)
            val moved = decision?.alarms?.single { it.state == AlarmState.ARMED }
            assertEquals("task:$TASK:${next}T12:00", moved?.plan?.id)
        }
    }

    @Test
    fun aSecondWidgetTapReversesOnlyInsideFiveSeconds() {
        val until = NOON + ActionRules.UNDO_MS

        assertEquals(ActionKind.REOPEN, ActionRules.widgetKind(true, until, until - 1))
        assertNull(ActionRules.widgetKind(true, until, until))
        assertNull(ActionRules.widgetKind(true, until, until + 1))
    }

    @Test
    fun tickUndoTickLeavesTheAlarmAsItStarted() {
        val start = listOf(Alarm(plan("waiting"), AlarmState.ARMED))

        fun widget(
            alarms: List<Alarm>,
            kind: ActionKind,
        ) = merged(alarms, ActionRules.widgetTap(action(kind), alarms, AT_NOON))

        val ticked = widget(start, ActionKind.COMPLETE)
        val undone = widget(ticked, ActionKind.REOPEN)

        assertEquals(AlarmState.HELD, ticked.single().state)
        assertEquals(start, undone)
        assertEquals(ticked, widget(undone, ActionKind.COMPLETE))
    }

    @Test
    fun undoJustAfterTheAlarmTimeRingsItLateOnce() {
        val held = listOf(Alarm(plan("a", due = NOON - 1), AlarmState.HELD))

        val decision = ActionRules.widgetTap(action(ActionKind.REOPEN), held, AT_NOON)

        assertEquals(AlarmState.ARMED, decision.alarms.single().state)
    }

    @Test
    fun aTickLeavesAShownNotificationForThePublishToRemove() {
        val decision = ActionRules.widgetTap(action(ActionKind.COMPLETE), listOf(shown), AT_NOON)

        assertEquals(emptyList<Alarm>(), decision.alarms)
    }

    @Test
    fun anUndoTimeLeftFarAheadByAClockChangeIsIgnored() {
        val ahead = NOON + ActionRules.UNDO_MS + 1

        assertNull(ActionRules.widgetKind(true, ahead, NOON))
        assertEquals(ActionKind.COMPLETE, ActionRules.widgetKind(false, ahead, NOON))
    }
}
