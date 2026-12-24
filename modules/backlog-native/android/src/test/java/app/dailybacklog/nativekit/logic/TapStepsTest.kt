package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class TapStepsTest {
    private val steps = mutableListOf<String>()
    private val saved = ActionDecision(action(ActionKind.COMPLETE), Reply.Close)

    private fun step(
        name: String,
        fails: Boolean,
    ) {
        steps += name
        if (fails) error(name)
    }

    private fun run(vararg failing: String) =
        TapSteps.run(
            save = {
                step("save", "save" in failing)
                saved
            },
            show = { step("show", "show" in failing) },
            drain = { step("drain", "drain" in failing) },
        )

    @Test
    fun aFailedSaveStopsBeforeTheScreenAndTheDrain() {
        assertThrows(IllegalStateException::class.java) { run("save") }

        assertEquals(listOf("save"), steps)
    }

    @Test
    fun aFailedScreenUpdateIsReportedAfterTheDrain() {
        val error = assertThrows(IllegalStateException::class.java) { run("show") }

        assertEquals("show", error.message)
        assertEquals(listOf("save", "show", "drain"), steps)
    }

    @Test
    fun aFailedDrainComesAfterTheSaveAndTheScreen() {
        assertThrows(IllegalStateException::class.java) { run("drain") }

        assertEquals(listOf("save", "show", "drain"), steps)
    }

    @Test
    fun everyStepAfterTheSaveRunsEvenWhenBothFail() {
        assertThrows(IllegalStateException::class.java) { run("show", "drain") }

        assertEquals(listOf("save", "show", "drain"), steps)
    }

    @Test
    fun aSecondTapOrAGoneAlarmUpdatesTheScreenWithoutADrain() {
        var shown: ActionDecision? = saved

        TapSteps.run({ null }, { shown = it }, { steps += "drain" })

        assertEquals(null, shown)
        assertEquals(emptyList<String>(), steps)
    }

    @Test
    fun aTickRunsSaveScreenAlarmsThenDrain() {
        TapSteps.run({ saved.also { steps += "save" } }, { steps += "screen" }, { steps += "drain" }) {
            steps += "arm"
        }

        assertEquals(listOf("save", "screen", "arm", "drain"), steps)
    }
}
