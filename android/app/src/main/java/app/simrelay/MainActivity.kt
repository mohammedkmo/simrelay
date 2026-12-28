package app.simrelay

import android.Manifest
import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityOptions
import android.app.AlertDialog
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.telephony.SubscriptionManager
import android.telephony.TelephonyManager
import android.view.View
import android.view.inputmethod.InputMethodManager
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import java.io.IOException
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private val prefs by lazy { Prefs(this) }
    private val card by lazy { SimCard(this) }
    private val hasCamera by lazy { packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) }
    private var askedForSms = false
    private var typing = false
    private var connecting = false
    private var fromLink = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.main)
        keepClearOfSystemBars(findViewById(R.id.root))
        findViewById<View>(R.id.sim).background = card
        for (id in listOf(R.id.connect, R.id.allow_sms, R.id.open_keep, R.id.allow_background)) {
            findViewById<View>(id).background = GlassPill.button(this)
        }
        findViewById<Button>(R.id.connect).setOnClickListener { if (typing) connectTyped() else scan() }
        findViewById<Button>(R.id.other_way).setOnClickListener {
            showError(null)
            typing = !typing
            render()
        }
        findViewById<Button>(R.id.allow_sms).setOnClickListener { allowSms() }
        findViewById<Button>(R.id.open_keep).setOnClickListener { openKeepSetting() }
        findViewById<Button>(R.id.allow_background).setOnClickListener { allowBackground() }
        findViewById<Button>(R.id.disconnect).setOnClickListener { confirmDisconnect() }
        typing = savedInstanceState?.getBoolean("typing") ?: !hasCamera
        fromLink = savedInstanceState?.getBoolean("from_link") ?: false
        if (savedInstanceState == null) fillFromLink(intent)
    }

    override fun onSaveInstanceState(state: Bundle) {
        super.onSaveInstanceState(state)
        state.putBoolean("typing", typing)
        state.putBoolean("from_link", fromLink)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        fillFromLink(intent)
    }

    override fun onResume() {
        super.onResume()
        RelayService.onStatus = ::render
        card.drifting = true
        if (prefs.isPaired) RelayService.start(this)
        render()
    }

    override fun onPause() {
        RelayService.onStatus = null
        card.drifting = false
        super.onPause()
    }

    /** A link only fills in the form. Any website could open one, so the person is asked about the server too. */
    private fun fillFromLink(intent: Intent) {
        val link = intent.data?.takeIf { it.scheme == "simrelay" && it.host == "pair" } ?: return
        intent.data = null
        if (prefs.isPaired) {
            AlertDialog.Builder(this)
                .setTitle(R.string.already_title)
                .setMessage(getString(R.string.already_text, host()))
                .setPositiveButton(android.R.string.ok, null)
                .show()
            return
        }
        findViewById<EditText>(R.id.server).setText(link.getQueryParameter("server"))
        findViewById<EditText>(R.id.code).setText(link.getQueryParameter("code"))
        showError(null)
        typing = true
        fromLink = true
        render()
    }

    /** The scanner has the same card in the same place, so fading makes the sky open up to the camera. */
    private fun scan() {
        val fade = ActivityOptions.makeCustomAnimation(this, android.R.anim.fade_in, android.R.anim.fade_out)
        startActivityForResult(Intent(this, ScanActivity::class.java), SCAN, fade.toBundle())
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != SCAN || resultCode != RESULT_OK || data == null) return
        val address = data.getStringExtra("address").orEmpty()
        val code = data.getStringExtra("code").orEmpty()
        // Anyone can print a code. One for a server on the person's own network is safe to follow at once.
        if (address.startsWith("http://")) connect(address, code) else confirmServer(address) { connect(address, code) }
    }

    private fun connectTyped() {
        val address = findViewById<EditText>(R.id.server)
        getSystemService(InputMethodManager::class.java).hideSoftInputFromWindow(address.windowToken, 0)
        val server = address.text.toString()
        val code = findViewById<EditText>(R.id.code).text.toString()
        if (fromLink) confirmServer(server) { connect(server, code) } else connect(server, code)
    }

    /** Whoever runs the server decides what this phone sends, so it is named before the phone obeys it. */
    private fun confirmServer(address: String, onYes: () -> Unit) {
        val server = ServerAddress.parse(address) ?: return showError(getString(R.string.error_address))
        AlertDialog.Builder(this)
            .setTitle(getString(R.string.trust_title, server.substringAfter("://")))
            .setMessage(R.string.trust_text)
            .setPositiveButton(R.string.connect) { _, _ -> onYes() }
            .setNegativeButton(android.R.string.cancel, null)
            .show()
    }

    private fun connect(address: String, code: String) {
        val server = ServerAddress.parse(address) ?: return showError(getString(R.string.error_address))
        if (code.count(Char::isLetterOrDigit) != 8) return showError(getString(R.string.error_code))
        showError(null)
        connecting = true
        render()
        thread {
            val error = try {
                prefs.pair(server, Api(server, null).pair(code, phoneName()))
                null
            } catch (error: ApiException) {
                when (error.code) {
                    401 -> getString(R.string.error_wrong_code)
                    429 -> getString(R.string.error_too_many)
                    else -> error.message
                }
            } catch (_: IOException) {
                getString(R.string.error_unreachable, server)
            }
            runOnUiThread {
                connecting = false
                if (error == null) {
                    typing = !hasCamera
                    fromLink = false
                }
                render()
                if (error != null) return@runOnUiThread showError(error)
                findViewById<EditText>(R.id.code).text = null
                RelayService.start(this)
                allowSms()
            }
        }
    }

    private fun confirmDisconnect() {
        AlertDialog.Builder(this)
            .setTitle(R.string.disconnect_title)
            .setMessage(R.string.disconnect_text)
            .setPositiveButton(R.string.disconnect) { _, _ -> disconnect() }
            .setNegativeButton(R.string.keep, null)
            .show()
    }

    private fun disconnect() {
        val api = Api(prefs.server ?: return, prefs.token)
        prefs.forget()
        RelayService.stop(this)
        render()
        thread {
            try {
                api.leave()
            } catch (_: IOException) {
                // The phone has forgotten the server either way. The dashboard will show it as offline.
            }
        }
    }

    private fun allowSms() {
        if (RelayService.canSendSms(this) || (askedForSms && !shouldShowRequestPermissionRationale(Manifest.permission.SEND_SMS))) {
            if (!RelayService.canSendSms(this)) {
                startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
            }
            return
        }
        val wanted = mutableListOf(Manifest.permission.SEND_SMS)
        if (Build.VERSION.SDK_INT >= 33) wanted += Manifest.permission.POST_NOTIFICATIONS
        requestPermissions(wanted.toTypedArray(), 1)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<String>, results: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, results)
        val sms = permissions.indexOf(Manifest.permission.SEND_SMS)
        if (sms >= 0 && results.getOrNull(sms) != PackageManager.PERMISSION_GRANTED) askedForSms = true
        if (prefs.isPaired) RelayService.start(this)
        render()
    }

    private fun openKeepSetting() {
        prefs.openedKeepSetting = true
        val app = Uri.parse("package:$packageName")
        val details = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app)
        if (Build.VERSION.SDK_INT >= 31) return startActivity(details)
        try {
            // On Android 10 and older, Google Play has this screen under the same name.
            startActivity(Intent("android.intent.action.AUTO_REVOKE_PERMISSIONS", app))
        } catch (_: ActivityNotFoundException) {
            startActivity(details)
        }
    }

    /** Android 11 and newer say whether the permission is safe. Before that, opening the screen has to do. */
    private fun permissionIsKept() =
        if (Build.VERSION.SDK_INT >= 30) packageManager.isAutoRevokeWhitelisted else prefs.openedKeepSetting

    @SuppressLint("BatteryLife") // Sending while the screen is off is the whole purpose of this app.
    private fun allowBackground() {
        startActivity(
            Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:$packageName")),
        )
    }

    private fun render() {
        val paired = prefs.isPaired
        val canSend = RelayService.canSendSms(this)
        val canStay = getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)
        if (paired && !canSend) prefs.openedKeepSetting = false
        val isKept = permissionIsKept()
        val status = if (paired && !canSend) Status.NEEDS_SMS else RelayService.status

        show(R.id.form, !paired)
        show(R.id.fields, typing)
        show(R.id.other_way, hasCamera)
        findViewById<Button>(R.id.other_way).apply {
            isEnabled = !connecting
            setText(if (typing) R.string.scan_instead else R.string.type_instead)
        }
        findViewById<Button>(R.id.connect).apply {
            isEnabled = !connecting
            alpha = if (connecting) 0.55f else 1f
            setText(if (connecting) R.string.connecting else if (typing) R.string.connect else R.string.scan)
        }
        show(R.id.sms_row, paired && !canSend)
        show(R.id.sms_blocked, askedForSms && Build.VERSION.SDK_INT >= 33)
        show(R.id.keep_row, paired && canSend && !isKept)
        show(R.id.background_row, paired && canSend && !canStay && (isKept || prefs.openedKeepSetting))
        show(R.id.disconnect, paired)
        show(R.id.server_pill, paired)
        findViewById<TextView>(R.id.host).text = host()
        findViewById<TextView>(R.id.carrier).text = carrierName().ifEmpty { getString(R.string.no_sim) }

        when {
            !paired && status == Status.REMOVED -> say(R.color.warn_dot, R.string.label_none, R.string.status_removed, R.string.detail_removed)
            !paired -> say(R.color.card, R.string.label_none, R.string.status_new, R.string.detail_new)
            status == Status.CONNECTED -> say(R.color.good_dot, R.string.label_online, R.string.status_connected, R.string.detail_connected)
            status == Status.NEEDS_SMS -> say(R.color.warn_dot, R.string.label_waiting, R.string.status_needs_sms, R.string.detail_needs_sms)
            status == Status.OFFLINE -> say(R.color.warn_dot, R.string.label_offline, R.string.status_offline, R.string.detail_offline)
            else -> say(R.color.card, R.string.label_offline, R.string.status_connecting, R.string.detail_connected)
        }
        light(status != Status.OFFLINE && status != Status.REMOVED)
        // Lower while someone types, which leaves room for the fields.
        val height = if (!paired && typing) 216 else 320
        findViewById<View>(R.id.sim).minimumHeight = (height * resources.displayMetrics.density).toInt()
    }

    /** The large sentence that says how things are, with a dot: green is good, yellow needs attention. */
    private fun say(dot: Int, label: Int, title: Int, detail: Int) {
        findViewById<View>(R.id.dot).backgroundTintList = getColorStateList(dot)
        findViewById<TextView>(R.id.online).setText(label)
        findViewById<TextView>(R.id.status).setText(title)
        findViewById<TextView>(R.id.detail).setText(detail)
    }

    /** The sky is blue, and turns grey when messages cannot go out. The dashboard shows the same. */
    private fun light(on: Boolean) {
        val target = if (on) 1f else 0f
        if (card.light == target) return
        ValueAnimator.ofFloat(card.light, target).apply {
            duration = 1200
            addUpdateListener { card.light = it.animatedValue as Float }
            start()
        }
    }

    /** The mobile operator of the SIM that sends, such as Zain or Asiacell. */
    private fun carrierName(): String {
        val phone = getSystemService(TelephonyManager::class.java)
        val sim = SubscriptionManager.getDefaultSmsSubscriptionId()
        val sender = if (sim == SubscriptionManager.INVALID_SUBSCRIPTION_ID) phone else phone.createForSubscriptionId(sim)
        return sender.simOperatorName.orEmpty()
    }

    private fun showError(text: String?) {
        findViewById<TextView>(R.id.error).text = text
        show(R.id.error, text != null)
    }

    private fun show(id: Int, visible: Boolean) {
        findViewById<View>(id).visibility = if (visible) View.VISIBLE else View.GONE
    }

    private fun host() = prefs.server.orEmpty().substringAfter("://")

    private fun phoneName(): String {
        val chosen = Settings.Global.getString(contentResolver, Settings.Global.DEVICE_NAME)
        return chosen?.takeIf { it.isNotBlank() } ?: "${Build.MANUFACTURER.replaceFirstChar(Char::uppercase)} ${Build.MODEL}"
    }

    private companion object {
        const val SCAN = 2
    }
}
