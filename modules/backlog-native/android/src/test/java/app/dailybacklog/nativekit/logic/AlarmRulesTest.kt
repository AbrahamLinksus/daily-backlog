package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.ZoneId

class AlarmRulesTest {
    private fun payload(
        alarms: List<AlarmPlan> = emptyList(),
        storeSeq: Long = 5,
        seen: Long = 0,
        ack: List<String> = emptyList(),
        quietPast: Boolean = false,
    ) = PublishPayload(
        storeSeq,
        seen,
        ack,
        alarms,
        quietPast,
        AlarmStyleChoice.ALARM_CLOCK,
        "{}",
        "{}",
    )

    private fun publish(
        payload: PublishPayload,
        alarms: List<Alarm> = emptyList(),
        actions: List<RecordedAction> = emptyList(),
        lastStoreSeq: Long? = 5,
    ) = AlarmRules.publish(NativeState(actions, lastStoreSeq, alarms), payload, AT_NOON)

    private fun only(decision: PublishDecision) = decision.alarms.single()

    @Test
    fun publishWithAnUnseenActionIsRefused() {
        val decision = publish(payload(seen = 1), actions = listOf(action(ActionKind.COMPLETE, 2)))

        assertEquals(PublishResult.NEWER_ACTIONS, decision.result)
    }

    @Test
    fun publishThatSawOrAcknowledgedEveryActionIsAccepted() {
        val actions = listOf(action(ActionKind.COMPLETE, 2))

        assertEquals(PublishResult.OK, publish(payload(seen = 2), actions = actions).result)
        val acked = payload(ack = listOf("action-2"))
        assertEquals(PublishResult.OK, publish(acked, actions = actions).result)
    }

    @Test
    fun publishOfAnOlderStoreIsRefused() {
        assertEquals(PublishResult.OLDER_STORE, publish(payload(storeSeq = 4)).result)
        assertEquals(PublishResult.OK, publish(payload(storeSeq = 5)).result)
        assertEquals(PublishResult.OK, publish(payload(storeSeq = 1), lastStoreSeq = null).result)
    }

    @Test
    fun knownShownAlarmStaysShownAndDoesNotRingAgain() {
        val old = rangAlarm(plan("a", due = NOON - MINUTE))

        val result = only(publish(payload(listOf(plan("a", due = NOON + MINUTE))), listOf(old)))

        assertEquals(AlarmState.SHOWN, result.state)
    }

    @Test
    fun knownArmedAlarmStaysArmedEvenWhenItsTimeHasJustPassed() {
        val old = Alarm(plan("a", due = NOON - MINUTE), AlarmState.ARMED)

        val result = only(publish(payload(listOf(old.plan), quietPast = true), listOf(old)))

        assertEquals(AlarmState.ARMED, result.state)
    }

    @Test
    fun knownAlarmMovedIntoThePastIsSilentWithQuietPast() {
        val old = Alarm(plan("morning:2026-12-24", kind = AlarmKind.MORNING), AlarmState.ARMED)
        val moved = plan("morning:2026-12-24", due = NOON - MINUTE, kind = AlarmKind.MORNING)

        val result = only(publish(payload(listOf(moved), quietPast = true), listOf(old)))

        assertEquals(AlarmState.SHOWN, result.state)
    }

    @Test
    fun newAlarmAtMostAnHourLateRingsNow() {
        val late = plan("a", due = NOON - 60 * MINUTE)

        assertEquals(AlarmState.ARMED, only(publish(payload(listOf(late)))).state)
    }

    @Test
    fun newAlarmMoreThanAnHourLateIsMarkedShown() {
        val late = plan("a", due = NOON - 60 * MINUTE - 1)

        assertEquals(AlarmState.SHOWN, only(publish(payload(listOf(late)))).state)
    }

    @Test
    fun newLateAlarmIsMarkedShownWithQuietPast() {
        val late = plan("a", due = NOON - MINUTE)

        val result = only(publish(payload(listOf(late), quietPast = true)))

        assertEquals(AlarmState.SHOWN, result.state)
    }

    @Test
    fun removedShownAlarmHasItsNotificationCancelled() {
        val old = rangAlarm(plan("a"))

        val decision = publish(payload(), listOf(old))

        assertEquals(listOf(AlarmRules.hold(old)), decision.alarms)
        assertEquals(setOf(TASK), decision.cancelTags)
    }

