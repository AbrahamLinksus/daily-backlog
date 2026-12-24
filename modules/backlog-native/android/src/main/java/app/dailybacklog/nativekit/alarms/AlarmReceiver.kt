package app.dailybacklog.nativekit.alarms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.dailybacklog.nativekit.logic.ArmSteps
import app.dailybacklog.nativekit.logic.NoticeLock
import app.dailybacklog.nativekit.notify.ReminderNotifier
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import app.dailybacklog.nativekit.widget.WidgetRedraw

/** An alarm fired: save that it rang, then arm the next ones. */
class AlarmReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        val alarmId = intent.data?.schemeSpecificPart ?: return
        val pending = goAsync()
        inBackground("alarm", pending::finish) {
            val store = NativeStore(NativeDb.of(context))
            try {
                val notifier = ReminderNotifier.of(context)
                NoticeLock.hold {
                    store.fire(alarmId, phoneTime())?.let { notifier.show(it.plan) }
                }
            } finally {
                // Only 50 are armed, so the next one moves up, even if showing this one failed.
                // The redraw is for a task that has just become late.
                ArmSteps.run(
                    arm = { AlarmScheduler.of(context).reschedule() },
                    draw = { WidgetRedraw.of(context).redraw() },
                )
            }
        }
    }
}
