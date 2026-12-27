package site.ux4u.relay

import java.util.concurrent.CountDownLatch

/**
 * Shared state between RelayService (which opens a WhatsApp chat with the text prefilled) and
 * WaAccessibilityService (which taps the send button once that chat is on screen).
 */
object WaBridge {

    class Pending {
        val latch = CountDownLatch(1)
        @Volatile var ok = false
    }

    @Volatile
    var pending: Pending? = null
        private set

    /** Called by RelayService just before it opens WhatsApp. */
    fun begin(): Pending {
        val p = Pending()
        pending = p
        return p
    }

    /** Called by the accessibility service after it clicks send. */
    fun markSent() {
        pending?.let {
            it.ok = true
            it.latch.countDown()
        }
        pending = null
    }

    /** Called by RelayService after it stops waiting, so a late event does not fire a stray tap. */
    fun finish() {
        pending?.latch?.countDown()
        pending = null
    }
}
