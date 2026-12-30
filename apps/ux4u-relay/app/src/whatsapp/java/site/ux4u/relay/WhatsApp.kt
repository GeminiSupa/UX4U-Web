package site.ux4u.relay

import android.content.Context
import android.content.Intent
import android.net.Uri
import java.util.concurrent.TimeUnit

/** Opens a chat with the text prefilled and lets WaAccessibilityService tap send. */
object WhatsApp {
    const val SUPPORTED = true
    private const val WAIT_SECONDS = 25L

    fun automationOn(context: Context) = AccessibilityUtil.enabled(context)
    fun installed(context: Context) = app(context) != null

    /** Returns "" on success, or a short error to report back to the dashboard. */
    fun send(context: Context, number: String, body: String): String {
        if (!automationOn(context)) {
            return "Turn on WhatsApp automation (accessibility) in the UX4U Relay app."
        }
        val tapper = WaAccessibilityService.instance
            ?: return "WhatsApp automation is not running. Turn it off and on again in Accessibility settings."
        val pkg = app(context) ?: return "WhatsApp is not installed on this phone."
        if (tapper.draftOnScreen()) {
            return "Not sent: someone was writing in WhatsApp on the phone. Try again when that chat is closed."
        }
        val waiting = WaBridge.begin(body)
        try {
            val url = "https://api.whatsapp.com/send?phone=$number&text=" + Uri.encode(body)
            // CLEAR_TASK closes whatever chat was open, so only the queued chat can come to the screen.
            context.startActivity(
                Intent(Intent.ACTION_VIEW, Uri.parse(url)).setPackage(pkg)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            )
            waiting.latch.await(WAIT_SECONDS, TimeUnit.SECONDS)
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

    private fun app(context: Context): String? = WaAccessibilityService.PACKAGES.firstOrNull { pkg ->
        runCatching { context.packageManager.getPackageInfo(pkg, 0) }.isSuccess
    }
}
