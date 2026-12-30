package site.ux4u.relay

import android.accessibilityservice.AccessibilityService
import android.content.Intent
import android.os.Bundle
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * Watches WhatsApp. When RelayService has a message waiting and the message box holds exactly that
 * text, this taps send. If the box holds anything else, it does nothing.
 *
 * This drives WhatsApp's own UI, which Meta does not officially allow and which can break when the
 * app updates or get the number banned. It is the "automation" route the owner chose.
 */
class WaAccessibilityService : AccessibilityService() {

    override fun onServiceConnected() {
        instance = this
    }

    override fun onUnbind(intent: Intent?): Boolean {
        instance = null
        return super.onUnbind(intent)
    }

    override fun onInterrupt() {}

    override fun onAccessibilityEvent(event: AccessibilityEvent?) = look()

    /** Presses send if the waiting message is on the screen. Only ever once per message. */
    fun look() {
        val waiting = WaBridge.pending ?: return
        val (root, pkg) = whatsAppOnScreen() ?: return
        if (!WaBridge.sameText(waiting.text, typedText(messageBox(root, pkg)))) return
        val send = findSendButton(root, pkg) ?: return
        if (!waiting.claimTap()) return
        waiting.tapped(send.performAction(AccessibilityNodeInfo.ACTION_CLICK))
    }

    /** True when WhatsApp is open on a chat where something is already typed. */
    fun draftOnScreen(): Boolean {
        val (root, pkg) = whatsAppOnScreen() ?: return false
        return typedText(messageBox(root, pkg)).isNotBlank()
    }

    /** After a failed send, take our own text back out so nobody sends it by accident later. */
    fun removeOurText(text: String) {
        val (root, pkg) = whatsAppOnScreen() ?: return
        val box = messageBox(root, pkg) ?: return
        if (!WaBridge.sameText(text, typedText(box))) return
        box.performAction(
            AccessibilityNodeInfo.ACTION_SET_TEXT,
            Bundle().apply { putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, "") }
        )
    }

    private fun whatsAppOnScreen(): Pair<AccessibilityNodeInfo, String>? {
        val root = rootInActiveWindow ?: return null
        val pkg = root.packageName?.toString() ?: return null
        return if (pkg in WhatsAppApps.NAMES) root to pkg else null
    }

    private fun messageBox(root: AccessibilityNodeInfo, pkg: String): AccessibilityNodeInfo? =
        root.findAccessibilityNodeInfosByViewId("$pkg:id/entry").firstOrNull { it.isVisibleToUser }
            ?: find(root) { it.isEditable && it.isVisibleToUser }

    /** An empty box reports its hint ("Message") as text, so leave that out. */
    private fun typedText(box: AccessibilityNodeInfo?): String =
        if (box == null || box.isShowingHintText) "" else box.text?.toString().orEmpty()

    private fun findSendButton(root: AccessibilityNodeInfo, pkg: String): AccessibilityNodeInfo? =
        // These ids are WhatsApp's own and are the fragile part if WhatsApp changes them.
        root.findAccessibilityNodeInfosByViewId("$pkg:id/send").firstOrNull { it.isVisibleToUser }?.let(::clickable)
            ?: find(root) { it.isClickable && it.isVisibleToUser && it.contentDescription?.toString().equals("send", ignoreCase = true) }

    /** The button itself, or the box around it that takes the press. */
    private fun clickable(node: AccessibilityNodeInfo): AccessibilityNodeInfo? =
        generateSequence(node) { it.parent }.take(3).firstOrNull { it.isClickable }

    private fun find(node: AccessibilityNodeInfo?, test: (AccessibilityNodeInfo) -> Boolean): AccessibilityNodeInfo? {
        if (node == null) return null
        if (test(node)) return node
        for (i in 0 until node.childCount) find(node.getChild(i), test)?.let { return it }
        return null
    }

    companion object {
        /** The running service, or null when it is switched off. */
        @Volatile
        var instance: WaAccessibilityService? = null
            private set
    }
}
