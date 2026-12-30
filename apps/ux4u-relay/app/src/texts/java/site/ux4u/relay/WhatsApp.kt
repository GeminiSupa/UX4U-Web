package site.ux4u.relay

import android.content.Context

/** The texts-only version. It has no accessibility service, so Play Protect lets it be downloaded. */
object WhatsApp {
    const val SUPPORTED = false

    fun automationOn(context: Context) = false
    fun installed(context: Context) = false
    fun send(context: Context, number: String, body: String) =
        "This phone has the texts-only app, so it cannot send WhatsApp messages."
}
