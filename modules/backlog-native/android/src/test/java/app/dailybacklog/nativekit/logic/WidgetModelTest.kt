package app.dailybacklog.nativekit.logic

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class WidgetModelTest {
    private val fixture = sharedFixture("widget-cases.json")

    private fun snapshotOf(case: JSONObject): WidgetSnapshot {
        val snapshots = fixture.getJSONObject("snapshots")
        return SnapshotJson.read(snapshots.getJSONObject(case.getString("snapshot")).toString())
    }

    private fun build(case: JSONObject): WidgetModel {
        val actions =
            case.getJSONArray("actions").mapObjects {
                RecordedAction(
                    id = it.getString("id"),
                    seq = it.getLong("seq"),
                    kind = byWire(it.getString("kind")),
                    taskId = it.getString("taskId"),
                    at = it.getLong("at"),
                    tapDay = it.getString("tapDay"),
                    from = byWire(it.getString("from")),
                )
            }
        val undo =
            case
                .getJSONArray("undo")
                .mapObjects { it.getString("taskId") to it.getLong("untilMs") }
                .toMap()
        val now = case.getJSONObject("now")
        return WidgetModel.build(
            snapshotOf(case),
            actions,
            undo,
            Now(now.getLong("ms"), now.getString("day"), now.getString("time")),
        )
    }

    /** The model in the words of the fixture, so a failure shows the whole difference. */
    private fun WidgetModel.describe() =
        listOf(
            status.name.lowercase(),
            openUrl,
            state.wire,
            line,
            shortLine,
            done,
            total,
            walkOnly,
            rows.map { "${it.taskId} ${it.done} ${it.undoable}" },
        )

    private fun JSONObject.describe() =
        listOf(
            getString("status"),
            getString("openUrl"),
            getString("state"),
            getString("line"),
            getString("shortLine"),
            getInt("done"),
            getInt("total"),
            getBoolean("walkOnly"),
            getJSONArray("rows").mapObjects {
                "${it.getString("taskId")} ${it.getBoolean("done")} ${it.getBoolean("undoable")}"
            },
        )

    @Test
    fun everySharedCaseGivesTheExpectedWidget() {
        val cases = fixture.getJSONArray("cases").mapObjects { it }

        assertTrue(cases.isNotEmpty())
        cases.forEach {
            val expected = it.getJSONObject("expected").describe()
            val model = build(it)
            assertEquals(it.getString("name"), expected, model.describe())
            val day = it.getJSONObject("now").getString("day")
            val moved = snapshotOf(it).movedLine(day).takeIf { model.status != WidgetStatus.SETUP }
            val expectedMoved = it.getJSONObject("expected").stringOrNull("movedLine")
            assertEquals(it.getString("name"), expectedMoved, moved)
        }
    }

    @Test
    fun theWidgetAsksToBeDrawnAgainForTheNextTaskToBecomeLate() {
        val cases = fixture.getJSONArray("cases").mapObjects { it }.associateBy { it.getString("name") }
        val expected =
            mapOf(
                "a task is not late a minute before its time" to "17:30",
                "a task is not late in its own minute" to "17:30",
                "an open task past its time names itself" to null,
                "a ticked task is no longer late" to null,
                "called it a day shows given up" to null,
                "snooze changes nothing" to "17:30",
            )

        expected.forEach { (name, after) ->
            assertEquals(name, after, build(cases.getValue(name)).lateAfter)
        }
    }

    /** The five open tasks with two timed ones, the first in rank order at [first]. */
    private fun twoTimed(
        first: String,
        second: String,
        now: String,
    ): WidgetModel {
        val json = JSONObject(fixture.getJSONObject("snapshots").getJSONObject("fiveOpen").toString())
        val rows = json.getJSONArray("days").getJSONObject(0).getJSONArray("rows")
        rows.getJSONObject(0).put("time", first).put("lateLine", "first")
        rows.getJSONObject(1).put("time", second).put("lateLine", "second")
        val snapshot = SnapshotJson.read(json.toString())
        return WidgetModel.build(snapshot, emptyList(), emptyMap(), Now(NOON, "2026-12-24", now))
    }

    @Test
    fun ofTwoTimedTasksTheLateOneIsNamedAndTheOtherWaitedForInEitherOrder() {
        val cases =
            listOf(
                // First and second time, now; then the late line and the time still ahead.
                listOf("18:00", "17:30", "17:00") to (null to "17:30"),
                listOf("18:00", "17:30", "17:31") to ("second" to "18:00"),
                listOf("17:30", "18:00", "17:31") to ("first" to "18:00"),
                listOf("18:00", "17:30", "18:01") to ("first" to null),
            )

        cases.forEach { (times, expected) ->
            val model = twoTimed(times[0], times[1], times[2])

            assertEquals("$times", expected, model.lateLine to model.lateAfter)
        }
    }

    @Test
    fun noSnapshotAsksToFinishSetup() {
        val model = WidgetModel.build(null, emptyList(), emptyMap(), Now(NOON, "2026-12-24", "12:00"))

        assertEquals(WidgetStatus.SETUP, model.status)
        assertNull(model.art)
    }

    @Test
    fun aBrokenSnapshotReadsAsNone() {
        assertNull(SnapshotJson.readOrNull(null))
        assertNull(SnapshotJson.readOrNull("not json"))
        assertNull(SnapshotJson.readOrNull("""{"version":2}"""))
    }

    @Test
    fun progressIsZeroWithNothingPlanned() {
        val empty = WidgetModel(WidgetStatus.NOTHING_PLANNED, "")

        assertEquals(0f, empty.progress, 0f)
        assertEquals(0.5f, empty.copy(done = 1, total = 2).progress, 0f)
    }

    @Test
    fun nowIsReadInThePhonesZone() {
        assertEquals(Now(NOON, "2026-12-24", "12:00"), Now.at(NOON, AT_NOON.zone))
    }
}
