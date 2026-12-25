package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Which drawing a size gives, and how many rows (docs/LLD.md section 13.2, Widget drawing). */
class WidgetSizeTest {
    private val snapshots = sharedFixture("widget-cases.json").getJSONObject("snapshots")
    private val morning = Now(NOON, "2026-12-24", "09:00")
    private val heights = listOf(null, 40, 110, 249, 250, 400, Int.MAX_VALUE)

    private fun snapshot(name: String) =
        SnapshotJson.read(snapshots.getJSONObject(name).toString())

    private fun model(
        name: String,
        now: Now = morning,
    ) = WidgetModel.build(snapshot(name), emptyList(), emptyMap(), now)

    @Test
    fun theFullListStartsAt250Dp() {
        val model = model("fiveOpen")

        assertEquals(
            listOf(null, 249, 250).map(model::layout),
            listOf(WidgetLayout.WALK, WidgetLayout.WALK, WidgetLayout.FULL_LIST),
        )
    }

    @Test
    fun theFullListHasARowForEach44DpUpToFive() {
        val model = model("sixOpen")
        val steps = listOf(249, 250, 259, 260, 304, 347, 348, 800)

        assertEquals(listOf(0, 2, 2, 3, 4, 4, 5, 5), steps.map { model.listedRows(it).size })
    }

    @Test
    fun moreThanFiveTasksListTheFirstFiveOfTheTotal() {
        val model = model("sixOpen")

        assertEquals(model.rows.take(5), model.listedRows(400))
        assertEquals(6, model.total)
    }

    @Test
    fun hiddenNamesGiveTheWalkAtEverySize() {
        val tomorrowUnlisted = morning.copy(day = "2027-02-01")
        val empty = snapshot("nothingPlanned").copy(hideNames = true)
        val models =
            listOf(
                model("hiddenNames"),
                model("hiddenNames", tomorrowUnlisted),
                WidgetModel.build(empty, emptyList(), emptyMap(), morning),
            )

        models.forEach { model ->
            heights.forEach {
                assertEquals("${model.status} $it", WidgetLayout.WALK, model.layout(it))
                assertTrue("${model.status} $it", model.listedRows(it).isEmpty())
            }
        }
    }

    @Test
    fun hiddenNamesPutNoNameInTheModel() {
        val names = snapshot("fiveOpen").days.first().rows.map { it.title }

        listOf("09:00", "18:00").forEach { time ->
            val text = model("hiddenNames", morning.copy(time = time)).toString()

            names.forEach { assertTrue(it, it !in text) }
        }
    }
}
