package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

private const val HOUR = 60 * MINUTE

/** Publish, arm and fire in a row, as the phone does it, with the database as a list. */
class ScheduleEdgeTest {
    private val tokyo = ZoneId.of("Asia/Tokyo")

    private fun publish(
        plans: List<AlarmPlan>,
        stored: List<Alarm> = emptyList(),
        time: PhoneTime = AT_NOON,
        storeSeq: Long = 1,
        lastStoreSeq: Long? = null,
    ): PublishDecision {
        val payload =
            PublishPayload(
                storeSeq,
                0,
                emptyList(),
                plans,
                false,
                AlarmStyleChoice.ALARM_CLOCK,
                "{}",
                "{}",
            )
        return AlarmRules.publish(NativeState(emptyList(), lastStoreSeq, stored), payload, time)
    }

    private fun armedIds(schedule: Schedule) = schedule.arm.map { it.plan.id }

    private fun at(
        wall: String,
        zone: ZoneId = AT_NOON.zone,
    ) = PhoneTime(LocalDateTime.parse(wall).atZone(zone).toInstant().toEpochMilli(), zone)

    private fun wall(
        id: String,
        wall: String,
        kind: AlarmKind = AlarmKind.TASK,
    ) = plan(id, kind = kind).copy(due = AlarmWhen.Wall(wall))

    private fun numbered(count: Int) = (1..count).map { plan("$it", due = NOON + it * MINUTE) }

    @Test
    fun anEarlierAlarmMovesInAndTheFiftiethIsCancelled() {
        val first = ScheduleRules.schedule(publish(numbered(50)).alarms, emptySet(), AT_NOON)
        val stored = publish(numbered(50) + plan("new", due = NOON + 1)).alarms

        val second = ScheduleRules.schedule(stored, armedIds(first).toSet(), AT_NOON)

        assertEquals(listOf("new") + (1..49).map { "$it" }, armedIds(second))
        assertEquals(setOf("50"), second.cancel)
    }

    @Test
    fun theFiftyFirstMovesUpAsAlarmsFireEvenAtEqualTimes() {
        var stored = publish((1..60).map { plan("$it") }).alarms
        var armed = emptySet<String>()
        val rang = mutableListOf<String>()

        repeat(60) {
            val schedule = ScheduleRules.schedule(stored, armed, AT_NOON)
            armed = armedIds(schedule).toSet()
            assertEquals(minOf(50, 60 - rang.size), armed.size)
            val next = armedIds(schedule).first()
            rang += next
            stored =
                stored.map { if (it.plan.id == next) AlarmRules.fired(it, NOON) else it }
        }

        assertEquals((1..60).map { "$it" }.toSet(), rang.toSet())
        assertEquals(armed, ScheduleRules.schedule(stored, armed, AT_NOON).cancel)
    }

    @Test
    fun anEmptyPlanArmsNothingAndCancelsEveryArmedAlarm() {
        val before = publish(numbered(3)).alarms
        val decision = publish(emptyList(), before)

        val schedule = ScheduleRules.schedule(decision.alarms, setOf("1", "2", "3"), AT_NOON)

        assertEquals(emptyList<Alarm>(), schedule.arm)
        assertEquals(setOf("1", "2", "3"), schedule.cancel)
    }

    @Test
    fun theSamePublishTwiceChangesNothingTheSecondTime() {
        val plans =
            listOf(
                plan("ahead"),
                plan("justPast", due = NOON - 1),
                plan("tooLate", due = NOON - HOUR - 1),
            )
        val first = publish(plans)

        val second = publish(plans, first.alarms, lastStoreSeq = 1)

        assertEquals(first.alarms, second.alarms)
        assertEquals(emptySet<String>(), second.cancelTags)
        val armed = ScheduleRules.schedule(second.alarms, setOf("justPast", "ahead"), AT_NOON)
        assertEquals(listOf("justPast", "ahead"), armedIds(armed))
        assertEquals(emptySet<String>(), armed.cancel)
    }

    @Test
    fun aSecondPublishWithANewTimeArmsTheNewTimeOnly() {
        val first = publish(listOf(plan("a", due = NOON + MINUTE))).alarms

        val second = publish(listOf(plan("a", due = NOON + HOUR)), first, storeSeq = 2).alarms

        val armed = ScheduleRules.schedule(second, setOf("a"), AT_NOON)
        assertEquals(AlarmWhen.Epoch(NOON + HOUR), armed.arm.single().plan.due)
    }

    @Test
    fun anArmedAlarmThatPassedWhileThePhoneWasOffIsStillArmed() {
        val stored = publish(listOf(plan("a"), plan("b", due = NOON + 2 * MINUTE))).alarms

        val schedule = ScheduleRules.schedule(stored, emptySet(), PhoneTime(NOON + 5 * HOUR, tokyo))

        assertEquals(listOf("a", "b"), armedIds(schedule))
    }

