package site.ux4u.relay

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** Restarts the relay after a reboot, but only if it was running and the phone is still paired. */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        if (intent?.action != Intent.ACTION_BOOT_COMPLETED) return
        if (Store.paired(context) && Store.enabled(context)) {
            RelayService.start(context)
        }
    }
}
