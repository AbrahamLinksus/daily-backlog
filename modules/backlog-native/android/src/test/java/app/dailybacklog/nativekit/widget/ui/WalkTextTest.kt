package app.dailybacklog.nativekit.widget.ui

import android.content.Context
import android.content.ContextWrapper
import android.content.res.Configuration
import android.content.res.Resources
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.SnapshotJson
import app.dailybacklog.nativekit.logic.WidgetModel
import app.dailybacklog.nativekit.logic.sharedFixture
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** The words the real renderer puts on the walk, from the published snapshots. */
class WalkTextTest {
    @Suppress("DEPRECATION")
    private class Words : Resources(null, null, null) {
        private val config = Configuration().apply { fontScale = 1f }

        override fun getConfiguration(): Configuration = config

        override fun getString(id: Int): String = "message $id"

        override fun getString(
            id: Int,
            vararg formatArgs: Any?,
        ): String = formatArgs.joinToString(" of ")
    }

    private class Phone : ContextWrapper(null) {
        private val words = Words()

        override fun getResources(): Resources = words

        override fun getPackageName(): String = "app.dailybacklog"
    }

    private val snapshots = sharedFixture("widget-cases.json").getJSONObject("snapshots")

    private fun drawn(
        snapshot: String,
        time: String,
        heightDp: Int? = 110,
    ): Map<Int, String> {
        val read = SnapshotJson.read(snapshots.getJSONObject(snapshot).toString())
        val model = WidgetModel.build(read, emptyList(), emptyMap(), Now(0, "2026-12-24", time))
        return WidgetRenderer.render(Phone(), model, WidgetSize(360, heightDp)).texts
    }

    private val titles =
        SnapshotJson
            .read(snapshots.getJSONObject("fiveOpen").toString())
            .days
            .flatMap { day -> day.rows.map { it.title } }

    @Test
    fun withNamesHiddenTheWalkDrawsTheLateLineAndNoTaskName() {
        listOf(null, 110, 250, 400).forEach { height ->
            val texts = drawn("hiddenNames", "17:31", height)

            assertEquals("One task is still waiting.", texts[R.id.widget_line])
            assertTrue(titles.isNotEmpty())
            titles.forEach { title -> assertTrue(title, texts.values.none { title in it }) }
        }
    }

    @Test
    fun withNamesHiddenAndNothingLateTheWalkDrawsItsShortLine() {
        assertEquals("We have all day.", drawn("hiddenNames", "17:30")[R.id.widget_line])
    }

    @Test
    fun withNamesShownTheSmallWalkKeepsItsShortLine() {
        assertEquals("We have all day.", drawn("fiveOpen", "17:31")[R.id.widget_line])
    }
}
