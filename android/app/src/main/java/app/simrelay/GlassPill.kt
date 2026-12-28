package app.simrelay

import android.content.Context
import android.content.res.ColorStateList
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.Shader
import android.graphics.drawable.Drawable
import android.graphics.drawable.RippleDrawable

/**
 * The blue glass of the dashboard's buttons: one bright blue, a fine outline, and light along the inside of the top
 * and bottom edges, which fades out where the pill turns.
 */
class GlassPill(context: Context) : Drawable() {
    private val density = context.resources.displayMetrics.density
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFF009AFB.toInt() }
    private val outline = line(0.75f).apply { color = 0xFF0084D8.toInt() }
    private val glow = line(2.5f)
    private val edge = line(1f)

    private fun line(width: Float) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = width * density
    }

    override fun onBoundsChange(bounds: Rect) {
        fun light(color: Int) = LinearGradient(
            0f, bounds.top.toFloat(), 0f, bounds.bottom.toFloat(),
            intArrayOf(color, color and 0xFFFFFF, color and 0xFFFFFF, color),
            floatArrayOf(0f, 0.3f, 0.7f, 1f), Shader.TileMode.CLAMP,
        )
        glow.shader = light(0x5978D6FF)
        edge.shader = light(0xF26EECFF.toInt())
    }

    override fun draw(canvas: Canvas) {
        pill(canvas, 0f, fill)
        pill(canvas, 2f, glow)
        pill(canvas, 1.25f, edge)
        pill(canvas, 0.375f, outline)
    }

    private fun pill(canvas: Canvas, inset: Float, paint: Paint) {
        val by = inset * density
        val round = bounds.height() / 2f - by
        canvas.drawRoundRect(
            bounds.left + by, bounds.top + by, bounds.right - by, bounds.bottom - by, round, round, paint,
        )
    }

    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(filter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.TRANSLUCENT

    companion object {
        /** The glass, with a flash of light where it is touched. */
        fun button(context: Context) = RippleDrawable(ColorStateList.valueOf(0x40FFFFFF), GlassPill(context), null)
    }
}
