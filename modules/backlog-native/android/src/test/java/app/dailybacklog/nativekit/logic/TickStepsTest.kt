package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/** The order of a tick, and of alarms and the picture elsewhere (docs/LLD.md 7.4, 13.2). */
class TickStepsTest {
    private val steps = mutableListOf<String>()
    private val saved = ActionDecision(action(ActionKind.COMPLETE), Reply.Redraw)

    private fun note(name: String) {
        steps += if (Thread.holdsLock(NoticeLock)) "$name locked" else name
    }

    private fun tick(decision: ActionDecision?) =
        TickSteps.run(
            save = { decision.also { note("save") } },
            draw = { note("draw") },
            arm = { note("arm") },
            drain = { note("drain") },
        )

    @Test
    fun onlyTheSaveHoldsTheNoticeLock() {
        tick(saved)

        assertEquals(listOf("save locked", "draw", "arm", "drain"), steps)
    }

    @Test
    fun aTapThatSavesNothingStillDrawsOutsideTheLock() {
        tick(null)

        assertEquals(listOf("save locked", "draw"), steps)
    }

    @Test
    fun aFailedDrawingStillArmsAndDrains() {
        assertThrows(IllegalStateException::class.java) {
            TickSteps.run({ saved }, { error("draw") }, { note("arm") }, { note("drain") })
        }

        assertEquals(listOf("arm", "drain"), steps)
    }

    @Test
    fun aFailedArmingStillDrains() {
        assertThrows(IllegalStateException::class.java) {
            TickSteps.run({ saved }, { note("draw") }, { error("arm") }, { note("drain") })
        }

        assertEquals(listOf("draw", "drain"), steps)
    }

    @Test
    fun aFailedSaveDrawsNothing() {
        assertThrows(IllegalStateException::class.java) {
            TickSteps.run({ error("save") }, { note("draw") }, { note("arm") }, { note("drain") })
        }

        assertEquals(emptyList<String>(), steps)
    }

    @Test
    fun alarmsAreArmedBeforeThePictureAndAFailureStillDraws() {
        ArmSteps.run({ note("arm") }, { note("draw") })
        assertThrows(IllegalStateException::class.java) {
            ArmSteps.run({ error("arm") }, { note("draw after failure") })
        }

        assertEquals(listOf("arm", "draw", "draw after failure"), steps)
    }
}
