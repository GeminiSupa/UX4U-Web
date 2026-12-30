package site.ux4u.relay

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/**
 * The version people download. Play Protect blocks downloaded apps that can press buttons in other apps,
 * so a person does it: a notification opens the chat with the text typed, they press Send in WhatsApp
 * and then say here that it went out (WhatsAppActivity).
 */
object WhatsApp {
    const val AUTOMATIC = false
    private const val CHANNEL = "whatsapp"

    fun automationOn(context: Context) = false

    /** Returns null: the result is reported once the person has answered. */
    fun send(context: Context, job: RelayApi.Job): String? {
        if (WhatsAppApps.installed(context).isEmpty()) return "WhatsApp is not installed on this phone."
        Store.addWaiting(context, job)
        notify(context, job)
        return null
    }

    fun waiting(context: Context): Int = Store.waiting(context).size

    fun openNext(context: Context) {
        Store.waiting(context).firstOrNull()?.let { context.startActivity(intent(context, it.id, WhatsAppActivity.OPEN)) }
    }

    /** Notifications are gone after a restart, the messages are not. */
    fun remind(context: Context) = Store.waiting(context).forEach { notify(context, it) }

    fun forget(context: Context) = Store.waiting(context).forEach { hide(context, it.id) }

    /** The person's answer. Saved here, and sent to the dashboard by RelayService. */
    fun finish(context: Context, id: String, error: String) {
        if (Store.waiting(context).none { it.id == id }) return
        Store.addReport(context, Store.Report(id, error))
        Store.removeWaiting(context, id)
        hide(context, id)
    }

    private fun hide(context: Context, id: String) =
        context.getSystemService(NotificationManager::class.java).cancel(id, 1)

    private fun notify(context: Context, job: RelayApi.Job) {
        val manager = context.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(
            NotificationChannel(CHANNEL, "WhatsApp messages to send", NotificationManager.IMPORTANCE_HIGH)
        )
        val sent = Notification.Action.Builder(null, "Yes, sent", pending(context, job.id, WhatsAppActivity.SENT)).build()
        manager.notify(
            job.id, 1,
            Notification.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentTitle("WhatsApp to " + job.name.ifBlank { "+" + job.to })
                .setContentText("Tap to open the chat, then press Send.")
                .setStyle(Notification.BigTextStyle().bigText("Tap to open the chat, then press Send.\n\n" + job.body))
                .setContentIntent(pending(context, job.id, WhatsAppActivity.OPEN))
                .addAction(sent)
                .setOnlyAlertOnce(true)
                .build()
        )
    }

    private fun pending(context: Context, id: String, action: String): PendingIntent =
        PendingIntent.getActivity(context, 0, intent(context, id, action), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** The id is in the address, so Android keeps the notifications of different messages apart. */
    private fun intent(context: Context, id: String, action: String) =
        Intent(action, Uri.fromParts("relay-job", id, null), context, WhatsAppActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
}
