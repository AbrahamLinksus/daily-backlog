package app.dailybacklog.nativekit.widget.ui

import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.WidgetModel
import app.dailybacklog.nativekit.logic.WidgetStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.roundToInt

/** What each size puts on the widget; the views themselves need a phone. */
class WidgetFrameTest {
    private val tall = WidgetSize(360, 400)

    private fun day(
        total: Int,
        done: Int = 0,
    ) = WidgetModel(
        status = WidgetStatus.DAY,
        openUrl = "dailybacklog://today",
        line = "Two down. I barely moved.",
        shortLine = "I barely moved.",
        done = done,
        total = total,
        rows = (1..total).map { ModelRow("id$it", "Secret $it", "4:00 PM", false, false, false) },
    )

    private fun frame(
        model: WidgetModel,
        size: WidgetSize,
        fontScale: Float = 1f,
    ) = WidgetFrame.of(model, size, fontScale)

    private fun list(
        total: Int,
        size: WidgetSize = tall,
        fontScale: Float = 1f,
    ) = frame(day(total), size, fontScale) as WidgetFrame.FullList

    @Test
    fun fiveTasksHaveNoMoreLineSixHaveOneMoreAndSevenTwo() {
        val lists = listOf(5, 6, 7).map { list(it) }

        assertEquals(listOf(5, 5, 5), lists.map { it.rows.size })
        assertEquals(listOf(0, 1, 2), lists.map { it.more })
    }

    @Test
    fun hiddenNamesPutNoTitleIntoAnyView() {
        val nameless = "One task is still waiting."
        val model = day(5).copy(walkOnly = true, line = nameless, lateLine = nameless)

        listOf(null, 110, 250, 400, 900).forEach {
            val shown = frame(model, WidgetSize(360, it))

            assertTrue("height $it", shown is WidgetFrame.Walk)
            assertTrue("height $it", "Secret" !in shown.toString())
        }
    }

    @Test
    fun theWalkSaysWhatIsLateOnlyWithNamesHidden() {
        val late = day(5).copy(lateLine = "One task is still waiting.")

        val lines =
            listOf(late.copy(walkOnly = true), late).map {
                (frame(it, WidgetSize(360, 110)) as WidgetFrame.Walk).line
            }

        assertEquals(listOf("One task is still waiting.", "I barely moved."), lines)
    }

    @Test
    fun aTallWidgetWithNothingToListDrawsTheWalkWithItsMessage() {
        val models =
            listOf(WidgetStatus.SETUP, WidgetStatus.NOTHING_PLANNED).map {
                WidgetModel(it, "dailybacklog://today")
            }

        val messages = models.map { (frame(it, tall) as WidgetFrame.Walk).message }

        assertEquals(listOf(WalkMessage.SETUP, WalkMessage.NOTHING_PLANNED), messages)
    }

    @Test
    fun theCharacterGoesFromTheStartToTheFlagByDoneOverTotal() {
        val lefts =
            listOf(0, 2, 5).map {
                (frame(day(5, done = it), WidgetSize(360, 180)) as WidgetFrame.Walk)
                    .scene
                    .characterLeft
            }

        // 332 dp of picture less the 104 dp kept for the flag.
        assertEquals(listOf(0, 91, 228), lefts.map { it.roundToInt() })
    }

    @Test
    fun aLowWidgetGetsASmallerPictureThatStillFits() {
        val heights =
            listOf(40, 110, 180, null).map {
                (frame(day(5), WidgetSize(360, it)) as WidgetFrame.Walk).scene.heightDp
            }

        assertEquals(listOf(48, 60, 104, 104), heights)
    }

    @Test
    fun thePictureIsAsWideAsTheWidgetAllowsWithinItsLimits() {
        // No width is the default of 320 dp; 28 dp is padding.
        val widths =
            listOf(null, 320, 100, 148, 149, 628, 629, 900).map {
                (frame(day(5), WidgetSize(it, 180)) as WidgetFrame.Walk).scene.widthDp
            }

        assertEquals(listOf(292, 292, 120, 120, 121, 600, 600, 600), widths)
    }

    @Test
    fun theRowsAndTheHeaderFitTheHeightAtNormalText() {
        (250..420).forEach {
            val shown = list(7, WidgetSize(360, it))
            val used = 8 + shown.faceDp + shown.rows.size * 48 + 17

            assertTrue("height $it uses $used", used <= it)
        }
    }

    @Test
    fun largeTextShortensTheHeaderWhenTheRowsNeedTheRoom() {
        val tight = list(7, WidgetSize(360, 348), fontScale = 2f)
        val roomy = list(7, WidgetSize(360, 500), fontScale = 2f)

        assertEquals(listOf(1, 66), listOf(tight.lineCount, tight.faceDp))
        assertEquals(listOf(2, 80), listOf(roomy.lineCount, roomy.faceDp))
    }
}
