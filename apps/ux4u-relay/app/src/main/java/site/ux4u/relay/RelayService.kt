package site.ux4u.relay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.os.PowerManager

/**
 * Foreground service. While running, it polls the dashboard every few seconds, sends each queued
 * message (SMS through the SIM, WhatsApp where this version can), and reports the result.
 */
class RelayService : Service() {

    @Volatile private var running = false
    private var worker: Thread? = null
    private var awake: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        try {
            startForeground(NOTIF_ID, notification("Waiting for messages…"))
        } catch (_: RuntimeException) {
            // Android can refuse to restart a service from the background. Opening the app starts it again.
            stopSelf()
            return START_NOT_STICKY
        }
        if (running) return START_STICKY
        running = true
        Store.setEnabled(this, true)
        // Keeps the phone checking while its screen is off.
        awake = getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ux4u:relay").also { it.acquire() }
        WhatsApp.remind(this)
        worker = Thread { loop() }.also { it.start() }
        return START_STICKY
    }

    override fun onDestroy() {
        running = false
        worker?.interrupt()
        awake?.let { if (it.isHeld) it.release() }
        awake = null
        super.onDestroy()
    }

    private fun loop() {
        while (running) {
            try {
                if (Store.paired(this)) {
                    poll()
                    lastCheck = System.currentTimeMillis()
                    problem = ""
                }
            } catch (e: RelayApi.ApiException) {
                // Unlinked or stopped from the app meanwhile. A new link may already be saved, so leave it alone.
                if (!running) return
                if (e.message == "unauthorized") {
                    // The dashboard unlinked this phone. Stop and let the user pair again.
                    WhatsApp.forget(this)
                    Store.clear(this)
                    problem = "The dashboard unlinked this phone. Make a new code and pair again."
                    getSystemService(NotificationManager::class.java)
                        .notify(NOTIF_UNLINKED, notification(problem, ongoing = false))
                    stopSelf()
                    return
                }
                problem = e.message ?: "The dashboard gave an error."
            } catch (_: InterruptedException) {
                return
            } catch (_: Exception) {
                // Network hiccup — keep looping.
                problem = "Cannot reach the dashboard. Check the internet on this phone."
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
        while (running) {
            // Results first. If the dashboard cannot be told what happened, do not take more work.
            for (report in Store.reports(this)) {
                if (!api.ack(report.id, report.error.isEmpty(), report.error)) {
                    throw RelayApi.ApiException("The dashboard did not take the last result. Trying again.")
                }
                Store.removeReport(this, report.id)
            }
            val jobs = api.pull()
            if (jobs.isEmpty()) return
            for (job in jobs) {
                val error = try {
                    if (job.channel == "whatsapp") WhatsApp.send(this, job) else SmsSender.send(this, job.to, job.body)
                } catch (e: InterruptedException) {
                    // Stopped halfway: it may or may not have gone out, so report neither.
                    // The dashboard then shows "Not confirmed".
                    throw e
                } catch (e: Exception) {
                    e.message ?: "Could not send."
                }
                if (error == null) {
                    // Waiting for a person to press Send. Their answer is reported later.
                    update("A WhatsApp message is waiting for you")
                    continue
                }
                // Saved before reporting, so a lost connection or a restart cannot lose the result.
                Store.addReport(this, Store.Report(job.id, error))
                Store.setLastResult(this, (if (job.channel == "whatsapp") "WhatsApp" else "Text") + " to " + job.to + ": " + error.ifEmpty { "sent" })
                update(if (error.isEmpty()) "Sent a message" else "A message failed")
                Thread.sleep(BETWEEN_MS)
            }
        }
    }

    private fun notification(text: String, ongoing: Boolean = true): Notification {
        val channel = NotificationChannel(CHANNEL, getString(R.string.channel_name), NotificationManager.IMPORTANCE_LOW).apply {
            description = getString(R.string.channel_desc)
        }
        getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
        val open = android.app.PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java),
            android.app.PendingIntent.FLAG_IMMUTABLE
        )
        return Notification.Builder(this, CHANNEL)
            .setContentTitle("UX4U Relay")
            .setContentText(text)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentIntent(open)
            .setOngoing(ongoing)
            .setAutoCancel(!ongoing)
            .build()
    }

    private fun update(text: String) {
        getSystemService(NotificationManager::class.java).notify(NOTIF_ID, notification(text))
    }

    companion object {
        private const val CHANNEL = "relay"
        private const val NOTIF_ID = 1
        private const val NOTIF_UNLINKED = 2
        private const val POLL_MS = 6000L
        private const val BETWEEN_MS = 1500L

        /** For the status in the app: when the dashboard last answered, and what is wrong now, if anything. */
        @Volatile var lastCheck = 0L
            private set
        @Volatile var problem = ""
            private set

        fun start(context: Context) {
            context.startForegroundService(Intent(context, RelayService::class.java))
        }

        fun stop(context: Context) {
            Store.setEnabled(context, false)
            context.stopService(Intent(context, RelayService::class.java))
        }
    }
}
