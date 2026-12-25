package app.dailybacklog.nativekit.widget.ui

import android.app.PendingIntent
import android.content.Context
import android.graphics.Paint
import android.view.View
import android.widget.RemoteViews
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.WidgetModel

/**
 * What a tap does, decided by the caller. [open] is used everywhere but on a tick. [tick] must
 * return an intent for every row (the one for [open] if the tick should only open the app),
 * because Android may keep the earlier intent of a view that gets none.
 */
class WidgetTaps(
    val open: PendingIntent,
    val tick: (ModelRow) -> PendingIntent,
)

/** One bar segment per task up to this many, then one bar. */
private const val MAX_SEGMENTS = 10

/** The walk and the full list (docs/LLD.md section 13.2). Draws only. */
object WidgetRenderer {
    fun render(
        context: Context,
        model: WidgetModel,
        size: WidgetSize = WidgetSize(),
        taps: WidgetTaps? = null,
    ): RemoteViews {
        val fontScale = context.resources.configuration.fontScale
        val painter = WalkPainter(context)
        val views =
            when (val frame = WidgetFrame.of(model, size, fontScale)) {
                is WidgetFrame.Walk -> walk(context, frame, painter)
                is WidgetFrame.FullList -> fullList(context, frame, painter, taps)
            }
        taps?.let { views.setOnClickPendingIntent(R.id.widget_root, it.open) }
        return views
    }

    private fun walk(
        context: Context,
        frame: WidgetFrame.Walk,
        painter: WalkPainter,
    ): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_walk)
        val message =
            when (frame.message) {
                WalkMessage.SETUP -> context.resources.getString(R.string.widget_setup)
                WalkMessage.NOTHING_PLANNED -> context.resources.getString(R.string.widget_nothing_planned)
                null -> ""
            }
        views.setViewVisibility(R.id.widget_head, shownIf(frame.message == null))
        views.setViewVisibility(R.id.widget_message, shownIf(frame.message != null))
        views.setTextViewText(R.id.widget_message, message)
        views.setTextViewText(R.id.widget_line, frame.line)
        views.setTextViewText(R.id.widget_count, countOf(context, frame.done, frame.total))
        val scene = painter.walk(frame.picture, frame.scene)
        if (scene == null) {
            views.setImageViewResource(R.id.widget_scene, crewDrawable(frame.picture.state))
        } else {
            views.setImageViewBitmap(R.id.widget_scene, scene)
        }
        return views
    }

    private fun fullList(
        context: Context,
        frame: WidgetFrame.FullList,
        painter: WalkPainter,
        taps: WidgetTaps?,
    ): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_list)
        val face = painter.face(frame.picture, frame.faceDp)
        if (face == null) {
            views.setImageViewResource(R.id.widget_face, crewDrawable(frame.picture.state))
        } else {
            views.setImageViewBitmap(R.id.widget_face, face)
        }
        views.setTextViewText(R.id.widget_line, frame.line)
        views.setInt(R.id.widget_line, "setMaxLines", frame.lineCount)
        drawBar(context, views, frame)
        views.removeAllViews(R.id.widget_rows)
        frame.rows.forEach { views.addView(R.id.widget_rows, rowOf(context, it, taps)) }
        val more = context.getString(R.string.widget_more, frame.more)
        views.setTextViewText(R.id.widget_more, more)
        views.setViewVisibility(R.id.widget_more, shownIf(frame.more > 0))
        return views
    }

    private fun drawBar(
        context: Context,
        views: RemoteViews,
        frame: WidgetFrame.FullList,
    ) {
        val segmented = frame.total <= MAX_SEGMENTS
        val count = countOf(context, frame.done, frame.total)
        views.setViewVisibility(R.id.widget_segments, shownIf(segmented))
        views.setViewVisibility(R.id.widget_bar, shownIf(!segmented))
        views.removeAllViews(R.id.widget_segments)
        if (segmented) {
            views.setContentDescription(R.id.widget_segments, count)
            repeat(frame.total) {
                val segment = RemoteViews(context.packageName, R.layout.widget_segment)
                val fill =
                    if (it < frame.done) {
                        R.drawable.widget_segment_done
                    } else {
                        R.drawable.widget_segment_open
                    }
                segment.setImageViewResource(R.id.widget_segment, fill)
                views.addView(R.id.widget_segments, segment)
            }
        } else {
            views.setContentDescription(R.id.widget_bar, count)
            views.setProgressBar(R.id.widget_bar, frame.total, frame.done, false)
        }
    }

    private fun countOf(
        context: Context,
        done: Int,
        total: Int,
    ): String = context.resources.getString(R.string.widget_count, done, total)

    private fun rowOf(
        context: Context,
        row: ModelRow,
        taps: WidgetTaps?,
    ): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_row)
        val tick = if (row.done) R.drawable.ic_tick_done else R.drawable.ic_tick_empty
        views.setImageViewResource(R.id.widget_tick, tick)
        val state = if (row.done) R.string.widget_tick_done else R.string.widget_tick_open
        views.setContentDescription(R.id.widget_tick, context.getString(state, row.title))
        views.setTextViewText(R.id.widget_title, row.title)
        val titleColor = if (row.done) R.color.widget_text_dim else R.color.widget_text
        views.setTextColor(R.id.widget_title, context.getColor(titleColor))
        val strike = if (row.done) Paint.STRIKE_THRU_TEXT_FLAG else 0
        views.setInt(R.id.widget_title, "setPaintFlags", Paint.ANTI_ALIAS_FLAG or strike)
        views.setTextViewText(R.id.widget_meta, row.meta)
        val metaColor = if (row.metaHot) R.color.widget_text_hot else R.color.widget_text_dim
        views.setTextColor(R.id.widget_meta, context.getColor(metaColor))
        views.setViewVisibility(R.id.widget_meta, shownIf(!row.done && row.meta.isNotEmpty()))
        taps?.let {
            views.setOnClickPendingIntent(R.id.widget_row, it.open)
            views.setOnClickPendingIntent(R.id.widget_tick, it.tick(row))
        }
        return views
    }

    private fun shownIf(shown: Boolean): Int = if (shown) View.VISIBLE else View.GONE
}
