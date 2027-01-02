package com.darkith.transliaison

import android.app.Activity
import android.app.role.RoleManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject

/**
 * Default-app control surface for the Homekeeper launcher. Registered as "darkithDefaults" and kept out of
 * HomekeeperBridge.kt on purpose: the 111-leaf Merkle-pinned bridge set and BRIDGE_ROOT stay exactly as they are.
 *
 * Nothing here changes a default silently. [request] only raises the SYSTEM's own role dialog (or the system's
 * Default apps screen); the Operator's tap there is the only thing that can change any default.
 * HOME, BROWSER, DIALER, SMS and ASSISTANT are requestable. Each request only raises the system role dialog.
 * Phone places and answers calls. SMS writes texts into the system store and notifies. MMS media is not
 * downloaded. The assistant button opens Homekeeper; it is not a speech engine.
 */
class DefaultsBridge(private val host: Activity) {

    companion object {
        const val REQ_ROLE = 7041

        /** A web link another app handed us (ACTION_VIEW http/https). The page takes it once after it boots. */
        @Volatile var pendingUrl: String? = null
        private val WEB = Regex("^https?://[^\\s]{1,4090}$", RegexOption.IGNORE_CASE)

        fun webUrlOf(i: Intent?): String? {
            if (i == null || i.action != Intent.ACTION_VIEW) return null
            val s = i.dataString ?: return null
            return if (WEB.matches(s)) s else null
        }
    }

    private fun label(pkg: String?): String {
        if (pkg.isNullOrEmpty()) return ""
        return try {
            val pm = host.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
        } catch (_: Throwable) { pkg }
    }

    /** Package that the system would open for [i] right now, or "" when nothing is chosen (the system chooser). */
    private fun holderOf(i: Intent): String {
        return try {
            val p = host.packageManager.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName ?: ""
            if (p == "android") "" else p
        } catch (_: Throwable) { "" }
    }

    private fun row(id: String, title: String, holder: String, requestable: Boolean, note: String): JSONObject =
        JSONObject().put("id", id).put("title", title).put("holder", holder).put("holderLabel", label(holder))
            .put("ours", holder == host.packageName).put("requestable", requestable).put("note", note)

    private fun roleOk(role: String): Boolean = try {
        Build.VERSION.SDK_INT >= 29 && host.getSystemService(RoleManager::class.java)?.isRoleAvailable(role) == true
    } catch (_: Throwable) { false }

