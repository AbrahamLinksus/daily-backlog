package app.dailybacklog.nativekit.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import app.dailybacklog.nativekit.alarms.phoneTime
import app.dailybacklog.nativekit.logic.ModelRow
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.WidgetModel
import app.dailybacklog.nativekit.logic.WidgetRules
import app.dailybacklog.nativekit.notify.openAppIntent
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import app.dailybacklog.nativekit.widget.ui.WidgetRenderer
import app.dailybacklog.nativekit.widget.ui.WidgetSize
import app.dailybacklog.nativekit.widget.ui.WidgetTaps

private const val TAG = "BacklogNative"

/** Draws every placed widget from the saved state, and arms the next late task and midnight. */
internal class WidgetRedraw(
    private val context: Context,
    private val store: NativeStore,
    /** Null on a device without widgets. */
    private val manager: AppWidgetManager?,
    private val alarms: WidgetAlarms,
) {
    /**
     * Never throws: a widget that cannot be drawn must not stop what asked for it. One at a time
     * for the whole process, so an older state is never drawn over a newer one.
     */
    fun redraw() {
        try {
            synchronized(LOCK) { draw() }
        } catch (error: RuntimeException) {
            Log.e(TAG, "widget not drawn: ${error.javaClass.simpleName}")
        }
    }

    private fun draw() {
        val provider = ComponentName(context, BacklogWidgetProvider::class.java)
        val screen = manager ?: return
        val ids = screen.getAppWidgetIds(provider)
        if (ids.isEmpty()) return
        val time = phoneTime()
        arm("midnight") { alarms.midnight(WidgetRules.nextMidnight(time)) }
        val model = store.widgetState().model(Now.at(time.nowMs, time.zone))
        model.lateAfter?.let { arm("late line") { alarms.late(WidgetRules.minuteOver(time, it)) } }
        val taps = tapsFor(model)
        ids.forEach {
            val views = WidgetRenderer.render(context, model, sizeOf(screen, it), taps)
            screen.updateAppWidget(it, views)
        }
    }

    /** An alarm that cannot be armed must not stop the drawing. */
    private fun arm(
        what: String,
        set: () -> Unit,
    ) {
        try {
            set()
        } catch (error: RuntimeException) {
            Log.w(TAG, "$what not armed: ${error.javaClass.simpleName}")
        }
    }

    /** The size in portrait: the narrower width and the taller height. */
    private fun sizeOf(
        screen: AppWidgetManager,
        widgetId: Int,
    ): WidgetSize {
        val options = screen.getAppWidgetOptions(widgetId)
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
        val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT)
        return WidgetSize(width.takeIf { it > 0 }, WidgetRules.heightDp(height))
    }

    private fun tapsFor(model: WidgetModel): WidgetTaps {
        val open = openAppIntent(context, model.openUrl)
        return WidgetTaps(open) { if (WidgetRules.isSettled(it)) open else tick(it) }
    }

    /**
     * The data URI holds the task and the tick as drawn. An old picture therefore still sends
     * what it showed, not what a later redraw would.
     */
    private fun tick(row: ModelRow): PendingIntent {
        val data = Uri.fromParts(TickReceiver.SCHEME, row.taskId, TickReceiver.drawn(row))
        val intent =
            Intent(context, TickReceiver::class.java)
                .setData(data)
                .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
        return PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
    }

    companion object {
        private val LOCK = Any()

        fun of(context: Context): WidgetRedraw {
            val app = context.applicationContext
            return WidgetRedraw(
                app,
                NativeStore(NativeDb.of(app)),
                AppWidgetManager.getInstance(app),
                WidgetAlarms.of(app),
            )
        }
    }
}
