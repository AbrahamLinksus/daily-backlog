package app.dailybacklog.nativekit.widget

import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** What only Android could run: who redraws, in which order, and how rows are told apart. */
class RedrawSourceTest {
    private val kit =
        File(System.getProperty("user.dir") ?: ".", "src/main/java/app/dailybacklog/nativekit")

    private fun source(path: String) = File(kit, path).readText()

    private fun assertInOrder(
        path: String,
        vararg parts: String,
    ) {
        val text = source(path)
        var from = 0
        parts.forEach {
            val at = text.indexOf(it, from)
            assertTrue("$path: '$it' is missing or out of order", at >= 0)
            from = at + it.length
        }
    }

    @Test
    fun aPublishSavesThenArmsThenRedraws() =
        assertInOrder(
            "module/ReminderCommands.kt",
            "PublishSteps.run(",
            "store.publish(",
            "ArmSteps.run(arm = scheduler::reschedule, draw = widget::redraw)",
        )

    @Test
    fun aTickSavesThenRedrawsAndThenDrains() {
        assertInOrder(
            "widget/TickReceiver.kt",
            "TickSteps.run(",
            "save = { store.widgetTap(",
            "draw = { WidgetRedraw.of(context).redraw() }",
            "drain = { DrainSignal.actionsRecorded(context) }",
        )
    }

    @Test
    fun aNotificationButtonRedrawsAfterItsSave() =
        assertInOrder(
            "notify/ActionReceiver.kt",
            "save = { store.notificationTap(",
            "ArmSteps.run(",
            "AlarmScheduler.of(context).reschedule()",
            "WidgetRedraw.of(context).redraw()",
        )

    @Test
    fun aFiredReminderArmsThenRedrawsAfterItIsSaved() =
        assertInOrder(
            "alarms/AlarmReceiver.kt",
            "store.fire(",
            "ArmSteps.run(",
            "AlarmScheduler.of(context).reschedule()",
            "WidgetRedraw.of(context).redraw()",
        )

    @Test
    fun aRestartAndAnAppStartRedraw() {
        listOf("alarms/SystemEventReceiver.kt", "module/BacklogNativeModule.kt").forEach {
            assertInOrder(
                it,
                "ArmSteps.run(",
                "AlarmScheduler.of(context).reschedule()",
                "WidgetRedraw.of(context).redraw()",
            )
        }
    }

    @Test
    fun midnightTheUndoEndAndAResizeRedraw() {
        assertInOrder(
            "widget/BacklogWidgetProvider.kt",
            "if (!isHandled(intent.action)) return",
            "WidgetRedraw.of(app).redraw()",
            "ACTION_APPWIDGET_UPDATE",
            "ACTION_APPWIDGET_OPTIONS_CHANGED",
            "ACTION_REDRAW",
        )
        assertInOrder("widget/WidgetAlarms.kt", ".setAction(BacklogWidgetProvider.ACTION_REDRAW)")
    }

    @Test
    fun withNoWidgetNothingIsArmedOrRead() =
        assertInOrder(
            "widget/WidgetRedraw.kt",
            "if (ids.isEmpty()) return",
            "alarms.midnight(WidgetRules.nextMidnight(time))",
            "store.widgetState()",
            "alarms.late(WidgetRules.minuteOver(time, it))",
        )

    @Test
    fun theWidgetsOwnAlarmsAreExactWhereAllowedAndNeverWakeThePhone() {
        assertInOrder("widget/TickReceiver.kt", "undoEnds(undo.taskId, undo.untilMs)")
        // Its own name each: two alarms of one name would replace each other.
        assertInOrder("widget/WidgetAlarms.kt", "set(\"late\", atMs)", "set(\"midnight\", atMs)")
        assertInOrder(
            "widget/WidgetAlarms.kt",
            "manager.setExact(AlarmManager.RTC, atMs, fire)",
            "manager.setAndAllowWhileIdle(AlarmManager.RTC, atMs, fire)",
        )
    }

    @Test
    fun eachRowsAndAlarmsIntentDiffersByItsData() {
        assertInOrder(
            "widget/WidgetRedraw.kt",
            "Uri.fromParts(TickReceiver.SCHEME, row.taskId, TickReceiver.drawn(row))",
            ".setData(data)",
            "FLAG_IMMUTABLE",
        )
        assertInOrder(
            "widget/WidgetAlarms.kt",
            ".setData(Uri.fromParts(SCHEME, name, null))",
            "FLAG_IMMUTABLE",
        )
        assertInOrder("widget/WidgetAlarms.kt", "\"undo/\$taskId\"")
    }
}
