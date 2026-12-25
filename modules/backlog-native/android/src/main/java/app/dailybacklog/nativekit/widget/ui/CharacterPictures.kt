package app.dailybacklog.nativekit.widget.ui

import android.content.Context
import android.graphics.ImageDecoder
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.util.Log
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.CharacterState
import app.dailybacklog.nativekit.logic.NoticePicture
import app.dailybacklog.nativekit.logic.NoticeRules
import java.io.File
import java.io.IOException

private const val TAG = "BacklogNative"

/** A character ready to draw; only a pack's picture is ever mirrored. */
internal data class Character(
    val drawable: Drawable,
    val mirror: Boolean,
)

/** The chosen pack's picture, else The Crew's for the same state. */
internal class CharacterPictures(
    private val context: Context,
) {
    fun load(picture: NoticePicture): Character? =
        NoticeRules.pictureOrFallback(
            picture,
            fromPack = ::fromPack,
            fromCrew = ::fromCrew,
            failed = { Log.w(TAG, "widget picture not used: ${it.javaClass.simpleName}") },
        )

    private fun fromCrew(state: CharacterState): Character? =
        context.getDrawable(crewDrawable(state))?.let { Character(it, mirror = false) }

    private fun fromPack(picture: NoticePicture.Pack): Character? {
        val file = File(context.filesDir, picture.path)
        if (!file.isFile || !NoticeRules.isReadable(file.length())) return null
        val bitmap =
            ImageDecoder.decodeBitmap(ImageDecoder.createSource(file)) { decoder, info, _ ->
                val size =
                    NoticeRules.pictureSize(info.size.width, info.size.height)
                        ?: throw IOException("too big")
                decoder.setTargetSize(size.width, size.height)
                // Drawn onto the widget's own bitmap, which a hardware bitmap does not allow.
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            }
        return Character(BitmapDrawable(context.resources, bitmap), picture.mirror)
    }
}

/** Named in code, so that the release build keeps them. */
internal fun crewDrawable(state: CharacterState): Int =
    when (state) {
        CharacterState.NOTHING_DONE -> R.drawable.crew_nothing_done
        CharacterState.STARTED -> R.drawable.crew_started
        CharacterState.OVER_HALFWAY -> R.drawable.crew_over_halfway
        CharacterState.NEARLY_THERE -> R.drawable.crew_nearly_there
        CharacterState.ALL_DONE -> R.drawable.crew_all_done
        CharacterState.GIVEN_UP -> R.drawable.crew_given_up
    }
