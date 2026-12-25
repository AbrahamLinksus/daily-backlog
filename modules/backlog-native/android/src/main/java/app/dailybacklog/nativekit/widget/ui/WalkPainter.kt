package app.dailybacklog.nativekit.widget.ui

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.Log
import app.dailybacklog.nativekit.R
import app.dailybacklog.nativekit.logic.NoticePicture

private const val TAG = "BacklogNative"

/** Sharp enough, and well under Android's limit for the pictures of a widget. */
private const val MAX_DENSITY = 3f

private const val PATH_DP = 6f
private const val CHARACTER_WIDTH_DP = 96f
private const val CHARACTER_HEIGHT_DP = 88f
private const val FACE_WIDTH_DP = 96

private const val POLE_INSET_DP = 4f
private const val POLE_WIDTH_DP = 4f
private const val POLE_HEIGHT_DP = 52f
private const val FLAG_WIDTH_DP = 30f
private const val FLAG_HEIGHT_DP = 20f

/** Makes the widget's two pictures. Null when one cannot be made; nothing is thrown. */
internal class WalkPainter(
    private val context: Context,
) {
    private val pictures = CharacterPictures(context)

    fun walk(
        picture: NoticePicture,
        scene: WalkScene,
    ): Bitmap? =
        paint(scene.widthDp, scene.heightDp) { canvas ->
            drawPath(canvas, scene)
            val scale = scene.scale
            val bottom = scene.heightDp - PATH_DP
            val left = scene.characterLeft
            val box =
                RectF(
                    left,
                    bottom - CHARACTER_HEIGHT_DP * scale,
                    left + CHARACTER_WIDTH_DP * scale,
                    bottom,
                )
            pictures.load(picture)?.let { draw(canvas, it, box) }
        }

    /** The character beside the full list's line. Loaded in [paint], so no failure escapes. */
    fun face(
        picture: NoticePicture,
        heightDp: Int,
    ): Bitmap? {
        return paint(FACE_WIDTH_DP, heightDp) {
            val character = pictures.load(picture) ?: return null
            draw(it, character, RectF(0f, 0f, FACE_WIDTH_DP.toFloat(), heightDp.toFloat()))
        }
    }

    private inline fun paint(
        widthDp: Int,
        heightDp: Int,
        drawing: (Canvas) -> Unit,
    ): Bitmap? =
        try {
            val density = minOf(context.resources.displayMetrics.density, MAX_DENSITY)
            val width = (widthDp * density).toInt()
            val height = (heightDp * density).toInt()
            val bitmap = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            canvas.scale(density, density)
            drawing(canvas)
            bitmap
        } catch (error: RuntimeException) {
            failed(error)
        } catch (error: OutOfMemoryError) {
            failed(error)
        }

    private fun failed(error: Throwable): Bitmap? {
        Log.w(TAG, "widget picture not drawn: ${error.javaClass.simpleName}")
        return null
    }

    /** The path, its finished part and the flag at its end. */
    private fun drawPath(
        canvas: Canvas,
        scene: WalkScene,
    ) {
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val width = scene.widthDp.toFloat()
        val height = scene.heightDp.toFloat()
        val top = height - PATH_DP
        val radius = PATH_DP / 2

        fun bar(
            color: Int,
            right: Float,
        ) {
            paint.color = context.getColor(color)
            canvas.drawRoundRect(0f, top, right, height, radius, radius, paint)
        }
        bar(R.color.widget_line, width)
        bar(R.color.widget_accent, scene.doneWidth)

        val poleLeft = width - POLE_INSET_DP - POLE_WIDTH_DP
        val poleTop = top - POLE_HEIGHT_DP * scene.scale
        paint.color = context.getColor(R.color.widget_text_dim)
        canvas.drawRect(poleLeft, poleTop, poleLeft + POLE_WIDTH_DP, top, paint)
        paint.color = context.getColor(R.color.widget_accent)
        val flagLeft = poleLeft - FLAG_WIDTH_DP * scene.scale
        val flagBottom = poleTop + FLAG_HEIGHT_DP * scene.scale
        canvas.drawRect(flagLeft, poleTop, poleLeft, flagBottom, paint)
    }

    /** As large as [box] allows, centred and standing on its bottom edge. */
    private fun draw(
        canvas: Canvas,
        character: Character,
        box: RectF,
    ) {
        val drawable = character.drawable
        val width = drawable.intrinsicWidth
        val height = drawable.intrinsicHeight
        if (width <= 0 || height <= 0) return
        val scale = minOf(box.width() / width, box.height() / height)
        canvas.save()
        canvas.translate(box.centerX() - width * scale / 2, box.bottom - height * scale)
        canvas.scale(scale, scale)
        if (character.mirror) canvas.scale(-1f, 1f, width / 2f, 0f)
        drawable.setBounds(0, 0, width, height)
        drawable.draw(canvas)
        canvas.restore()
    }
}
