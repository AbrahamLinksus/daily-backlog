package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.ZoneOffset

/**
 * Plans around midnight from TypeScript (tests/adapters/native/pastAlarms.test.ts) put through
 * the publish rules: nothing that rang rings again (docs/LLD.md sections 6.2 and 13.2).
 */
class PastAlarmTest {
    private val cases = sharedFixture("past-alarms.json")
    private val own = "task:$TASK:2026-12-30T23:50"
    private val dueMs = AlarmWhen.Wall("2026-12-30T23:50").triggerAt(ZoneOffset.UTC)

    /** The stored alarms, carried from publish to publish as the database would. */
    private inner class Phone(
        name: String,
    ) {
        private val steps = cases.getJSONArray(name)
        private var alarms = emptyList<Alarm>()
        private var next = 0

        fun publish(): Set<String> {
            val step = steps.getJSONObject(next++)
            val payload =
                PublishPayload(
                    storeSeq = next.toLong(),
                    seenActionSeq = 0,
                    ackActionIds = emptyList(),
                    alarms = step.getJSONArray("alarms").mapObjects(AlarmJson::readPlan),
                    quietPast = false,
                    alarmStyle = AlarmStyleChoice.ALARM_CLOCK,
                    snapshotJson = "{}",
                    soundsJson = "{}",
                )
            val time = PhoneTime(step.getLong("atMs"), ZoneOffset.UTC)
            val state = NativeState(emptyList(), null, alarms)
            val decision = AlarmRules.publish(state, payload, time)
            alarms = decision.alarms
            return decision.cancelTags
        }

        /** Android delivers whatever is armed and due; true if the alarm rang. */
        fun deliver(atMs: Long): Boolean {
            val time = PhoneTime(atMs, ZoneOffset.UTC)
            val rung =
                AlarmRules.nearest(alarms, time.zone).mapNotNull { ScheduleRules.ring(it, time) }
            val ids = rung.map { it.plan.id }
            alarms = alarms.filterNot { it.plan.id in ids } + rung
            return own in ids
        }

        fun alarm(): Alarm? = alarms.firstOrNull { it.plan.id == own }
    }

    @Test
    fun anUnansweredReminderStaysOnScreenAfterMidnightAndDoesNotRingAgain() {
        val phone = Phone("unanswered")
        phone.publish()
        assertEquals(true, phone.deliver(dueMs))

        repeat(2) {
            assertEquals(emptySet<String>(), phone.publish())
            assertEquals(AlarmState.SHOWN, phone.alarm()?.state)
            assertEquals(dueMs, phone.alarm()?.rungAt)
            assertEquals(false, phone.deliver(dueMs + 600 * MINUTE))
        }
    }

    @Test
    fun aReminderMissedWhileOffOverMidnightIsShownOnce() {
        val phone = Phone("missedWhileOff")
        phone.publish()

        phone.publish()

        assertEquals(AlarmState.ARMED, phone.alarm()?.state)
        assertEquals(true, phone.deliver(dueMs + 370 * MINUTE))
        assertEquals(emptySet<String>(), phone.publish())
        assertEquals(false, phone.deliver(dueMs + 431 * MINUTE))
    }

    @Test
    fun aTaskDoneYesterdayLosesItsNoticeAndReopeningItStaysQuiet() {
        val phone = Phone("doneYesterday")
        phone.publish()
        phone.deliver(dueMs)

        assertEquals(setOf(TASK), phone.publish())
        assertEquals(AlarmState.HELD, phone.alarm()?.state)
        phone.publish()
        assertNull(phone.alarm())
        phone.publish()

        assertEquals(AlarmState.SHOWN, phone.alarm()?.state)
        assertNull(phone.alarm()?.rungAt)
        assertEquals(false, phone.deliver(dueMs + 370 * MINUTE))
    }

    @Test
    fun aTaskMovedYesterdayLosesTheOldNoticeAndArmsOnlyTheNewDay() {
        val phone = Phone("movedYesterday")
        phone.publish()
        phone.deliver(dueMs)

        assertEquals(setOf(TASK), phone.publish())
        phone.publish()

        assertNull(phone.alarm())
        assertEquals(false, phone.deliver(dueMs + 370 * MINUTE))
    }

    @Test
    fun theReminderOfADayGivenUpDoesNotTurnUpAfterMidnight() {
        val phone = Phone("gaveUpYesterday")
        phone.publish()

        phone.publish()
        phone.publish()

        assertNull(phone.alarm())
        assertEquals(false, phone.deliver(dueMs + 20 * MINUTE))
    }
}
