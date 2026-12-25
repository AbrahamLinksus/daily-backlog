package app.dailybacklog.nativekit.notify

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import app.dailybacklog.nativekit.alarms.ReminderNotices
import app.dailybacklog.nativekit.alarms.inBackground
import app.dailybacklog.nativekit.logic.NoticeLock

private const val SCHEME = "backlog-dismissed"

/** A reminder was swiped away: if it was the last one, its summary goes too. */
class DismissReceiver : BroadcastReceiver() {
    override fun onReceive(
        context: Context,
        intent: Intent,
    ) {
        val tag = intent.data?.schemeSpecificPart ?: return
        val app = context.applicationContext
        val pending = goAsync()
        inBackground("dismissal", pending::finish) {
            NoticeLock.hold { ReminderNotices.of(app).dismissed(tag) }
        }
    }

    companion object {
        /** The data URI holds the tag, so each reminder has its own [PendingIntent]. */
        internal fun pending(
            context: Context,
            tag: String,
        ): PendingIntent =
            PendingIntent.getBroadcast(
                context,
                0,
                Intent(context, DismissReceiver::class.java)
                    .setData(Uri.fromParts(SCHEME, tag, null)),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
    }
}
