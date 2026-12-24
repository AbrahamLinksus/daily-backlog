package app.dailybacklog.nativekit.notify

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import app.dailybacklog.nativekit.R

/**
 * The two channels without a character sound (docs/LLD.md section 13.2). Android keeps a
 * channel's importance, sound and vibration from the day it is made.
 */
internal object ReminderChannels {
    const val REMINDERS = "reminders"
    const val CONFIRMATIONS = "confirmations"

    /** The character sound channels of docs/LLD.md section 13.6 start with this. */
    private const val SOUND_PREFIX = "snd_"

    /** Safe to call every time: a channel that exists is left as the owner set it. */
    fun ensure(
        context: Context,
        manager: NotificationManager,
    ) {
        val reminders =
            NotificationChannel(
                REMINDERS,
                context.getString(R.string.channel_reminders),
                NotificationManager.IMPORTANCE_HIGH,
            ).apply { enableVibration(true) }
        val confirmations =
            NotificationChannel(
                CONFIRMATIONS,
                context.getString(R.string.channel_confirmations),
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                setSound(null, null)
                enableVibration(false)
            }
        manager.createNotificationChannels(listOf(reminders, confirmations))
    }

    /** False when any of our channels, or their group, is turned off in Android's settings. */
    fun allOn(manager: NotificationManager): Boolean =
        manager.notificationChannels
            .filter { isOurs(it.id) }
            .none { isOff(manager, it) }

    private fun isOurs(id: String): Boolean =
        id == REMINDERS || id == CONFIRMATIONS || id.startsWith(SOUND_PREFIX)

    private fun isOff(
        manager: NotificationManager,
        channel: NotificationChannel,
    ): Boolean =
        channel.importance == NotificationManager.IMPORTANCE_NONE ||
            channel.group?.let { manager.getNotificationChannelGroup(it)?.isBlocked } == true
}
