package app.dailybacklog.nativekit.store

import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.ActionSource
import app.dailybacklog.nativekit.logic.AlarmState
import app.dailybacklog.nativekit.logic.CharacterState
import app.dailybacklog.nativekit.logic.MINUTE
import app.dailybacklog.nativekit.logic.NOON
import app.dailybacklog.nativekit.logic.PublishResult
import app.dailybacklog.nativekit.logic.WidgetRules
import app.dailybacklog.nativekit.logic.WidgetStatus
import app.dailybacklog.nativekit.logic.action
import app.dailybacklog.nativekit.logic.plan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.json.JSONObject

/** Ticks and undo through the real store (docs/LLD.md sections 7.4, 7.5, 13.2). */
class WidgetTickTest {
    private val phone = TestPhone()
    private val reminder = plan("r1", due = NOON + 30 * MINUTE, taskId = id(1))

    @Before
    fun publishTheDay() {
        phone.publish(alarms = listOf(reminder))
    }

    private fun kinds() = phone.store.actions().map { it.kind }

    private fun undo() = phone.store.widgetState().undo

    private fun without(n: Int): JSONObject {
        val json = fiveOpen()
        val day = json.getJSONArray("days").getJSONObject(0)
        val rows = day.getJSONArray("rows")
        rows.remove((0 until rows.length()).first { rows.getJSONObject(it).getString("taskId") == id(n) })
        day.put("total", rows.length())
        day.getJSONArray("faces").remove(1)
        return json
    }

    @Test
    fun aTickIsSavedAtOnceWithAFilledTickInPlace() {
        phone.tap(1, drawnDone = false)

        val saved = phone.store.actions().single()
        assertEquals(ActionKind.COMPLETE to ActionSource.WIDGET, saved.kind to saved.from)
        assertEquals(Triple(id(1), NOON, "2026-12-24"), Triple(saved.taskId, saved.at, saved.tapDay))
        assertEquals(mapOf(id(1) to NOON + 5_000), undo())
        assertEquals(mapOf("r1" to AlarmState.HELD), phone.states())
        assertEquals(listOf("2", "1", "3", "4", "5"), phone.order())
        assertEquals(true to true, phone.row(1).done to phone.row(1).undoable)
        assertEquals(1, phone.model().done)
    }

    @Test
    fun aSecondTapOnTheFilledTickReversesUpToJustUnderFiveSeconds() {
        listOf(0L, 1L, 4_999L).forEach { after ->
            val fresh = TestPhone().apply { publish(alarms = listOf(reminder)) }
            fresh.tap(1, drawnDone = false)

            val undone = fresh.tap(1, drawnDone = true, afterMs = after)

            assertEquals("$after", ActionKind.REOPEN, undone?.action?.kind)
            assertEquals("$after", false, fresh.row(1, after).done)
            assertEquals("$after", mapOf("r1" to AlarmState.ARMED), fresh.states())
            assertTrue("$after", fresh.store.widgetState().undo.isEmpty())
        }
    }

    @Test
    fun aSecondTapAtOrAfterFiveSecondsChangesNothing() {
        phone.tap(1, drawnDone = false)

        assertNull(phone.tap(1, drawnDone = true, afterMs = 5_000))
        assertNull(phone.tap(1, drawnDone = true, afterMs = 5_001))

        assertEquals(listOf(ActionKind.COMPLETE), kinds())
        assertEquals(mapOf("r1" to AlarmState.HELD), phone.states())
    }

    @Test
    fun atFiveSecondsTheRowSettlesAtTheBottom() {
        phone.tap(1, drawnDone = false)

        assertEquals(listOf("2", "1", "3", "4", "5"), phone.order(4_999))
        assertEquals(listOf("2", "3", "4", "5", "1"), phone.order(5_000))
        assertTrue(WidgetRules.isSettled(phone.row(1, 5_000)))
    }

