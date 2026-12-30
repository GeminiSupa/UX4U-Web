package site.ux4u.relay

import android.content.Context
import android.content.Intent
import android.net.Uri

/** WhatsApp and WhatsApp Business, and the link that opens a chat with the text already typed. */
object WhatsAppApps {
    val NAMES = mapOf("com.whatsapp" to "WhatsApp", "com.whatsapp.w4b" to "WhatsApp Business")

    fun installed(context: Context): List<String> = NAMES.keys.filter { pkg ->
        runCatching { context.packageManager.getPackageInfo(pkg, 0) }.isSuccess
    }

    fun chat(pkg: String, number: String, body: String): Intent =
        Intent(Intent.ACTION_VIEW, Uri.parse("https://api.whatsapp.com/send?phone=$number&text=" + Uri.encode(body)))
            .setPackage(pkg)
}
