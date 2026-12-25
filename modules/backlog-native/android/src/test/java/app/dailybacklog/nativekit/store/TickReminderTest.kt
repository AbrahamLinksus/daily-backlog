package app.dailybacklog.nativekit.store

import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.AlarmState
import app.dailybacklog.nativekit.logic.MINUTE
import app.dailybacklog.nativekit.logic.NOON
import app.dailybacklog.nativekit.logic.Reply
import app.dailybacklog.nativekit.logic.action
import app.dailybacklog.nativekit.logic.plan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/** A ticked task's reminder: its buttons, and publishes around the undo (LLD 4.2, 7.4, 13.2). */
class TickReminderTest {
    private val phone = TestPhone()
    private val reminder = plan("r1", due = NOON + 30 * MINUTE, taskId = id(1))

    @Before
    fun publishTheDay() {
        phone.publish(alarms = listOf(reminder))
    }

    @Test
    fun snoozeOrTomorrowOnATickedTasksReminderSaysAlreadyDone() {
        listOf(ActionKind.SNOOZE, ActionKind.TOMORROW).forEach { kind ->
            val fresh = TestPhone().apply { publish(alarms = listOf(reminder)) }
            fresh.store.fire("r1", fresh.time(NOON + 30 * MINUTE))
            fresh.tap(1, drawnDone = false, afterMs = 31 * MINUTE)

            val tap = fresh.store.notificationTap(action(kind, taskId = id(1)), "r1")

            assertEquals(kind.wire, Reply.AlreadyDone, tap?.reply)
            assertEquals(kind.wire, mapOf("r1" to AlarmState.HELD), fresh.states())
            assertEquals(1, fresh.store.actions().size)
            assertEquals(5, fresh.model(32 * MINUTE).total)
        }
    }

    @Test
    fun aPublishedDoneRowAlsoStopsSnooze() {
        phone.store.fire("r1", phone.time(NOON + 30 * MINUTE))
        phone.publish(done(1), alarms = listOf(reminder), atMs = NOON + 31 * MINUTE)

        val tap = phone.store.notificationTap(action(ActionKind.SNOOZE, taskId = id(1)), "r1")

        assertEquals(Reply.AlreadyDone, tap?.reply)
        assertTrue(phone.store.actions().isEmpty())
    }

    @Test
    fun aReopenedTaskCanBeSnoozedAgain() {
        phone.store.fire("r1", phone.time(NOON + 30 * MINUTE))
        phone.tap(1, drawnDone = false, afterMs = 31 * MINUTE)
        phone.tap(1, drawnDone = true, afterMs = 31 * MINUTE + 1_000)

        val tap = phone.store.notificationTap(action(ActionKind.SNOOZE, taskId = id(1)), "r1")

        assertEquals(Reply.Snoozed, tap?.reply)
    }

    @Test
    fun aPublishInsideTheUndoTimeHoldsTheReminderUntilTheNextOne() {
        phone.tap(1, drawnDone = false)
        val tick = phone.store.actions().single()

        phone.publish(done(1), ack = listOf(tick.id), seen = tick.seq, atMs = NOON + 4_999)
        assertEquals(mapOf("r1" to AlarmState.HELD), phone.states())

        phone.publish(done(1), atMs = NOON + 5_000)
        assertTrue(phone.states().isEmpty())
    }

    @Test
    fun aReminderThatRangMinutesAgoNeverRingsAgainAfterAPublishAndAnUndo() {
        phone.store.fire("r1", phone.time(NOON + 30 * MINUTE))
        val at = 31 * MINUTE
        phone.tap(1, drawnDone = false, afterMs = at)
        val tick = phone.store.actions().single()
        phone.publish(done(1), ack = listOf(tick.id), seen = tick.seq, atMs = NOON + at + 1_000)

        phone.tap(1, drawnDone = true, afterMs = at + 2_000)

        assertEquals(mapOf("r1" to AlarmState.SHOWN), phone.states())
        assertNull(phone.store.fire("r1", phone.time(NOON + at + 3_000)))
        val reopen = phone.store.actions().single()
        phone.publish(
            alarms = listOf(reminder),
            ack = listOf(reopen.id),
            seen = reopen.seq,
            atMs = NOON + at + 4_000,
        )
        assertEquals(mapOf("r1" to AlarmState.SHOWN), phone.states())
    }

    @Test
    fun aReminderThatRangLongAgoIsDroppedAndAnUndoArmsNothing() {
        phone.store.fire("r1", phone.time(NOON + 30 * MINUTE))
        val at = 2 * 3_600_000L
        phone.tap(1, drawnDone = false, afterMs = at)
        val tick = phone.store.actions().single()
        phone.publish(done(1), ack = listOf(tick.id), seen = tick.seq, atMs = NOON + at + 1_000)

        phone.tap(1, drawnDone = true, afterMs = at + 2_000)

        // Too old to be kept, so there is nothing that undo could arm.
        assertTrue(phone.states().isEmpty())
        assertNull(phone.store.fire("r1", phone.time(NOON + at + 3_000)))
    }
}
