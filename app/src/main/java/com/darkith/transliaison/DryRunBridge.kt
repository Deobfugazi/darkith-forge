package com.darkith.transliaison

import android.webkit.JavascriptInterface

/**
 * Dedicated dry-run JavascriptInterface registered as "darkithDry".
 *
 * Kept separate from [HomekeeperBridge] so that HomekeeperBridge keeps its exact pinned
 * 111 @JavascriptInterface leaf set and Merkle BRIDGE_ROOT unchanged.
 */
class DryRunBridge(private val bridge: HomekeeperBridge) {
    @JavascriptInterface
    fun run(method: String?, argsJson: String?): String = bridge.dryRunDispatch(method, argsJson)
}
