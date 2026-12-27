package site.ux4u.relay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.IBinder
import java.util.concurrent.TimeUnit

/**
 * Foreground service. While running, it polls the dashboard every few seconds, sends each queued
 * message (SMS through the SIM, WhatsApp through the accessibility service), and reports the result.
 */
class RelayService : Service() {

    @Volatile private var running = false
    private var worker: Thread? = null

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
            } catch (_: InterruptedException) {
                return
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
        while (running) {
            // Results first. If the dashboard cannot be told what happened, do not take more work.
            for (report in Store.reports(this)) {
                if (!api.ack(report.id, report.error.isEmpty(), report.error)) return
                Store.removeReport(this, report.id)
            }
            val jobs = api.pull()
            if (jobs.isEmpty()) return
            for (job in jobs) {
                val error = try {
                    if (job.channel == "whatsapp") sendWhatsApp(job.to, job.body) else SmsSender.send(this, job.to, job.body)
                } catch (e: InterruptedException) {
                    // Stopped halfway: it may or may not have gone out, so report neither.
                    // The dashboard then shows "Not confirmed".
                    throw e
                } catch (e: Exception) {
                    e.message ?: "Could not send."
                }
                // Saved before reporting, so a lost connection or a restart cannot lose the result.
                Store.addReport(this, Store.Report(job.id, error))
                update(if (error.isEmpty()) "Sent a message" else "A message failed")
                Thread.sleep(BETWEEN_MS)
            }
        }
    }

    private fun sendWhatsApp(number: String, body: String): String {
        if (!AccessibilityUtil.enabled(this)) {
            return "Turn on WhatsApp automation (accessibility) in the UX4U Relay app."
        }
        val tapper = WaAccessibilityService.instance
            ?: return "WhatsApp automation is not running. Turn it off and on again in Accessibility settings."
        val pkg = installedWhatsApp() ?: return "WhatsApp is not installed on this phone."
        if (tapper.draftOnScreen()) {
            return "Not sent: someone was writing in WhatsApp on the phone. Try again when that chat is closed."
        }
        val waiting = WaBridge.begin(body)
        try {
            val url = "https://api.whatsapp.com/send?phone=$number&text=" + Uri.encode(body)
            // CLEAR_TASK closes whatever chat was open, so only the queued chat can come to the screen.
            startActivity(
                Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(pkg)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            )
            waiting.latch.await(WHATSAPP_WAIT_SECONDS, TimeUnit.SECONDS)
            if (waiting.expire()) {
                tapper.removeOurText(body)
                return "Not sent: the chat did not open with the message in time. Check that the phone is unlocked and the number uses WhatsApp."
            }
            // The tap had started, so let it finish.
            waiting.latch.await(5, TimeUnit.SECONDS)
            return if (waiting.ok) "" else "Could not press Send in WhatsApp."
        } catch (e: InterruptedException) {
            waiting.expire()
            throw e
        } catch (e: Exception) {
            waiting.expire()
            return "Could not open WhatsApp."
        } finally {
            WaBridge.clear()
        }
    }

    private fun installedWhatsApp(): String? {
        for (pkg in WaAccessibilityService.PACKAGES) {
            try {
                packageManager.getPackageInfo(pkg, 0)
                return pkg
            } catch (_: Exception) {
            }
        }
        return null
    }

    private fun notification(text: String): Notification {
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
        private const val WHATSAPP_WAIT_SECONDS = 25L

        fun start(context: Context) {
            context.startForegroundService(Intent(context, RelayService::class.java))
        }

        fun stop(context: Context) {
            Store.setEnabled(context, false)
            context.stopService(Intent(context, RelayService::class.java))
        }
    }
}
