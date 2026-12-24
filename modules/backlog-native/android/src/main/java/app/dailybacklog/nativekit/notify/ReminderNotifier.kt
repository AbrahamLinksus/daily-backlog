package app.dailybacklog.nativekit.notify

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.logic.ActionKind
import app.dailybacklog.nativekit.logic.AlarmPlan
import app.dailybacklog.nativekit.logic.NoticeRules

private const val CONFIRMATION_MS = 5_000L

/** Puts reminders and their confirmations on screen, one per tag. */
internal class ReminderNotifier(
    private val context: Context,
    private val manager: NotificationManager,
) {
    fun show(plan: AlarmPlan) {
        val notice =
            builder(channelFor())
                .setContentTitle(plan.title)
                .setContentText(plan.text)
                .setCategory(Notification.CATEGORY_REMINDER)
                .setContentIntent(openApp(plan.openUrl))
                .setAutoCancel(true)
        NoticeRules.buttons(plan).forEach { (kind, label) ->
            notice.addAction(button(plan, kind, label))
        }
        post(plan.notificationTag, notice)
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

    // TODO(T-09): the channel of the character state's sound (docs/LLD.md section 13.6).
    private fun channelFor(): String = ReminderChannels.REMINDERS

    private fun builder(channel: String): Notification.Builder {
        ReminderChannels.ensure(context, manager)
        return Notification.Builder(context, channel).setSmallIcon(R.drawable.ic_notification)
    }

    /** The earlier notification goes first, because its channel may differ. */
    private fun post(
        tag: String,
        notice: Notification.Builder,
    ) {
        manager.cancel(tag, ReminderNotices.ID)
        manager.notify(tag, ReminderNotices.ID, notice.build())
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

    private fun openApp(url: String): PendingIntent =
        PendingIntent.getActivity(
            context,
            0,
            Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(context.packageName),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )

    companion object {
        fun of(context: Context): ReminderNotifier {
            val app = context.applicationContext
            return ReminderNotifier(app, app.getSystemService(NotificationManager::class.java))
        }
    }
}
