package site.ux4u.relay

import android.app.Activity
import android.os.Bundle
import android.view.View
import android.widget.Button
import android.widget.TextView
import android.widget.Toast

/**
 * One WhatsApp message. Opens the chat straight away, and asks whether it went out when the person
 * comes back. Only their answer counts: WhatsApp does not tell other apps what was sent.
 */
class WhatsAppActivity : Activity() {

    private lateinit var job: RelayApi.Job

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val id = intent.data?.schemeSpecificPart.orEmpty()
        val found = Store.waiting(this).firstOrNull { it.id == id }
        if (found == null) {
            Toast.makeText(this, "This message is already done.", Toast.LENGTH_SHORT).show()
            finish()
            return
        }
        job = found
        if (intent.action == SENT) {
            answer("")
            return
        }

        setContentView(R.layout.activity_whatsapp)
        findViewById<TextView>(R.id.waTo).text = listOf(job.name, "+" + job.to).filter { it.isNotBlank() }.joinToString(" · ")
        findViewById<TextView>(R.id.waBody).text = job.body
        findViewById<Button>(R.id.waSent).setOnClickListener { answer("") }
        findViewById<Button>(R.id.waSkip).setOnClickListener { answer("Not sent: someone chose Don't send on the phone.") }

        val apps = WhatsAppApps.installed(this)
        listOf(R.id.waOpen, R.id.waOpenOther).forEachIndexed { index, view ->
            val button = findViewById<Button>(view)
            val pkg = apps.getOrNull(index)
            button.visibility = if (pkg == null) View.GONE else View.VISIBLE
            button.text = "Open " + WhatsAppApps.NAMES[pkg]
            button.setOnClickListener { if (pkg != null) open(pkg) }
        }
        // With both apps installed the person picks which number it goes out from.
        if (savedInstanceState == null && apps.size == 1) open(apps[0])
    }

    private fun open(pkg: String) {
        // Same task on purpose: Back from WhatsApp returns to the question.
        runCatching { startActivity(WhatsAppApps.chat(pkg, job.to, job.body)) }
            .onFailure { Toast.makeText(this, "Could not open WhatsApp.", Toast.LENGTH_LONG).show() }
    }

    private fun answer(error: String) {
        WhatsApp.finish(this, job.id, error)
        Toast.makeText(this, if (error.isEmpty()) "Marked as sent." else "Marked as not sent.", Toast.LENGTH_SHORT).show()
        finish()
    }

    companion object {
        const val OPEN = "site.ux4u.relay.OPEN"
        const val SENT = "site.ux4u.relay.SENT"
    }
}
