package app.dailybacklog.nativekit.alarms

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import app.dailybacklog.nativekit.logic.AlarmStyleChoice
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore

private const val SCHEME = "backlog-alarm"
private const val FLAGS = PendingIntent.FLAG_IMMUTABLE

/** Makes Android's alarms match the database: the nearest 50, in the chosen style. */
internal class AlarmScheduler(
    private val context: Context,
    private val store: NativeStore,
    private val manager: AlarmManager,
) {
    /**
     * Reads afresh under one lock for the whole process, so that an older list can never
     * overwrite a newer one.
     */
    fun reschedule() {
        synchronized(LOCK) {
            val time = phoneTime()
            val schedule = store.schedule(time)
            val style = style(store.alarmStyle())
            schedule.cancel.forEach(::cancel)
            schedule.arm.forEach {
                style.arm(manager, it.plan.due.triggerAt(time.zone), fireIntent(it.plan.id))
            }
            store.saveArmed(schedule.arm.map { it.plan.id })
        }
    }

    private fun style(choice: AlarmStyleChoice): AlarmStyle {
        val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || manager.canScheduleExactAlarms()
        if (!exact) return InexactStyle()
        return when (choice) {
            AlarmStyleChoice.ALARM_CLOCK -> AlarmClockStyle(openApp())
            AlarmStyleChoice.WHILE_IDLE -> WhileIdleStyle()
        }
    }

    private fun cancel(alarmId: String) {
        val intent = intentFor(alarmId)
        val flags = FLAGS or PendingIntent.FLAG_NO_CREATE
        PendingIntent.getBroadcast(context, 0, intent, flags)?.let {
            manager.cancel(it)
            it.cancel()
        }
    }

    private fun fireIntent(alarmId: String): PendingIntent =
        PendingIntent.getBroadcast(
            context,
            0,
            intentFor(alarmId),
            FLAGS or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    /** The data URI holds the id, which makes each alarm's [PendingIntent] its own. */
    private fun intentFor(alarmId: String): Intent =
        Intent(context, AlarmReceiver::class.java)
            .setData(Uri.fromParts(SCHEME, alarmId, null))

    private fun openApp(): PendingIntent? =
        context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
            PendingIntent.getActivity(context, 0, it, FLAGS)
        }

    companion object {
        private val LOCK = Any()

        fun of(context: Context): AlarmScheduler {
            val app = context.applicationContext
            return AlarmScheduler(
                app,
                NativeStore(NativeDb.of(app)),
                app.getSystemService(AlarmManager::class.java),
            )
        }
    }
}