    @Test
    fun threeQuickTapsOnTheRedrawnTickAlternateAndRestartTheUndoTime() {
        phone.tap(1, drawnDone = false)
        phone.tap(1, drawnDone = true, afterMs = 100)
        phone.tap(1, drawnDone = false, afterMs = 200)

        assertEquals(listOf(ActionKind.COMPLETE, ActionKind.REOPEN, ActionKind.COMPLETE), kinds())
        assertEquals(mapOf(id(1) to NOON + 5_200), undo())
        assertEquals(mapOf("r1" to AlarmState.HELD), phone.states())
    }

    @Test
    fun threeQuickTapsBeforeAnyRedrawSaveOneTick() {
        repeat(3) { phone.tap(1, drawnDone = false, afterMs = it * 100L) }

        assertEquals(listOf(ActionKind.COMPLETE), kinds())
        assertEquals(mapOf(id(1) to NOON + 5_000), undo())
    }

    @Test
    fun twoTicksKeepTheirOwnUndoTimes() {
        phone.tap(1, drawnDone = false)
        phone.tap(2, drawnDone = false, afterMs = 2_000)

        assertEquals(listOf("2", "1", "3", "4", "5"), phone.order(2_000))
        assertEquals(listOf("2", "3", "4", "5", "1"), phone.order(5_000))

        phone.tap(2, drawnDone = true, afterMs = 6_000)

        assertEquals(listOf(true, false), listOf(1, 2).map { phone.row(it, 6_000).done })
        assertEquals(1, phone.model(6_000).done)
    }

    @Test
    fun aTickOnARowAPublishHasJustRemovedSavesNothing() {
        phone.publish(without(2))

        assertNull(phone.tap(2, drawnDone = false))

        assertTrue(phone.store.actions().isEmpty())
        assertTrue(undo().isEmpty())
    }

    @Test
    fun aPublishThatHasNotSeenTheTickIsRefusedAndTheUndoStays() {
        phone.tap(1, drawnDone = false)

        assertEquals(PublishResult.NEWER_ACTIONS, phone.publish(atMs = NOON + 1_000))

        assertEquals(true, phone.row(1, 1_000).undoable)
    }

    @Test
    fun aPublishOfTheTickDoesNotEndTheUndoTime() {
        phone.tap(1, drawnDone = false)
        val tick = phone.store.actions().single()

        phone.publish(done(1), ack = listOf(tick.id), seen = tick.seq, atMs = NOON + 1_000)

        assertEquals(true, phone.row(1, 2_000).undoable)
        assertEquals(listOf("2", "1", "3", "4", "5"), phone.order(2_000))
        assertEquals(ActionKind.REOPEN, phone.tap(1, drawnDone = true, afterMs = 3_000)?.action?.kind)
        assertEquals(false, phone.row(1, 3_000).done)
        assertEquals(mapOf("r1" to AlarmState.ARMED), phone.states())
        // The publish that follows the undo keeps it armed.
        val undone = phone.store.actions().single()
        phone.publish(alarms = listOf(reminder), ack = listOf(undone.id), seen = undone.seq)
        assertEquals(mapOf("r1" to AlarmState.ARMED), phone.states())
    }

    @Test
    fun aTapAfterTheClockMovedPastTheUndoTimeOrFarBackChangesNothing() {
        phone.tap(1, drawnDone = false)

        assertNull(phone.tap(1, drawnDone = true, afterMs = 3_600_000))
        assertNull(phone.tap(1, drawnDone = true, afterMs = -3_600_000))

        assertEquals(listOf(ActionKind.COMPLETE), kinds())
        assertEquals(true, WidgetRules.isSettled(phone.row(1, -3_600_000)))
    }

    @Test
    fun aClockSetBackByASecondSettlesTheRowEarly() {
        phone.tap(1, drawnDone = false)

        assertEquals(false, phone.row(1, -1_000).undoable)
        assertNull(phone.tap(1, drawnDone = true, afterMs = -1_000))
    }

