package app.dailybacklog.nativekit.alarms

import android.app.AlarmManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import app.dailybacklog.nativekit.logic.ArmSteps
import app.dailybacklog.nativekit.widget.WidgetRedraw

/**
 * Restart, app update, clock change, zone change and the exact alarm permission: Android has
 * dropped the alarms or their times are wrong, so arm them all again and redraw the widget.
 */
class SystemEventReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        if (!isHandled(intent.action)) return
        val pending = goAsync()
        inBackground("system event", pending::finish) {
            ArmSteps.run(
                arm = { AlarmScheduler.of(context).reschedule() },
                draw = { WidgetRedraw.of(context).redraw() },
            )
        }
    }

    private fun isHandled(action: String?): Boolean =
        when (action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            -> true
            else ->
                Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                    action == AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED
        }
}
