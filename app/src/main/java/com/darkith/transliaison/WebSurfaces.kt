package com.darkith.transliaison

import android.Manifest
import android.app.Activity
import android.app.DownloadManager
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Message
import android.util.Base64
import android.view.View
import android.webkit.CookieManager
import android.webkit.GeolocationPermissions
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebStorage
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.URLDecoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

/**
 * WebSurfaces - the RENDERING half of the one browser.
 *
 * The page (homekeeper.html) owns everything the person sees and decides: the tab strip, the
 * address bar, Home, floating/fullscreen geometry, settings, permission prompts, downloads drawer,
 * dedupe by canonical URL, and which tab is current. This class owns only the pixels of a web page
 * or sandboxed data/HTML document.
 *
 * What this class never does:
 *  - it never calls addJavascriptInterface. Remote web content and data:/HTML docs get NO bridge:
 *    not `darkith`, not `alert`.
 *  - it never grants file:, content:, intent:, or javascript: URL access.
 *  - it never loads a private/loopback/link-local address from remote pages when the LAN shield
 *    is enabled (default ON).
 *  - it never auto-grants camera, microphone, or geolocation. Permissions are default-deny and
 *    prompt the user per origin before requesting Android runtime permission.
 *  - it never opens its own native address bar or toolbar.
 *
 * Every public method must be called on the UI thread. [SurfaceGuard] is pure and callable from any.
 * Status: SOURCE. Not compiled here, not run on a device.
 */
object SurfaceGuard {
    /** Null when the URL may be loaded, otherwise the reason it may not. */
    fun refusal(raw: String?): String? {
        val s = (raw ?: "").trim()
        if (s.isEmpty()) return "empty url"
        val u = try { Uri.parse(s) } catch (_: Throwable) { return "unparseable url" }
        val scheme = (u.scheme ?: "").lowercase()
        if (scheme != "http" && scheme != "https") return "not an http(s) url"
        val host = (u.host ?: "").trim()
        if (host.isEmpty()) return "cannot determine host"
        if (isPrivateHost(host)) return "refused: private address $host"
        return null
    }

    /** Allow only safe viewing MIME types for data: URIs. */
    fun isSafeDataUri(raw: String?): Boolean {
        val s = (raw ?: "").trim()
        return Regex(
            "^data:(text/(html|plain|markdown|css|csv|xml)|image/(png|jpe?g|gif|webp|svg\\+xml|bmp|x-icon)|application/(json|xhtml\\+xml))(;[a-z0-9._-]+=[a-z0-9._+-]+)*(;base64)?,",
            RegexOption.IGNORE_CASE
        ).containsMatchIn(s)
    }

    /** Strip path separators, traversal, control characters and cap length for downloads. */
    fun sanitizeFilename(raw: String?, fallback: String = "download"): String {
        var name = (raw ?: "").trim()
        name = name.replace("\\", "/").substringAfterLast("/")
        name = name.replace(Regex("[\\x00-\\x1f\\x7f<>:\"|?*]"), "_")
        name = name.replace(Regex("\\.\\.+"), "_")
        name = name.trim('.', ' ')
        if (name.isEmpty()) name = fallback
        if (name.length > 120) {
            val dot = name.lastIndexOf('.')
            name = if (dot > 0 && name.length - dot <= 10) {
                name.substring(0, 120 - (name.length - dot)) + name.substring(dot)
            } else {
                name.substring(0, 120)
            }
        }
        return name
    }

    fun isPrivateHost(rawHost: String): Boolean {
        var h = rawHost.trim().lowercase()
        if (h.startsWith("[") && h.endsWith("]")) h = h.substring(1, h.length - 1)
        while (h.endsWith(".")) h = h.substring(0, h.length - 1)
        if (h.isEmpty()) return true
        // Every IPv6 literal is refused: private, mapped and link-local forms are too many to
        // enumerate safely, and browsing by IPv6 literal is not a use this browser serves.
        if (h.contains(':')) return true
        if (h == "localhost" || h.endsWith(".localhost")) return true
        for (sfx in PRIVATE_SUFFIXES) if (h.endsWith(sfx)) return true
        if (looksNumeric(h)) {
            val v = parseInetAton(h) ?: return true // numeric-looking but unparseable: refuse
            return privateV4(v)
        }
        return false
    }

    private val PRIVATE_SUFFIXES = listOf(".local", ".internal", ".lan", ".home.arpa", ".localdomain", ".intranet", ".corp")

    /** Every dot-separated label is a number in some base (decimal, 0x hex, leading-0 octal). */
    private fun looksNumeric(h: String): Boolean {
        val labels = h.split('.')
        if (labels.isEmpty() || labels.size > 4) return false
        return labels.all { l ->
            l.isNotEmpty() && (l.all { it in '0'..'9' } || (l.startsWith("0x") && l.length > 2 && l.substring(2).all { c -> c in '0'..'9' || c in 'a'..'f' }))
        }
    }

    /** inet_aton rules: 1-4 parts, the last part fills the remaining bytes. */
    private fun parseInetAton(h: String): Long? {
        val parts = h.split('.')
        val nums = ArrayList<Long>()
        for (p in parts) {
            val n = try {
                when {
                    p.startsWith("0x") -> p.substring(2).toLong(16)
                    p.length > 1 && p.startsWith("0") -> p.toLong(8)
                    else -> p.toLong(10)
                }
            } catch (_: NumberFormatException) { return null }
            if (n < 0) return null
            nums.add(n)
        }
        val k = nums.size
        for (i in 0 until k - 1) if (nums[i] > 255) return null
        val lastMax = 1L shl (8 * (5 - k))
        if (nums[k - 1] >= lastMax) return null
        var v = 0L
        for (i in 0 until k - 1) v = v or (nums[i] shl (8 * (3 - i)))
        return v or nums[k - 1]
    }

    private fun privateV4(v: Long): Boolean {
        val a = (v shr 24) and 255
        val b = (v shr 16) and 255
        val c = (v shr 8) and 255
        if (a == 0L || a == 10L || a == 127L) return true
        if (a == 100L && b in 64L..127L) return true
        if (a == 169L && b == 254L) return true
        if (a == 172L && b in 16L..31L) return true
        if (a == 192L && b == 0L && c == 0L) return true
        if (a == 192L && b == 168L) return true
        if (a == 198L && (b == 18L || b == 19L)) return true
        if (a >= 224L) return true
        return false
    }

