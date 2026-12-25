package app.dailybacklog.nativekit.store

import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.AlarmState
import app.dailybacklog.nativekit.logic.NOON
import app.dailybacklog.nativekit.logic.Reply
import app.dailybacklog.nativekit.logic.action
import app.dailybacklog.nativekit.logic.plan
import org.junit.Assert.assertEquals
import org.junit.Test

class CalledOffTapTest {
    private val phone = TestPhone()

    private fun snoozeAfterPublishing(gaveUpOn: String): Reply? {
        phone.publish(
            snapshot = fiveOpen().put("gaveUpOn", gaveUpOn),
            alarms = listOf(plan("a", due = NOON, taskId = id(1))),
        )
        phone.store.fire("a", phone.time(NOON))
        return phone.store.notificationTap(action(ActionKind.SNOOZE, taskId = id(1)), "a")?.reply
    }

    @Test
    fun theStoredDayCalledOffStopsASnoozeAndKeepsTheTap() {
        val reply = snoozeAfterPublishing("2026-12-24")

        assertEquals(Reply.Close, reply)
        assertEquals(mapOf("a" to AlarmState.HELD), phone.states())
        assertEquals(listOf(ActionKind.SNOOZE), phone.store.actions().map { it.kind })
    }

    @Test
    fun theDayAfterSnoozeWorksAsUsual() {
        assertEquals(Reply.Snoozed, snoozeAfterPublishing("2026-12-23"))
        assertEquals(2, phone.states().size)
    }
}
