package site.ux4u.relay

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Watches WhatsApp. When RelayService has a message waiting (WaBridge.pending set) and the chat is
 * on screen with the text prefilled, this finds the send button and taps it.
 *
 * This drives WhatsApp's own UI, which Meta does not officially allow and which can break when the
 * app updates or get the number banned. It is the "automation" route the owner chose.
 */
class WaAccessibilityService : AccessibilityService() {

    private val packages = listOf("com.whatsapp", "com.whatsapp.w4b")

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (WaBridge.pending == null) return
        val pkg = event?.packageName?.toString() ?: return
        if (pkg !in packages) return

        val root = rootInActiveWindow ?: return
        val send = findSendButton(root, pkg) ?: return
        if (send.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
            WaBridge.markSent()
        }
    }

    override fun onInterrupt() {}

    private fun findSendButton(root: AccessibilityNodeInfo, pkg: String): AccessibilityNodeInfo? {
        // WhatsApp's send button has a stable view id; this is the fragile part if WhatsApp changes it.
        root.findAccessibilityNodeInfosByViewId("$pkg:id/send")
            .firstOrNull { it.isClickable && it.isVisibleToUser }
            ?.let { return it }

        // Fallback: a clickable node described as "Send".
        return firstClickableByDescription(root, "send")
    }

    private fun firstClickableByDescription(node: AccessibilityNodeInfo?, needle: String): AccessibilityNodeInfo? {
        if (node == null) return null
        val desc = node.contentDescription?.toString()?.lowercase()
        if (node.isClickable && node.isVisibleToUser && desc != null && desc == needle) return node
        for (i in 0 until node.childCount) {
            firstClickableByDescription(node.getChild(i), needle)?.let { return it }
        }
        return null
    }
}
