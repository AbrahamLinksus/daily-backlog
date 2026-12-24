package app.dailybacklog.nativekit.widget.ui

import android.app.PendingIntent
import android.content.Context
import android.view.View
import android.widget.RemoteViews
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.WidgetModel
import app.dailybacklog.nativekit.logic.WidgetStatus

/**
 * What a tap does, decided by the caller. [open] is used everywhere but on a tick. [tick] must
 * return an intent for every row (the one for [open] if the tick should only open the app),
 * because Android may keep the earlier intent of a view that gets none.
 */
class WidgetTaps(
    val open: PendingIntent,
    val tick: (ModelRow) -> PendingIntent,
)

/** The plain widget: the line, the count and today's rows with ticks. Draws only. */
object WidgetRenderer {
    private const val MAX_ROWS = 5
    private const val ROW_DP = 44

    /** Padding, a two-line header and the "more" line. */
    private const val CHROME_DP = 72

    /** [heightDp] is the widget's current height; null draws every row the list allows. */
    fun render(
        context: Context,
        model: WidgetModel,
        heightDp: Int? = null,
        taps: WidgetTaps? = null,
    ): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_plain)
        views.setTextViewText(R.id.widget_line, lineOf(context, model))
        drawCount(context, views, model)
        drawRows(context, views, model, rowsThatFit(heightDp), taps)
        taps?.let { views.setOnClickPendingIntent(R.id.widget_root, it.open) }
        return views
    }

    private fun rowsThatFit(heightDp: Int?): Int =
        if (heightDp == null) MAX_ROWS else ((heightDp - CHROME_DP) / ROW_DP).coerceIn(0, MAX_ROWS)

    private fun lineOf(
        context: Context,
        model: WidgetModel,
    ): String =
        when (model.status) {
            WidgetStatus.SETUP -> context.getString(R.string.widget_setup)
            WidgetStatus.NOTHING_PLANNED -> context.getString(R.string.widget_nothing_planned)
            WidgetStatus.DAY -> model.line
        }

    private fun drawCount(
        context: Context,
        views: RemoteViews,
        model: WidgetModel,
    ) {
        val count = context.getString(R.string.widget_count, model.done, model.total)
        views.setTextViewText(R.id.widget_count, count)
        views.setViewVisibility(R.id.widget_count, shownIf(model.status == WidgetStatus.DAY))
    }

    private fun drawRows(
        context: Context,
        views: RemoteViews,
        model: WidgetModel,
        limit: Int,
        taps: WidgetTaps?,
    ) {
        // With names hidden the widget lists nothing (docs/SPEC.md F-10).
        val listed = model.status == WidgetStatus.DAY && !model.walkOnly
        val rows = if (listed) model.rows.take(limit) else emptyList()
        views.removeAllViews(R.id.widget_rows)
        rows.forEach { views.addView(R.id.widget_rows, rowOf(context, it, taps)) }
        val more = model.total - rows.size
        views.setTextViewText(R.id.widget_more, context.getString(R.string.widget_more, more))
        views.setViewVisibility(R.id.widget_more, shownIf(listed && more > 0))
    }

    private fun rowOf(
        context: Context,
        row: ModelRow,
        taps: WidgetTaps?,
    ): RemoteViews {
        val views = RemoteViews(context.packageName, R.layout.widget_row)
        val tick = if (row.done) R.drawable.ic_tick_done else R.drawable.ic_tick_empty
        views.setImageViewResource(R.id.widget_tick, tick)
        views.setContentDescription(R.id.widget_tick, row.title)
        views.setTextViewText(R.id.widget_title, row.title)
        val titleColor = if (row.done) R.color.widget_text_dim else R.color.widget_text
        views.setTextColor(R.id.widget_title, context.getColor(titleColor))
        views.setTextViewText(R.id.widget_meta, row.meta)
        val metaColor = if (row.metaHot) R.color.widget_text_hot else R.color.widget_text_dim
        views.setTextColor(R.id.widget_meta, context.getColor(metaColor))
        views.setViewVisibility(R.id.widget_meta, shownIf(row.meta.isNotEmpty()))
        taps?.let {
            views.setOnClickPendingIntent(R.id.widget_row, it.open)
            views.setOnClickPendingIntent(R.id.widget_tick, it.tick(row))
        }
        return views
    }

    private fun shownIf(shown: Boolean): Int = if (shown) View.VISIBLE else View.GONE
}
