package app.simrelay

import android.content.Context
import android.graphics.Canvas
import android.graphics.ColorFilter
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PixelFormat
import android.graphics.Rect
import android.graphics.drawable.Drawable
import android.view.View
import kotlin.math.min

/**
 * Lies over the camera and leaves it visible in the shape of the SIM card, with four corners that show where to hold
 * the code. A camera view cannot be cut to that shape itself, so this covers the rest with what is behind the card.
 */
class SimWindow(context: Context) : Drawable() {
    private val density = context.resources.displayMetrics.density
    private val page = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = context.getColor(R.color.page) }
    private val slip = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = context.getColor(R.color.card) }
    private val mark = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = context.getColor(R.color.card)
        style = Paint.Style.STROKE
        strokeWidth = 4 * density
        strokeCap = Paint.Cap.ROUND
        setShadowLayer(6 * density, 0f, 0f, 0x40000000)
    }
    private val outside = Path()
    private val corner = Path()

    /** Whether the four corners are shown. */
    var aiming = false
        set(value) {
            field = value
            invalidateSelf()
        }

    override fun onBoundsChange(bounds: Rect) {
        outside.simShape(bounds.width().toFloat(), bounds.height().toFloat(), density)
        outside.fillType = Path.FillType.INVERSE_WINDING
        val half = min(bounds.width(), bounds.height()) * 0.31f
        val round = min(22 * density, half * 0.3f)
        corner.reset()
        corner.moveTo(-half, -half + 2 * round)
        corner.lineTo(-half, -half + round)
        corner.quadTo(-half, -half, -half + round, -half)
        corner.lineTo(-half + 2 * round, -half)
    }

    override fun draw(canvas: Canvas) {
        val width = bounds.width().toFloat()
        val height = bounds.height().toFloat()
        canvas.save()
        canvas.clipRect(0f, 0f, width, height)
        if (layoutDirection == View.LAYOUT_DIRECTION_RTL) canvas.scale(-1f, 1f, width / 2, 0f)
        canvas.drawPath(outside, page)
        // The white slip starts underneath the lower corners of the card.
        canvas.clipRect(12 * density, height - 28 * density, width - 12 * density, height)
        canvas.drawPath(outside, slip)
        canvas.restore()
        if (!aiming) return
        canvas.save()
        canvas.translate(width / 2, height / 2)
        repeat(4) {
            canvas.drawPath(corner, mark)
            canvas.rotate(90f)
        }
        canvas.restore()
    }

    override fun onLayoutDirectionChanged(layoutDirection: Int) = true
    override fun setAlpha(alpha: Int) = Unit
    override fun setColorFilter(filter: ColorFilter?) = Unit

    @Deprecated("Deprecated in Java")
    override fun getOpacity() = PixelFormat.TRANSLUCENT
}
