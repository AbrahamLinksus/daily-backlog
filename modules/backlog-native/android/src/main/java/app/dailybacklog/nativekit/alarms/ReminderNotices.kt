package app.dailybacklog.nativekit.alarms

import android.app.NotificationManager
import android.content.Context

/** Reminder notifications are told apart by tag (the task id, or the alarm id). */
internal class ReminderNotices(
    private val manager: NotificationManager,
) {
    fun cancel(tags: Set<String>) {
        tags.forEach { manager.cancel(it, ID) }
    }

    companion object {
        /** Every reminder is posted under this number. */
        const val ID = 1

        fun of(context: Context): ReminderNotices =
            ReminderNotices(context.getSystemService(NotificationManager::class.java))
    }
}
