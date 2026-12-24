package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test

private const val HOUR = 60 * MINUTE

/** Reminders from ringing to a tap, over the stored rows as the database would hold them. */
class ReminderFlowTest {
    private fun merged(
        alarms: List<Alarm>,
        decision: ActionDecision?,
    ): List<Alarm> =
        (alarms + decision?.alarms.orEmpty()).associateBy { it.plan.id }.values.toList()

    private fun at(ms: Long) = PhoneTime(ms, AT_NOON.zone)

    private fun ring(
        alarm: Alarm,
        ms: Long = NOON,
    ) = requireNotNull(ScheduleRules.ring(alarm, at(ms)))

    private fun publish(
        alarms: List<Alarm>,
        plans: List<AlarmPlan>,
        time: PhoneTime = AT_NOON,
    ) = AlarmRules.publish(
        NativeState(emptyList(), 1, alarms),
        PublishPayload(1, 0, emptyList(), plans, false, AlarmStyleChoice.ALARM_CLOCK, "{}", "{}"),
        time,
    )

    @Test
    fun twoTasksAtTheSameTimeGetTheirOwnNotificationAndATapLeavesTheOtherAlone() {
        val first = ring(Alarm(plan("a", due = NOON), AlarmState.ARMED))
        val second = ring(Alarm(plan("b", due = NOON, taskId = OTHER), AlarmState.ARMED))

        val decision =
            ActionRules.notificationTap(action(ActionKind.COMPLETE), "a", listOf(first, second))

        assertNotEquals(first.plan.notificationTag, second.plan.notificationTag)
        assertEquals(listOf("a"), decision?.alarms?.map { it.plan.id })
    }

    @Test
    fun aSnoozedReminderRingsAgainAnHourLaterAndCanBeSnoozedAgain() {
        val rang = ring(Alarm(plan("a", due = NOON), AlarmState.ARMED))
        val tap = ActionRules.notificationTap(action(ActionKind.SNOOZE), "a", listOf(rang))
        val stored = merged(listOf(rang), tap)
        val snoozeId = AlarmIds.snooze(TASK, NOON + HOUR)
        val snooze = stored.single { it.plan.id == snoozeId }

        assertNull(ScheduleRules.ring(snooze, at(NOON + HOUR - 1)))
        val again = ring(snooze, NOON + HOUR)
        val second =
            ActionRules.notificationTap(
                action(ActionKind.SNOOZE, at = NOON + HOUR),
                snoozeId,
                merged(stored, ActionDecision(null, Reply.Close, listOf(again))),
            )

        assertEquals(TASK, again.plan.notificationTag)
        assertEquals(3, NoticeRules.buttons(again.plan).size)
        val next = second?.alarms?.single { it.state == AlarmState.ARMED }
        assertEquals(AlarmIds.snooze(TASK, NOON + 2 * HOUR), next?.plan?.id)
    }

    @Test
    fun aTapAfterAPublishDroppedTheAlarmSavesNothing() {
        val rang = ring(Alarm(plan("a", due = NOON - 2 * HOUR), AlarmState.ARMED))

        val dropped = publish(listOf(rang), emptyList())

        assertEquals(emptyList<Alarm>(), dropped.alarms)
        assertEquals(setOf(TASK), dropped.cancelTags)
        assertNull(
            ActionRules.notificationTap(action(ActionKind.COMPLETE), "a", dropped.alarms),
        )
    }

    @Test
    fun morningAndEveningNotificationsHaveNoButtonsAndTheirOwnTags() {
        val summaries =
            listOf(AlarmKind.MORNING, AlarmKind.EVENING).map {
                val id = "${it.wire}:2026-12-24"
                plan(id, due = NOON, taskId = null, kind = it).copy(buttons = null)
            }

        val rung = summaries.map { ring(Alarm(it, AlarmState.ARMED)) }

        assertEquals(
            listOf("morning:2026-12-24", "evening:2026-12-24"),
            rung.map { it.plan.notificationTag },
        )
        rung.forEach { assertEquals(emptyList<Any>(), NoticeRules.buttons(it.plan)) }
    }

    @Test
    fun aSummaryOfAnEarlierDayLeavesTheScreenWithTheNextPublish() {
        val summary =
            plan("morning:2026-12-23", due = NOON, taskId = null, kind = AlarmKind.MORNING)

        val decision = publish(listOf(rangAlarm(summary)), emptyList())

        assertEquals(setOf("morning:2026-12-23"), decision.cancelTags)
    }

    @Test
    fun theTestReminderRingsClosesOnATapAndIsThenForgotten() {
        val waiting = ScheduleRules.testAlarm(plan("x", due = NOON))
        val rang = ring(waiting)

        val tap =
            ActionRules.notificationTap(action(ActionKind.SNOOZE), AlarmIds.TEST, listOf(rang))
        val after = merged(listOf(rang), tap)

        assertEquals(AlarmIds.TEST, rang.plan.notificationTag)
        assertNull(tap?.action)
        assertEquals(Reply.Close, tap?.reply)
        assertEquals(emptyList<Alarm>(), publish(after, emptyList()).alarms)
    }

    @Test
    fun aTestReminderOnScreenSurvivesAPublishWithItsNotification() {
        val rang = ring(ScheduleRules.testAlarm(plan("x", due = NOON)))

        val decision = publish(listOf(rang), emptyList())

        assertEquals(listOf(rang), decision.alarms)
        assertEquals(emptySet<String>(), decision.cancelTags)
    }

    @Test
    fun emptyAndVeryLongTitlesAndLabelsAreKeptAsPublished() {
        val long = "Water the plants ".repeat(1_000)
        listOf("", long).forEach { words ->
            val plan =
                plan("a").copy(
                    title = words,
                    text = words,
                    buttons = AlarmButtons(words, words, words),
                )
            val stored = Alarm(plan, AlarmState.ARMED)

            val read = AlarmJson.read(AlarmJson.write(stored), AlarmState.ARMED)

            assertEquals(stored, read)
            assertEquals(List(3) { words }, NoticeRules.buttons(read.plan).map { it.second })
        }
    }

    private fun oldRow(alarm: Alarm): String =
        JSONObject(AlarmJson.write(alarm)).apply { remove("rungAt") }.toString()

    @Test
    fun aStoredRowFromBeforeRungAtStillReads() {
        val old = Alarm(plan("a", due = NOON - MINUTE), AlarmState.SHOWN, rung = true)

        val read = AlarmJson.readOrNull(oldRow(old), "shown")

        assertEquals(old, read)
    }

    @Test
    fun anOldRowWithoutRungAtStaysQuietAndCancelsNothing() {
        val old = Alarm(plan("a", due = NOON - MINUTE), AlarmState.SHOWN, rung = true)
        val read = AlarmJson.read(oldRow(old), AlarmState.SHOWN)

        val kept = publish(listOf(read), listOf(read.plan))
        val gone = publish(listOf(read), emptyList())

        assertEquals(AlarmState.SHOWN, kept.alarms.single().state)
        assertEquals(emptySet<String>(), gone.cancelTags)
    }

    @Test
    fun theRingTimeSurvivesHoldReleaseAndARepublishWithANewTime() {
        val rang = ring(Alarm(plan("a", due = NOON), AlarmState.ARMED))

        val released = AlarmRules.release(AlarmRules.hold(rang), AT_NOON)
        val republished = publish(listOf(rang), listOf(plan("a", due = NOON + HOUR)))

        assertEquals(NOON, released.rungAt)
        assertEquals(NOON, republished.alarms.single().rungAt)
    }
}
