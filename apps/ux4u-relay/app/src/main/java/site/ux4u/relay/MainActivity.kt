package site.ux4u.relay

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast

class MainActivity : Activity() {

    /** The views in activity_main.xml, looked up once. */
    private inner class Views {
        val serverInput: EditText = findViewById(R.id.serverInput)
        val codeInput: EditText = findViewById(R.id.codeInput)
        val pairButton: Button = findViewById(R.id.pairButton)
        val smsButton: Button = findViewById(R.id.smsButton)
        val accessibilityButton: Button = findViewById(R.id.accessibilityButton)
        val serviceButton: Button = findViewById(R.id.serviceButton)
        val unpairButton: Button = findViewById(R.id.unpairButton)
        val statusText: TextView = findViewById(R.id.statusText)
    }

    private lateinit var ui: Views

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        ui = Views()

        if (ui.serverInput.text.isNullOrBlank()) ui.serverInput.setText(Store.base(this))

        ui.pairButton.setOnClickListener { pair() }
        ui.smsButton.setOnClickListener { requestSending() }
        ui.accessibilityButton.setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            Toast.makeText(this, "Find \"UX4U Relay\" in the list and turn it on.", Toast.LENGTH_LONG).show()
        }
        ui.serviceButton.setOnClickListener { toggleService() }
        ui.unpairButton.setOnClickListener { unpair() }
        if (savedInstanceState == null) fillFrom(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        fillFrom(intent)
    }

    /**
     * Fills in the code from the dashboard's "Open in the app" link. Any web page can open such a link,
     * so it never pairs by itself: the owner sees the server and presses the button.
     */
    private fun fillFrom(intent: Intent?) {
        val link = intent?.data ?: return
        if (link.scheme != "ux4u-relay" || link.host != "pair") return
        val base = link.getQueryParameter("base").orEmpty()
        val code = link.getQueryParameter("code").orEmpty()
        if (!base.startsWith("https://") || code.isBlank()) return
        ui.serverInput.setText(base)
        ui.codeInput.setText(code)
        Toast.makeText(this, "Check the server, then press \"Pair this phone\".", Toast.LENGTH_LONG).show()
    }

    override fun onResume() {
        super.onResume()
        // Android may have stopped the service. Starting it when it already runs changes nothing.
        if (Store.paired(this) && Store.enabled(this)) RelayService.start(this)
        refresh()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        refresh()
    }

    private fun pair() {
        val base = ui.serverInput.text.toString().trim().ifBlank { Store.DEFAULT_BASE }
        val code = ui.codeInput.text.toString().trim()
        if (code.replace("[^A-Za-z0-9]".toRegex(), "").length != 8) {
            Toast.makeText(this, "Enter the 8-character code from the dashboard.", Toast.LENGTH_SHORT).show()
            return
        }
        ui.pairButton.isEnabled = false
        ui.pairButton.text = "Pairing…"
        Thread {
            val outcome = runCatching { RelayApi.pair(base, code) }
            runOnUiThread {
                ui.pairButton.isEnabled = true
                ui.pairButton.text = "Pair this phone"
                outcome.onSuccess { result ->
                    Store.savePairing(this, base.trimEnd('/'), result.token, result.name)
                    ui.codeInput.setText("")
                    Toast.makeText(this, "Paired as \"${result.name}\".", Toast.LENGTH_LONG).show()
                    requestSending()
                    refresh()
                }.onFailure { error ->
                    Toast.makeText(this, error.message ?: "Pairing failed.", Toast.LENGTH_LONG).show()
                }
            }
        }.start()
    }

    private fun requestSending() {
        val wanted = mutableListOf(Manifest.permission.SEND_SMS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            wanted.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = wanted.filter {
            checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isEmpty()) {
            Toast.makeText(this, "Texting is already allowed.", Toast.LENGTH_SHORT).show()
        } else {
            requestPermissions(missing.toTypedArray(), 1)
        }
    }

    private fun toggleService() {
        if (!Store.paired(this)) {
            Toast.makeText(this, "Pair the phone first.", Toast.LENGTH_SHORT).show()
            return
        }
        if (Store.enabled(this)) {
            RelayService.stop(this)
        } else {
            RelayService.start(this)
        }
        ui.serviceButton.postDelayed({ refresh() }, 400)
    }

    private fun unpair() {
        RelayService.stop(this)
        Store.clear(this)
        Toast.makeText(this, "Unlinked.", Toast.LENGTH_SHORT).show()
        refresh()
    }

    private fun refresh() {
        val smsOk = checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED
        val accessOk = AccessibilityUtil.enabled(this)
        val waOk = whatsAppInstalled()
        val paired = Store.paired(this)
        val runningOn = Store.enabled(this)

        ui.serviceButton.text = if (runningOn) "Stop sending" else "Start sending"
        ui.smsButton.text = if (smsOk) "Texts allowed ✓" else "Allow sending texts (SMS)"
        ui.accessibilityButton.text = if (accessOk) "WhatsApp automation on ✓" else "Turn on WhatsApp automation"

        ui.statusText.text = buildString {
            appendLine("Paired:        " + if (paired) "yes — ${Store.name(this@MainActivity)}" else "no")
            appendLine("Server:        " + Store.base(this@MainActivity))
            appendLine("Sending:       " + if (runningOn) "running" else "stopped")
            appendLine("SMS allowed:   " + yesNo(smsOk))
            appendLine("WhatsApp auto: " + yesNo(accessOk))
            append("WhatsApp app:  " + if (waOk) "installed" else "not found")
        }
    }

    private fun whatsAppInstalled(): Boolean {
        for (pkg in WaAccessibilityService.PACKAGES) {
            try {
                packageManager.getPackageInfo(pkg, 0)
                return true
            } catch (_: Exception) {
            }
        }
        return false
    }

    private fun yesNo(value: Boolean) = if (value) "yes" else "no"
}
