package site.ux4u.relay

import android.content.Context
import android.provider.Settings
import android.text.TextUtils

/** Whether the user has switched on our WhatsApp automation in Android's Accessibility settings. */
object AccessibilityUtil {

    fun enabled(context: Context): Boolean {
        val expected = context.packageName + "/" + WaAccessibilityService::class.java.name
        val setting = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        val splitter = TextUtils.SimpleStringSplitter(':')
        splitter.setString(setting)
        while (splitter.hasNext()) {
            if (splitter.next().equals(expected, ignoreCase = true)) return true
        }
        return false
    }
}