    @Test
    fun aTickJustBeforeMidnightIsSavedForItsDay() {
        val beforeMidnight = 12 * 3_600_000L - 2_000

        phone.tap(1, drawnDone = false, afterMs = beforeMidnight)

        assertEquals("2026-12-24", phone.store.actions().single().tapDay)
        assertEquals(2, phone.model(beforeMidnight + 2_000).total)
    }

    @Test
    fun aTaskStillListedTomorrowCanBeUndoneJustAfterMidnight() {
        val beforeMidnight = 12 * 3_600_000L - 2_000
        phone.tap(1, drawnDone = false, afterMs = beforeMidnight)

        val undone = phone.tap(1, drawnDone = true, afterMs = beforeMidnight + 3_000)

        assertEquals(ActionKind.REOPEN to "2026-12-25", undone?.action?.kind to undone?.action?.tapDay)
    }

    /** A known edge: see the Tester's report. Tomorrow's list has no such row. */
    @Test
    fun aTaskNotListedTomorrowCannotBeUndoneAfterMidnight() {
        val beforeMidnight = 12 * 3_600_000L - 2_000
        phone.tap(5, drawnDone = false, afterMs = beforeMidnight)

        assertNull(phone.tap(5, drawnDone = true, afterMs = beforeMidnight + 3_000))

        assertEquals(listOf(ActionKind.COMPLETE), kinds())
    }

    @Test
    fun withEverythingDoneTheEveningShowsSettledRowsAndTheLastFace() {
        (1..5).forEach { phone.tap(it, drawnDone = false, afterMs = it * 100L) }
        val evening = 6 * 3_600_000L

        val model = phone.model(evening)

        assertEquals(WidgetStatus.DAY, model.status)
        assertEquals(5 to 5, model.done to model.total)
        assertEquals(CharacterState.ALL_DONE, model.state)
        val faces = fiveOpen().getJSONArray("days").getJSONObject(0).getJSONArray("faces")
        assertEquals(faces.getJSONObject(5).getString("line"), model.line)
        assertEquals(listOf("2", "1", "3", "4", "5"), phone.order(evening))
        assertTrue(model.rows.all(WidgetRules::isSettled))
        assertNull(phone.tap(3, drawnDone = true, afterMs = evening))
    }

    @Test
    fun aTickLeavesAReminderOnScreenAndUndoNeverRingsItAgain() {
        val due = NOON + 30 * MINUTE
        phone.store.fire("r1", phone.time(due))
        val at = 31 * MINUTE

        phone.tap(1, drawnDone = false, afterMs = at)
        assertEquals(mapOf("r1" to AlarmState.SHOWN), phone.states())

        phone.tap(1, drawnDone = true, afterMs = at + 1_000)
        assertEquals(mapOf("r1" to AlarmState.SHOWN), phone.states())
        assertNull(phone.store.fire("r1", phone.time(NOON + at + 2_000)))
    }

    @Test
    fun doneOnAReminderLeftOnScreenAfterATickKeepsTheRowDone() {
        phone.store.fire("r1", phone.time(NOON + 30 * MINUTE))
        phone.tap(1, drawnDone = false, afterMs = 31 * MINUTE)

        phone.store.notificationTap(action(ActionKind.COMPLETE, taskId = id(1)), "r1")

        assertEquals(1, phone.model(32 * MINUTE).done)
        assertEquals(mapOf("r1" to AlarmState.HELD), phone.states())
    }

    @Test
    fun aTickedTasksPendingReminderCannotRingAndUndoArmsItAgain() {
        phone.tap(1, drawnDone = false)
        assertNull(phone.store.fire("r1", phone.time(NOON + 30 * MINUTE)))

        phone.tap(1, drawnDone = true, afterMs = 1_000)

        assertEquals(mapOf("r1" to AlarmState.ARMED), phone.states())
    }
}
