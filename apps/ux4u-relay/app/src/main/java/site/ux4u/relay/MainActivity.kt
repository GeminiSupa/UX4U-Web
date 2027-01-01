package site.ux4u.relay

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.net.Uri
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.text.format.DateFormat
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import java.util.Date

class MainActivity : Activity() {

    /** The views in activity_main.xml, looked up once. */
    private inner class Views {
        val serverInput: EditText = findViewById(R.id.serverInput)
        val codeInput: EditText = findViewById(R.id.codeInput)
        val pairButton: Button = findViewById(R.id.pairButton)
        val smsButton: Button = findViewById(R.id.smsButton)
        val batteryButton: Button = findViewById(R.id.batteryButton)
        val waitingButton: Button = findViewById(R.id.waitingButton)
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
        ui.batteryButton.setOnClickListener { allowBackground() }
        ui.waitingButton.setOnClickListener { WhatsApp.openNext(this) }
        ui.accessibilityButton.visibility = if (WhatsApp.AUTOMATIC) View.VISIBLE else View.GONE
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
        ui.statusText.post(keepFresh)
    }

    override fun onPause() {
        ui.statusText.removeCallbacks(keepFresh)
        super.onPause()
    }

    private val keepFresh = object : Runnable {
        override fun run() {
            refresh()
            ui.statusText.postDelayed(this, 2000)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (grantResults.isEmpty()) return // interrupted, nothing was answered
        if (smsAllowed()) {
            startSending()
        } else if (!shouldShowRequestPermissionRationale(Manifest.permission.SEND_SMS)) {
            // Android will not ask again, so the only way left is the app's settings page.
            Toast.makeText(this, "Open Permissions, then SMS, and choose Allow.", Toast.LENGTH_LONG).show()
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, appUri()))
        }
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
                    Store.savePairing(this, result.base, result.token, result.name)
                    ui.serverInput.setText(result.base)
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

    /** Asks for whatever is missing, then starts. Pairing ends here too, so nobody has to press Start. */
    private fun requestSending() {
        val wanted = mutableListOf(Manifest.permission.SEND_SMS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            wanted.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = wanted.filter {
            checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isEmpty()) startSending() else requestPermissions(missing.toTypedArray(), 1)
    }

    private fun startSending() {
        if (!Store.paired(this)) return
        RelayService.start(this)
        if (!backgroundAllowed()) allowBackground()
        ui.serviceButton.postDelayed({ refresh() }, 400)
    }

    private fun toggleService() {
        if (!Store.paired(this)) {
            Toast.makeText(this, "Pair the phone first.", Toast.LENGTH_SHORT).show()
            return
        }
        if (Store.enabled(this)) {
            RelayService.stop(this)
        } else if (smsAllowed() || WhatsAppApps.installed(this).isNotEmpty()) {
            startSending()
        } else {
            requestSending()
        }
        ui.serviceButton.postDelayed({ refresh() }, 400)
    }

    private fun appUri() = Uri.fromParts("package", packageName, null)

    private fun smsAllowed() = checkSelfPermission(Manifest.permission.SEND_SMS) == PackageManager.PERMISSION_GRANTED

    private fun backgroundAllowed() =
        getSystemService(PowerManager::class.java).isIgnoringBatteryOptimizations(packageName)

    /** Battery saving cuts the internet of a phone lying still, and messages would wait until someone picks it up. */
    private fun allowBackground() {
        if (backgroundAllowed()) {
            Toast.makeText(this, "Already allowed.", Toast.LENGTH_SHORT).show()
            return
        }
        runCatching { startActivity(Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, appUri())) }
            .onFailure { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
    }

    /** Forgets the link here first, so sending stops even without internet, then tells the dashboard. */
    private fun unpair() {
        val api = if (Store.paired(this)) RelayApi(Store.base(this), Store.token(this)) else null
        RelayService.stop(this)
        WhatsApp.forget(this)
        Store.clear(this)
        refresh()
        if (api == null) return
        Thread {
            val told = runCatching { api.unlink() }.getOrDefault(false)
            runOnUiThread {
                val text = if (told) "Unlinked." else "Unlinked on this phone, but the dashboard could not be told. Unlink it there too, on the Phone link page."
                Toast.makeText(applicationContext, text, Toast.LENGTH_LONG).show()
            }
        }.start()
    }

    private fun refresh() {
        val smsOk = smsAllowed()
        val backgroundOk = backgroundAllowed()
        val paired = Store.paired(this)
        val runningOn = Store.enabled(this)

        ui.serviceButton.text = if (runningOn) "Stop sending" else "Start sending"
        ui.smsButton.text = if (smsOk) "Texts allowed ✓" else "Allow sending texts (SMS)"
        ui.batteryButton.text = if (backgroundOk) "Runs with the screen off ✓" else "Keep running with the screen off"
        val waiting = WhatsApp.waiting(this)
        ui.waitingButton.visibility = if (waiting > 0) View.VISIBLE else View.GONE
        ui.waitingButton.text = if (waiting == 1) "Send 1 waiting WhatsApp message" else "Send $waiting waiting WhatsApp messages"
        if (WhatsApp.AUTOMATIC) {
            ui.accessibilityButton.text =
                if (WhatsApp.automationOn(this)) "WhatsApp automation on ✓" else "Turn on WhatsApp automation"
        }

        ui.statusText.text = buildString {
            appendLine("Paired:        " + if (paired) "yes — ${Store.name(this@MainActivity)}" else "no")
            appendLine("Server:        " + Store.base(this@MainActivity))
            appendLine("Sending:       " + if (runningOn) "running" else "stopped")
            appendLine("Last check:    " + lastCheck())
            appendLine("SMS allowed:   " + yesNo(smsOk))
            appendLine("Screen off:    " + if (backgroundOk) "keeps running" else "may stop")
            appendLine("WhatsApp app:  " + if (WhatsAppApps.installed(this@MainActivity).isEmpty()) "not found" else "installed")
            appendLine("WhatsApp:      " + when {
                !WhatsApp.AUTOMATIC -> "you press Send"
                WhatsApp.automationOn(this@MainActivity) -> "sends by itself"
                else -> "automation is off"
            })
            append("Version:       " + BuildConfig.VERSION_NAME)
            val last = Store.lastResult(this@MainActivity)
            if (last.isNotEmpty()) append("\n\nLast message: $last")
            if (RelayService.problem.isNotEmpty()) append("\n\n" + RelayService.problem)
        }
    }

    private fun lastCheck(): String {
        val time = RelayService.lastCheck
        return if (time == 0L) "not yet" else DateFormat.getTimeFormat(this).format(Date(time))
    }

    private fun yesNo(value: Boolean) = if (value) "yes" else "no"
}
