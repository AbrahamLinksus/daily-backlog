package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

private const val HOUR = 60 * MINUTE

private fun payload(
    alarms: List<AlarmPlan> = emptyList(),
    storeSeq: Long = 5,
    seen: Long = 0,
    ack: List<String> = emptyList(),
) = PublishPayload(storeSeq, seen, ack, alarms, false, AlarmStyleChoice.ALARM_CLOCK, "{}", "{}")

private fun publish(
    payload: PublishPayload,
    alarms: List<Alarm> = emptyList(),
    actions: List<RecordedAction> = emptyList(),
    time: PhoneTime = AT_NOON,
) = AlarmRules.publish(NativeState(actions, 5, alarms), payload, time)

/** docs/LLD.md section 13.2 at its edges. */
class PublishEdgeTest {
    @Test
    fun newerActionsAreReportedBeforeAnOlderStoreAndNothingChanges() {
        val old = Alarm(plan("a"), AlarmState.SHOWN, rung = true)

        val decision =
            publish(payload(storeSeq = 1), listOf(old), listOf(action(ActionKind.COMPLETE, 1)))

        assertEquals(PublishDecision(PublishResult.NEWER_ACTIONS), decision)
    }

    @Test
    fun anOlderStoreChangesNothing() {
        val old = Alarm(plan("a"), AlarmState.SHOWN, rung = true)

        val decision = publish(payload(storeSeq = 4), listOf(old))

        assertEquals(PublishDecision(PublishResult.OLDER_STORE), decision)
    }

    @Test
    fun oneUnacknowledgedUnseenActionAmongOthersRefuses() {
        val actions = listOf(action(ActionKind.COMPLETE, 2), action(ActionKind.REOPEN, 3))

        val decision = publish(payload(seen = 1, ack = listOf("action-2")), actions = actions)

        assertEquals(PublishResult.NEWER_ACTIONS, decision.result)
    }

    @Test
    fun theSamePublishTwiceGivesTheSameAlarmsAndCancelsOnce() {
        val gone = Alarm(plan("gone", taskId = OTHER), AlarmState.SHOWN, rung = true)
        val next = payload(listOf(plan("a"), plan("late", due = NOON - 2 * HOUR)))

        val first = publish(next, listOf(gone))
        val second = publish(next, first.alarms)

        assertEquals(setOf(OTHER), first.cancelTags)
        assertEquals(first.alarms, second.alarms)
        assertEquals(emptySet<String>(), second.cancelTags)
    }

    @Test
    fun aKnownHeldAlarmThatNeverRangIsArmedAgain() {
        val held = Alarm(plan("a"), AlarmState.HELD)

        val result = publish(payload(listOf(held.plan)), listOf(held)).alarms.single()

        assertEquals(AlarmState.ARMED, result.state)
    }

    @Test
    fun aTappedAlarmStillPlannedDoesNotRingAgain() {
        val tapped = Alarm(plan("a", due = NOON - MINUTE), AlarmState.HELD, rung = true)

        val result = publish(payload(listOf(tapped.plan)), listOf(tapped)).alarms.single()

        assertEquals(AlarmState.SHOWN, result.state)
    }

    @Test
    fun aWallTimeIsLateByThePhonesZone() {
        val zone = ZoneId.of("Asia/Tokyo")
        val now = LocalDateTime.parse("2026-12-24T12:00").atZone(zone).toInstant()
        val plans =
            listOf("2026-12-24T11:00", "2026-12-24T10:59").map {
                plan(it).copy(due = AlarmWhen.Wall(it))
            }

        val result =
            publish(payload(plans), time = PhoneTime(now.toEpochMilli(), zone)).alarms

        assertEquals(listOf(AlarmState.ARMED, AlarmState.SHOWN), result.map { it.state })
    }

    @Test
    fun aZoneChangeMovesWallAlarmsAndLeavesSnoozes() {
        val london = ZoneId.of("Europe/London")
        val tokyo = ZoneId.of("Asia/Tokyo")
        val wall = AlarmWhen.Wall("2026-12-24T17:30")
        val snooze = AlarmWhen.Epoch(NOON)

        assertEquals(9 * HOUR, wall.triggerAt(london) - wall.triggerAt(tokyo))
        assertEquals(snooze.triggerAt(london), snooze.triggerAt(tokyo))
        val alarms =
            listOf(
                Alarm(plan("wall").copy(due = wall), AlarmState.ARMED),
                Alarm(plan("snooze", due = NOON), AlarmState.ARMED),
            )
        assertEquals("snooze", AlarmRules.nearest(alarms, london).first().plan.id)
        assertEquals("wall", AlarmRules.nearest(alarms, tokyo).first().plan.id)
    }

    @Test
    fun anEmptyPlanOverNoAlarmsChangesNothing() {
        assertEquals(PublishDecision(PublishResult.OK), publish(payload()))
        assertTrue(AlarmRules.nearest(emptyList(), AT_NOON.zone).isEmpty())
    }

    /** Section 13.5: the buttons of a test reminder close its notification. */
    @Test
    fun aShownTestReminderCanStillBeClosedAfterAPublish() {
        val test =
            Alarm(plan("test", taskId = null, kind = AlarmKind.TEST), AlarmState.SHOWN, rung = true)

        val published = publish(payload(), listOf(test))
        val tap =
            ActionRules.notificationTap(action(ActionKind.COMPLETE), "test", published.alarms)

        assertTrue(
            "notification left on screen and its buttons ignored",
            "test" in published.cancelTags || tap?.reply == Reply.Close,
        )
    }

    @Test
    fun aShownTestReminderStaysQuietAndLeavesOnceClosed() {
        val test =
            Alarm(plan("test", taskId = null, kind = AlarmKind.TEST), AlarmState.SHOWN, rung = true)

        val kept = publish(payload(), listOf(test)).alarms
        val closed =
            ActionRules.notificationTap(action(ActionKind.COMPLETE), "test", kept)?.alarms.orEmpty()

        assertEquals(listOf(test), kept)
        assertTrue(AlarmRules.nearest(kept, AT_NOON.zone).isEmpty())
        assertEquals(listOf(AlarmState.HELD), closed.map { it.state })
        assertEquals(PublishDecision(PublishResult.OK), publish(payload(), closed))
    }
}