    @JavascriptInterface
    fun status(): String {
        return try {
            val rows = JSONArray()
            val home = holderOf(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
            val browser = holderOf(Intent(Intent.ACTION_VIEW, Uri.parse("http://example.com")).addCategory(Intent.CATEGORY_BROWSABLE))
            val homeOk = Build.VERSION.SDK_INT < 29 || roleOk(RoleManager.ROLE_HOME)
            val brOk = Build.VERSION.SDK_INT < 29 || roleOk(RoleManager.ROLE_BROWSER)
            rows.put(row("home", "Home app", home, homeOk, if (home.isEmpty()) "no default chosen: the system asks every time" else ""))
            rows.put(row("browser", "Browser app", browser, brOk, if (browser.isEmpty()) "no default chosen: the system asks every time" else ""))
            val dialer = try { (host.getSystemService(Context.TELECOM_SERVICE) as android.telecom.TelecomManager).defaultDialerPackage ?: "" } catch (_: Throwable) { "" }
            val sms = try { android.provider.Telephony.Sms.getDefaultSmsPackage(host) ?: "" } catch (_: Throwable) { "" }
            val asst = try { (Settings.Secure.getString(host.contentResolver, "assistant") ?: "").substringBefore('/') } catch (_: Throwable) { "" }
            val dialOk = Build.VERSION.SDK_INT < 29 || roleOk(RoleManager.ROLE_DIALER)
            val smsOk = Build.VERSION.SDK_INT < 29 || roleOk(RoleManager.ROLE_SMS)
            val asOk = Build.VERSION.SDK_INT < 29 || roleOk(RoleManager.ROLE_ASSISTANT)
            rows.put(row("dialer", "Phone app", dialer, dialOk, "places and answers calls in Homekeeper"))
            rows.put(row("sms", "SMS app", sms, smsOk, "texts are stored and notified; picture messages are announced, not downloaded"))
            rows.put(row("assistant", "Digital assistant", asst, asOk, "the assistant button opens Homekeeper; this is not a speech engine"))
            val exempt: Boolean? = if (Build.VERSION.SDK_INT >= 30) {
                try { host.packageManager.isAutoRevokeWhitelisted } catch (_: Throwable) { null }
            } else null
            val hibernationState = when {
                Build.VERSION.SDK_INT < 30 -> "SDK_BELOW_30"
                exempt == true -> "EXEMPT"
                exempt == false -> "AUTO_REVOKABLE"
                else -> "UNKNOWN"
            }
            val versionCode: Long = try {
                val pi = if (Build.VERSION.SDK_INT >= 33) {
                    host.packageManager.getPackageInfo(host.packageName, PackageManager.PackageInfoFlags.of(0))
                } else {
                    @Suppress("DEPRECATION")
                    host.packageManager.getPackageInfo(host.packageName, 0)
                }
                if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
            } catch (_: Throwable) { 0L }
            val bootCount: Int = if (Build.VERSION.SDK_INT >= 24) {
                try { Settings.Global.getInt(host.contentResolver, Settings.Global.BOOT_COUNT, -1) } catch (_: Throwable) { -1 }
            } else -1
            val bootId: String = try {
                java.io.File("/proc/sys/kernel/random/boot_id").takeIf { it.isFile }?.readText()?.trim().orEmpty()
            } catch (_: Throwable) { "" }
            val roleSig = listOf(home, browser, dialer, sms, asst).joinToString("|")
            JSONObject().put("self", host.packageName).put("sdk", Build.VERSION.SDK_INT)
                .put("versionCode", versionCode)
                .put("bootCount", bootCount)
                .put("bootId", bootId)
                .put("exempt", exempt ?: JSONObject.NULL)
                .put("hibernationState", hibernationState)
                .put("roleSig", roleSig)
                .put("rows", rows).toString()
        } catch (e: Throwable) { "ERROR: status: ${e.message}" }
    }

    /** Raises the system's own dialog for one of the five roles. Never changes a default by itself. */
    @JavascriptInterface
    fun request(id: String?): String {
        return try {
            val role = when (id) {
                "home" -> if (Build.VERSION.SDK_INT >= 29) RoleManager.ROLE_HOME else ""
                "browser" -> if (Build.VERSION.SDK_INT >= 29) RoleManager.ROLE_BROWSER else ""
                "dialer" -> if (Build.VERSION.SDK_INT >= 29) RoleManager.ROLE_DIALER else ""
                "sms" -> if (Build.VERSION.SDK_INT >= 29) RoleManager.ROLE_SMS else ""
                "assistant" -> if (Build.VERSION.SDK_INT >= 29) RoleManager.ROLE_ASSISTANT else ""
                else -> return "ERROR: not requestable: $id"
            }
            if (role.isEmpty()) return openSettings()
            val rm = host.getSystemService(RoleManager::class.java) ?: return "ERROR: RoleManager unavailable"
            if (!rm.isRoleAvailable(role)) return "ERROR: role not available on this device or build"
            if (rm.isRoleHeld(role)) return "OK:already held"
            val intent = rm.createRequestRoleIntent(role)
            host.runOnUiThread { try { host.startActivityForResult(intent, REQ_ROLE) } catch (_: Throwable) {} }
            "OK:system dialog requested; confirm it there"
        } catch (e: Throwable) { "ERROR: request: ${e.message}" }
    }

    @JavascriptInterface
    fun openSettings(): String {
        return try {
            val i = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
            host.runOnUiThread { try { host.startActivity(i) } catch (_: Throwable) {} }
            "OK:opened system Default apps"
        } catch (e: Throwable) { "ERROR: openSettings: ${e.message}" }
    }

    @JavascriptInterface
    fun openAutoRevokeSettings(): String {
        return try {
            val i = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${host.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            host.runOnUiThread { try { host.startActivity(i) } catch (_: Throwable) {} }
            "OK:opened App info — disable 'Manage app if unused' under Permissions"
        } catch (e: Throwable) { "ERROR: openAutoRevokeSettings: ${e.message}" }
    }

    /** The http/https link that started or reached this activity, handed over once. */
    @JavascriptInterface
    fun takePendingUrl(): String {
        val u = pendingUrl
        pendingUrl = null
        return u ?: ""
    }
}
