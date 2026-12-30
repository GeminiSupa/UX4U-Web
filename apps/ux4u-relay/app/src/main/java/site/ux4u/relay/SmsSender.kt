package site.ux4u.relay

import android.Manifest
import android.app.Activity
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.SmsManager
import android.telephony.SubscriptionManager
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/** Sends a text through the phone's own SIM and waits for the carrier's "sent" result. */
object SmsSender {

    /** Returns "" on success, or a short error to report back to the dashboard. */
    fun send(context: Context, number: String, body: String): String {
        if (context.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            return "SMS permission is off. Turn it on in the UX4U Relay app."
        }
        val manager = smsManager(context) ?: return "This phone has no SMS service."

        val action = "site.ux4u.relay.SMS_SENT." + System.nanoTime()
        val result = AtomicReference("")
        val parts = manager.divideMessage(body)
        // One "sent" result per part. The text counts as sent only when every part was.
        val latch = CountDownLatch(parts.size)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context?, intent: Intent?) {
                result.compareAndSet("", mapResult(resultCode))
                latch.countDown()
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            context.registerReceiver(receiver, IntentFilter(action), Context.RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("UnspecifiedRegisterReceiverFlag")
            context.registerReceiver(receiver, IntentFilter(action))
        }

        val flags = PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        val pending = PendingIntent.getBroadcast(context, 0, Intent(action).setPackage(context.packageName), flags)

        return try {
            if (parts.size > 1) {
                val intents = ArrayList<PendingIntent>(parts.size).apply { repeat(parts.size) { add(pending) } }
                manager.sendMultipartTextMessage(number, null, parts, intents, null)
            } else {
                manager.sendTextMessage(number, null, body, pending, null)
            }
            if (!latch.await(45, TimeUnit.SECONDS)) "The carrier did not confirm in time. Check the phone before sending again. If it has two SIMs, choose one for text messages in its settings." else result.get()
        } catch (e: InterruptedException) {
            throw e
        } catch (e: SecurityException) {
            "SMS permission is off. Turn it on in the UX4U Relay app."
        } catch (e: Exception) {
            e.message ?: "Could not send the text."
        } finally {
            runCatching { context.unregisterReceiver(receiver) }
        }
    }

    /**
     * The SIM chosen for texts. With two SIMs and none chosen, Android would ask on the screen and the
     * text would never leave, so the phone's main SIM is used then.
     */
    private fun smsManager(context: Context): SmsManager? {
        val sim = listOf(SubscriptionManager.getDefaultSmsSubscriptionId(), SubscriptionManager.getDefaultSubscriptionId())
            .firstOrNull { it != SubscriptionManager.INVALID_SUBSCRIPTION_ID }
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val manager = context.getSystemService(SmsManager::class.java)
            if (sim == null) manager else manager?.createForSubscriptionId(sim)
        } else {
            @Suppress("DEPRECATION")
            if (sim == null) SmsManager.getDefault() else SmsManager.getSmsManagerForSubscriptionId(sim)
        }
    }

    private fun mapResult(code: Int): String = when (code) {
        Activity.RESULT_OK -> ""
        SmsManager.RESULT_ERROR_NO_SERVICE -> "No mobile service."
        SmsManager.RESULT_ERROR_RADIO_OFF -> "Airplane mode or radio off."
        SmsManager.RESULT_ERROR_NULL_PDU -> "The phone rejected the message."
        SmsManager.RESULT_ERROR_GENERIC_FAILURE -> "The carrier refused the text (check your SMS balance)."
        else -> "The text failed (code $code)."
    }
}