    @Test
    fun summariesRingLaterOnTheSameDayButNotAfterARestartOnTheNextDay() {
        val morning = wall("morning:2026-12-24", "2026-12-24T08:00", AlarmKind.MORNING)
        val evening = wall("evening:2026-12-24", "2026-12-24T21:00", AlarmKind.EVENING)
        val task = wall("task", "2026-12-24T21:00")
        val stored = publish(listOf(morning, evening, task), time = at("2026-12-24T07:00")).alarms

        val sameDay = ScheduleRules.schedule(stored, emptySet(), at("2026-12-24T23:59"))
        val nextDay = ScheduleRules.schedule(stored, emptySet(), at("2026-12-25T00:00"))

        assertEquals(listOf(morning.id, evening.id, "task"), armedIds(sameDay))
        assertEquals(listOf("task"), armedIds(nextDay))
    }

    @Test
    fun aClockSetBackNeverRingsAShownAlarmAgain() {
        val plans = listOf(plan("rang", due = NOON - MINUTE), plan("ahead", due = NOON + MINUTE))
        val stored =
            publish(plans).alarms.map {
                if (it.plan.id == "rang") AlarmRules.fired(it, NOON) else it
            }
        val earlier = PhoneTime(NOON - 3 * HOUR, AT_NOON.zone)

        val schedule = ScheduleRules.schedule(stored, setOf("ahead"), earlier)
        val republished = publish(plans, stored, time = earlier).alarms

        assertEquals(listOf("ahead"), armedIds(schedule))
        assertEquals(stored, republished)
    }

    @Test
    fun aClockSetForwardRingsAPassedAlarmOnceOnly() {
        val stored = publish(listOf(plan("a"))).alarms
        val later = PhoneTime(NOON + 26 * HOUR, AT_NOON.zone)
        val due = ScheduleRules.schedule(stored, setOf("a"), later)

        val rung = due.arm.map { AlarmRules.fired(it, later.nowMs) }
        val after = ScheduleRules.schedule(rung, setOf("a"), later)

        assertEquals(listOf("a"), armedIds(due))
        assertEquals(emptyList<Alarm>(), after.arm)
    }

    @Test
    fun aZoneChangeMovesWallAlarmsButNotASnooze() {
        val walled = wall("wall", "2026-12-24T17:30")
        val snooze = plan("snooze", due = NOON + HOUR, kind = AlarmKind.SNOOZE)
        val stored = publish(listOf(walled, snooze)).alarms

        val utc = ScheduleRules.schedule(stored, emptySet(), AT_NOON)
        val moved = ScheduleRules.schedule(stored, emptySet(), PhoneTime(NOON, tokyo))

        assertEquals(listOf("snooze", "wall"), armedIds(utc))
        assertEquals(listOf("wall", "snooze"), armedIds(moved))
        assertEquals(NOON + HOUR, snooze.due.triggerAt(tokyo))
        assertEquals(at("2026-12-24T17:30", tokyo).nowMs, walled.due.triggerAt(tokyo))
    }

    @Test
    fun aZoneChangeCanMoveAnAlarmIntoTheNearestFifty() {
        val walls = plan("wall").copy(due = AlarmWhen.Wall("2026-12-24T18:00"))
        val others = (1..50).map { plan("$it", due = NOON + HOUR + it) }
        val stored = publish(others + walls).alarms
        val first = ScheduleRules.schedule(stored, emptySet(), AT_NOON)

        val east = PhoneTime(NOON, ZoneId.of("Etc/GMT-12"))
        val second = ScheduleRules.schedule(stored, armedIds(first).toSet(), east)

        assertEquals("wall", armedIds(second).first())
        assertEquals(setOf("50"), second.cancel)
    }

    @Test
    fun aBrokenPayloadIsRefusedAsOnePayloadError() {
        val empty =
            """{"version":1,"storeSeq":1,"seenActionSeq":0,"ackActionIds":[],"alarms":[]}"""
        val bad = listOf("", "not json", "null", "[]", "{", empty, empty.replace(":1,\"s", ":0,\"s"))

        bad.forEach {
            val publish = runCatching { BridgeJson.readPublish(it) }.exceptionOrNull()
            val test = runCatching { BridgeJson.readTestPlan(it) }.exceptionOrNull()

            assertEquals(it, PayloadException::class.java, publish?.javaClass)
            assertEquals(it, PayloadException::class.java, test?.javaClass)
        }
    }

    @Test
    fun anImpossibleDateOrAZonedWallTimeIsRefused() {
        val row = AlarmJson.write(Alarm(wall("a", "2026-12-24T12:00"), AlarmState.ARMED))

        listOf("2026-02-30T12:00", "2026-12-24T12:00Z", "2026-12-24").forEach {
            val broken = row.replace("2026-12-24T12:00", it)

            assertEquals(it, null, AlarmJson.readOrNull(broken, "armed"))
        }
    }

    @Test
    fun theAlarmStyleValueKeepsItsSpellingInJsonAndInTheDatabase() {
        assertEquals(listOf("alarmClock", "whileIdle"), AlarmStyleChoice.entries.map { it.wire })
        AlarmStyleChoice.entries.forEach {
            assertEquals(it, byWire<AlarmStyleChoice>(it.wire))
        }
    }
}
