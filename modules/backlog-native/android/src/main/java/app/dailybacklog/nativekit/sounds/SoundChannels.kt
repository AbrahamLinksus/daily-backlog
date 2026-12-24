package app.dailybacklog.nativekit.sounds

import android.app.NotificationChannel
import android.app.NotificationChannelGroup
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.util.Log
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.CharacterState
import app.dailybacklog.nativekit.logic.NoticeLock
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.logic.Sound
import app.dailybacklog.nativekit.logic.SoundChoice
import app.dailybacklog.nativekit.logic.SoundFolder
import app.dailybacklog.nativekit.logic.SoundJson
import app.dailybacklog.nativekit.logic.SoundRules
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import java.time.ZoneId

private const val TAG = "BacklogNative"
private const val GROUP = "character_sounds"

/** One Android channel per character sound (docs/LLD.md section 13.6). */
internal class SoundChannels(
    private val context: Context,
    private val manager: NotificationManager,
    private val store: NativeStore,
) {
    /** The channel for a notification shown now, or null for the phone's default sound. */
    fun current(): String? =
        SoundRules.channelOrDefault(
            pick = ::pickNow,
            usable = ::isUsable,
            ensure = ::ensure,
            failed = ::log,
        )

    /**
     * After a publish: makes the channels of the chosen sounds, then removes those no longer used.
     * A failure never reaches the publish. The lock keeps a channel from being deleted while a
     * notification is being posted on it.
     */
    fun update(soundsJson: String) {
        val settings = SoundJson.readSettings(soundsJson) ?: return
        // Files are read before the lock, which an alarm needs in order to post.
        val usable = SoundRules.wanted(settings).filter { isUsableQuietly(it.sound) }
        NoticeLock.hold {
            usable.forEach { quietly { ensure(it) } }
            quietly {
                SoundRules.unused(channelIds(), settings, showing())
                    .forEach(manager::deleteNotificationChannel)
            }
        }
    }

    private fun pickNow(): SoundChoice? {
        val now = Now.at(System.currentTimeMillis(), ZoneId.systemDefault())
        val state = SoundRules.stateOf(store.widgetState().model(now))
        return SoundRules.pick(SoundJson.readSettings(store.soundsJson()), state)
    }

    private fun isUsable(sound: Sound): Boolean =
        when (sound) {
            is Sound.Crew -> SoundSource.crewResource(context, sound) != 0
            is Sound.Stored -> SoundFolder.isIntact(context.filesDir, sound)
        }

    private fun isUsableQuietly(sound: Sound): Boolean {
        var usable = false
        quietly { usable = isUsable(sound) }
        return usable
    }

    /** A new channel keeps the importance and vibration the state's old one was given. */
    private fun ensure(choice: SoundChoice) {
        if (manager.getNotificationChannel(choice.channelId) != null) return
        val old =
            SoundRules.replaced(channelIds(), choice, showing())
                ?.let(manager::getNotificationChannel)
        manager.createNotificationChannelGroup(
            NotificationChannelGroup(GROUP, context.getString(R.string.channel_group_sounds)),
        )
        manager.createNotificationChannel(channel(choice, old))
    }

    private fun channel(
        choice: SoundChoice,
        old: NotificationChannel?,
    ): NotificationChannel {
        val importance = old?.importance ?: NotificationManager.IMPORTANCE_HIGH
        val name = context.getString(nameOf(choice.state))
        val use =
            AudioAttributes
                .Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build()
        return NotificationChannel(choice.channelId, name, importance).apply {
            group = GROUP
            setSound(SoundSource.uri(context, choice.sound), use)
            // Setting a pattern also turns vibration on, so the owner's choice is set after it.
            old?.vibrationPattern?.let { vibrationPattern = it }
            enableVibration(old?.shouldVibrate() ?: true)
        }
    }

    private fun channelIds(): List<String> = manager.notificationChannels.map { it.id }

    private fun showing(): Set<String> =
        manager.activeNotifications.map { it.notification.channelId }.toSet()

    private fun nameOf(state: CharacterState): Int =
        when (state) {
            CharacterState.NOTHING_DONE -> R.string.channel_sound_nothing_done
            CharacterState.STARTED -> R.string.channel_sound_started
            CharacterState.OVER_HALFWAY -> R.string.channel_sound_over_halfway
            CharacterState.NEARLY_THERE -> R.string.channel_sound_nearly_there
            CharacterState.ALL_DONE -> R.string.channel_sound_all_done
            CharacterState.GIVEN_UP -> R.string.channel_sound_given_up
        }

    private fun quietly(work: () -> Unit) {
        try {
            work()
        } catch (error: Exception) {
            log(error)
        }
    }

    /** By type only: a message could name the owner's file. */
    private fun log(error: Exception) {
        Log.w(TAG, "sound not used: ${error.javaClass.simpleName}")
    }

    companion object {
        fun of(context: Context): SoundChannels {
            val app = context.applicationContext
            return SoundChannels(
                app,
                app.getSystemService(NotificationManager::class.java),
                NativeStore(NativeDb.of(app)),
            )
        }
    }
}
