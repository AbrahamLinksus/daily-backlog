package app.dailybacklog.nativekit.notify

import android.app.Notification
import android.app.FakeNotificationManager
import android.content.ContextWrapper
import android.service.notification.StatusBarNotification
import app.dailybacklog.nativekit.alarms.ReminderNotices
import org.junit.Assert.assertEquals
import org.junit.Test

private class Posted(
    private val postedTag: String,
    private val postedId: Int,
    private val buttons: Int,
) : StatusBarNotification("p", "p", 0, "t", 0, 0, 0, Notification(), null, 0L) {
    private val notice =
        Notification.Builder(ContextWrapper(null), "reminders").setGroup(ReminderNotices.GROUP).build().also {
            if (buttons > 0) it.actions = arrayOfNulls<Notification.Action>(buttons)
        }

    override fun getTag(): String = postedTag

    override fun getId(): Int = postedId

    override fun getNotification(): Notification = notice
}

class StaleNoticeTest {
    private val id = ReminderNotices.ID

    private fun screen(vararg posted: Posted) = FakeNotificationManager(posted.toList())

    private fun notifier(screen: FakeNotificationManager) = ReminderNotifier(ContextWrapper(null), screen, ReminderNotices(screen))

    @Test
    fun aTapOnAGoneAlarmRemovesItsReminderAndNoOther() {
        val screen = screen(Posted("one", id, 3), Posted("two", id, 3))

        notifier(screen).dismissStale("one")

        // "two" is still there, so the summary stays.
        assertEquals(listOf("one:$id"), screen.cancelled)
    }

    @Test
    fun aDoubleTapLeavesTheConfirmationWhichHasNoButtons() {
        val screen = screen(Posted("one", id, 0))

        notifier(screen).dismissStale("one")

        assertEquals(0, screen.cancelled.size)
    }

    @Test
    fun aNotificationOfAnotherKindUnderTheSameTagIsLeft() {
        val screen = screen(Posted("one", id + 1, 3))

        notifier(screen).dismissStale("one")

        assertEquals(0, screen.cancelled.size)
    }

    @Test
    fun aConfirmationWithoutWordsClosesTheNotification() {
        val screen = screen(Posted("one", id, 3))

        notifier(screen).confirm("one", null)

        val summary = "${ReminderNotices.SUMMARY_TAG}:${ReminderNotices.SUMMARY_ID}"
        assertEquals(listOf("one:$id", summary), screen.cancelled)
    }
}
