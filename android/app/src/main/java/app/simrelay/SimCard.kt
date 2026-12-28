package app.simrelay

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.LinearGradient
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.os.SystemClock
import android.view.View

/**
 * A piece of sky with the cut corner of a SIM, as on the dashboard. Two banks of cloud drift past. The sky is blue,
 * and turns grey when messages cannot go out. The corner is on the right, or on the left in languages written from
 * the right.
 */
class SimCard(context: Context) : Drawable() {
    private val density = context.resources.displayMetrics.density
    private val sky = Paint(Paint.ANTI_ALIAS_FLAG)
    private val near = CloudBank(clouds(context), width = 1600f, bottom = -88f, speed = 5.3f, start = 0f)
    private val far = CloudBank(faded(near.picture), width = 832f, bottom = 44f, speed = 3.2f, start = 288f)
        .apply { paint.alpha = 178 }
    private val path = Path()
    private val nextFrame = Runnable { invalidateSelf() }

    /** Whether the clouds move. They only do while the screen is open. */
    var drifting = false
        set(value) {
            field = value && ValueAnimator.areAnimatorsEnabled()
            invalidateSelf()
        }

    /** From 0, grey, to 1, blue. */
    var light = 1f
        set(value) {
            field = value
            val brightness = 0.86f + 0.14f * value
            val colors = ColorMatrix().apply { setSaturation(0.18f + 0.82f * value) }
            colors.postConcat(ColorMatrix().apply { setScale(brightness, brightness, brightness, 1f) })
            val filter = if (value == 1f) null else ColorMatrixColorFilter(colors)
            for (paint in listOf(sky, near.paint, far.paint)) paint.colorFilter = filter
            invalidateSelf()
        }

    override fun onBoundsChange(bounds: Rect) {
        val height = bounds.height().toFloat()
        path.simShape(bounds.width().toFloat(), height, density)
        sky.shader = LinearGradient(
            0f, 0f, 0f, height,
            intArrayOf(0xFF1561DC.toInt(), 0xFF2F7FEE.toInt(), 0xFF7DBCFB.toInt(), 0xFFC3E3FF.toInt()),
            floatArrayOf(0f, 0.45f, 0.8f, 1f), Shader.TileMode.CLAMP,
        )
    }

    override fun draw(canvas: Canvas) {
        canvas.save()
        canvas.translate(bounds.left.toFloat(), bounds.top.toFloat())
        if (layoutDirection == View.LAYOUT_DIRECTION_RTL) canvas.scale(-1f, 1f, bounds.width() / 2f, 0f)
        val seconds = if (drifting) SystemClock.uptimeMillis() / 1000.0 else 0.0
        canvas.drawPath(path, sky)
        for (bank in listOf(far, near)) {
            bank.moveTo(seconds)
            canvas.drawPath(path, bank.paint)
        }
        canvas.restore()
        // The clouds are slow, so 30 pictures a second look the same as 120 and use less battery.
        if (drifting) scheduleSelf(nextFrame, SystemClock.uptimeMillis() + 33)
    }

    /** One picture of clouds, repeated sideways without a seam. Sizes are in dp, as in style.css. */
    private inner class CloudBank(
        val picture: Bitmap, private val width: Float, private val bottom: Float,
        private val speed: Float, private val start: Float,
    ) {
        private val shader = BitmapShader(picture, Shader.TileMode.REPEAT, Shader.TileMode.CLAMP)
        private val matrix = Matrix()
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).also { it.shader = shader }

        fun moveTo(seconds: Double) {
            val scale = width * density / picture.width
            val left = -((start + seconds * speed) % width) * density
            // On a lower card the clouds sink, so that they stay clear of the words.
            val sink = (320 - bounds.height() / density).coerceAtLeast(0f) * 1.1f
            matrix.setScale(scale, scale)
            matrix.postTranslate(left.toFloat(), bounds.height() - (bottom - sink) * density - picture.height * scale)
            shader.setLocalMatrix(matrix)
        }
    }

    override fun onLayoutDirectionChanged(layoutDirection: Int) = true
    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(filter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.TRANSLUCENT

    private companion object {
        fun clouds(context: Context): Bitmap = BitmapFactory.decodeResource(context.resources, R.drawable.clouds)

        /** The far clouds are smaller, and fade away towards the ground. */
        fun faded(picture: Bitmap): Bitmap {
            val small = Bitmap.createScaledBitmap(picture, picture.width / 2, picture.height / 2, true)
                .copy(Bitmap.Config.ARGB_8888, true)
            val height = small.height.toFloat()
            val fade = Paint().apply {
                shader = LinearGradient(0f, height * 0.45f, 0f, height * 0.92f, -0x1000000, 0, Shader.TileMode.CLAMP)
                xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
            }
            Canvas(small).drawRect(0f, 0f, small.width.toFloat(), height, fade)
            return small
        }
    }
}

/** The outline of the card: a rectangle with round corners, except at the top right, which is cut off like on a SIM. */
fun Path.simShape(width: Float, height: Float, density: Float) {
    val round = 56 * density
    reset()
    moveTo(round / 2, 0f)
    lineTo(width - 64 * density, 0f)
    quadTo(width - 52 * density, 0f, width - 43.5f * density, 8.5f * density)
    lineTo(width - 8.5f * density, 43.5f * density)
    quadTo(width, 52 * density, width, 64 * density)
    arcTo(width - round, height - round, width, height, 0f, 90f, false)
    arcTo(0f, height - round, round, height, 90f, 90f, false)
    arcTo(0f, 0f, round, round, 180f, 90f, false)
    close()
}
