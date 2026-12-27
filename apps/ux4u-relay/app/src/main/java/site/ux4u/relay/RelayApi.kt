package site.ux4u.relay

import org.json.JSONObject
import java.io.BufferedReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * Talks to the dashboard's /api/relay endpoints with plain HttpURLConnection (no extra libraries).
 * pair() has no token; pull()/ack() send the device token as a bearer header.
 */
class RelayApi(base: String, private val token: String) {

    private val base = base.trimEnd('/')

    data class Job(val id: String, val channel: String, val to: String, val body: String)
    data class PairResult(val token: String, val name: String)

    class ApiException(message: String) : Exception(message)

    companion object {
        const val APP_VERSION = "1.1"
        private const val TIMEOUT = 20000

        /** Redeem a pairing code. Throws ApiException with a readable message on failure. */
        fun pair(base: String, code: String): PairResult {
            val url = URL(base.trimEnd('/') + "/api/relay/pair")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = TIMEOUT
                readTimeout = TIMEOUT
                doOutput = true
                setRequestProperty("Content-Type", "application/json")
            }
            val payload = JSONObject()
                .put("code", code)
                .put("app_version", APP_VERSION)
                .toString()
            conn.outputStream.use { it.write(payload.toByteArray()) }
            val body = conn.readBodySafely()
            val json = runCatching { JSONObject(body) }.getOrNull()
            if (conn.responseCode in 200..299 && json?.optBoolean("ok") == true) {
                return PairResult(json.getString("token"), json.optString("name", "Phone"))
            }
            throw ApiException(json?.optString("error").takeUnless { it.isNullOrBlank() }
                ?: "Pairing failed (${conn.responseCode}).")
        }

        private fun HttpURLConnection.readBodySafely(): String {
            val stream = if (responseCode in 200..299) inputStream else errorStream
            return stream?.bufferedReader()?.use(BufferedReader::readText) ?: ""
        }
    }

    /** Pick up queued messages. Returns an empty list when there is nothing (or on a handled error). */
    fun pull(): List<Job> {
        val conn = open("/api/relay/pull", "GET")
        val code = conn.responseCode
        if (code == 401) throw ApiException("unauthorized")
        if (code !in 200..299) return emptyList()
        val json = runCatching { JSONObject(conn.body()) }.getOrNull() ?: return emptyList()
        val array = json.optJSONArray("messages") ?: return emptyList()
        val jobs = ArrayList<Job>(array.length())
        for (i in 0 until array.length()) {
            val item = array.getJSONObject(i)
            jobs.add(
                Job(
                    id = item.getString("id"),
                    channel = item.optString("channel", "sms"),
                    to = item.optString("to", ""),
                    body = item.optString("body", "")
                )
            )
        }
        return jobs
    }

    /** Report a message as sent or failed. False means the dashboard did not get it, so try again later. */
    fun ack(id: String, ok: Boolean, error: String): Boolean {
        val conn = open("/api/relay/ack", "POST")
        conn.doOutput = true
        val payload = JSONObject().put("id", id).put("ok", ok).put("error", error).toString()
        conn.outputStream.use { it.write(payload.toByteArray()) }
        val code = conn.responseCode
        conn.disconnect()
        if (code == 401) throw ApiException("unauthorized")
        return code in 200..299
    }

    private fun open(path: String, method: String): HttpURLConnection {
        val url = URL(base + path)
        return (url.openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = TIMEOUT
            readTimeout = TIMEOUT
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("X-App-Version", APP_VERSION)
            if (method == "POST") setRequestProperty("Content-Type", "application/json")
        }
    }

    private fun HttpURLConnection.body(): String {
        val stream = if (responseCode in 200..299) inputStream else errorStream
        return stream?.bufferedReader()?.use(BufferedReader::readText) ?: ""
    }
}
