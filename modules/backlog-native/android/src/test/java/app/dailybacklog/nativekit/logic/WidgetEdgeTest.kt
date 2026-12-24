package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDateTime
import java.time.ZoneId

/** docs/LLD.md section 7.2 where the shared cases do not reach. */
class WidgetEdgeTest {
    private val snapshot =
        SnapshotJson.read(
            sharedFixture("widget-cases.json")
                .getJSONObject("snapshots")
                .getJSONObject("fiveOpen")
                .toString(),
        )
    private val today = snapshot.days.first()
    private val morning = Now(NOON, "2026-12-24", "09:00")

    private fun ms(local: String) =
        LocalDateTime.parse(local).atZone(ZoneId.of("Europe/London")).toInstant().toEpochMilli()

    private fun manyTasks(): WidgetSnapshot {
        val rows =
            (1..50).map { today.rows.first().copy(taskId = "task-$it", order = it, time = null) }
        val day = today.copy(total = 60, rows = rows, tooMany = "Too many")
        return snapshot.copy(days = listOf(day))
    }

    @Test
    fun midnightSwitchesToTheNextDaysEntry() {
        val zone = ZoneId.of("Europe/London")
        val before = Now.at(ms("2026-12-25T00:00") - 1, zone)
        val after = Now.at(ms("2026-12-25T00:00"), zone)

        assertEquals("2026-12-24" to "23:59", before.day to before.time)
        assertEquals("2026-12-25" to "00:00", after.day to after.time)
        assertEquals(5, WidgetModel.build(snapshot, emptyList(), emptyMap(), before).total)
        assertEquals(2, WidgetModel.build(snapshot, emptyList(), emptyMap(), after).total)
    }

    @Test
    fun theSameInstantIsAnotherDayInAnotherZone() {
        assertEquals("2026-12-24", Now.at(NOON, ZoneId.of("Europe/London")).day)
        assertEquals("2026-12-25", Now.at(NOON, ZoneId.of("Pacific/Auckland")).day)
    }

    @Test
    fun moreThanFiftyTasksKeepTheFullTotalWithFiftyRows() {
        val actions = listOf(action(ActionKind.TOMORROW, 1, "task-1"))

        val model = WidgetModel.build(manyTasks(), actions, emptyMap(), morning)

        assertEquals(59, model.total)
        assertEquals(49, model.rows.size)
        assertEquals("Too many", model.line)
    }

    @Test
    fun rowsKeepTheirTextsAndTheFaceGivesTheArt() {
        val model = WidgetModel.build(snapshot, emptyList(), emptyMap(), morning)

        assertEquals(
            today.rows.map { Triple(it.title, it.meta, it.metaHot) },
            model.rows.map { Triple(it.title, it.meta, it.metaHot) },
        )
        assertEquals(snapshot.art[model.state], model.art)
    }

    @Test
    fun anUndoTimeEndsAtExactlyFiveSeconds() {
        val first = today.rows.first().taskId
        val actions = listOf(action(ActionKind.COMPLETE, 1, first))
        val undo = mapOf(first to NOON + ActionRules.UNDO_MS)

        fun rowsAt(ms: Long) =
            WidgetModel.build(snapshot, actions, undo, morning.copy(ms = ms)).rows

        assertEquals(first, rowsAt(NOON + 4_999).first().taskId)
        assertEquals(true, rowsAt(NOON + 4_999).first().undoable)
        assertEquals(first, rowsAt(NOON + 5_000).last().taskId)
        assertEquals(false, rowsAt(NOON + 5_000).last().undoable)
    }
}
