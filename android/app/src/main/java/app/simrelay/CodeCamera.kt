package app.simrelay

import android.annotation.SuppressLint
import android.graphics.ImageFormat
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.hardware.camera2.CameraAccessException
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraDevice
import android.hardware.camera2.CameraManager
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.media.Image
import android.media.ImageReader
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.util.Size
import android.view.Surface
import android.view.TextureView
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.PlanarYUVLuminanceSource
import com.google.zxing.ReaderException
import com.google.zxing.common.HybridBinarizer
import com.google.zxing.qrcode.QRCodeReader
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Shows the camera in a view and reads any QR code it sees. Pictures are looked at and thrown away. Use one object for
 * each time the screen opens: after stop() it stays stopped.
 */
class CodeCamera(
    private val view: TextureView,
    private val onText: (String) -> Unit,
    private val onFailed: () -> Unit,
) : TextureView.SurfaceTextureListener {
    private val manager = view.context.getSystemService(CameraManager::class.java)
    private val main = Handler(Looper.getMainLooper())
    private val thread = HandlerThread("codes").apply { start() }
    private val background = Handler(thread.looper)
    private val decoder = QRCodeReader()
    private var bytes = ByteArray(0)

    private var stopped = false
    private var device: CameraDevice? = null
    private var pictures: ImageReader? = null
    private var size = Size(1280, 720)
    private var sensorTurn = 90

    fun start() {
        view.surfaceTextureListener = this
        view.surfaceTexture?.let(::open)
    }

    fun stop() {
        if (stopped) return
        stopped = true
        view.surfaceTextureListener = null
        device?.close()
        // Closed on its own thread, which may be reading a picture right now.
        background.post { pictures?.close() }
        thread.quitSafely()
    }

    @SuppressLint("MissingPermission") // ScanActivity has the permission before it starts the camera.
    private fun open(texture: SurfaceTexture) {
        try {
            val all = manager.cameraIdList.associateWith(manager::getCameraCharacteristics)
            val (id, about) = all.entries.firstOrNull {
                it.value[CameraCharacteristics.LENS_FACING] == CameraMetadata.LENS_FACING_BACK
            } ?: all.entries.firstOrNull() ?: return onFailed()
            val sizes = about[CameraCharacteristics.SCALER_STREAM_CONFIGURATION_MAP]
                ?.getOutputSizes(ImageFormat.YUV_420_888) ?: return onFailed()
            // Sharp enough for a code across the desk, and small enough to look at many times a second.
            size = sizes.minBy { abs(it.width * it.height - 1280 * 720) }
            sensorTurn = about[CameraCharacteristics.SENSOR_ORIENTATION] ?: 90
            texture.setDefaultBufferSize(size.width, size.height)
            fit()
            manager.openCamera(id, Opened(Surface(texture), about), main)
        } catch (_: CameraAccessException) {
            onFailed()
        }
    }

    private inner class Opened(
        private val preview: Surface, private val about: CameraCharacteristics,
    ) : CameraDevice.StateCallback() {
        override fun onOpened(camera: CameraDevice) {
            if (stopped) return camera.close()
            device = camera
            val reader = ImageReader.newInstance(size.width, size.height, ImageFormat.YUV_420_888, 2)
            pictures = reader
            reader.setOnImageAvailableListener(::look, background)
            try {
                val request = camera.createCaptureRequest(CameraDevice.TEMPLATE_PREVIEW).apply {
                    addTarget(preview)
                    addTarget(reader.surface)
                    val focus = CameraMetadata.CONTROL_AF_MODE_CONTINUOUS_PICTURE
                    if (about[CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES]?.contains(focus) == true) {
                        set(CaptureRequest.CONTROL_AF_MODE, focus)
                    }
                }.build()
                @Suppress("DEPRECATION") // Its replacement needs Android 9.
                camera.createCaptureSession(listOf(preview, reader.surface), Ready(request), main)
            } catch (_: CameraAccessException) {
                fail()
            }
        }

        override fun onDisconnected(camera: CameraDevice) = fail()
        override fun onError(camera: CameraDevice, error: Int) = fail()
        override fun onClosed(camera: CameraDevice) = preview.release()
    }

    private inner class Ready(private val request: CaptureRequest) : CameraCaptureSession.StateCallback() {
        override fun onConfigured(session: CameraCaptureSession) {
            if (stopped) return
            try {
                session.setRepeatingRequest(request, null, null)
            } catch (_: CameraAccessException) {
                fail()
            }
        }

        override fun onConfigureFailed(session: CameraCaptureSession) = fail()
    }

    private fun fail() {
        if (stopped) return
        stop()
        onFailed()
    }

    private fun look(reader: ImageReader) {
        val text = reader.acquireLatestImage()?.use(::read) ?: return
        main.post { if (!stopped) onText(text) }
    }

    /** The first plane of a camera picture is its brightness, which is all a QR code needs. */
    private fun read(picture: Image): String? {
        val brightness = picture.planes[0]
        val stride = brightness.rowStride
        if (bytes.size != stride * picture.height) bytes = ByteArray(stride * picture.height)
        brightness.buffer.get(bytes, 0, min(bytes.size, brightness.buffer.remaining()))
        val source = PlanarYUVLuminanceSource(bytes, stride, picture.height, 0, 0, picture.width, picture.height, false)
        return try {
            decoder.decode(BinaryBitmap(HybridBinarizer(source)), mapOf(DecodeHintType.TRY_HARDER to true)).text
        } catch (_: ReaderException) {
            null
        }
    }

    /** A TextureView stretches the picture over itself. This gives it its own shape back and lets it fill the view. */
    private fun fit() {
        val degrees = (view.display ?: return).rotation * 90
        val upright = if (sensorTurn % 180 == 0) size else Size(size.height, size.width)
        val shown = if (degrees % 180 == 0) upright else Size(upright.height, upright.width)
        val x = view.width / 2f
        val y = view.height / 2f
        val fill = max(view.width / shown.width.toFloat(), view.height / shown.height.toFloat())
        view.setTransform(Matrix().apply {
            setScale(upright.width / view.width.toFloat(), upright.height / view.height.toFloat(), x, y)
            postRotate(-degrees.toFloat(), x, y)
            postScale(fill, fill, x, y)
        })
    }

    override fun onSurfaceTextureAvailable(texture: SurfaceTexture, width: Int, height: Int) = open(texture)
    override fun onSurfaceTextureSizeChanged(texture: SurfaceTexture, width: Int, height: Int) = fit()
    override fun onSurfaceTextureDestroyed(texture: SurfaceTexture) = true

    override fun onSurfaceTextureUpdated(texture: SurfaceTexture) {
        if (view.alpha == 0f) view.animate().alpha(1f).setDuration(250)
    }
}
