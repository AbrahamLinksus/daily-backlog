package app.dailybacklog.nativekit.widget.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * How many rows the plain widget draws at a height. The sum is private and has no Android calls,
 * so it is reached by reflection; the drawing needs a phone.
 */
class WidgetRowsFitTest {
    private val method =
        WidgetRenderer::class.java
            .getDeclaredMethod("rowsThatFit", Integer::class.java)
            .apply { isAccessible = true }

    private fun rows(heightDp: Int?) = method.invoke(WidgetRenderer, heightDp) as Int

    @Test
    fun noHeightDrawsFiveRows() {
        assertEquals(5, rows(null))
    }

    @Test
    fun theSmallestFourByTwoHeightDrawsNoRows() {
        assertEquals(listOf(0, 0, 0, 0, 0), listOf(0, 40, 72, 110, 115).map(::rows))
    }

    @Test
    fun eachFortyFourDpAddsARow() {
        val steps = listOf(116, 159, 160, 203, 204, 247, 248, 291, 292)

        assertEquals(listOf(1, 1, 2, 2, 3, 3, 4, 4, 5), steps.map(::rows))
    }

    @Test
    fun aTallWidgetStopsAtFiveRows() {
        assertEquals(listOf(5, 5, 5), listOf(336, 800, Int.MAX_VALUE).map(::rows))
    }

    @Test
    fun theRowsDrawnAlwaysFitUnderTheHeader() {
        (72..400).forEach { assertTrue("height $it", 72 + rows(it) * 44 <= it) }
    }
}