    @Test
    fun removedArmedOrTappedAlarmCancelsNothing() {
        val armed = Alarm(plan("a"), AlarmState.ARMED)
        val tapped = Alarm(plan("b", taskId = OTHER), AlarmState.HELD, rung = true)

        assertEquals(emptySet<String>(), publish(payload(), listOf(armed, tapped)).cancelTags)
    }

    @Test
    fun notificationStaysWhileAnotherShownAlarmUsesItsTag() {
        val first = rangAlarm(plan("a"))
        val snoozed = rangAlarm(plan("b"))

        val decision = publish(payload(listOf(snoozed.plan)), listOf(first, snoozed))

        assertEquals(emptySet<String>(), decision.cancelTags)
    }

    @Test
    fun waitingTestReminderSurvivesAPublish() {
        val test = Alarm(plan("test", taskId = null, kind = AlarmKind.TEST), AlarmState.ARMED)

        assertEquals(listOf(test), publish(payload(), listOf(test)).alarms)
    }

    @Test
    fun nearestGivesTheFiftyEarliestArmedAlarms() {
        val armed = (60 downTo 1).map { Alarm(plan("$it", due = NOON + it), AlarmState.ARMED) }
        val shown = rangAlarm(plan("shown", due = NOON))

        val nearest = AlarmRules.nearest(armed + shown, AT_NOON.zone)

        assertEquals((1..50).map { "$it" }, nearest.map { it.plan.id })
    }

    @Test
    fun wallTimeInADaylightSavingGapMovesForward() {
        val zone = ZoneId.of("Europe/London")

        val inGap = AlarmWhen.Wall("2027-03-28T01:30").triggerAt(zone)

        assertEquals(AlarmWhen.Wall("2027-03-28T02:30").triggerAt(zone), inGap)
    }

    @Test
    fun notificationLeavesWhenItsOwnAlarmDoesEvenIfAnOlderOneStays() {
        val first = rangAlarm(plan("a", due = NOON - 2 * MINUTE))
        val onScreen = rangAlarm(plan("b", due = NOON - MINUTE))

        val decision = publish(payload(listOf(first.plan)), listOf(first, onScreen))

        assertEquals(setOf(TASK), decision.cancelTags)
    }

    @Test
    fun anAlarmThatNeverRangDoesNotProtectANotification() {
        val onScreen = rangAlarm(plan("a", due = NOON - MINUTE))
        val held = Alarm(plan("b", due = NOON + MINUTE), AlarmState.HELD)

        assertEquals(setOf(TASK), publish(payload(), listOf(onScreen, held)).cancelTags)
    }

    @Test
    fun aRungAlarmThatComesBackWithinTheHourStaysQuiet() {
        listOf(AlarmKind.TASK, AlarmKind.SNOOZE).forEach {
            val rung =
                rangAlarm(plan("a", due = NOON - MINUTE, kind = it))

            val dropped = publish(payload(), listOf(rung)).alarms
            val back = only(publish(payload(listOf(rung.plan)), dropped))

            assertEquals(AlarmState.SHOWN, back.state)
        }
    }

    @Test
    fun aDroppedRungAlarmIsCleanedUpAfterTheHour() {
        val recent = rangAlarm(plan("a", due = NOON - 60 * MINUTE + 1))
        val old = Alarm(plan("b", due = NOON - 60 * MINUTE), AlarmState.HELD, rung = true)
        val summary =
            rangAlarm(plan("c", due = NOON, kind = AlarmKind.MORNING))

        val kept = publish(payload(), listOf(recent, old, summary)).alarms

        assertEquals(listOf(AlarmRules.hold(recent)), kept)
    }

    @Test
    fun theNotificationOfAnEarlierTimeThatRangLaterLeavesWithItsAlarm() {
        val first = rangAlarm(plan("a", due = NOON - MINUTE), rungAt = NOON - MINUTE)
        val moved = rangAlarm(plan("b", due = NOON - 30 * MINUTE), rungAt = NOON)

        val decision = publish(payload(), listOf(AlarmRules.hold(first), moved))

        assertEquals(setOf(TASK), decision.cancelTags)
    }

    @Test
    fun aSilentlyPassedAlarmDoesNotProtectAnOlderNotification() {
        val snoozed = rangAlarm(plan("a", due = NOON - 2 * MINUTE))
        val silent = Alarm(plan("b", due = NOON - MINUTE), AlarmState.SHOWN, rung = true)

        val decision = publish(payload(listOf(silent.plan)), listOf(snoozed, silent))

        assertEquals(setOf(TASK), decision.cancelTags)
    }
}
