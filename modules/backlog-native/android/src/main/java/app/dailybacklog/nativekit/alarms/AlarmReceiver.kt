package app.dailybacklog.nativekit.alarms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.dailybacklog.nativekit.logic.ArmSteps
import app.dailybacklog.nativekit.logic.MissedSounds
import app.dailybacklog.nativekit.logic.NoticeLock
import app.dailybacklog.nativekit.notify.ReminderNotifier
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import app.dailybacklog.nativekit.widget.WidgetRedraw

/** One for the process: missed reminders arrive one broadcast after another. */
private val missed = MissedSounds()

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
                    val time = phoneTime()
                    store.fire(alarmId, time)?.let {
                        notifier.show(it.plan, missed.quiet(it.plan, time))
                    }
                }
            } finally {
                // Only 50 are armed, so the next one moves up, even if showing this one failed.
                // A task is late once this minute is over; the redraw arms itself for then.
                ArmSteps.run(
                    arm = { AlarmScheduler.of(context).reschedule() },
                    draw = { WidgetRedraw.of(context).redraw() },
                )
            }
        }
    }
}
