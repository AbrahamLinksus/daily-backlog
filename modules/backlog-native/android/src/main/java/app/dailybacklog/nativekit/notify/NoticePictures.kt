package app.dailybacklog.nativekit.notify

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.graphics.drawable.Icon
import android.util.Log
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.CharacterState
import app.dailybacklog.nativekit.logic.NoticePicture
import app.dailybacklog.nativekit.logic.NoticeRules
import app.dailybacklog.nativekit.logic.Now
import app.dailybacklog.nativekit.store.NativeDb
import app.dailybacklog.nativekit.store.NativeStore
import java.io.File
import java.io.IOException
import java.time.ZoneId

private const val TAG = "BacklogNative"

/** Reads the character's picture for a notification shown now (docs/LLD.md section 13.2). */
internal class NoticePictures(
    private val context: Context,
    private val store: NativeStore,
) {
    /** Null for no picture. It never throws for a bad file or database. */
    fun current(): Icon? =
        try {
            val now = Now.at(System.currentTimeMillis(), ZoneId.systemDefault())
            NoticeRules.pictureOrFallback(
                NoticeRules.picture(store.widgetState().model(now)),
                fromPack = ::fromPack,
                fromCrew = { Icon.createWithResource(context, drawableOf(it)) },
                failed = ::log,
            )
        } catch (error: RuntimeException) {
            log(error)
            null
        }

    private fun fromPack(picture: NoticePicture.Pack): Icon? {
        val file = File(context.filesDir, picture.path)
        if (!file.isFile || !NoticeRules.isReadable(file.length())) return null
        val small = decode(file)
        return Icon.createWithBitmap(squared(if (picture.mirror) mirrored(small) else small))
    }

    /** Scaled while it is decoded. A damaged or oversized file throws. */
    private fun decode(file: File): Bitmap =
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(file)) { decoder, info, _ ->
            val size =
                NoticeRules.pictureSize(info.size.width, info.size.height)
                    ?: throw IOException("too big")
            decoder.setTargetSize(size.width, size.height)
            // Drawn on again below, which a hardware bitmap does not allow.
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }

    private fun mirrored(bitmap: Bitmap): Bitmap {
        val flip = Matrix().apply { preScale(-1f, 1f) }
        return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, flip, true)
    }

    /** Android crops a tall picture to a square, which would cut off head and feet. */
    private fun squared(bitmap: Bitmap): Bitmap {
        if (bitmap.width >= bitmap.height) return bitmap
        val square = Bitmap.createBitmap(bitmap.height, bitmap.height, Bitmap.Config.ARGB_8888)
        Canvas(square).drawBitmap(bitmap, (bitmap.height - bitmap.width) / 2f, 0f, null)
        return square
    }

    /** Named in code, so that the release build keeps them. */
    private fun drawableOf(state: CharacterState): Int =
        when (state) {
            CharacterState.NOTHING_DONE -> R.drawable.crew_nothing_done
            CharacterState.STARTED -> R.drawable.crew_started
            CharacterState.OVER_HALFWAY -> R.drawable.crew_over_halfway
            CharacterState.NEARLY_THERE -> R.drawable.crew_nearly_there
            CharacterState.ALL_DONE -> R.drawable.crew_all_done
            CharacterState.GIVEN_UP -> R.drawable.crew_given_up
        }

    /** By type only: a message could name the owner's file. */
    private fun log(error: Throwable) {
        Log.w(TAG, "picture not used: ${error.javaClass.simpleName}")
    }

    companion object {
        fun of(context: Context): NoticePictures {
            val app = context.applicationContext
            return NoticePictures(app, NativeStore(NativeDb.of(app)))
        }
    }
}
