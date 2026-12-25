package com.darkith.transliaison

import android.app.admin.DeviceAdminReceiver
import android.content.Context
import android.content.Intent

/**
 * Sovereign Device Admin / Device Owner receiver for Darkith Homekeeper.
 * Allows querying DevicePolicyManager ownership state and clearing Device Owner
 * via explicit confirmation (`clearDeviceOwner("CLEAR_DEVICE_OWNER")`).
 */
class DarkithAdminReceiver : DeviceAdminReceiver() {
    override fun onEnabled(context: Context, intent: Intent) {
        super.onEnabled(context, intent)
    }

    override fun onDisabled(context: Context, intent: Intent) {
        super.onDisabled(context, intent)
    }
}
