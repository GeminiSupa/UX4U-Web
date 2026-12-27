package site.ux4u.relay

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import site.ux4u.relay.databinding.ActivityMainBinding

class MainActivity : AppCompatActivity() {

    private lateinit var ui: ActivityMainBinding

    private val askPermissions =
        registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { refresh() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        ui = ActivityMainBinding.inflate(layoutInflater)
        setContentView(ui.root)

        if (ui.serverInput.text.isNullOrBlank()) ui.serverInput.setText(Store.base(this))

        ui.pairButton.setOnClickListener { pair() }
        ui.smsButton.setOnClickListener { requestSending() }
        ui.accessibilityButton.setOnClickListener {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            Toast.makeText(this, "Find \"UX4U Relay\" in the list and turn it on.", Toast.LENGTH_LONG).show()
        }
        ui.serviceButton.setOnClickListener { toggleService() }
        ui.unpairButton.setOnClickListener { unpair() }
    }

    override fun onResume() {
        super.onResume()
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
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isEmpty()) {
            Toast.makeText(this, "Texting is already allowed.", Toast.LENGTH_SHORT).show()
        } else {
            askPermissions.launch(missing.toTypedArray())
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
        val smsOk = ContextCompat.checkSelfPermission(this, Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED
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
        for (pkg in listOf("com.whatsapp", "com.whatsapp.w4b")) {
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
