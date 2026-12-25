package app.dailybacklog.nativekit.notify

import android.app.FakePhoneNotifications
import android.app.Notification
import app.dailybacklog.nativekit.alarms.PostedLately
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.logic.plan
import app.dailybacklog.nativekit.sounds.FakeApp
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

private const val SUMMARY = ReminderNotices.SUMMARY_TAG

/** One group for every reminder, and a summary that is there only while one of them is. */
class ReminderGroupTest {
    private val android = FakePhoneNotifications()
    private var now = 0L
    private val notices = ReminderNotices(android, PostedLately { now })
    private val notifier = ReminderNotifier(FakeApp(File("none")), android, notices)

    private val one = plan("one", taskId = "one").copy(buttons = null)
    private val two = plan("two", taskId = "two").copy(buttons = null)

    private fun show(vararg tags: String) {
        tags.forEach { notifier.show(if (it == one.notificationTag) one else two) }
    }

    private val first = one.notificationTag
    private val second = two.notificationTag

    /** A swipe: Android removes it, then sends its delete intent. */
    private fun swipe(tag: String) {
        android.shown.remove(tag)
        notices.dismissed(tag)
    }

    @Test
    fun everyReminderIsInTheGroupAndAlertsItself() {
        show(first, second)

        listOf(first, second).forEach {
            val posted = android.shown.getValue(it)
            assertEquals(ReminderNotices.GROUP, posted.group)
            assertEquals(0, posted.groupAlertBehavior)
            assertFalse(posted.isGroupSummary)
            assertTrue(posted.hasDeleteIntent())
        }
    }

    @Test
    fun theSummaryNeverAlerts() {
        show(first)

        val summary = android.shown.getValue(SUMMARY)

        assertTrue(summary.isGroupSummary)
        assertEquals(ReminderNotices.GROUP, summary.group)
        assertEquals(Notification.GROUP_ALERT_CHILDREN, summary.groupAlertBehavior)
    }

    @Test
    fun aQuietReminderIsInTheGroupAndLeavesTheAlertToTheSummary() {
        notifier.show(one, quiet = true)

        val posted = android.shown.getValue(first)

        assertEquals(ReminderNotices.GROUP, posted.group)
        assertEquals(Notification.GROUP_ALERT_SUMMARY, posted.groupAlertBehavior)
    }

    @Test
    fun aSummaryThatCannotBePostedLeavesTheReminder() {
        android.summaryFails = true

        show(first)

        assertEquals(setOf(first), android.shown.keys)
    }

    @Test
    fun aClosedReminderTakesTheSummaryOnlyWhenItWasTheLast() {
        show(first, second)

        notifier.confirm(first, null)
        assertEquals(setOf(second, SUMMARY), android.shown.keys)

        notifier.confirm(second, null)
        assertEquals(emptySet<String>(), android.shown.keys)
    }

    @Test
    fun aSwipeTakesTheSummaryOnlyWhenItWasTheLast() {
        show(first, second)

        swipe(first)
        assertEquals(setOf(second, SUMMARY), android.shown.keys)

        swipe(second)
        assertEquals(emptySet<String>(), android.shown.keys)
    }

    @Test
    fun aConfirmationIsOutsideTheGroupAndLeavesNoSummaryBehind() {
        show(first)

        notifier.confirm(first, "Moved")

        assertEquals(setOf(first), android.shown.keys)
        assertEquals(null, android.shown.getValue(first).group)
    }

    @Test
    fun aPublishThatRemovesEveryReminderRemovesTheSummary() {
        show(first, second)

        notices.cancel(setOf(first, second))

        assertEquals(emptySet<String>(), android.shown.keys)
    }

    @Test
    fun aTappedReminderLeavesNoSummaryOnceTheAppOpens() {
        show(first)
        android.shown.remove(first)
        now += 500

        notices.tidyOnOpen()

        assertEquals(emptySet<String>(), android.shown.keys)
    }

    @Test
    fun aLateSwipeLeavesTheSameTaskRingingAgain() {
        show(first)
        android.shown.remove(first)
        show(first)

        notices.dismissed(first)

        assertEquals(setOf(first, SUMMARY), android.shown.keys)
    }

    @Test
    fun onOpenAnUnlistedReminderKeepsTheSummaryForUnderHalfASecond() {
        show(first)
        android.shown.remove(first)
        now += 499

        notices.tidyOnOpen()

        assertEquals(setOf(SUMMARY), android.shown.keys)
    }

    @Test
    fun anUnlistedReminderKeepsTheSummaryForTwoSecondsAndNoLonger() {
        show(first)
        android.shown.remove(first)

        now += 1_999
        notices.tidy()
        assertEquals(setOf(SUMMARY), android.shown.keys)

        now += 1
        notices.tidy()
        assertEquals(emptySet<String>(), android.shown.keys)
    }

    @Test
    fun aReminderAndroidDoesNotListYetKeepsTheSummary() {
        show(first, second)
        val late = android.shown.remove(second)

        swipe(first)
        android.shown[second] = late

        assertEquals(setOf(second, SUMMARY), android.shown.keys)
    }
}
