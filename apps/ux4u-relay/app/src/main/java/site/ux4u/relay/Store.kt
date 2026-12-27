package site.ux4u.relay

import android.content.Context

/** Remembers the dashboard address, the device token, and whether sending is switched on. */
object Store {
    private const val PREFS = "relay"
    private const val KEY_BASE = "base"
    private const val KEY_TOKEN = "token"
    private const val KEY_NAME = "name"
    private const val KEY_ENABLED = "enabled"

    const val DEFAULT_BASE = "https://www.ux4u.site"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun base(context: Context): String = prefs(context).getString(KEY_BASE, DEFAULT_BASE) ?: DEFAULT_BASE
    fun token(context: Context): String = prefs(context).getString(KEY_TOKEN, "") ?: ""
    fun name(context: Context): String = prefs(context).getString(KEY_NAME, "") ?: ""
    fun paired(context: Context): Boolean = token(context).isNotEmpty()

    /** Sending is on when the user pressed Start; used to restart after a reboot. */
    fun enabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, false)
    fun setEnabled(context: Context, value: Boolean) {
        prefs(context).edit().putBoolean(KEY_ENABLED, value).apply()
    }

    fun savePairing(context: Context, base: String, token: String, name: String) {
        prefs(context).edit()
            .putString(KEY_BASE, base)
            .putString(KEY_TOKEN, token)
            .putString(KEY_NAME, name)
            .apply()
    }

    fun clear(context: Context) {
        prefs(context).edit()
            .remove(KEY_TOKEN)
            .remove(KEY_NAME)
            .putBoolean(KEY_ENABLED, false)
            .apply()
    }
}