    /** Tab ids are minted by the page as tab_<digits>. Anything else is not ours. */
    fun validId(id: String?): Boolean = id != null && id.length in 5..24 && Regex("^tab_[0-9]+$").matches(id)
}

class WebSurfaces(
    private val activity: Activity,
    private val parent: FrameLayout,
    /** Runs JS in the page. The page exposes DK.surface.event(obj) and DK.openWeb(url). */
    private val pageEval: (String) -> Unit
) {
    companion object {
        /** A 4 GB phone cannot hold many live WebViews. The page bins older tabs; this is the hard stop. */
        const val MAX_SURFACES = 6
        private const val PREF_PERMS = "darkith_web_perms"
        private const val AUTO_SSO_COOLDOWN_MS = 30_000L

        /** True when URL is a dead Google rejection/mid-flow page that returns HTTP 400 if opened directly in Chrome. */
        fun isRejectedGoogleAuthUrl(rawUrl: String?): Boolean {
            if (rawUrl.isNullOrBlank()) return false
            return try {
                val u = Uri.parse(rawUrl)
                val h = (u.host ?: "").lowercase()
                if (h != "accounts.google.com" && !h.endsWith(".accounts.google.com")) return false
                val p = (u.path ?: "").lowercase()
                if (p.contains("/rejected") || p.contains("/v3/signin/challenge") || p.contains("/v3/signin/identifier") || p.contains("/signin/v2/sl")) return true
                val q = (u.query ?: "").lowercase()
                q.contains("dsh=") || q.contains("rart=") || q.contains("&tl=") || q.startsWith("tl=") || q.contains("ifkv=")
            } catch (_: Throwable) { false }
        }

        private val AUTH_PATH_SEG_RE = Regex("(?:^|/)(?:oauth2?|auth|signin|sign-in|sign_in|login|log-in|sso|saml|magic-?link|connect/authorize)(?:/|$)")

        /** Identify sign-in / OAuth provider id or "" if URL is not a provider auth endpoint. */
        fun authProviderOf(rawUrl: String?): String {
            if (rawUrl.isNullOrBlank()) return ""
            return try {
                val u = Uri.parse(rawUrl)
                val sc = (u.scheme ?: "").lowercase()
                if (sc != "http" && sc != "https") return ""
                val h = (u.host ?: "").lowercase()
                val p = (u.path ?: "").lowercase()
                val q = (u.query ?: "").lowercase()
                when {
                    h == "accounts.google.com" || h.endsWith(".accounts.google.com") || h == "accounts.youtube.com" ||
                        ((h == "google.com" || h.endsWith(".google.com")) && (p.contains("/o/oauth2") || p.contains("/signin/") || p.contains("/v3/signin") || p.contains("/servicelogin") || p.contains("/accountchooser"))) -> "google"
                    h == "github.com" && (p.startsWith("/login") || p.startsWith("/sessions") || p.startsWith("/session") || p.startsWith("/signup")) -> "github"
                    h == "login.microsoftonline.com" || h == "login.live.com" || h == "login.windows.net" || h == "account.live.com" || h.endsWith(".b2clogin.com") -> "microsoft"
                    h == "appleid.apple.com" || h == "idmsa.apple.com" -> "apple"
                    h == "auth.openai.com" || h == "auth0.openai.com" ||
                        ((h == "chatgpt.com" || h == "chat.openai.com" || h == "platform.openai.com") && (p.contains("/auth") || p.contains("/login"))) -> "openai"
                    (h == "claude.ai" || h == "console.anthropic.com") && (p.contains("/login") || p.contains("/oauth") || p.contains("/auth")) -> "claude"
                    h.endsWith(".auth0.com") || h.endsWith(".okta.com") || h.endsWith(".oktapreview.com") ||
                        h.endsWith(".okta-emea.com") || h.endsWith(".amazoncognito.com") || h == "login.yahoo.com" -> "oauth"
                    h == "discord.com" && p.startsWith("/oauth2") -> "oauth"
                    (h == "x.com" || h == "twitter.com" || h == "api.twitter.com") && (p.startsWith("/i/oauth2") || p.startsWith("/oauth")) -> "oauth"
                    (h == "facebook.com" || h == "www.facebook.com" || h == "m.facebook.com") && (p.startsWith("/login") || p.contains("/dialog/oauth")) -> "oauth"
                    AUTH_PATH_SEG_RE.containsMatchIn(p) -> "oauth"
                    (q.contains("client_id=") && q.contains("redirect_uri=")) || q.contains("samlrequest=") -> "oauth"
                    else -> ""
                }
            } catch (_: Throwable) { "" }
        }

        fun isProviderAuthUrl(rawUrl: String?): Boolean = authProviderOf(rawUrl).isNotEmpty()

        fun isIdpOnlyHost(rawHost: String?): Boolean {
            val h = (rawHost ?: "").trim().lowercase().removePrefix("www.")
            if (h.isEmpty()) return true
            return h == "accounts.google.com" || h.endsWith(".accounts.google.com") ||
                h == "accounts.youtube.com" || h == "appleid.apple.com" || h == "idmsa.apple.com" ||
                h == "login.microsoftonline.com" || h == "login.live.com" || h == "login.windows.net" ||
                h == "account.live.com" || h.endsWith(".b2clogin.com") ||
                h == "auth.openai.com" || h == "auth0.openai.com" ||
                h.endsWith(".auth0.com") || h.endsWith(".okta.com") || h.endsWith(".oktapreview.com") ||
                h.endsWith(".okta-emea.com") || h.endsWith(".amazoncognito.com") || h == "login.yahoo.com"
        }

        fun normalizeHost(rawUrlOrHost: String?): String {
            val s = (rawUrlOrHost ?: "").trim()
            if (s.isEmpty()) return ""
            val host = try {
                if (s.contains("://")) (Uri.parse(s).host ?: "") else s.substringBefore('/').substringBefore(':')
            } catch (_: Throwable) { "" }.trim().lowercase().removePrefix("www.")
            if (host.isEmpty() || !host.contains('.') || isIdpOnlyHost(host)) return ""
            return host
        }

        /** Extract a clean, Chrome-safe http(s) URL (never a rejected or WebView-bound Google challenge URL). */
        fun resolveExternalAuthUrl(rawUrl: String?, fallbackUrl: String?): String {
            val raw = (rawUrl ?: "").trim()
            val fb = (fallbackUrl ?: "").trim()
            if (raw.isEmpty()) return fb
            if (!isRejectedGoogleAuthUrl(raw)) return raw
            try {
                val u = Uri.parse(raw)
                for (key in listOf("continue", "followup", "service_url", "redirect_uri")) {
                    val candidate = u.getQueryParameter(key)?.trim() ?: ""
                    if (candidate.startsWith("https://") || candidate.startsWith("http://")) {
                        if (!isRejectedGoogleAuthUrl(candidate)) {
                            val ch = (Uri.parse(candidate).host ?: "").lowercase()
                            if (ch != "accounts.google.com") return candidate
                        }
                    }
                }
            } catch (_: Throwable) {}
            if (fb.startsWith("https://") || fb.startsWith("http://")) {
                if (!isRejectedGoogleAuthUrl(fb)) return fb
            }
            return ""
        }
    }

    private class Surface(val id: String, val view: WebView, val isDataDoc: Boolean = false) {
        var lastProgress = -1
        var defaultUa = ""
        var readerOn = false
        var lastNonAuthUrl = ""
        var lastAutoSsoKey = ""
        var lastAutoSsoAt = 0L
        var suppressAutoSsoUntil = 0L
    }

    private class PendingPerm(
        val id: String,
        val origin: String,
        val types: List<String>,
        val webReq: PermissionRequest? = null,
        val geoCb: GeolocationPermissions.Callback? = null
    )

    private val surfaces = LinkedHashMap<String, Surface>()
    private val pendingPerms = ConcurrentHashMap<String, PendingPerm>()
    private val permSeq = AtomicInteger(1)
    private val prefs: SharedPreferences by lazy {
        activity.getSharedPreferences(PREF_PERMS, Context.MODE_PRIVATE)
    }
    private val authHosts: LinkedHashSet<String> by lazy {
        val out = LinkedHashSet<String>()
        try {
            val saved = prefs.getStringSet("auth_hosts", emptySet()) ?: emptySet()
            saved.mapNotNull { normalizeHost(it).takeIf { h -> h.isNotEmpty() } }.forEach { out.add(it) }
        } catch (_: Throwable) {}
        out
    }

    // Current configurable settings synced from page
    private var cfgJs = true
    private var cfgThirdPartyCookies = false
    private var cfgBlockPopups = true
    private var cfgSafeBrowsing = true
    private var cfgMixedCompat = false
    private var cfgTextZoom = 100
    private var cfgForceDark = false
    private var cfgDesktopUa = false
    private var cfgAutoplay = false
    private var cfgZoomControls = true
    private var cfgLanShield = true
    private var cfgDnt = true
    private var cfgPermCamera = "ask"
    private var cfgPermMic = "ask"
    private var cfgPermGeo = "ask"
    private var cfgPermFiles = "ask"
    private var cfgPermDownloads = "ask"
    private var cfgAutoExternalSso = true
    private var immPill: android.widget.TextView? = null
    private var immPillOn: Boolean = false

    fun setImmersivePill(show: Boolean) {
        immPillOn = show
        if (!show) {
            immPill?.visibility = View.GONE
            return
        }
        val pill = immPill ?: android.widget.TextView(activity).apply {
            val d = activity.resources.displayMetrics.density
            text = "⤡"
            textSize = 16f
            setTextColor(android.graphics.Color.parseColor("#E8C268"))
            gravity = android.view.Gravity.CENTER
            contentDescription = "Exit fullscreen"
            val bg = android.graphics.drawable.GradientDrawable().apply {
                shape = android.graphics.drawable.GradientDrawable.OVAL
                setColor(android.graphics.Color.argb(175, 14, 15, 18))
                setStroke((1.5f * d).toInt().coerceAtLeast(1), android.graphics.Color.parseColor("#E8C268"))
            }
            background = bg
            alpha = 0.78f
            val sz = (40 * d).toInt()
            val lp = FrameLayout.LayoutParams(sz, sz, android.view.Gravity.TOP or android.view.Gravity.END).apply {
                topMargin = (14 * d).toInt()
                rightMargin = (10 * d).toInt()
            }
            setOnClickListener {
                try { pageEval("window.App&&App.toggleBrowserImmersive&&App.toggleBrowserImmersive(false)") } catch (_: Throwable) {}
            }
            this@WebSurfaces.parent.addView(this, lp)
            immPill = this
        }
        pill.visibility = View.VISIBLE
        pill.bringToFront()
    }

    /** "OK" or "ERROR: <reason>". Opening an id that already exists navigates nothing and returns OK. */
    fun open(id: String, url: String): String {
        if (!SurfaceGuard.validId(id)) return "ERROR: bad tab id"
        SurfaceGuard.refusal(url)?.let { return "ERROR: $it" }
        if (surfaces.containsKey(id)) return "OK"
        if (surfaces.size >= MAX_SURFACES) return "ERROR: too many open web tabs ($MAX_SURFACES); close one"
        val wv = build(id, false)
        val s = Surface(id, wv, false)
        s.defaultUa = cleanUa(wv.settings.userAgentString)
        if (!isProviderAuthUrl(url)) s.lastNonAuthUrl = url
        applySettings(s)
        surfaces[id] = s
        wv.visibility = View.INVISIBLE
        parent.addView(wv, FrameLayout.LayoutParams(1, 1))
        if (!maybeHandoffAuth(s, url, stopInPage = false)) {
            loadWithHeaders(wv, url)
        }
        return "OK"
    }

    /** Sandboxed zero-bridge viewer for safe data: URIs and local HTML docs. */
    fun openData(id: String, dataUri: String, mime: String?): String {
        if (!SurfaceGuard.validId(id)) return "ERROR: bad tab id"
        if (!SurfaceGuard.isSafeDataUri(dataUri)) return "ERROR: unsupported data URI"
        val existing = surfaces[id]
        if (existing != null) {
            if (!existing.isDataDoc) {
                destroy(existing)
                surfaces.remove(id)
            } else {
                existing.view.loadUrl(dataUri)
                return "OK"
            }
        }
        if (surfaces.size >= MAX_SURFACES) return "ERROR: too many open web tabs ($MAX_SURFACES); close one"
        val wv = build(id, true)
        val s = Surface(id, wv, true)
        s.defaultUa = cleanUa(wv.settings.userAgentString)
        applySettings(s)
        surfaces[id] = s
        wv.visibility = View.INVISIBLE
        parent.addView(wv, FrameLayout.LayoutParams(1, 1))
        wv.loadUrl(dataUri)
        return "OK"
    }

    fun navigateTo(id: String, url: String): String {
        val s = surfaces[id] ?: return "ERROR: no such tab"
        if (s.isDataDoc) return "ERROR: cannot navigate sandboxed document"
        SurfaceGuard.refusal(url)?.let { return "ERROR: $it" }
        if (!isProviderAuthUrl(url)) s.lastNonAuthUrl = url
        if (!maybeHandoffAuth(s, url, stopInPage = false)) {
            loadWithHeaders(s.view, url)
        }
        return "OK"
    }

    private fun loadWithHeaders(wv: WebView, url: String) {
        if (cfgDnt) wv.loadUrl(url, mapOf("DNT" to "1")) else wv.loadUrl(url)
    }

    /** Position and show/hide. x,y,w,h are CSS pixels in the page's viewport. */
    fun bounds(id: String, x: Double, y: Double, w: Double, h: Double, visible: Boolean): String {
        val s = surfaces[id] ?: return "ERROR: no such tab"
        val d = activity.resources.displayMetrics.density
        val wpx = (w * d).toInt()
        val hpx = (h * d).toInt()
        if (!visible || wpx < 2 || hpx < 2) {
            s.view.visibility = View.INVISIBLE
            return "OK"
        }
        val lp = FrameLayout.LayoutParams(wpx, hpx)
        lp.leftMargin = (x * d).toInt()
        lp.topMargin = (y * d).toInt()
        s.view.layoutParams = lp
        s.view.visibility = View.VISIBLE
        if (immPillOn) {
            immPill?.visibility = View.VISIBLE
            immPill?.bringToFront()
        }
        return "OK"
    }

    fun nav(id: String, action: String): String {
        val s = surfaces[id] ?: return "ERROR: no such tab"
        when (action) {
            "back" -> if (s.view.canGoBack()) s.view.goBack() else return "ERROR: no history"
            "forward" -> if (s.view.canGoForward()) s.view.goForward() else return "ERROR: no forward history"
            "reload" -> s.view.reload()
            "stop" -> s.view.stopLoading()
            else -> return "ERROR: unknown action"
        }
        return "OK"
    }

    fun configure(jsonStr: String?): String {
        val o = try { JSONObject(jsonStr ?: "{}") } catch (_: Throwable) { return "ERROR: bad config json" }
        if (o.has("jsEnabled")) cfgJs = o.optBoolean("jsEnabled", true)
        if (o.has("thirdPartyCookies")) cfgThirdPartyCookies = o.optBoolean("thirdPartyCookies", false)
        if (o.has("blockPopups")) cfgBlockPopups = o.optBoolean("blockPopups", true)
        if (o.has("safeBrowsing")) cfgSafeBrowsing = o.optBoolean("safeBrowsing", true)
        if (o.has("mixedContent")) cfgMixedCompat = o.optString("mixedContent") == "compat"
        if (o.has("textZoom")) cfgTextZoom = o.optInt("textZoom", 100).coerceIn(75, 200)
        if (o.has("forceDark")) cfgForceDark = o.optBoolean("forceDark", false)
        if (o.has("desktopUa")) cfgDesktopUa = o.optBoolean("desktopUa", false)
        if (o.has("autoplay")) cfgAutoplay = o.optBoolean("autoplay", false)
        if (o.has("zoomControls")) cfgZoomControls = o.optBoolean("zoomControls", true)
        if (o.has("lanShield")) cfgLanShield = o.optBoolean("lanShield", true)
        if (o.has("dnt")) cfgDnt = o.optBoolean("dnt", true)
        if (o.has("permCamera")) cfgPermCamera = o.optString("permCamera", "ask")
        if (o.has("permMic")) cfgPermMic = o.optString("permMic", "ask")
        if (o.has("permGeo")) cfgPermGeo = o.optString("permGeo", "ask")
        if (o.has("permFiles")) cfgPermFiles = o.optString("permFiles", "ask")
        if (o.has("permDownloads")) cfgPermDownloads = o.optString("permDownloads", "ask")
        if (o.has("autoExternalSso")) cfgAutoExternalSso = o.optBoolean("autoExternalSso", true)
        if (o.has("authHosts")) {
            val arr = o.optJSONArray("authHosts")
            if (arr != null) {
                authHosts.clear()
                for (i in 0 until arr.length()) {
                    val h = normalizeHost(arr.optString(i, ""))
                    if (h.isNotEmpty()) authHosts.add(h)
                }
                prefs.edit().putStringSet("auth_hosts", HashSet(authHosts)).apply()
            }
        }
        surfaces.values.forEach { applySettings(it) }
        if (o.has("readerTabId")) {
            val tid = o.optString("readerTabId")
            val on = o.optBoolean("reader", false)
            surfaces[tid]?.let { toggleReaderCss(it, on) }
        }
        return "OK"
    }

    private fun toggleReaderCss(s: Surface, on: Boolean) {
        s.readerOn = on
        val js = if (on) {
            "(function(){if(document.getElementById('__dk_reader'))return;var st=document.createElement('style');st.id='__dk_reader';st.textContent='body{max-width:680px!important;margin:0 auto!important;padding:18px 14px!important;font:17px/1.65 system-ui,sans-serif!important;background:#111318!important;color:#eceff4!important}img,video{max-width:100%!important;height:auto!important}nav,aside,footer,header{opacity:.35!important}';(document.head||document.documentElement).appendChild(st)})()"
        } else {
            "(function(){var e=document.getElementById('__dk_reader');if(e)e.remove()})()"
        }
        try { s.view.evaluateJavascript(js, null) } catch (_: Throwable) {}
    }

    fun replyPermission(reqId: String, allow: Boolean, remember: Boolean): String {
        val p = pendingPerms.remove(reqId) ?: return "OK"
        if (remember && p.origin.isNotEmpty()) {
            val ed = prefs.edit()
            p.types.forEach { t -> ed.putString("${p.origin}|$t", if (allow) "allow" else "deny") }
            ed.apply()
        }
        if (!allow) {
            try { p.webReq?.deny() } catch (_: Throwable) {}
            try { p.geoCb?.invoke(p.origin, false, false) } catch (_: Throwable) {}
            return "OK"
        }
        val androidPerms = LinkedHashSet<String>()
        if (p.types.contains("camera")) androidPerms.add(Manifest.permission.CAMERA)
        if (p.types.contains("microphone")) androidPerms.add(Manifest.permission.RECORD_AUDIO)
        if (p.types.contains("location")) androidPerms.add(Manifest.permission.ACCESS_FINE_LOCATION)
        val grantNow = {
            try { p.webReq?.grant(p.webReq.resources) } catch (_: Throwable) {}
            try { p.geoCb?.invoke(p.origin, true, remember) } catch (_: Throwable) {}
        }
        val denyNow = {
            try { p.webReq?.deny() } catch (_: Throwable) {}
            try { p.geoCb?.invoke(p.origin, false, false) } catch (_: Throwable) {}
        }
        if (androidPerms.isEmpty()) {
            grantNow()
            return "OK"
        }
        val hk = activity as? HomekeeperActivity
        if (hk != null) {
            hk.ensureRuntimePermissions(androidPerms.toTypedArray()) { ok ->
                if (ok) grantNow() else denyNow()
            }
        } else {
            val allOk = androidPerms.all {
                Build.VERSION.SDK_INT < 23 || activity.checkSelfPermission(it) == PackageManager.PERMISSION_GRANTED
            }
            if (allOk) grantNow() else denyNow()
        }
        return "OK"
    }

    fun startDownload(id: String, url: String, suggestedName: String?, mime: String?): String {
        if (!SurfaceGuard.validId(id)) return "ERROR: bad tab id"
        if (cfgPermDownloads == "deny") return "ERROR: downloads blocked in settings"
        val cleanUrl = url.trim()
        val dlId = "dl_${System.currentTimeMillis()}"
        if (cleanUrl.startsWith("data:", ignoreCase = true)) {
            return saveDataDownload(id, dlId, cleanUrl, suggestedName, mime)
        }
        SurfaceGuard.refusal(cleanUrl)?.let { return "ERROR: $it" }
        return try {
            val guess = if (!suggestedName.isNullOrBlank()) suggestedName else URLUtil.guessFileName(cleanUrl, null, mime)
            val safeName = SurfaceGuard.sanitizeFilename(guess, "download")
            val dm = activity.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
            val req = DownloadManager.Request(Uri.parse(cleanUrl))
            req.setTitle(safeName)
            req.setDescription("Darkith Browser download")
            req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            val cookies = try { CookieManager.getInstance().getCookie(cleanUrl) } catch (_: Throwable) { null }
            if (!cookies.isNullOrEmpty()) req.addRequestHeader("Cookie", cookies)
            surfaces[id]?.view?.settings?.userAgentString?.let { ua -> req.addRequestHeader("User-Agent", ua) }
            if (!mime.isNullOrBlank()) req.setMimeType(mime)
            req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, safeName)
            dm.enqueue(req)
            emitDownload(id, dlId, safeName, cleanUrl, "downloading", null)
            "OK"
        } catch (e: Throwable) {
            emitDownload(id, dlId, SurfaceGuard.sanitizeFilename(suggestedName), cleanUrl, "error", e.message)
            "ERROR: ${e.message ?: "download failed"}"
        }
    }

    private fun saveDataDownload(id: String, dlId: String, dataUri: String, suggestedName: String?, mime: String?): String {
        val safeName = SurfaceGuard.sanitizeFilename(suggestedName, "document.html")
        return try {
            val comma = dataUri.indexOf(',')
            if (comma < 0) return "ERROR: invalid data URI"
            val meta = dataUri.substring(5, comma)
            val payload = dataUri.substring(comma + 1)
            val bytes = if (meta.endsWith(";base64", ignoreCase = true)) {
                Base64.decode(payload, Base64.DEFAULT)
            } else {
                URLDecoder.decode(payload, "UTF-8").toByteArray(Charsets.UTF_8)
            }
            val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            if (!dir.exists()) dir.mkdirs()
            val out = File(dir, safeName)
            FileOutputStream(out).use { it.write(bytes) }
            emitDownload(id, dlId, safeName, out.absolutePath, "done", null)
            "OK"
        } catch (e: Throwable) {
            emitDownload(id, dlId, safeName, "data:", "error", e.message)
            "ERROR: ${e.message ?: "save failed"}"
        }
    }

    fun find(id: String, query: String, dir: Int): String {
        val s = surfaces[id] ?: return "ERROR: no such tab"
        if (query.isEmpty()) {
            s.view.clearMatches()
            val o = JSONObject().put("id", id).put("findMatch", JSONObject().put("active", 0).put("count", 0))
            push(o)
            return "OK"
        }
        if (dir == 0) s.view.findAllAsync(query) else s.view.findNext(dir > 0)
        return "OK"
    }

    fun clearData(scope: String): String {
        when (scope) {
            "cache" -> surfaces.values.forEach { it.view.clearCache(true) }
            "cookies" -> CookieManager.getInstance().apply { removeAllCookies(null); flush() }
            "history" -> surfaces.values.forEach { it.view.clearHistory() }
            "all" -> {
                surfaces.values.forEach {
                    it.view.clearCache(true)
                    it.view.clearHistory()
                    it.view.clearFormData()
                }
                CookieManager.getInstance().apply { removeAllCookies(null); flush() }
                WebStorage.getInstance().deleteAllData()
                authHosts.clear()
                prefs.edit().clear().apply()
            }
            else -> return "ERROR: unknown scope"
        }
        return "OK"
    }

    fun canGoBack(id: String): Boolean = surfaces[id]?.view?.canGoBack() == true

    fun close(id: String): String {
        val s = surfaces.remove(id) ?: return "OK"
        pendingPerms.entries.removeIf { it.value.id == id }
        destroy(s)
        if (surfaces.isEmpty()) setImmersivePill(false)
        return "OK"
    }

    fun closeAll() {
        val all = surfaces.values.toList()
        surfaces.clear()
        pendingPerms.clear()
        all.forEach { destroy(it) }
        setImmersivePill(false)
    }

    fun pauseAll() { surfaces.values.forEach { it.view.onPause() } }
    fun resumeAll() { surfaces.values.forEach { it.view.onResume() } }

    fun suppressAutoSso(durationMs: Long = 10_000L) {
        val until = System.currentTimeMillis() + durationMs
        surfaces.values.forEach { if (until > it.suppressAutoSsoUntil) it.suppressAutoSsoUntil = until }
    }

    fun onHostResume() {
        val now = System.currentTimeMillis()
        surfaces.values.forEach { s ->
            if (s.lastAutoSsoAt > 0L && now - s.lastAutoSsoAt < 60_000L) {
                s.suppressAutoSsoUntil = maxOf(s.suppressAutoSsoUntil, now + 10_000L)
            }
        }
    }

    private fun destroy(s: Surface) {
        try { s.view.stopLoading() } catch (_: Throwable) {}
        try { parent.removeView(s.view) } catch (_: Throwable) {}
        try { s.view.destroy() } catch (_: Throwable) {}
    }

    private fun cleanUa(raw: String): String =
        raw.replace("; wv", "").replace(Regex("Version/\\d+\\.\\d+ "), "")

    private fun isGoogleAuthUrl(url: String?): Boolean = authProviderOf(url) == "google"

    private fun isThirdPartyAuthUrl(url: String?): Boolean {
        val p = authProviderOf(url)
        return p.isNotEmpty() && p != "google"
    }

    fun isRememberedAuthHost(url: String?): Boolean {
        val h = normalizeHost(url)
        return h.isNotEmpty() && authHosts.contains(h)
    }

    private fun recordAuthHost(rawUrlOrHost: String?): String {
        val h = normalizeHost(rawUrlOrHost)
        if (h.isEmpty()) return ""
        if (authHosts.add(h)) {
            prefs.edit().putStringSet("auth_hosts", HashSet(authHosts)).apply()
        }
        return h
    }

    private fun providerLabel(provider: String): String = when (provider) {
        "google" -> "Google"
        "github" -> "GitHub"
        "microsoft" -> "Microsoft"
        "apple" -> "Apple"
        "openai" -> "OpenAI"
        "claude" -> "Claude"
        else -> "Sign-in"
    }

    private fun emitAuthHint(
        s: Surface,
        url: String?,
        reason: String,
        provider: String = "oauth",
        handoff: Boolean = false,
        rememberHost: String = ""
    ) {
        if (s.isDataDoc || url.isNullOrBlank()) return
        val handoffUrl = resolveExternalAuthUrl(url, s.lastNonAuthUrl)
        val ah = JSONObject()
            .put("provider", provider.ifBlank { "oauth" })
            .put("url", url)
            .put("handoffUrl", handoffUrl)
            .put("reason", reason)
            .put("handoff", handoff)
            .put("stayAllowed", false)
        if (rememberHost.isNotEmpty()) ah.put("rememberHost", rememberHost)
        push(JSONObject().put("id", s.id).put("authHint", ah))
    }

    private fun clearAuthHint(s: Surface) {
        if (s.isDataDoc) return
        push(JSONObject().put("id", s.id).put("clearAuthHint", true))
    }

    /**
     * Never render a provider sign-in form inside an embedded WebView — even during cooldown.
     * Returns true whenever WebView must abort/block loading this URL (either launched Custom Tab
     * immediately or paused in cooldown with a Custom Tab banner while cancelling WebView load).
     */
    private fun maybeHandoffAuth(s: Surface, url: String?, stopInPage: Boolean = false): Boolean {
        if (s.isDataDoc || url.isNullOrBlank()) return false
        val provider = authProviderOf(url)
        val isAuthUrl = provider.isNotEmpty()
        val isRemembered = isRememberedAuthHost(url)
        if (!isAuthUrl && !isRemembered) return false
        val now = System.currentTimeMillis()
        // If user explicitly bounced back from Chrome onto a non-login page of a remembered host, allow during cooldown.
        if (!isAuthUrl && isRemembered && now < s.suppressAutoSsoUntil) return false

        val targetUrl = resolveExternalAuthUrl(url, s.lastNonAuthUrl)
        val remHost = recordAuthHost(
            s.lastNonAuthUrl.ifBlank { targetUrl.ifBlank { url } }
        )
        val effProvider = provider.ifBlank { "site" }
        val key = try { (Uri.parse(targetUrl.ifBlank { url }).host ?: "").lowercase() } catch (_: Throwable) { url }
        val inCooldown = now < s.suppressAutoSsoUntil || (s.lastAutoSsoKey == key && now - s.lastAutoSsoAt < AUTO_SSO_COOLDOWN_MS)

        var launched = false
        if (cfgAutoExternalSso && !inCooldown && targetUrl.isNotBlank() && !isRejectedGoogleAuthUrl(targetUrl)) {
            s.lastAutoSsoKey = key
            s.lastAutoSsoAt = now
            launched = try { (activity as? HomekeeperActivity)?.openAuthCustomTab(targetUrl, s.lastNonAuthUrl) == true } catch (_: Throwable) { false }
        }
        val msg = when {
            launched -> "Opened ${remHost.ifEmpty { key }} in Custom Tab"
            inCooldown -> "${providerLabel(effProvider)} sign-in held out of WebView — tap to open in Custom Tab"
            else -> "${providerLabel(effProvider)} sign-in runs in Custom Tab, never inside WebView"
        }
        emitAuthHint(s, url, msg, effProvider, launched, remHost)
        if (stopInPage) {
            try { s.view.stopLoading() } catch (_: Throwable) {}
            if (s.lastNonAuthUrl.isNotBlank() && s.lastNonAuthUrl != url && !isProviderAuthUrl(s.lastNonAuthUrl)) {
                try { loadWithHeaders(s.view, s.lastNonAuthUrl) } catch (_: Throwable) {}
            } else {
                try { s.view.loadUrl("about:blank") } catch (_: Throwable) {}
            }
        }
        return true
    }

    private fun applySettings(s: Surface) {
        val st = s.view.settings
        st.javaScriptEnabled = cfgJs
        st.domStorageEnabled = !s.isDataDoc
        @Suppress("DEPRECATION")
        try { st.databaseEnabled = !s.isDataDoc } catch (_: Throwable) {}
        st.allowFileAccess = false
        st.allowContentAccess = false
        st.allowFileAccessFromFileURLs = false
        st.allowUniversalAccessFromFileURLs = false
        st.mixedContentMode = if (!s.isDataDoc && cfgMixedCompat) {
            WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
        } else {
            WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }
        st.setSupportMultipleWindows(true)
        st.javaScriptCanOpenWindowsAutomatically = !cfgBlockPopups
        st.setSupportZoom(cfgZoomControls)
        st.builtInZoomControls = cfgZoomControls
        st.displayZoomControls = false
        st.textZoom = cfgTextZoom
        st.mediaPlaybackRequiresUserGesture = !cfgAutoplay
        try { st.safeBrowsingEnabled = cfgSafeBrowsing } catch (_: Throwable) {}
        @Suppress("DEPRECATION")
        if (Build.VERSION.SDK_INT >= 29) {
            try {
                st.forceDark = if (cfgForceDark) WebSettings.FORCE_DARK_ON else WebSettings.FORCE_DARK_OFF
            } catch (_: Throwable) {}
        }
        st.userAgentString = if (cfgDesktopUa) {
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        } else s.defaultUa
        CookieManager.getInstance().apply {
            setAcceptCookie(!s.isDataDoc)
            setAcceptThirdPartyCookies(s.view, !s.isDataDoc && cfgThirdPartyCookies)
        }
    }

    private fun push(o: JSONObject) {
        pageEval("(function(){try{if(window.DK&&DK.surface&&DK.surface.event)DK.surface.event(" + o.toString() + ")}catch(e){}})()")
    }

    private fun handToPage(url: String) {
        pageEval("(function(){try{if(window.DK&&DK.openWeb)DK.openWeb(" + JSONObject.quote(url) + ")}catch(e){}})()")
    }

    private fun state(s: Surface, extra: (JSONObject) -> Unit = {}) {
        val o = JSONObject()
        o.put("id", s.id)
        o.put("url", if (s.isDataDoc) "" else (s.view.url ?: ""))
        o.put("title", s.view.title ?: "")
        o.put("back", s.view.canGoBack())
        o.put("forward", s.view.canGoForward())
        extra(o)
        push(o)
    }

    private fun emitDownload(tabId: String, dlId: String, name: String, url: String, status: String, err: String?) {
        val ds = JSONObject().put("id", dlId).put("name", name).put("url", url).put("status", status)
        if (!err.isNullOrBlank()) ds.put("error", err)
        push(JSONObject().put("id", tabId).put("downloadState", ds))
    }

    private fun blocked(s: Surface, what: String) {
        push(JSONObject().put("id", s.id).put("blocked", what))
    }

    private fun savedPerm(origin: String, type: String): String? {
        return prefs.getString("$origin|$type", null)
    }

    private fun build(id: String, isDataDoc: Boolean): WebView {
        val wv = WebView(activity)
        val st = wv.settings
        st.javaScriptEnabled = true
        st.domStorageEnabled = !isDataDoc
        // Remote content and data:/HTML docs never read the phone: no file, content, or universal access.
        st.allowFileAccess = false
        st.allowContentAccess = false
        st.allowFileAccessFromFileURLs = false
        st.allowUniversalAccessFromFileURLs = false
        st.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        st.setSupportMultipleWindows(true)
        st.javaScriptCanOpenWindowsAutomatically = false
        st.setSupportZoom(true)
        st.builtInZoomControls = true
        st.displayZoomControls = false
        st.loadWithOverviewMode = true
        st.useWideViewPort = true
        st.mediaPlaybackRequiresUserGesture = true
        try { st.safeBrowsingEnabled = true } catch (_: Throwable) {}
        st.userAgentString = cleanUa(st.userAgentString)
        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, false)
        // No addJavascriptInterface here. Ever. See the class comment.

        val surface = { surfaces[id] }

        wv.setFindListener { activeMatchOrdinal, numberOfMatches, _ ->
            val o = JSONObject().put("id", id).put(
                "findMatch",
                JSONObject().put("active", activeMatchOrdinal).put("count", numberOfMatches)
            )
            push(o)
        }

        wv.setDownloadListener { url, _, contentDisposition, mimeType, _ ->
            val safeName = SurfaceGuard.sanitizeFilename(
                URLUtil.guessFileName(url ?: "", contentDisposition, mimeType),
                "download"
            )
            startDownload(id, url ?: "", safeName, mimeType)
        }

        wv.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val s = surface() ?: return true
                val target = request.url.toString()
                if (isDataDoc && target.startsWith("data:", ignoreCase = true) && SurfaceGuard.isSafeDataUri(target)) {
                    return false
                }
                val why = SurfaceGuard.refusal(target)
                if (why == null) {
                    if (isDataDoc) {
                        handToPage(target)
                        return true
                    }
                    if (request.isForMainFrame && maybeHandoffAuth(s, target, stopInPage = false)) {
                        return true
                    }
                    return false
                }
                if (request.isForMainFrame) blocked(s, why)
                return true
            }

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val scheme = (request.url.scheme ?: "").lowercase()
                if (isDataDoc && scheme != "data" && scheme != "about") {
                    return WebResourceResponse(
                        "text/plain", "utf-8", 403, "Blocked",
                        mapOf("Cache-Control" to "no-store"),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }
                // Subresources too: a public page must not reach the person's LAN or a local server.
                val host = request.url.host ?: return null
                if ((scheme == "http" || scheme == "https") && SurfaceGuard.isPrivateHost(host) && cfgLanShield) {
                    return WebResourceResponse(
                        "text/plain", "utf-8", 403, "Blocked",
                        mapOf("Cache-Control" to "no-store"),
                        ByteArrayInputStream(ByteArray(0))
                    )
                }
                return null
            }

            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
                surface()?.let { s ->
                    if (!url.isNullOrBlank() && (url.startsWith("https://") || url.startsWith("http://")) &&
                        !isProviderAuthUrl(url)) {
                        s.lastNonAuthUrl = url
                    }
                    state(s) { it.put("loading", true) }
                    maybeHandoffAuth(s, url, stopInPage = true)
                }
            }

            override fun onPageFinished(view: WebView, url: String?) {
                try { CookieManager.getInstance().flush() } catch (_: Throwable) {}
                surface()?.let { s ->
                    if (s.readerOn) toggleReaderCss(s, true)
                    state(s) { it.put("loading", false); it.put("progress", 100) }
                    val t = (view.title ?: "").lowercase()
                    if (isProviderAuthUrl(url) || t.contains("couldn't sign you in") || t.contains("couldn\u2019t sign you in")) {
                        maybeHandoffAuth(s, url ?: s.lastNonAuthUrl, stopInPage = true)
                    } else if (!url.isNullOrBlank() && (url.startsWith("https://") || url.startsWith("http://"))) {
                        s.lastNonAuthUrl = url
                        clearAuthHint(s)
                    }
                }
            }

            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
                surface()?.let { s -> state(s) }
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
                if (!request.isForMainFrame) return
                surface()?.let { s ->
                    val o = JSONObject()
                    o.put("id", s.id)
                    o.put("error", error.description?.toString() ?: "load failed")
                    o.put("url", request.url.toString())
                    push(o)
                }
            }
        }

        wv.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(view: WebView, newProgress: Int) {
                val s = surface() ?: return
                val step = newProgress / 10 * 10
                if (step == s.lastProgress) return
                s.lastProgress = step
                state(s) { it.put("loading", newProgress < 100); it.put("progress", newProgress) }
            }

            override fun onReceivedTitle(view: WebView, title: String?) {
                surface()?.let { s ->
                    state(s)
                    val tl = (title ?: "").lowercase()
                    if (tl.contains("couldn't sign you in") || tl.contains("couldn\u2019t sign you in")) {
                        emitAuthHint(s, view.url, "Google blocks sign-in inside embedded WebViews")
                    }
                }
            }

            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
                if (!isUserGesture) return false
                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
                val tmp = WebView(activity)
                var handed = false
                val hand = { u: String? ->
                    if (!handed && !u.isNullOrEmpty() && u != "about:blank") {
                        handed = true
                        val cur = surface()
                        val safeU = WebSurfaces.resolveExternalAuthUrl(u, cur?.lastNonAuthUrl)
                        val isAuthPopup = isProviderAuthUrl(u) || isRememberedAuthHost(u)
                        if (isAuthPopup && cur != null) {
                            maybeHandoffAuth(cur, safeU.ifBlank { u }, stopInPage = false)
                        } else {
                            handToPage(u)
                        }
                        tmp.post { try { tmp.destroy() } catch (_: Throwable) {} }
                    }
                }
                tmp.webViewClient = object : WebViewClient() {
                    override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { hand(r.url.toString()); return true }
                    override fun onPageStarted(v: WebView, url: String?, favicon: Bitmap?) { v.stopLoading(); hand(url) }
                }
                transport.webView = tmp
                resultMsg.sendToTarget()
                return true
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                if (isDataDoc || cfgPermFiles == "deny") {
                    filePathCallback?.onReceiveValue(null)
                    return true
                }
                val hk = activity as? HomekeeperActivity
                return if (hk != null) {
                    hk.launchChooser(filePathCallback, fileChooserParams)
                } else {
                    filePathCallback?.onReceiveValue(null)
                    true
                }
            }

            override fun onPermissionRequest(request: PermissionRequest) {
                if (isDataDoc) { request.deny(); return }
                val origin = request.origin?.toString() ?: ""
                val types = ArrayList<String>()
                for (r in request.resources) {
                    when (r) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> types.add("camera")
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> types.add("microphone")
                        PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID -> types.add("protected_media")
                    }
                }
                if (types.isEmpty()) { request.deny(); return }
                // Check global denies and per-origin stored choices first; default is always DENY until user approves
                if (types.contains("camera") && cfgPermCamera == "deny") { request.deny(); return }
                if (types.contains("microphone") && cfgPermMic == "deny") { request.deny(); return }
                val reqId = "perm_${permSeq.getAndIncrement()}"
                pendingPerms[reqId] = PendingPerm(id, origin, types, webReq = request)
                val allSavedAllow = types.all { savedPerm(origin, it) == "allow" }
                val anySavedDeny = types.any { savedPerm(origin, it) == "deny" }
                if (anySavedDeny) { replyPermission(reqId, false, false); return }
                if (allSavedAllow) { replyPermission(reqId, true, false); return }
                val pr = JSONObject()
                    .put("reqId", reqId)
                    .put("origin", origin)
                    .put("types", org.json.JSONArray(types))
                push(JSONObject().put("id", id).put("permPrompt", pr))
            }

            override fun onPermissionRequestCanceled(request: PermissionRequest) {
                pendingPerms.entries.removeIf { it.value.webReq === request }
            }

            override fun onGeolocationPermissionsShowPrompt(origin: String?, callback: GeolocationPermissions.Callback?) {
                if (isDataDoc || callback == null || origin.isNullOrBlank()) {
                    callback?.invoke(origin ?: "", false, false)
                    return
                }
                if (cfgPermGeo == "deny") { callback.invoke(origin, false, false); return }
                val saved = savedPerm(origin, "location")
                val reqId = "perm_${permSeq.getAndIncrement()}"
                pendingPerms[reqId] = PendingPerm(id, origin, listOf("location"), geoCb = callback)
                if (saved == "deny") { replyPermission(reqId, false, false); return }
                if (saved == "allow") { replyPermission(reqId, true, false); return }
                val pr = JSONObject()
                    .put("reqId", reqId)
                    .put("origin", origin)
                    .put("types", org.json.JSONArray(listOf("location")))
                push(JSONObject().put("id", id).put("permPrompt", pr))
            }

            override fun onGeolocationPermissionsHidePrompt() {
                pendingPerms.entries.removeIf { it.value.id == id && it.value.geoCb != null }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                (activity as? HomekeeperActivity)?.showCustomFullscreen(view, callback)
                    ?: callback?.onCustomViewHidden()
            }

            override fun onHideCustomView() {
                (activity as? HomekeeperActivity)?.hideCustomFullscreen()
            }
        }
        return wv
    }
}
