package app.simrelay

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.Network
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import java.io.IOException
import java.util.concurrent.Executors
import java.util.concurrent.RejectedExecutionException

enum class Status { CONNECTING, CONNECTED, OFFLINE, NEEDS_SMS, REMOVED }

/** Stays connected to the server, asks it for the next message, and sends that message. */
class RelayService : Service() {
    private val prefs by lazy { Prefs(this) }
    private val reporter = Executors.newSingleThreadExecutor()
    private val wake = Object()
    @Volatile private var stopped = false
    private var worker: Thread? = null
    private lateinit var wakeLock: PowerManager.WakeLock

    private val network = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) = wakeUp()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    @SuppressLint("WakelockTimeout") // Held for as long as the service runs, and released in onDestroy.
    override fun onCreate() {
        instance = this
        val channel = NotificationChannel(CHANNEL, getString(R.string.channel), NotificationManager.IMPORTANCE_LOW)
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        startForeground(NOTIFICATION, notification(Status.CONNECTING))
        wakeLock = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "simrelay:connection")
            .apply { acquire() }
        getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(network)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (worker == null) worker = Thread(::work, "relay").apply { start() } else wakeUp()
        return START_STICKY
    }

    override fun onDestroy() {
        stopped = true
        instance = null
        wakeUp()
        reporter.shutdown()
        getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(network)
        wakeLock.release()
    }

    private fun work() {
        show(Status.CONNECTING)
        var pause = MIN_PAUSE
        while (!stopped) {
            val api = api() ?: break
            if (!canSendSms(this)) {
                show(Status.NEEDS_SMS)
                pause(MAX_PAUSE)
                continue
            }
            try {
                sendReports(api)
                // The first request returns at once, so a good connection shows without delay.
                val message = api.next(if (status == Status.CONNECTED) WAIT_SECONDS else 0)
                if (stopped) break
                show(Status.CONNECTED)
                pause = MIN_PAUSE
                if (message != null && claim(api, message)) SmsSender.send(this, message)
            } catch (error: IOException) {
                if (stopped) break
                // On a home network this answer comes from the owner's server too: Api checks that first.
                if (error is ApiException && error.code == 401) {
                    // Refused because the owner has just disconnected here, or connected again.
                    if (prefs.token != api.token) continue
                    prefs.forget()
                    show(Status.REMOVED)
                    break
                }
                show(Status.OFFLINE)
                pause(pause)
                pause = (pause * 2).coerceAtMost(MAX_PAUSE)
            }
        }
        stopSelf()
    }

    /** Nothing is sent until the server confirms the claim, so a lost answer can never cause a second SMS. */
    private fun claim(api: Api, message: Message): Boolean {
        repeat(CLAIM_TRIES - 1) {
            try {
                return api.claim(message.id)
            } catch (error: ApiException) {
                throw error
            } catch (_: IOException) {
                pause(MIN_PAUSE)
            }
        }
        return api.claim(message.id)
    }

    private fun sendReports(api: Api) = synchronized(reporter) {
        while (true) {
            api.report(prefs.reports().firstOrNull() ?: return)
            prefs.removeFirstReport()
        }
    }

    private fun api(): Api? = prefs.server?.let { server -> prefs.token?.let { Api(server, it) } }

    private fun pause(millis: Long) = synchronized(wake) { if (!stopped) wake.wait(millis) }
    private fun wakeUp() = synchronized(wake) { wake.notifyAll() }

    private fun show(next: Status) {
        if (status == next) return
        status = next
        MAIN.post { onStatus?.invoke() }
        if (!stopped) getSystemService(NotificationManager::class.java).notify(NOTIFICATION, notification(next))
    }

    private fun notification(status: Status): Notification {
        val open = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
        )
        val title = when (status) {
            Status.CONNECTED -> R.string.status_connected
            Status.CONNECTING -> R.string.status_connecting
            Status.OFFLINE -> R.string.status_offline
            Status.NEEDS_SMS -> R.string.status_needs_sms
            Status.REMOVED -> R.string.status_removed
        }
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(getString(title))
            .setContentIntent(open)
            .setOngoing(true)
            .build()
    }

    companion object {
        private const val CHANNEL = "connection"
        private const val NOTIFICATION = 1
        private const val WAIT_SECONDS = 25
        private const val MIN_PAUSE = 1_000L
        private const val MAX_PAUSE = 60_000L
        private const val CLAIM_TRIES = 5
        private val MAIN = Handler(Looper.getMainLooper())
        @Volatile private var instance: RelayService? = null

        @Volatile var status = Status.CONNECTING
            private set

        /** Called on the main thread when the status changes. */
        var onStatus: (() -> Unit)? = null

        fun start(context: Context) {
            context.startForegroundService(Intent(context, RelayService::class.java))
        }

        fun stop(context: Context) {
            context.stopService(Intent(context, RelayService::class.java))
            status = Status.CONNECTING
        }

        fun canSendSms(context: Context) =
            context.checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED

        /** Without this, a report would wait until the current request for the next message ends. */
        fun sendReportsSoon() {
            val service = instance ?: return
            try {
                service.reporter.execute {
                    val api = service.api() ?: return@execute
                    try {
                        service.sendReports(api)
                    } catch (_: IOException) {
                        // Kept, and sent again before the next message.
                    }
                }
            } catch (_: RejectedExecutionException) {
                // The service is stopping. The report is kept for the next start.
            }
        }
    }
}

class StartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val started = intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (started && Prefs(context).isPaired) RelayService.start(context)
    }
}
