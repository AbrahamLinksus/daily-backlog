package app.dailybacklog.nativekit.widget

import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.dailybacklog.nativekit.alarms.inBackground

/**
 * A widget added or resized, Android asking for it after a restart, the end of an undo time, a
 * task becoming late and midnight: each one redraws every widget from the saved state.
 */
class BacklogWidgetProvider : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        if (!isHandled(intent.action)) return
        val app = context.applicationContext
        val pending = goAsync()
        inBackground("widget", pending::finish) { WidgetRedraw.of(app).redraw() }
    }

    private fun isHandled(action: String?): Boolean =
        action == AppWidgetManager.ACTION_APPWIDGET_UPDATE ||
            action == AppWidgetManager.ACTION_APPWIDGET_OPTIONS_CHANGED ||
            action == ACTION_REDRAW

    companion object {
        /** Sent only by our own alarms. */
        internal const val ACTION_REDRAW = "app.dailybacklog.nativekit.widget.REDRAW"
    }
}
