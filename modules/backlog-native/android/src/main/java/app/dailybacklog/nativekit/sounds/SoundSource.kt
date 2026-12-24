package app.dailybacklog.nativekit.sounds

import android.content.ContentResolver
import android.content.Context
import android.net.Uri
import app.dailybacklog.nativekit.logic.Sound

/** The address Android's sound player is given for a sound (docs/LLD.md section 13.6). */
internal object SoundSource {
    fun authority(context: Context): String = "${context.packageName}.sounds"

    /** By name, since resource numbers change between builds. */
    fun uri(
        context: Context,
        sound: Sound,
    ): Uri =
        Uri
            .Builder()
            .apply {
                when (sound) {
                    is Sound.Crew ->
                        scheme(ContentResolver.SCHEME_ANDROID_RESOURCE)
                            .authority(context.packageName)
                            .appendPath("raw")
                            .appendPath(crewName(sound))
                    is Sound.Stored ->
                        scheme(ContentResolver.SCHEME_CONTENT)
                            .authority(authority(context))
                            .appendPath(sound.packId)
                            .appendPath(sound.hash)
                }
            }.build()

    /** 0 if the build has lost the tone. */
    fun crewResource(
        context: Context,
        sound: Sound.Crew,
    ): Int = context.resources.getIdentifier(crewName(sound), "raw", context.packageName)

    private fun crewName(sound: Sound.Crew): String = "crew_${sound.name.wire}"
}
