package app.simrelay

import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.telephony.SmsManager
import android.telephony.SmsMessage
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

object SmsSender {
    const val SENT = "app.simrelay.SENT"
    const val DELIVERED = "app.simrelay.DELIVERED"

    private class Progress(parts: Int) {
        var toSend = parts
        var toDeliver = parts
        val finished = CountDownLatch(1)
    }

    private val inProgress = ConcurrentHashMap<String, Progress>()

    /** Hands the message to Android and waits until the network has taken every part of it, or refused one. */
    fun send(context: Context, message: Message) {
        val sms = if (Build.VERSION.SDK_INT >= 31) {
            context.getSystemService(SmsManager::class.java)
        } else {
            @Suppress("DEPRECATION") SmsManager.getDefault()
        }
        val parts = sms.divideMessage(message.text)
        val progress = Progress(parts.size)
        inProgress[message.id] = progress
        try {
            sms.sendMultipartTextMessage(
                message.to, null, parts,
                ArrayList(parts.indices.map { resultIntent(context, SENT, message.id, it, parts.size) }),
                ArrayList(parts.indices.map { resultIntent(context, DELIVERED, message.id, it, parts.size) }),
            )
        } catch (error: RuntimeException) {
            inProgress.remove(message.id)
            finish(context, message.id, "failed", "Android refused to send this: ${error.message}")
            return
        }
        progress.finished.await(1, TimeUnit.MINUTES)
    }

    fun onPartSent(context: Context, id: String, parts: Int, error: String?) {
        val progress = inProgress.getOrPut(id) { Progress(parts) }
        if (progress.finished.count == 0L) return
        progress.toSend -= 1
        when {
            error != null -> finish(context, id, "failed", error)
            progress.toSend == 0 -> finish(context, id, "sent", null)
            else -> return
        }
        progress.finished.countDown()
    }

    fun onPartDelivered(context: Context, id: String, parts: Int, status: Int) {
        val progress = inProgress.getOrPut(id) { Progress(parts) }
        when {
            status >= PERMANENT_FAILURE -> {
                finish(context, id, "failed", context.getString(R.string.error_undelivered))
                inProgress.remove(id)
            }
            status == 0 -> {
                progress.toDeliver -= 1
                if (progress.toDeliver == 0) {
                    finish(context, id, "delivered", null)
                    inProgress.remove(id)
                }
            }
        }
    }

    private fun finish(context: Context, id: String, status: String, error: String?) {
        Prefs(context).addReport(Report(id, status, error))
        RelayService.sendReportsSoon()
    }

    private fun resultIntent(context: Context, action: String, id: String, part: Int, parts: Int): PendingIntent {
        val intent = Intent(context, SmsResultReceiver::class.java)
            .setAction(action)
            .setData(Uri.parse("simrelay:$id/$part"))
            .putExtra("id", id)
            .putExtra("parts", parts)
        // Android adds the delivery details to the intent, so it has to stay mutable. It only reaches this app.
        val mutable = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_ONE_SHOT or mutable)
    }

    /** In a delivery report, 0 means delivered, 32 to 63 still trying, and 64 upwards given up. */
    private const val PERMANENT_FAILURE = 64
}

class SmsResultReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getStringExtra("id") ?: return
        val parts = intent.getIntExtra("parts", 1)
        when (intent.action) {
            SmsSender.SENT -> SmsSender.onPartSent(context, id, parts, reason(context, resultCode))
            SmsSender.DELIVERED -> {
                val pdu = intent.getByteArrayExtra("pdu") ?: return
                val status = SmsMessage.createFromPdu(pdu, intent.getStringExtra("format"))?.status ?: return
                SmsSender.onPartDelivered(context, id, parts, status)
            }
        }
    }

    private fun reason(context: Context, code: Int): String? = when (code) {
        Activity.RESULT_OK -> null
        SmsManager.RESULT_ERROR_RADIO_OFF -> context.getString(R.string.error_radio_off)
        SmsManager.RESULT_ERROR_NO_SERVICE -> context.getString(R.string.error_no_service)
        SmsManager.RESULT_ERROR_LIMIT_EXCEEDED -> context.getString(R.string.error_android_limit)
        SmsManager.RESULT_ERROR_SHORT_CODE_NOT_ALLOWED,
        SmsManager.RESULT_ERROR_SHORT_CODE_NEVER_ALLOWED -> context.getString(R.string.error_short_code)
        SmsManager.RESULT_NO_DEFAULT_SMS_APP -> context.getString(R.string.error_no_default_sim)
        else -> context.getString(R.string.error_rejected, code.toString())
    }
}
