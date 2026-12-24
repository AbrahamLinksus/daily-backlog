package app.dailybacklog.nativekit.alarms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore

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
            // TODO(T-07): show the notification for the alarm this returns.
            store.fire(alarmId, phoneTime())
            // Only 50 are armed, so the next one moves up.
            AlarmScheduler.of(context).reschedule()
        }
    }
}
