package site.ux4u.relay

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Remembers the dashboard address, the device token, and whether sending is switched on. */
object Store {
    private const val PREFS = "relay"
    private const val KEY_BASE = "base"
    private const val KEY_TOKEN = "token"
    private const val KEY_NAME = "name"
    private const val KEY_ENABLED = "enabled"
    private const val KEY_REPORTS = "reports"
    private const val KEY_WAITING = "waiting"
    private const val KEY_LAST = "last"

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

    /** What happened to a message, kept until the dashboard has been told. An empty error means sent. */
    data class Report(val id: String, val error: String)

    @Synchronized
    fun reports(context: Context): List<Report> {
        val saved = JSONObject(prefs(context).getString(KEY_REPORTS, "{}") ?: "{}")
        return saved.keys().asSequence().map { Report(it, saved.getString(it)) }.toList()
    }

    fun addReport(context: Context, report: Report) = changeReports(context) { it.put(report.id, report.error.take(200)) }
    fun removeReport(context: Context, id: String) = changeReports(context) { it.remove(id) }

    @Synchronized
    private fun changeReports(context: Context, change: (JSONObject) -> Unit) {
        val saved = JSONObject(prefs(context).getString(KEY_REPORTS, "{}") ?: "{}")
        change(saved)
        // commit, not apply: it must be on disk before the next step.
        prefs(context).edit().putString(KEY_REPORTS, saved.toString()).commit()
    }

    /** What happened to the last message, for the status in the app. */
    fun lastResult(context: Context): String = prefs(context).getString(KEY_LAST, "") ?: ""
    fun setLastResult(context: Context, text: String) = prefs(context).edit().putString(KEY_LAST, text).apply()

    /** WhatsApp messages a person still has to send, oldest first. */
    @Synchronized
    fun waiting(context: Context): List<RelayApi.Job> {
        val saved = JSONArray(prefs(context).getString(KEY_WAITING, "[]") ?: "[]")
        return (0 until saved.length()).map { saved.getJSONObject(it) }.map {
            RelayApi.Job(it.getString("id"), "whatsapp", it.getString("to"), it.getString("body"), it.optString("name"))
        }
    }

    @Synchronized
    fun addWaiting(context: Context, job: RelayApi.Job) =
        saveWaiting(context, waiting(context).filter { it.id != job.id } + job)

    @Synchronized
    fun removeWaiting(context: Context, id: String) = saveWaiting(context, waiting(context).filter { it.id != id })

    private fun saveWaiting(context: Context, jobs: List<RelayApi.Job>) {
        val list = JSONArray()
        jobs.forEach { list.put(JSONObject().put("id", it.id).put("to", it.to).put("body", it.body).put("name", it.name)) }
        // commit, not apply: the dashboard has already handed the message over.
        prefs(context).edit().putString(KEY_WAITING, list.toString()).commit()
    }

    fun clear(context: Context) {
        prefs(context).edit()
            .remove(KEY_TOKEN)
            .remove(KEY_NAME)
            .remove(KEY_REPORTS)
            .remove(KEY_WAITING)
            .remove(KEY_LAST)
            .putBoolean(KEY_ENABLED, false)
            .apply()
    }
}
