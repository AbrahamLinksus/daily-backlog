package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId

private const val UNTIL = NOON + ActionRules.UNDO_MS

/** Ticks against the picture they were made on (docs/LLD.md section 7.4). */
class WidgetRulesTest {
    private val open = ModelRow(TASK, "Water the plants", "", false, done = false, undoable = false)
    private val ticked = open.copy(done = true, undoable = true)

    private fun kind(
        drawnDone: Boolean,
        row: ModelRow?,
        until: Long?,
    ) = WidgetRules.tickKind(drawnDone, row, until, NOON + 100)

    @Test
    fun aTapTicksAndASecondOnTheFilledTickReverses() {
        assertEquals(ActionKind.COMPLETE, kind(false, open, null))
        assertEquals(ActionKind.REOPEN, kind(true, ticked, UNTIL))
    }

    @Test
    fun aSecondTapBeforeTheRedrawChangesNothing() {
        // Twice on the empty tick, then twice on the filled one.
        assertNull(kind(false, ticked, UNTIL))
        assertNull(kind(true, open, null))
    }

    @Test
    fun aLateFilledTickCannotReopenASettledRow() {
        assertNull(WidgetRules.tickKind(true, ticked.copy(undoable = false), UNTIL, UNTIL))
    }

    @Test
    fun aRowReopenedInTheAppInsideTheUndoTimeIsTickedAgain() {
        assertEquals(ActionKind.COMPLETE, kind(false, open, UNTIL))
    }

    @Test
    fun aRowThatIsNoLongerThereIgnoresTheTap() {
        assertNull(kind(false, null, null))
    }

    @Test
    fun onlyADoneRowPastItsUndoTimeIsSettled() {
        assertEquals(false, WidgetRules.isSettled(open))
        assertEquals(false, WidgetRules.isSettled(ticked))
        assertEquals(true, WidgetRules.isSettled(ticked.copy(undoable = false)))
    }

    @Test
    fun noHeightFromAndroidIsNoHeight() {
        assertNull(WidgetRules.heightDp(0))
        assertEquals(110, WidgetRules.heightDp(110))
    }

    @Test
    fun aMinuteIsOverAtTheStartOfTheNextOne() {
        val zone = ZoneId.of("Europe/London")
        // Now and the time of the task, then the first moment at which the task is late. The last
        // three are around the clock changes: a skipped minute, and both passes of a repeated one.
        val cases =
            listOf(
                Triple("2026-12-24T17:29:00Z", "17:30", "2026-12-24T17:31:00Z"),
                Triple("2026-12-24T17:30:00Z", "17:30", "2026-12-24T17:31:00Z"),
                Triple("2026-12-24T17:30:59.999Z", "17:30", "2026-12-24T17:31:00Z"),
                Triple("2027-03-28T00:10:00Z", "01:30", "2027-03-28T01:00:00Z"),
                Triple("2027-10-31T00:10:00Z", "01:30", "2027-10-31T00:31:00Z"),
                Triple("2027-10-31T01:10:00Z", "01:30", "2027-10-31T01:31:00Z"),
            )

        cases.forEach { (now, clock, over) ->
            val time = PhoneTime(Instant.parse(now).toEpochMilli(), zone)

            val at = WidgetRules.minuteOver(time, clock)

            assertEquals(now, Instant.parse(over), Instant.ofEpochMilli(at))
        }
    }

    @Test
    fun midnightIsTheFirstMomentOfTheNextDayInThePhonesZone() {
        // Havana changes its clocks at midnight, so one of its days starts at 01:00.
        val days = mapOf("2026-12-31" to "2027-01-01", "2027-03-13" to "2027-03-14")

        listOf("Europe/London", "America/Havana", "Pacific/Auckland").forEach { name ->
            val zone = ZoneId.of(name)
            days.forEach { (day, next) ->
                val noon = LocalDateTime.parse("${day}T12:00").atZone(zone).toInstant()

                val midnight = WidgetRules.nextMidnight(PhoneTime(noon.toEpochMilli(), zone))

                assertEquals(name, next, Now.at(midnight, zone).day)
                assertEquals(name, day, Now.at(midnight - 1, zone).day)
            }
        }
    }

    @Test
    fun theSavedStateGivesTheWidgetItsTick() {
        val snapshots = sharedFixture("widget-cases.json").getJSONObject("snapshots")
        val json = snapshots.getJSONObject("fiveOpen").toString()
        val first = SnapshotJson.read(json).days.first().rows.first().taskId
        val state =
            WidgetState(
                json,
                listOf(action(ActionKind.COMPLETE, 1, first)),
                mapOf(first to UNTIL),
            )

        val row = state.model(Now(NOON, "2026-12-24", "09:00")).rows.first()

        assertEquals(Triple(first, true, true), Triple(row.taskId, row.done, row.undoable))
    }
}
