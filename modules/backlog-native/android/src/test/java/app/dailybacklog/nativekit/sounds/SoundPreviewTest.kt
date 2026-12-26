package app.dailybacklog.nativekit.sounds

import android.content.Context
import android.content.ContextWrapper
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import app.dailybacklog.nativekit.logic.CharacterState
import app.dailybacklog.nativekit.logic.Sound
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Before
import org.junit.Test
import java.io.File
import java.io.IOException

private class Phone(
    val audio: AudioManager = AudioManager(),
) : ContextWrapper(null) {
    override fun getPackageName(): String = APP

    override fun getFilesDir(): File = File("files")

    // Final on a phone, open in the jar the tests run against.
    @Suppress("OVERRIDING_FINAL_MEMBER", "UNCHECKED_CAST")
    override fun <T : Any?> getSystemService(type: Class<T>): T = audio as T
}

/** Play in the pack editor (docs/LLD.md section 8.7). */
class SoundPreviewTest {
    private val phone = Phone()
    private val tone = Sound.Crew(CharacterState.STARTED)
    private val own = Sound.Stored("made-up", "a", "packs/made-up/sounds/a.wav")

    private fun play(sound: Sound = tone) = SoundPreview.play(phone as Context, sound)

    private fun releases() = MediaPlayer.made.map { it.releases }

    @Before
    fun clear() {
        MediaPlayer.made.clear()
        MediaPlayer.failsToPrepare = false
    }

    @After
    fun stop() {
        SoundPreview.stop()
    }

    @Test
    fun aSoundPlaysAtNotificationVolume() {
        assertEquals(false, play(own))

        val player = MediaPlayer.made.single()
        assertEquals(true, player.started)
        assertEquals(AudioAttributes.USAGE_NOTIFICATION, player.attributes.usage)
        assertEquals("file://${File(File("files"), own.path).path}", player.source.toString())
    }

    @Test
    fun aSilentPhoneIsReportedAndNothingPlays() {
        phone.audio.ringerMode = AudioManager.RINGER_MODE_SILENT
        assertEquals(true, play())
        phone.audio.ringerMode = AudioManager.RINGER_MODE_VIBRATE
        assertEquals(true, play())
        phone.audio.ringerMode = AudioManager.RINGER_MODE_NORMAL
        phone.audio.notificationVolume = 0
        assertEquals(true, play())

        assertEquals(emptyList<MediaPlayer>(), MediaPlayer.made)
    }

    @Test
    fun aNewSoundStopsTheOneBefore() {
        play()
        play(own)

        assertEquals(listOf(1, 0), releases())
    }

    @Test
    fun stopLetsGoOfThePlayerOnce() {
        play()

        SoundPreview.stop()
        SoundPreview.stop()

        assertEquals(listOf(1), releases())
    }

    @Test
    fun stopSaysWhetherASoundWasStillPlaying() {
        assertEquals(false, SoundPreview.stop())
        play()

        assertEquals(true, SoundPreview.stop())
        assertEquals(false, SoundPreview.stop())
    }

    @Test
    fun stopAfterTheEndOfASoundSaysThatNoneWasPlaying() {
        play()
        val player = MediaPlayer.made.single()

        player.completion.onCompletion(player)

        assertEquals(false, SoundPreview.stop())
    }

    @Test
    fun aSoundThatEndsIsLetGoOnce() {
        play()
        val player = MediaPlayer.made.single()

        player.completion.onCompletion(player)
        SoundPreview.stop()

        assertEquals(listOf(1), releases())
    }

    @Test
    fun aSoundThatFailsWhilePlayingIsLetGoOnce() {
        play()
        val player = MediaPlayer.made.single()

        assertEquals(true, player.error.onError(player, 1, 0))
        SoundPreview.stop()

        assertEquals(listOf(1), releases())
    }

    @Test
    fun aLateEndOfTheSoundBeforeLeavesTheNewOne() {
        play()
        val first = MediaPlayer.made.single()
        play()

        first.completion.onCompletion(first)

        assertEquals(listOf(1, 0), releases())
    }

    @Test
    fun aSoundThatCannotBePreparedIsLetGo() {
        MediaPlayer.failsToPrepare = true

        assertThrows(IOException::class.java) { play() }

        assertEquals(listOf(1), releases())
    }
}
