package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class DialogSlotTest {
    private val slot = DialogSlot()
    private val answers = mutableListOf<String?>()
    private var closed = 0

    private fun open(): DialogTurn? {
        var turn: DialogTurn? = null
        slot.open(answers::add) {
            turn = it
            it.onClose { closed++ }
        }
        return turn
    }

    @Test
    fun theFirstAnswerIsTheOnlyOne() {
        val turn = open()

        turn?.answer("2026-12-25")
        turn?.answer(null)
        slot.cancel()

        assertEquals(listOf<String?>("2026-12-25"), answers)
        assertEquals(1, closed)
    }

    @Test
    fun aSecondRequestWhileOneIsOpenGetsNullAndShowsNothing() {
        val first = open()

        val second = open()
        first?.answer("09:00")

        assertEquals(null, second)
        assertEquals(listOf(null, "09:00"), answers)
    }

    @Test
    fun aClosedDialogFreesTheSlot() {
        open()?.answer(null)

        open()?.answer("09:00")

        assertEquals(listOf(null, "09:00"), answers)
    }

    @Test
    fun cancelAnswersTheOpenDialogWithNull() {
        open()

        slot.cancel()

        assertEquals(listOf<String?>(null), answers)
        assertEquals(1, closed)
    }

    @Test
    fun aDialogThatFailsToCloseIsStillAnsweredAndFreesTheSlot() {
        val turn = open()
        turn?.onClose { error("window gone") }

        assertThrows(IllegalStateException::class.java) { turn?.answer("2026-12-25") }
        open()?.answer("09:00")

        assertEquals(listOf<String?>("2026-12-25", "09:00"), answers)
    }

    @Test
    fun aDialogThatCannotBeShownIsNotAnsweredAndFreesTheSlot() {
        assertThrows(IllegalStateException::class.java) {
            slot.open(answers::add) {
                it.onClose { closed++ }
                error("no window")
            }
        }

        open()?.answer("09:00")

        assertEquals(listOf<String?>("09:00"), answers)
        assertEquals(2, closed)
    }
}
