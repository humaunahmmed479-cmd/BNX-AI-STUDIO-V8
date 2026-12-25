package com.bnx.aistudio

import android.accessibilityservice.AccessibilityService
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo

/**
 * On-demand Accessibility helper triggered strictly by explicit user commands
 * through AutomationBridge (never silently runs background actions).
 */
class BnxAccessibilityService : AccessibilityService() {

    companion object {
        @Volatile
        var instance: BnxAccessibilityService? = null
            private set

        private const val MAX_VISITED_NODES = 280
        private const val MAX_SCROLL_STEPS = 4
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Controlled strictly on-demand via AutomationBridge only
    }

    override fun onInterrupt() {
        // No-op
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun fillEditableNode(commandText: String): Boolean {
        val root = rootInActiveWindow ?: return false
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var visited = 0
        while (queue.isNotEmpty() && visited < MAX_VISITED_NODES) {
            val node = queue.removeFirst()
            visited++
            if (node.isEditable && node.isEnabled) {
                val args = Bundle().apply {
                    putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, commandText)
                }
                val ok = node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, args)
                if (ok) return true
            }
            for (i in 0 until node.childCount) {
                node.getChild(i)?.let { queue.add(it) }
            }
        }
        return false
    }

    private fun clickNodeOrParent(node: AccessibilityNodeInfo): Boolean {
        var current: AccessibilityNodeInfo? = node
        var depth = 0
        while (current != null && depth < 5) {
            if (current.isClickable && current.isEnabled) {
                return current.performAction(AccessibilityNodeInfo.ACTION_CLICK)
            }
            current = current.parent
            depth++
        }
        return false
    }

    fun clickNodeByText(targetText: String): Boolean {
        val needle = targetText.trim()
        if (needle.isEmpty()) return false
        val root = rootInActiveWindow ?: return false
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var visited = 0
        while (queue.isNotEmpty() && visited < MAX_VISITED_NODES) {
            val node = queue.removeFirst()
            visited++
            val label = node.text?.toString()?.trim().orEmpty()
            val desc = node.contentDescription?.toString()?.trim().orEmpty()
            if (
                (label.isNotEmpty() && label.contains(needle, ignoreCase = true)) ||
                (desc.isNotEmpty() && desc.contains(needle, ignoreCase = true))
            ) {
                if (clickNodeOrParent(node)) return true
            }
            for (i in 0 until node.childCount) {
                node.getChild(i)?.let { queue.add(it) }
            }
        }
        return false
    }

    fun performScroll(forward: Boolean = true): Boolean {
        val root = rootInActiveWindow ?: return false
        val action = if (forward) {
            AccessibilityNodeInfo.ACTION_SCROLL_FORWARD
        } else {
            AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD
        }
        val queue = ArrayDeque<AccessibilityNodeInfo>()
        queue.add(root)
        var visited = 0
        while (queue.isNotEmpty() && visited < MAX_VISITED_NODES) {
            val node = queue.removeFirst()
            visited++
            if (node.isScrollable && node.isEnabled) {
                if (node.performAction(action)) return true
            }
            for (i in 0 until node.childCount) {
                node.getChild(i)?.let { queue.add(it) }
            }
        }
        return false
    }

    fun runUiActionSequence(
        fillText: String? = null,
        scrollDirection: String? = null,
        clickText: String? = null
    ) {
        val handler = Handler(Looper.getMainLooper())
        var delayMs = 750L

        if (!fillText.isNullOrBlank()) {
            handler.postDelayed({ fillEditableNode(fillText.trim()) }, delayMs)
            delayMs += 450L
        }

        if (!scrollDirection.isNullOrBlank()) {
            val forward = !scrollDirection.equals("up", ignoreCase = true) &&
                !scrollDirection.equals("backward", ignoreCase = true)
            val steps = 1.coerceAtMost(MAX_SCROLL_STEPS)
            for (step in 0 until steps) {
                handler.postDelayed({ performScroll(forward) }, delayMs + (step * 420L))
            }
            delayMs += steps * 480L
        }

        if (!clickText.isNullOrBlank()) {
            handler.postDelayed({ clickNodeByText(clickText.trim()) }, delayMs)
        }
    }
}
