package app.dailybacklog.nativekit.widget

import android.app.FakeAlarmManager
import android.appwidget.FakeAppWidgetManager
import android.util.Log
import app.dailybacklog.nativekit.store.TestContext
import app.dailybacklog.nativekit.store.TestPhone
import org.junit.Assert.assertEquals
import org.junit.Test

/** The real redraw, as far as a PC can run it: Android's own classes throw here. */
class WidgetPlacementTest {
    private val context = TestContext()

    private fun redraw(screen: FakeAppWidgetManager) {
        val alarms = WidgetAlarms(context, FakeAlarmManager())
        WidgetRedraw(context, TestPhone().store, screen, alarms).redraw()
    }

    @Test
    fun withNoWidgetOnTheHomeScreenARedrawEndsQuietly() {
        val screen = FakeAppWidgetManager()

        redraw(screen)

        assertEquals(1, screen.asked)
    }

    @Test
    fun aDeviceWithoutWidgetsNeitherThrowsNorReads() {
        Log.warnings.clear()
        Log.errors.clear()

        WidgetRedraw(context, TestPhone().store, null, WidgetAlarms(context, FakeAlarmManager()))
            .redraw()

        assertEquals(emptyList<String>(), Log.warnings + Log.errors)
    }

    @Test
    fun aMidnightThatCannotBeArmedDoesNotEndTheRedraw() {
        Log.warnings.clear()
        Log.errors.clear()
        val screen = FakeAppWidgetManager(1)

        WidgetRedraw(context, TestPhone().store, screen, WidgetAlarms(context, FakeAlarmManager()))
            .redraw()

        // A PC cannot make the alarm's intent, so arming fails; the drawing is still reached.
        assertEquals(listOf("midnight not armed: RuntimeException"), Log.warnings)
        assertEquals(listOf("widget not drawn: RuntimeException"), Log.errors)
    }

    @Test
    fun aWidgetThatCannotBeDrawnNeverStopsWhatAskedForIt() {
        val screen = FakeAppWidgetManager(1)

        redraw(screen)

        assertEquals(1, screen.asked)
    }
}
