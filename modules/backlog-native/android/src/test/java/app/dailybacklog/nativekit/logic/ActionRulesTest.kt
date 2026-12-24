package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ActionRulesTest {
    private val rung = Alarm(plan("tapped", due = NOON - MINUTE), AlarmState.SHOWN, rung = true)
    private val waiting = Alarm(plan("waiting"), AlarmState.ARMED)
    private val other = Alarm(plan("other", taskId = OTHER), AlarmState.ARMED)
    private val all = listOf(rung, waiting, other)

    private fun tap(
        kind: ActionKind,
        alarms: List<Alarm> = all,
        alarmId: String = "tapped",
    ) = ActionRules.notificationTap(action(kind), alarmId, alarms)

    private fun states(decision: ActionDecision?) =
        decision?.alarms.orEmpty().associate { it.plan.id to it.state }

    @Test
    fun doneHoldsTheTasksAlarmsAndClosesTheNotification() {
        val decision = tap(ActionKind.COMPLETE)

        assertEquals(Reply.Close, decision?.reply)
        assertEquals(ActionKind.COMPLETE, decision?.action?.kind)
        assertEquals(
            mapOf("tapped" to AlarmState.HELD, "waiting" to AlarmState.HELD),
            states(decision),
        )
    }

    @Test
    fun snoozeArmsANewAlarmAnHourAfterTheTap() {
        val decision = tap(ActionKind.SNOOZE)

        val added = decision?.alarms?.single { it.state == AlarmState.ARMED }?.plan
        assertEquals("snooze:$TASK:${NOON + 60 * MINUTE}", added?.id)
        assertEquals(AlarmKind.SNOOZE, added?.kind)
        assertEquals(AlarmWhen.Epoch(NOON + 60 * MINUTE), added?.due)
        assertEquals(Reply.Snoozed, decision?.reply)
    }

    @Test
    fun tomorrowMovesTheAlarmToTheNextDayAtTheTaskTime() {
        val decision = tap(ActionKind.TOMORROW)

        val added = decision?.alarms?.single { it.state == AlarmState.ARMED }?.plan
        assertEquals("task:$TASK:2026-12-25T12:00", added?.id)
        assertEquals(AlarmWhen.Wall("2026-12-25T12:00"), added?.due)
        assertEquals(Reply.Moved("2026-12-25"), decision?.reply)
    }

    @Test
    fun tomorrowWithoutATaskTimeAddsNoAlarm() {
        val untimed = rung.copy(plan = plan("tapped", taskTime = null))

        val decision = tap(ActionKind.TOMORROW, listOf(untimed))

        assertEquals(mapOf("tapped" to AlarmState.HELD), states(decision))
    }

    @Test
    fun aSecondTapOnTheSameAlarmIsIgnored() {
        val held = tap(ActionKind.COMPLETE)?.alarms.orEmpty()

        assertNull(tap(ActionKind.SNOOZE, held))
    }

    @Test
    fun aTapOnAnAlarmNoLongerPlannedIsIgnored() {
        assertNull(tap(ActionKind.COMPLETE, alarmId = "gone"))
    }

    @Test
    fun aTestReminderOnlyCloses() {
        val test = Alarm(plan("test", taskId = null), AlarmState.SHOWN, rung = true)

        val decision = tap(ActionKind.COMPLETE, listOf(test), "test")

        assertNull(decision?.action)
        assertEquals(Reply.Close, decision?.reply)
    }

    @Test
    fun widgetTickHoldsWaitingAlarmsAndStartsTheUndoTime() {
        val decision = ActionRules.widgetTap(action(ActionKind.COMPLETE), all, AT_NOON)

        assertEquals(mapOf("waiting" to AlarmState.HELD), states(decision))
        assertEquals(UndoChange.Start(TASK, NOON + 5_000), decision.undo)
    }

    @Test
    fun reopenArmsTheHeldAlarmAgainAndEndsTheUndoTime() {
        val held = listOf(AlarmRules.hold(waiting))

        val decision = ActionRules.widgetTap(action(ActionKind.REOPEN), held, AT_NOON)

        assertEquals(mapOf("waiting" to AlarmState.ARMED), states(decision))
        assertEquals(UndoChange.Clear(TASK), decision.undo)
    }

    @Test
    fun reopenDoesNotRingAnAlarmThatAlreadyRang() {
        val held = listOf(AlarmRules.hold(rung))

        val decision = ActionRules.widgetTap(action(ActionKind.REOPEN), held, AT_NOON)

        assertEquals(mapOf("tapped" to AlarmState.SHOWN), states(decision))
    }

    @Test
    fun aRepeatedWidgetTapReversesThenSettles() {
        assertEquals(ActionKind.COMPLETE, ActionRules.widgetKind(false, null, NOON))
        assertEquals(ActionKind.REOPEN, ActionRules.widgetKind(true, NOON + 1, NOON))
        assertNull(ActionRules.widgetKind(true, NOON, NOON))
        assertEquals(ActionKind.COMPLETE, ActionRules.widgetKind(false, NOON - 1, NOON))
    }

    @Test
    fun tomorrowsConfirmationNamesTheDayTheTaskMovedTo() {
        val snapshots = sharedFixture("widget-cases.json").getJSONObject("snapshots")
        val snapshot = SnapshotJson.read(snapshots.getJSONObject("fiveOpen").toString())

        val reply = tap(ActionKind.TOMORROW)?.reply as Reply.Moved

        assertEquals("Moved to Friday", snapshot.movedLine(reply.day))
    }

    @Test
    fun snoozeLeavesThePlannedReminderArmedAndHoldsTheOlderSnooze() {
        val planned = waiting.copy(plan = plan("planned"))
        val older = Alarm(plan("older", kind = AlarmKind.SNOOZE), AlarmState.ARMED)

        val decision = tap(ActionKind.SNOOZE, listOf(rung, planned, older))

        val changed = states(decision)
        assertEquals(null, changed["planned"])
        assertEquals(AlarmState.HELD, changed["older"])
        assertEquals(AlarmState.HELD, changed["tapped"])
    }
}
