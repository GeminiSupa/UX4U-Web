package site.ux4u.relay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat

/**
 * Foreground service. While running, it polls the dashboard every few seconds, sends each queued
 * message (SMS through the SIM, WhatsApp through the accessibility service), and reports the result.
 */
class RelayService : Service() {

    @Volatile private var running = false
    private var worker: Thread? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (running) return START_STICKY
        startForeground(NOTIF_ID, notification("Waiting for messages…"))
        running = true
        Store.setEnabled(this, true)
        worker = Thread { loop() }.also { it.start() }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        worker?.interrupt()
        super.onDestroy()
    }

    private fun loop() {
        while (running) {
            try {
                if (Store.paired(this)) poll()
            } catch (e: RelayApi.ApiException) {
                if (e.message == "unauthorized") {
                    // The dashboard unlinked this phone. Stop and let the user pair again.
                    Store.clear(this)
                    stopSelf()
                    return
                }
            } catch (_: Exception) {
                // Network hiccup — keep looping.
            }
            try {
                Thread.sleep(POLL_MS)
            } catch (_: InterruptedException) {
                return
            }
        }
    }

    private fun poll() {
        val api = RelayApi(Store.base(this), Store.token(this))
        val jobs = api.pull()
        for (job in jobs) {
            if (!running) return
            val error = try {
                when (job.channel) {
                    "whatsapp" -> sendWhatsApp(job.to, job.body)
                    else -> SmsSender.send(this, job.to, job.body)
                }
            } catch (e: Exception) {
                e.message ?: "Could not send."
            }
            runCatching { api.ack(job.id, error.isEmpty(), error) }
            update(if (error.isEmpty()) "Sent a message" else "A message failed")
            try {
                Thread.sleep(BETWEEN_MS)
            } catch (_: InterruptedException) {
                return
            }
        }
    }

    private fun sendWhatsApp(number: String, body: String): String {
        if (!AccessibilityUtil.enabled(this)) {
            return "Turn on WhatsApp automation (accessibility) in the UX4U Relay app."
        }
        val pkg = installedWhatsApp() ?: return "WhatsApp is not installed on this phone."
        val pending = WaBridge.begin()
        try {
            val url = "https://api.whatsapp.com/send?phone=$number&text=" + Uri.encode(body)
            val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).apply {
                setPackage(pkg)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(intent)
        } catch (e: Exception) {
            WaBridge.finish()
            return "Could not open WhatsApp."
        }
        val done = pending.latch.await(25, java.util.concurrent.TimeUnit.SECONDS)
        val ok = done && pending.ok
        WaBridge.finish()
        return if (ok) "" else "WhatsApp did not send in time. Open WhatsApp and check it is signed in."
    }

    private fun installedWhatsApp(): String? {
        for (pkg in listOf("com.whatsapp", "com.whatsapp.w4b")) {
            try {
                packageManager.getPackageInfo(pkg, 0)
                return pkg
            } catch (_: Exception) {
            }
        }
        return null
    }

    private fun notification(text: String): Notification {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(CHANNEL, getString(R.string.channel_name), NotificationManager.IMPORTANCE_LOW).apply {
                description = getString(R.string.channel_desc)
            }
            getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        }
        val open = android.app.PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            android.app.PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL)
            .setContentTitle("UX4U Relay")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentIntent(open)
            .setOngoing(true)
            .build()
    }

    private fun update(text: String) {
        getSystemService(NotificationManager::class.java).notify(NOTIF_ID, notification(text))
    }

    companion object {
        private const val CHANNEL = "relay"
        private const val NOTIF_ID = 1
        private const val POLL_MS = 6000L
        private const val BETWEEN_MS = 1500L

        fun start(context: Context) {
            val intent = Intent(context, RelayService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
        }

        fun stop(context: Context) {
            Store.setEnabled(context, false)
            context.stopService(Intent(context, RelayService::class.java))
        }
    }
}
