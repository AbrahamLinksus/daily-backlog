package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NoticeRulesTest {
    private val snapshot =
        SnapshotJson.read(
            sharedFixture("widget-cases.json")
                .getJSONObject("snapshots")
                .getJSONObject("fiveOpen")
                .toString(),
        )

    private fun confirmation(reply: Reply) = NoticeRules.confirmation(reply, snapshot, "Later", "Done before")

    @Test
    fun aTaskReminderHasThreeButtonsWithThePublishedLabels() {
        val buttons = NoticeRules.buttons(plan("a"))

        assertEquals(
            listOf(
                ActionKind.COMPLETE to "Done",
                ActionKind.SNOOZE to "Snooze for 1h",
                ActionKind.TOMORROW to "Move to tomorrow",
            ),
            buttons,
        )
    }

    @Test
    fun aSummaryHasNoButtons() {
        val summary = plan("morning:2026-12-24", taskId = null).copy(buttons = null)

        assertEquals(emptyList<Pair<ActionKind, String>>(), NoticeRules.buttons(summary))
    }

    @Test
    fun aMoveSaysTheLineOfTheDayMovedTo() {
        assertEquals("Moved to Friday", confirmation(Reply.Moved("2026-12-25")))
    }

    @Test
    fun aMoveBeyondTheSnapshotOrWithoutOneJustCloses() {
        assertNull(confirmation(Reply.Moved("2027-06-01")))
        assertNull(NoticeRules.confirmation(Reply.Moved("2026-12-25"), null, "Later", "Done before"))
    }

    @Test
    fun snoozeSaysTheAppsOwnLineAndDoneCloses() {
        assertEquals("Later", confirmation(Reply.Snoozed))
        assertNull(confirmation(Reply.Close))
    }

    @Test
    fun aTaskAlreadyDoneSaysSo() {
        assertEquals("Done before", confirmation(Reply.AlreadyDone))
    }

    @Test
    fun aTapSavesThenShowsThenDrains() {
        val steps = mutableListOf<String>()

        TapSteps.run(
            save = { saved().also { steps += "save" } },
            show = { steps += "show" },
            drain = { steps += "drain" },
        )

        assertEquals(listOf("save", "show", "drain"), steps)
    }

    @Test
    fun aFailedScreenUpdateStillStartsTheDrain() {
        var drained = false

        runCatching {
            TapSteps.run({ saved() }, { error("no screen") }, { drained = true })
        }

        assertEquals(true, drained)
    }

    @Test
    fun nothingSavedMeansNoDrain() {
        var drains = 0

        TapSteps.run({ null }, {}, { drains++ })
        TapSteps.run({ ActionDecision(null, Reply.Close) }, {}, { drains++ })

        assertEquals(0, drains)
    }

    @Test
    fun theTimeAnAlarmRangIsSavedWithItAndASilentOneHasNone() {
        val rang = rangAlarm(plan("a"))
        val silent = Alarm(plan("b"), AlarmState.SHOWN, rung = true)

        listOf(rang, silent).forEach {
            assertEquals(it, AlarmJson.read(AlarmJson.write(it), it.state))
        }
    }

    @Test
    fun eachSettingsPageHasTheNameTypeScriptSends() {
        val names = listOf("notifications", "channel", "exactAlarms", "battery")

        assertEquals(SettingsPage.entries.toList(), names.map { byWire<SettingsPage>(it) })
    }

    private fun saved() = ActionDecision(action(ActionKind.COMPLETE), Reply.Close)
}
