package app.dailybacklog.nativekit.module

import android.content.ComponentName
import android.content.ContextWrapper
import android.content.Intent
import android.util.Log
import app.dailybacklog.nativekit.logic.ActionDecision
import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.Reply
import app.dailybacklog.nativekit.logic.TapSteps
import app.dailybacklog.nativekit.logic.action
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test

/** A phone that refuses to start any service. */
private class Refusing(
    private val refusal: RuntimeException,
) : ContextWrapper(null) {
    var starts = 0

    override fun startService(service: Intent): ComponentName? {
        starts++
        throw refusal
    }
}

class DrainSignalTest {
    @After
    fun forget() = DrainSignal.forget()

    @Test
    fun aRefusedStartLeavesTheSavedActionAndDoesNotThrow() {
        listOf(IllegalStateException(), SecurityException()).forEach { refusal ->
            val saved = mutableListOf<String>()
            val phone = Refusing(refusal)
            val tap = action(ActionKind.COMPLETE)
            Log.warnings.clear()

            TapSteps.run(
                save = { ActionDecision(tap, Reply.Close).also { saved += tap.id } },
                show = {},
                drain = { DrainSignal.actionsRecorded(phone) },
            )

            assertEquals(1, phone.starts)
            assertEquals(listOf(tap.id), saved)
            val name = refusal.javaClass.simpleName
            assertEquals(listOf("drain not started: $name"), Log.warnings)
        }
    }

    @Test
    fun theAppInFrontIsToldAndNoServiceStarts() {
        val phone = Refusing(IllegalStateException())
        var told = 0
        DrainSignal.listen {
            told++
            true
        }

        DrainSignal.actionsRecorded(phone)

        assertEquals(1, told)
        assertEquals(0, phone.starts)
    }

    @Test
    fun aFailingListenerStillGetsTheService() {
        val phone = Refusing(IllegalStateException())
        Log.warnings.clear()
        DrainSignal.listen { throw UnsupportedOperationException() }

        DrainSignal.actionsRecorded(phone)

        assertEquals(1, phone.starts)
        assertEquals("app not told: UnsupportedOperationException", Log.warnings.first())
    }

    @Test
    fun aCheckedFailureOfTheListenerStillGetsTheService() {
        val phone = Refusing(IllegalStateException())
        DrainSignal.listen { throw Exception() }

        DrainSignal.actionsRecorded(phone)

        assertEquals(1, phone.starts)
    }

    @Test
    fun anAppNotInFrontOrGoneGetsTheService() {
        val phone = Refusing(IllegalStateException())
        DrainSignal.listen { false }
        DrainSignal.actionsRecorded(phone)

        DrainSignal.listen { true }
        DrainSignal.forget()
        DrainSignal.actionsRecorded(phone)

        assertEquals(2, phone.starts)
    }
}
