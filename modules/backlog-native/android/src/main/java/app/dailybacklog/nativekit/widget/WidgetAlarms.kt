package app.dailybacklog.nativekit.widget

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build

private const val SCHEME = "backlog-widget"

/**
 * The moments the widget changes by itself: the end of an undo time, a task becoming late and
 * midnight. None wakes the phone, since nobody sees the widget of a sleeping one.
 */
internal class WidgetAlarms(
    private val context: Context,
    private val manager: AlarmManager,
) {
    /** One per task, so a later tick does not put off an earlier row. */
    fun undoEnds(
        taskId: String,
        atMs: Long,
    ) = set("undo/$taskId", atMs)

    /** One for the widget: each redraw moves it on to the next task's time. */
    fun late(atMs: Long) = set("late", atMs)

    fun midnight(atMs: Long) = set("midnight", atMs)

    /** The data URI holds [name], which makes each alarm's [PendingIntent] its own. */
    private fun set(
        name: String,
        atMs: Long,
    ) {
        val intent =
            Intent(context, BacklogWidgetProvider::class.java)
                .setAction(BacklogWidgetProvider.ACTION_REDRAW)
                .setData(Uri.fromParts(SCHEME, name, null))
                .addFlags(Intent.FLAG_RECEIVER_FOREGROUND)
        val fire =
            PendingIntent.getBroadcast(
                context,
                0,
                intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()) {
            manager.setExact(AlarmManager.RTC, atMs, fire)
        } else {
            manager.setAndAllowWhileIdle(AlarmManager.RTC, atMs, fire)
        }
    }

    companion object {
        fun of(context: Context): WidgetAlarms {
            val app = context.applicationContext
            return WidgetAlarms(app, app.getSystemService(AlarmManager::class.java))
        }
    }
}
