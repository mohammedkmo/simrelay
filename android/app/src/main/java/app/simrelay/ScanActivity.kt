package app.simrelay

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.view.HapticFeedbackConstants
import android.view.View
import android.widget.Button
import android.widget.TextView

/** The sky on the card opens up to the camera. The code it finds goes back to MainActivity, which connects. */
class ScanActivity : Activity() {
    private val card by lazy { SimCard(this) }
    private val frame by lazy { SimWindow(this) }
    private var camera: CodeCamera? = null
    private var asked = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        asked = savedInstanceState?.getBoolean("asked") ?: false
        setContentView(R.layout.scan)
        keepClearOfSystemBars(findViewById(R.id.root))
        findViewById<View>(R.id.sim).background = card
        findViewById<View>(R.id.sim).foreground = frame
        findViewById<Button>(R.id.cancel).setOnClickListener { finish() }
        findViewById<Button>(R.id.allow_camera).apply {
            background = GlassPill.button(context)
            setOnClickListener { allowCamera() }
        }
    }

    override fun onSaveInstanceState(state: Bundle) {
        super.onSaveInstanceState(state)
        state.putBoolean("asked", asked)
    }

    override fun onResume() {
        super.onResume()
        card.drifting = true
        val allowed = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        frame.aiming = allowed
        findViewById<View>(R.id.allow_camera).visibility = if (allowed || !asked) View.GONE else View.VISIBLE
        when {
            allowed -> {
                say(R.string.scan_title, R.string.scan_text)
                camera = CodeCamera(findViewById(R.id.camera), ::onText, ::onFailed).apply { start() }
            }
            asked -> say(R.string.camera_title, R.string.camera_text)
            else -> {
                asked = true
                requestPermissions(arrayOf(Manifest.permission.CAMERA), 1)
            }
        }
    }

    override fun onPause() {
        camera?.stop()
        card.drifting = false
        super.onPause()
    }

    private fun onText(text: String) {
        val link = PairLink.parse(text) ?: return say(R.string.scan_title, R.string.scan_other)
        camera?.stop()
        findViewById<View>(R.id.sim).performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
        setResult(RESULT_OK, Intent().putExtra("address", link.address).putExtra("code", link.code))
        finish()
    }

    private fun onFailed() {
        frame.aiming = false
        findViewById<View>(R.id.camera).alpha = 0f
        say(R.string.camera_failed_title, R.string.camera_failed_text)
    }

    /** After a second no, Android stops asking, and only the app's settings can allow it. */
    private fun allowCamera() {
        if (shouldShowRequestPermissionRationale(Manifest.permission.CAMERA)) {
            requestPermissions(arrayOf(Manifest.permission.CAMERA), 1)
        } else {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        }
    }

    private fun say(title: Int, text: Int) {
        findViewById<TextView>(R.id.title).setText(title)
        findViewById<TextView>(R.id.note).setText(text)
    }
}
