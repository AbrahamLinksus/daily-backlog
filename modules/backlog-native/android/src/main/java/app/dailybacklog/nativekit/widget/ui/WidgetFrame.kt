package app.dailybacklog.nativekit.widget.ui

import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.NoticePicture
import app.dailybacklog.nativekit.logic.NoticeRules
import app.dailybacklog.nativekit.logic.WidgetModel
import app.dailybacklog.nativekit.logic.WidgetStatus

/** The widget's size now. A null side, when Android gives none, is taken from the default 4 × 2. */
data class WidgetSize(
    val widthDp: Int? = null,
    val heightDp: Int? = null,
)

private const val DEFAULT_WIDTH_DP = 320
private const val MIN_SCENE_WIDTH_DP = 120
private const val MAX_SCENE_WIDTH_DP = 600

/** The walk's padding, the gap under its text and one line of that text at 100%. */
private const val WALK_PADDING_DP = 28
private const val WALK_TEXT_DP = 22
private const val MIN_SCENE_DP = 48

/** The full list: its padding, a row, the "more" line and one line of the header at 100%. */
private const val LIST_PADDING_DP = 8
private const val ROW_DP = 48
private const val MORE_DP = 17
private const val LINE_DP = 22
private const val BAR_DP = 11
private const val MIN_FACE_DP = 56
private const val MAX_FACE_DP = 80

/** The walk's picture, in dp: the path, the flag and the character (docs/design/widgets.html). */
internal data class WalkScene(
    val widthDp: Int,
    val heightDp: Int,
    val progress: Float,
) {
    /** 1 at the drawing's own height of 104 dp; smaller on a low widget. */
    val scale: Float get() = heightDp / HEIGHT_DP.toFloat()

    /** From the start (0) to the flag (all done). */
    val characterLeft: Float get() = (widthDp - SPAN_DP * scale) * progress

    val doneWidth: Float get() = characterLeft + LEAD_DP * scale

    companion object {
        const val HEIGHT_DP = 104
        private const val SPAN_DP = 104
        private const val LEAD_DP = 40
    }
}

/** Fixed words shown in place of the line and the count. */
internal enum class WalkMessage {
    SETUP,
    NOTHING_PLANNED,
}

/**
 * Everything that goes into the views, and nothing else of the model: what is not here cannot
 * show on the home screen.
 */
internal sealed interface WidgetFrame {
    val picture: NoticePicture

    data class Walk(
        override val picture: NoticePicture,
        val message: WalkMessage?,
        val line: String,
        val done: Int,
        val total: Int,
        val scene: WalkScene,
    ) : WidgetFrame

    data class FullList(
        override val picture: NoticePicture,
        val line: String,
        val lineCount: Int,
        val faceDp: Int,
        val done: Int,
        val total: Int,
        val rows: List<ModelRow>,
    ) : WidgetFrame {
        val more: Int get() = total - rows.size
    }

    companion object {
        /** A size with no row to list, at any height, is the walk. */
        fun of(
            model: WidgetModel,
            size: WidgetSize,
            fontScale: Float,
        ): WidgetFrame {
            val rows = model.listedRows(size.heightDp)
            val height = size.heightDp
            return if (rows.isEmpty() || height == null) {
                walkOf(model, size, fontScale)
            } else {
                fullListOf(model, rows, height, fontScale)
            }
        }

        private fun walkOf(
            model: WidgetModel,
            size: WidgetSize,
            fontScale: Float,
        ): Walk {
            val message =
                when (model.status) {
                    WidgetStatus.SETUP -> WalkMessage.SETUP
                    WidgetStatus.NOTHING_PLANNED -> WalkMessage.NOTHING_PLANNED
                    WidgetStatus.DAY -> null
                }
            val width = (size.widthDp ?: DEFAULT_WIDTH_DP) - WALK_PADDING_DP
            val room =
                size.heightDp?.let { it - WALK_PADDING_DP - (WALK_TEXT_DP * fontScale).toInt() }
            val scene =
                WalkScene(
                    width.coerceIn(MIN_SCENE_WIDTH_DP, MAX_SCENE_WIDTH_DP),
                    (room ?: WalkScene.HEIGHT_DP).coerceIn(MIN_SCENE_DP, WalkScene.HEIGHT_DP),
                    model.progress.coerceIn(0f, 1f),
                )
            // With names hidden the walk is the only layout, so its line also says what is late.
            val late = model.lateLine.takeIf { model.walkOnly }
            val line = if (message == null) late ?: model.shortLine else ""
            val picture = NoticeRules.picture(model)
            return Walk(picture, message, line, model.done, model.total, scene)
        }

        /** The character and the line give way to the rows when the text is large. */
        private fun fullListOf(
            model: WidgetModel,
            rows: List<ModelRow>,
            heightDp: Int,
            fontScale: Float,
        ): FullList {
            val more = if (model.total > rows.size) (MORE_DP * fontScale).toInt() else 0
            val header = heightDp - LIST_PADDING_DP - rows.size * ROW_DP - more
            val twoLines = 2 * LINE_DP * fontScale + BAR_DP
            return FullList(
                picture = NoticeRules.picture(model),
                line = model.line,
                lineCount = if (header >= twoLines) 2 else 1,
                faceDp = header.coerceIn(MIN_FACE_DP, MAX_FACE_DP),
                done = model.done,
                total = model.total,
                rows = rows,
            )
        }
    }
}
