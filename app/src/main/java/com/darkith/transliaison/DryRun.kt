package com.darkith.transliaison

import android.app.Activity
import android.content.Intent
import org.json.JSONArray
import org.json.JSONObject

/**
 * Thread-bound dry-run interception switch for the Unified Bridge Map (Path D).
 *
 * While [run] executes on the calling thread, the REAL bridge method runs: argument
 * parsing and every guard clause execute for real. Only the final side-effecting step
 * (launching an activity, hopping to the UI thread to mutate surfaces/clipboard/permissions,
 * sending SMS, inserting contacts, posting/cancelling notifications, installing/uninstalling,
 * running external scans/forges/repacks) is intercepted and recorded instead of performed.
 *
 * Interception is bound to the thread that called [run]; every other thread (UI thread,
 * real user taps) is untouched so a dry run can never swallow a real action.
 *
 * Privacy lock: recorded details never include phone numbers, message bodies, or file contents;
 * only action names, counts, lengths, flags, and sanitized site identifiers.
 */
object DryRun {
    private val log = ArrayList<String>()

    @Volatile
    private var owner: Thread? = null

    fun on(): Boolean = owner === Thread.currentThread()

    /** Record an intercepted side effect if a dry run owns this thread. Returns true when caller must skip the effect. */
    fun hit(site: String, detail: String): Boolean {
        if (!on()) return false
        val rec = JSONObject()
            .put("site", site)
            .put("detail", detail.take(160))
            .toString()
        synchronized(log) {
            log.add(rec)
        }
        return true
    }

    /** Describe an Intent without leaking PII (no raw tel:/smsto: numbers or sms_body extras). */
    fun intentDetail(i: Intent): String {
        val action = i.action ?: "none"
        val scheme = i.data?.scheme ?: ""
        val pkg = i.getPackage() ?: i.component?.packageName ?: ""
        val mime = i.type ?: ""
        val parts = ArrayList<String>(4)
        parts.add("action=$action")
        if (scheme.isNotEmpty()) parts.add("scheme=$scheme")
        if (pkg.isNotEmpty()) parts.add("pkg=$pkg")
        if (mime.isNotEmpty()) parts.add("mime=$mime")
        return parts.joinToString(" ")
    }

    /** Intercept startActivity when dry-run is active on the calling thread. */
    fun start(activity: Activity, i: Intent, site: String = "startActivity"): Boolean {
        if (hit(site, intentDetail(i))) return true
        activity.startActivity(i)
        return false
    }

    /** Intercept startActivityForResult when dry-run is active on the calling thread. */
    fun startForResult(activity: Activity, i: Intent, requestCode: Int, site: String = "startActivityForResult"): Boolean {
        if (hit(site, intentDetail(i) + " req=$requestCode")) return true
        activity.startActivityForResult(i, requestCode)
        return false
    }

    /** Intercept a UI-thread dispatch when dry-run is active on the calling thread. */
    fun ui(activity: Activity, site: String, detail: String, block: () -> Unit): Boolean {
        if (hit(site, detail)) return true
        activity.runOnUiThread(block)
        return false
    }

    /** Execute [block] with dry-run interception bound strictly to the current thread. */
    fun run(method: String, block: () -> String): JSONObject {
        val me = Thread.currentThread()
        val prev = owner
        synchronized(log) {
            log.clear()
        }
        owner = me
        var threw: String? = null
        val result: String = try {
            block()
        } catch (e: Throwable) {
            threw = (e.javaClass.simpleName) + ": " + (e.message ?: "")
            "ERROR: $threw"
        } finally {
            owner = prev
        }
        val hitsArr = JSONArray()
        synchronized(log) {
            for (item in log) {
                try {
                    hitsArr.put(JSONObject(item))
                } catch (_: Throwable) {
                    hitsArr.put(item)
                }
            }
            log.clear()
        }
        return JSONObject()
            .put("dryRun", true)
            .put("method", method)
            .put("result", result)
            .put("intercepted", hitsArr.length() > 0)
            .put("hits", hitsArr)
            .apply {
                if (threw != null) put("error", threw)
            }
    }
}
