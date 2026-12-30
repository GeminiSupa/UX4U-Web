package site.ux4u.relay

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import java.util.concurrent.TimeUnit

/** Opens a chat with the text prefilled and lets WaAccessibilityService tap send. */
object WhatsApp {
    const val AUTOMATIC = true
    private const val WAIT_SECONDS = 25L

    fun automationOn(context: Context) = AccessibilityUtil.enabled(context)

    // Nothing waits for a person in this version.
    fun waiting(context: Context) = 0
    fun openNext(context: Context) {}
    fun remind(context: Context) {}
    fun forget(context: Context) {}

    /** Returns "" on success, or a short error to report back to the dashboard. */
    fun send(context: Context, job: RelayApi.Job): String? {
        val body = job.body
        if (!automationOn(context)) {
            return "Turn on WhatsApp automation (accessibility) in the UX4U Relay app."
        }
        val tapper = WaAccessibilityService.instance
            ?: return "WhatsApp automation is not running. Turn it off and on again in Accessibility settings."
        val pkg = WhatsAppApps.installed(context).firstOrNull() ?: return "WhatsApp is not installed on this phone."
        // WhatsApp can only be opened and pressed on a lit, unlocked screen.
        @Suppress("DEPRECATION")
        val screen = context.getSystemService(PowerManager::class.java).newWakeLock(
            PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP, "ux4u:whatsapp"
        )
        screen.acquire(60_000)
        try {
            if (!unlock(context)) return "Not sent: the phone is locked. Take the PIN or pattern off this phone, or unlock it and send again."
            return sendOnScreen(context, tapper, pkg, job.to, body)
        } finally {
            if (screen.isHeld) screen.release()
        }
    }

    private fun unlock(context: Context): Boolean {
        val lock = context.getSystemService(KeyguardManager::class.java)
        if (!lock.isKeyguardLocked) return true
        if (lock.isDeviceLocked) return false
        context.startActivity(Intent(context, UnlockActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        repeat(20) {
            Thread.sleep(250)
            if (!lock.isKeyguardLocked) return true
        }
        return false
    }

    private fun sendOnScreen(context: Context, tapper: WaAccessibilityService, pkg: String, to: String, body: String): String {
        if (tapper.draftOnScreen()) {
            return "Not sent: someone was writing in WhatsApp on the phone. Try again when that chat is closed."
        }
        val waiting = WaBridge.begin(body)
        try {
            // CLEAR_TASK closes whatever chat was open, so only the queued chat can come to the screen.
            context.startActivity(
                WhatsAppApps.chat(pkg, to, body)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            )
            // Android also calls the tapper when the screen changes. Looking ourselves covers a missed call.
            val end = System.currentTimeMillis() + WAIT_SECONDS * 1000
            while (System.currentTimeMillis() < end && !waiting.latch.await(700, TimeUnit.MILLISECONDS)) tapper.look()
            if (waiting.expire()) {
                tapper.removeOurText(body)
                return "Not sent: the chat did not open with the message in time. Check that the number uses WhatsApp, with its country code."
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
}
