package app.dailybacklog.nativekit.notify

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.util.Log
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.AlarmPlan
import app.dailybacklog.nativekit.logic.NoticeRules
import app.dailybacklog.nativekit.sounds.SoundChannels

private const val TAG = "BacklogNative"
private const val MISSED_GROUP = "missed"
private const val CONFIRMATION_MS = 5_000L

/** Puts reminders and their confirmations on screen, one per tag. */
internal class ReminderNotifier(
    private val context: Context,
    private val manager: NotificationManager,
    private val soundChannel: () -> String? = { null },
) {
    /** [quiet] is for all but the first of several missed reminders shown together. */
    fun show(
        plan: AlarmPlan,
        quiet: Boolean = false,
    ) {
        val notice =
            builder(soundChannel() ?: ReminderChannels.REMINDERS)
                .setContentTitle(plan.title)
                .setContentText(plan.text)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setContentIntent(openAppIntent(context, plan.openUrl))
                .setAutoCancel(true)
        NoticeRules.buttons(plan).forEach { (kind, label) ->
            notice.addAction(button(plan, kind, label))
        }
        if (quiet) {
            // A child of a group that lets only its summary alert, and there is no summary.
            notice.setGroup(MISSED_GROUP).setGroupAlertBehavior(Notification.GROUP_ALERT_SUMMARY)
        }
        // Only a reminder is retried with the default sound: a confirmation is always silent.
        post(plan.notificationTag, notice, retryOn = ReminderChannels.REMINDERS)
    }

    /** Replaces the tapped reminder with [text] for 5 seconds, silently; null just closes it. */
    fun confirm(
        tag: String,
        text: String?,
    ) {
        if (text == null) {
            manager.cancel(tag, ReminderNotices.ID)
            return
        }
        val notice =
            builder(ReminderChannels.CONFIRMATIONS)
                .setContentTitle(text)
                .setTimeoutAfter(CONFIRMATION_MS)
        post(tag, notice)
    }

    /**
     * For a tap that matches no alarm: removes the reminder that still has its buttons. A
     * confirmation has none, so a double tap leaves it alone.
     */
    fun dismissStale(tag: String) {
        val stale =
            manager.activeNotifications.any {
                it.tag == tag &&
                    it.id == ReminderNotices.ID &&
                    !it.notification.actions.isNullOrEmpty()
            }
        if (stale) manager.cancel(tag, ReminderNotices.ID)
    }

    private fun builder(channel: String): Notification.Builder {
        ReminderChannels.ensure(context, manager)
        return Notification.Builder(context, channel).setSmallIcon(R.drawable.ic_notification)
    }

    /** The earlier notification goes first, because its channel may differ. */
    private fun post(
        tag: String,
        notice: Notification.Builder,
        retryOn: String? = null,
    ) {
        manager.cancel(tag, ReminderNotices.ID)
        try {
            manager.notify(tag, ReminderNotices.ID, notice.build())
        } catch (error: RuntimeException) {
            if (retryOn == null) throw error
            // Android refuses a channel whose sound it may not read: use the phone's default.
            Log.w(TAG, "posted without its sound: ${error.javaClass.simpleName}")
            val plain = notice.setChannelId(retryOn).build()
            manager.notify(tag, ReminderNotices.ID, plain)
        }
    }

    private fun button(
        plan: AlarmPlan,
        kind: ActionKind,
        label: String,
    ): Notification.Action {
        val tap =
            PendingIntent.getBroadcast(
                context,
                0,
                ActionReceiver.intent(context, plan, kind),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
        return Notification.Action.Builder(null, label, tap).build()
    }

    companion object {
        fun of(context: Context): ReminderNotifier {
            val app = context.applicationContext
            return ReminderNotifier(
                app,
                app.getSystemService(NotificationManager::class.java),
            ) { SoundChannels.of(app).current() }
        }
    }
}
