package app.dailybacklog.nativekit.sounds

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.Uri
import app.dailybacklog.nativekit.logic.Sound
import java.io.File

/**
 * Play in the editor (docs/LLD.md section 8.7): at notification volume, one at a time. A new call
 * or [stop] ends the one before.
 */
internal object SoundPreview {
    private var player: MediaPlayer? = null

    /** True if the phone is silent, and so nothing was played. */
    @Synchronized
    fun play(
        context: Context,
        sound: Sound,
    ): Boolean {
        stop()
        val audio = context.getSystemService(AudioManager::class.java)
        val silent =
            audio.ringerMode != AudioManager.RINGER_MODE_NORMAL ||
                audio.getStreamVolume(AudioManager.STREAM_NOTIFICATION) == 0
        if (!silent) start(context, sourceOf(context, sound))
        return silent
    }

    @Synchronized
    fun stop() {
        player?.release()
        player = null
    }

    /** Our own file is opened directly; the provider is for Android's player. */
    private fun sourceOf(
        context: Context,
        sound: Sound,
    ): Uri =
        when (sound) {
            is Sound.Crew -> SoundSource.uri(context, sound)
            is Sound.Stored -> Uri.fromFile(File(context.filesDir, sound.path))
        }

    private fun start(
        context: Context,
        source: Uri,
    ) {
        val next = MediaPlayer()
        player = next
        var started = false
        try {
            next.setAudioAttributes(
                AudioAttributes
                    .Builder()
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build(),
            )
            next.setDataSource(context, source)
            // No lock: this runs on the main thread, which must not wait for a slow prepare.
            next.setOnCompletionListener { it.release() }
            next.prepare()
            next.start()
            started = true
        } finally {
            if (!started) stop()
        }
    }
}
