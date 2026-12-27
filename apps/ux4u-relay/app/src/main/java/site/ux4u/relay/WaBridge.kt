package site.ux4u.relay

import java.util.concurrent.CountDownLatch
import java.util.concurrent.atomic.AtomicReference

/**
 * Shared state between RelayService (which opens a WhatsApp chat with the text prefilled) and
 * WaAccessibilityService (which taps the send button once that exact text is on screen).
 */
object WaBridge {

    private enum class State { WAITING, TAPPED, EXPIRED }

    /** One message waiting for its tap. Exactly one of claimTap() and expire() can win. */
    class Pending(val text: String) {
        val latch = CountDownLatch(1)
        @Volatile var ok = false
            private set
        private val state = AtomicReference(State.WAITING)

        /** The accessibility service must win this before it taps, so it taps at most once and never late. */
        fun claimTap(): Boolean = state.compareAndSet(State.WAITING, State.TAPPED)

        /** RelayService gives up waiting. False means the tap already started. */
        fun expire(): Boolean = state.compareAndSet(State.WAITING, State.EXPIRED)

        fun tapped(success: Boolean) {
            ok = success
            latch.countDown()
        }
    }

    @Volatile
    var pending: Pending? = null
        private set

    fun begin(text: String): Pending = Pending(text).also { pending = it }

    fun clear() {
        pending = null
    }

    /**
     * True only when the message box holds exactly the queued text. This is what keeps the app from
     * sending somebody's own draft, or sending from a chat that has not finished opening.
     */
    fun sameText(queued: String, inBox: String?): Boolean =
        inBox != null && tidy(queued).isNotEmpty() && tidy(queued) == tidy(inBox)

    private fun tidy(text: String) = text.replace("\r\n", "\n").trim()
}
