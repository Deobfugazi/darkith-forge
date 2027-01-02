package com.darkith.transliaison

import android.Manifest
import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.InputType
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import com.darkith.transliaison.core.AlertBridge
import com.darkith.transliaison.core.AlertBus
import com.darkith.transliaison.core.AlertSurface
import com.darkith.transliaison.core.PendingPump
import com.darkith.transliaison.core.Watchdog
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.net.URLDecoder

class HomekeeperActivity : Activity() {
    companion object {
        const val ACTION_INSTALL_UPDATE_APK = "com.darkith.transliaison.INSTALL_UPDATE_APK"
        const val EXTRA_APK_PATH = "apk_path"
    }

    lateinit var webView: WebView
    private lateinit var root: FrameLayout
    /** One WebView per web tab; created on first use, drawn over the shell, owned by the page's tab strip. */
    val surfaces: WebSurfaces by lazy { WebSurfaces(this, root) { js -> webView.evaluateJavascript(js, null) } }
    private var progressBar: ProgressBar? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private val FILE_CHOOSER_RESULT_CODE = 1
    private val WEB_PERM_REQ_CODE = 207
    private var pendingWebPermCallback: ((Boolean) -> Unit)? = null
    private var alerts: AlertSurface? = null
    private var customView: View? = null
    private var customViewCb: WebChromeClient.CustomViewCallback? = null
    private var systemBarsVisible: Boolean = true

    /** Set by DeviceBridge before a startActivityForResult call: (resultId, outputPath). */
    var pendingDeviceIntent: Pair<String, String>? = null

    fun setSystemBars(visible: Boolean) {
        systemBarsVisible = visible
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val c = window.insetsController
                if (c != null) {
                    if (visible) {
                        c.show(android.view.WindowInsets.Type.statusBars() or android.view.WindowInsets.Type.navigationBars())
                    } else {
                        c.systemBarsBehavior = android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                        c.hide(android.view.WindowInsets.Type.statusBars() or android.view.WindowInsets.Type.navigationBars())
                    }
                }
            } else {
                @Suppress("DEPRECATION")
                window.decorView.systemUiVisibility = if (visible) {
                    View.SYSTEM_UI_FLAG_VISIBLE
                } else {
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                        View.SYSTEM_UI_FLAG_FULLSCREEN or
                        View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                        View.SYSTEM_UI_FLAG_LAYOUT_STABLE or
                        View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                        View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                }
            }
        } catch (_: Throwable) {}
    }

    fun showCustomFullscreen(view: View?, cb: WebChromeClient.CustomViewCallback?) {
        if (view == null) { cb?.onCustomViewHidden(); return }
        if (customView != null) { hideCustomFullscreen() }
        customView = view
        customViewCb = cb
        view.setBackgroundColor(Color.BLACK)
        root.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        view.bringToFront()
        setSystemBars(false)
    }

    fun hideCustomFullscreen(): Boolean {
        val v = customView ?: return false
        customView = null
        val cb = customViewCb
        customViewCb = null
        try { root.removeView(v) } catch (_: Throwable) {}
        try { cb?.onCustomViewHidden() } catch (_: Throwable) {}
        if (systemBarsVisible) setSystemBars(true)
        return true
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        CrashGuard.install(this) // boot failures are recorded to /sdcard/Darkith/logs
        // The Homekeeper is the launcher, so it owns the boot-safety steps MainActivity used to run
        // (best-effort: a failure here must never take the surface down).
        try { AegisCircuitBreaker.checkAndRollback(this) } catch (_: Throwable) {}
        try { ProgressLedger.start(this) } catch (_: Throwable) {}

        // VFS: "All files access" on Android 11+, runtime permissions below that
        askAllFiles()

        // M-11: read ApplicationExitInfo on boot for 4GB discipline
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            try {
                val am = getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
                am.getHistoricalProcessExitReasons(packageName, 0, 1).forEach { exitInfo ->
                    val desc = exitInfo.description ?: ""
                    if (desc.contains("MemoryLimiter", ignoreCase = true)) {
                        try {
                            File("/sdcard/Darkith/constraints/4gb_ledger.jsonl").appendText(
                                "{\"event\":\"memory_pressure\",\"exit_info\":\"$desc\",\"ts\":${System.currentTimeMillis()}}\n"
                            )
                        } catch (_: Exception) {}
                    }
                }
            } catch (e: Exception) { android.util.Log.w("Darkith", "exit-info telemetry read failed", e) }
        }

        try {
            val serviceIntent = Intent(this, AegisReaper::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                startForegroundService(serviceIntent)
            } else {
                startService(serviceIntent)
            }
        } catch (e: Exception) { android.util.Log.w("Darkith", "AegisReaper service start failed", e) }

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#050505"))
            settings.javaScriptEnabled = true
            settings.allowFileAccess = true
            settings.domStorageEnabled = true
            settings.allowContentAccess = true
            settings.mediaPlaybackRequiresUserGesture = false
            WebView.setWebContentsDebuggingEnabled(false)
            attachSovereignDownloadHandler(this, this@HomekeeperActivity)

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest
                ): Boolean {
                    val target = request.url?.toString() ?: return false
                    if (target.startsWith("file:///android_asset/") ||
                        target.startsWith("aegis://") ||
                        target == "about:blank" ||
                        target.startsWith("data:") ||
                        target.startsWith("blob:")) {
                        return false
                    }
                    if (target.startsWith("http://", ignoreCase = true) || target.startsWith("https://", ignoreCase = true)) {
                        if (request.isForMainFrame) {
                            if (WebSurfaces.isProviderAuthUrl(target) || surfaces.isRememberedAuthHost(target)) {
                                if (!openAuthCustomTab(target, null)) {
                                    showBrowser(target)
                                }
                            } else {
                                showBrowser(target)
                            }
                        }
                        return true
                    }
                    return false
                }

                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val url = request.url.toString()
                    if (url.startsWith("aegis://fs/")) {
                        return try {
                            val path = URLDecoder.decode(url.replace("aegis://fs/", "/sdcard/"), "UTF-8")
                            val file = File(path)
                            if (file.exists() && file.isFile) {
                                WebResourceResponse(getMimeType(path), "UTF-8", FileInputStream(file))
                            } else null
                        } catch (e: Exception) { null }
                    }
                    return super.shouldInterceptRequest(view, request)
                }

                // A URL that arrived before the page booted is replayed once it has loaded.
                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    this@HomekeeperActivity.deliverPendingWeb()
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    webView: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?
                ): Boolean {
                    return this@HomekeeperActivity.launchChooser(callback, fileChooserParams)
                }
                override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                    this@HomekeeperActivity.showCustomFullscreen(view, callback)
                }
                override fun onHideCustomView() {
                    this@HomekeeperActivity.hideCustomFullscreen()
                }
            }

            val hkBridge = HomekeeperBridge(this@HomekeeperActivity)
            addJavascriptInterface(hkBridge, "darkith")
            addJavascriptInterface(DryRunBridge(hkBridge), "darkithDry")
            addJavascriptInterface(AlertBridge(this@HomekeeperActivity), "alert")
            addJavascriptInterface(DefaultsBridge(this@HomekeeperActivity), "darkithDefaults")
            loadUrl("file:///android_asset/homekeeper.html")
        }

        root = FrameLayout(this)
        root.addView(
            webView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        )
        setContentView(root)

        DefaultsBridge.webUrlOf(intent)?.let { u ->
            val isAuth = WebSurfaces.isProviderAuthUrl(u) || surfaces.isRememberedAuthHost(u)
            if (!isAuth || !openAuthCustomTab(u, null)) {
                DefaultsBridge.pendingUrl = u
            }
        }
        handleInstallUpdateIntent(intent)
        alerts = AlertSurface.attachTo(this)
        Watchdog.start(this)
        // Start the decision timer. Without this, Pending never sweeps and a missed alert
        // sits open forever — the backlog DecisionProtocol exists to prevent.
        PendingPump.start()
    }

    // ------------------------------------------------------------------ permissions
    fun askAllFiles() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if (!android.os.Environment.isExternalStorageManager()) {
                try {
                    val intent = Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION)
                    intent.addCategory("android.intent.category.DEFAULT")
                    intent.data = Uri.parse("package:$packageName")
                    startActivity(intent)
                } catch (e: Exception) {
                    try {
                        startActivity(Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION))
                    } catch (e2: Exception) { android.util.Log.w("Darkith", "all-files permission intent failed", e2) }
                }
            }
        } else {
            requestPermissions(
                arrayOf(Manifest.permission.READ_EXTERNAL_STORAGE, Manifest.permission.WRITE_EXTERNAL_STORAGE),
                100
            )
        }
    }

    /** Check and request Android runtime permissions on behalf of a user-approved WebView origin. */
    fun ensureRuntimePermissions(perms: Array<String>, onDone: (Boolean) -> Unit) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            onDone(true)
            return
        }
        val missing = perms.filter { checkSelfPermission(it) != android.content.pm.PackageManager.PERMISSION_GRANTED }
        if (missing.isEmpty()) {
            onDone(true)
            return
        }
        pendingWebPermCallback?.invoke(false)
        pendingWebPermCallback = onDone
        try {
            requestPermissions(missing.toTypedArray(), WEB_PERM_REQ_CODE)
        } catch (_: Throwable) {
            pendingWebPermCallback = null
            onDone(false)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        if (requestCode == WEB_PERM_REQ_CODE) {
            val cb = pendingWebPermCallback
            pendingWebPermCallback = null
            val ok = grantResults.isNotEmpty() && grantResults.all { it == android.content.pm.PackageManager.PERMISSION_GRANTED }
            cb?.invoke(ok)
            return
        }
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    }

    // ------------------------------------------------------------------ file chooser (the picker fix)
    // WebView hands us acceptTypes = [""] when the input has no accept attribute, and raw
    // extensions like ".apk" when it does. Neither is a valid MIME type. Only trust real MIME types.
    private fun resolveMimes(accept: Array<String>?): List<String> {
        val out = LinkedHashSet<String>()
        if (accept != null) {
            for (raw in accept) {
                for (part in raw.split(",")) {
                    val t = part.trim().lowercase()
                    if (t.isEmpty()) continue
                    if (t.startsWith(".") || !t.contains("/")) return emptyList()
                    out.add(t)
                }
            }
        }
        if (out.contains("*/*")) return emptyList()
        return out.toList()
    }

    fun launchChooser(callback: ValueCallback<Array<Uri>>?, params: WebChromeClient.FileChooserParams?): Boolean {
        this.filePathCallback?.onReceiveValue(null)
        this.filePathCallback = callback

        val intent = Intent(Intent.ACTION_GET_CONTENT)
        intent.addCategory(Intent.CATEGORY_OPENABLE)
        intent.type = "*/*"

        val mimes = resolveMimes(params?.acceptTypes)
        if (mimes.size == 1) {
            intent.type = mimes[0]
        } else if (mimes.size > 1) {
            intent.putExtra(Intent.EXTRA_MIME_TYPES, mimes.toTypedArray())
        }
        if (params != null && params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
        }

        return try {
            startActivityForResult(Intent.createChooser(intent, "Select file"), FILE_CHOOSER_RESULT_CODE)
            true
        } catch (e: Exception) {
            this.filePathCallback = null
            callback?.onReceiveValue(null)
            true
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == FILE_CHOOSER_RESULT_CODE) {
            val cb = this.filePathCallback
            this.filePathCallback = null
            if (cb != null) {
                var results: Array<Uri>? = null
                if (resultCode == RESULT_OK && data != null) {
                    results = WebChromeClient.FileChooserParams.parseResult(resultCode, data)
                }
                cb.onReceiveValue(results)
            }
            return
        }

        // DeviceBridge families (camera capture / image pick) answer through deliver().
        if (requestCode == DeviceBridge.REQ_CAMERA || requestCode == DeviceBridge.REQ_PICK_IMAGE) {
            val pending = this.pendingDeviceIntent
            this.pendingDeviceIntent = null
            if (pending != null) {
                val (id, outPath) = pending
                val payload = when {
                    resultCode != RESULT_OK -> "ERROR: cancelled"
                    requestCode == DeviceBridge.REQ_CAMERA -> {
                        val f = java.io.File(outPath)
                        if (f.exists() && f.length() > 0) {
                            org.json.JSONObject().apply {
                                put("path", f.absolutePath)
                                put("bytes", f.length())
                                put("mime", "image/jpeg")
                            }.toString()
                        } else "ERROR: no image written"
                    }
                    else -> {
                        val uri = data?.data
                        if (uri == null) "ERROR: no image returned" else {
                            org.json.JSONObject().apply {
                                put("uri", uri.toString())
                                put("path", uriToPath(uri))
                            }.toString()
                        }
                    }
                }
                DeviceBridge.deliver(id, payload)
            }
            return
        }

        if (requestCode == DefaultsBridge.REQ_ROLE) {
            try { webView.evaluateJavascript("(window.hkDefaultsChanged?window.hkDefaultsChanged():false)", null) } catch (_: Throwable) {}
            return
        }

        super.onActivityResult(requestCode, resultCode, data)
    }

    /** Best-effort real path for a content:// uri so the file manager can act on it. */
    private fun uriToPath(uri: Uri): String = try {
        val proj = arrayOf(android.provider.MediaStore.MediaColumns.DATA)
        contentResolver.query(uri, proj, null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) ?: "" else ""
        } ?: ""
    } catch (e: Exception) { "" }

    // ------------------------------------------------------------------ native browser overlay
    private fun dp(n: Int): Int = (n * resources.displayMetrics.density + 0.5f).toInt()

    private fun toolButton(label: String, onTap: () -> Unit): TextView {
        val t = TextView(this)
        t.text = label
        t.textSize = 20f
        t.gravity = Gravity.CENTER
        t.setTextColor(Color.parseColor("#5cc8ff"))
        t.minWidth = dp(44)
        t.minHeight = dp(44)
        t.setOnClickListener { onTap() }
        return t
    }

    /* ── ONE BROWSER ─────────────────────────────────────────────────────────────
     * This file used to build a SECOND browser: a native LinearLayout with its own
     * EditText address bar, its own ◀ ▶ ↻ ★ ↗ ✕ toolbar and its own WebView, layered
     * over the shell. That is the "static fixed window old browser" the Operator kept
     * landing in - a URL opened from DiamondKeep or the drawer rendered in the native
     * overlay while every other page rendered in the in-page viewer, so the app had two
     * browsers that could not agree.
     *
     * The overlay is gone. showBrowser() now forwards the URL to the page's single
     * browser (DK.openWeb -> DK.mountFrame), which is the same layer every app uses.
     * There is no address bar in Kotlin any more, no second WebView, and nothing to
     * diverge. If the page has not booted yet the URL is queued and replayed once it
     * has, so a cold start cannot silently swallow it.
     */
    @Volatile private var pendingWebUrl: String? = null

    fun showBrowser(input: String?) {
        val u = (input ?: "").trim()
        if (u.isEmpty()) return
        pendingWebUrl = u
        deliverPendingWeb()
    }

    private fun deliverPendingWeb() {
        val u = pendingWebUrl ?: return
        val js = "(function(){try{var u=" + JSONObject.quote(u) + ";" +
                 "if(window.DK&&typeof DK.openWeb==='function'){var r=DK.openWeb(u);" +
                 "if(r&&r.ok){window.__dkPendingWeb=null;return 'ok';}" +
                 "if(r&&r.err&&r.err!=='browser not ready'){window.__dkPendingWeb=null;return 'refused:'+r.err;}}" +
                 "window.__dkPendingWeb=u;return 'queued';}catch(e){return 'err:'+e}})()"
        runOnUiThread {
            try {
                webView.evaluateJavascript(js) { res ->
                    if (res != null && (res.contains("\"ok\"") || res.contains("refused:"))) pendingWebUrl = null
                }
            } catch (_: Exception) { /* the page will replay it on boot */ }
        }
    }

    fun hideBrowser() {
        // Nothing to hide: the in-page browser closes with the viewer.
        runOnUiThread {
            try { webView.evaluateJavascript("(function(){var v=document.getElementById('viewer');if(v)v.classList.remove('on');return 1})()", null) }
            catch (_: Exception) {}
        }
    }

    // ------------------------------------------------------------------ lifecycle
    @Deprecated("legacy back handling")
    override fun onPause() { super.onPause(); try { surfaces.pauseAll() } catch (_: Throwable) {} }
    override fun onResume() {
        super.onResume()
        try { surfaces.resumeAll(); surfaces.onHostResume() } catch (_: Throwable) {}
        try { webView.evaluateJavascript("(window.hkDefaultsChanged?window.hkDefaultsChanged():false)", null) } catch (_: Throwable) {}
    }

    /** True while the system's chosen Home app is this app. A Home app that finish()es is relaunched at once by the system. */
    private fun isDefaultHome(): Boolean = try {
        val r = packageManager.resolveActivity(
            Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME), android.content.pm.PackageManager.MATCH_DEFAULT_ONLY)
        r?.activityInfo?.packageName == packageName
    } catch (_: Throwable) { false }

    /**
     * Build an external Custom Tab / real-browser Intent that excludes HomekeeperActivity (prevents ROLE_BROWSER self-loop)
     * and normalizes dead/WebView-bound Google sign-in URLs so Chrome never hits HTTP 400.
     * Note: launching a Custom Tab from an Activity intentionally omits FLAG_ACTIVITY_NEW_TASK so Back returns
     * cleanly to Homekeeper instead of stranding a separate Chrome task in Recents.
     */
    fun buildExternalBrowserIntent(rawUrl: String?, useNewTask: Boolean = false): Pair<Intent?, String?> {
        val cleaned = WebSurfaces.resolveExternalAuthUrl(rawUrl, null).ifBlank { (rawUrl ?: "").trim() }
        if (cleaned.isEmpty()) return null to "ERROR: empty url"
        val uri = try { Uri.parse(cleaned) } catch (_: Throwable) { return null to "ERROR: invalid url" }
        val scheme = (uri.scheme ?: "").lowercase()
        if (scheme != "http" && scheme != "https") return null to "ERROR: unsupported url scheme"
        val view = Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE)
        val others = try {
            packageManager.queryIntentActivities(view, android.content.pm.PackageManager.MATCH_ALL)
                .filter { it.activityInfo != null && it.activityInfo.packageName != packageName }
        } catch (_: Throwable) { emptyList() }
        if (others.isEmpty()) return null to "ERROR: no other browser installed to open this link"

        fun makeCustomTab(pkg: String?): Intent {
            val extras = Bundle()
            extras.putBinder("android.support.customtabs.extra.SESSION", null)
            return Intent(Intent.ACTION_VIEW, uri)
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .putExtras(extras)
                .putExtra("android.support.customtabs.extra.TOOLBAR_COLOR", Color.parseColor("#0A0C13"))
                .putExtra("android.support.customtabs.extra.ENABLE_URLBAR_HIDING", true)
                .putExtra("android.support.customtabs.extra.TITLE_VISIBILITY", 1)
                .apply {
                    if (useNewTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (!pkg.isNullOrBlank()) `package` = pkg
                }
        }

        val preferred = listOf(
            "com.android.chrome",
            "com.chrome.beta",
            "com.chrome.dev",
            "com.brave.browser",
            "com.opera.browser",
            "org.mozilla.firefox",
            "mark.via.gp"
        )
        val pkgs = others.mapNotNull { it.activityInfo?.packageName }.distinct()
        val ctPkg = preferred.firstOrNull { pkg ->
            pkgs.contains(pkg) && try {
                packageManager.resolveService(
                    Intent("android.support.customtabs.action.CustomTabsService").setPackage(pkg), 0
                ) != null
            } catch (_: Throwable) { false }
        } ?: pkgs.firstOrNull { pkg ->
            try {
                packageManager.resolveService(
                    Intent("android.support.customtabs.action.CustomTabsService").setPackage(pkg), 0
                ) != null
            } catch (_: Throwable) { false }
        }

        val target: Intent = when {
            ctPkg != null -> makeCustomTab(ctPkg)
            others.size == 1 -> {
                val ai = others[0].activityInfo
                Intent(view).setClassName(ai.packageName, ai.name).apply {
                    if (useNewTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
            }
            else -> {
                val me = android.content.ComponentName(this, HomekeeperActivity::class.java)
                Intent.createChooser(makeCustomTab(null), "Open with")
                    .putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, arrayOf(me))
                    .apply { if (useNewTask) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
            }
        }
        return target to null
    }

    /** Launch an external Custom Tab directly from UI/WebSurfaces for Google/OAuth SSO flows. */
    fun openAuthCustomTab(rawUrl: String?, fallbackUrl: String? = null): Boolean {
        val safeUrl = WebSurfaces.resolveExternalAuthUrl(rawUrl, fallbackUrl)
        if (safeUrl.isBlank() || WebSurfaces.isRejectedGoogleAuthUrl(safeUrl)) return false
        val (target, _) = buildExternalBrowserIntent(safeUrl, useNewTask = false)
        if (target == null) return false
        return try {
            runOnUiThread {
                try { startActivity(target) } catch (_: Throwable) {}
            }
            true
        } catch (_: Throwable) { false }
    }

    private fun handleInstallUpdateIntent(intent: Intent?): Boolean {
        if (intent == null || intent.action != ACTION_INSTALL_UPDATE_APK) return false
        val raw = intent.getStringExtra(EXTRA_APK_PATH)?.trim().orEmpty()
        if (raw.isEmpty() || !raw.endsWith(".apk", ignoreCase = true)) return false
        val file = try { File(raw).canonicalFile } catch (_: Throwable) { return false }
        if (!file.isFile) return false
        val path = file.absolutePath
        val allowed = path.startsWith("/sdcard/") || path.startsWith("/storage/emulated/") ||
            path.startsWith(filesDir.canonicalPath) ||
            (getExternalFilesDir(null)?.canonicalPath?.let { path.startsWith(it) } == true)
        if (!allowed) return false
        Thread { ApkInstaller(this@HomekeeperActivity).install(file) }.start()
        return true
    }

    /** HOME key while already running: unwind to the home screen. A web link from another app: open it in the Homekeeper browser. */
    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (handleInstallUpdateIntent(intent)) return
        val url = DefaultsBridge.webUrlOf(intent)
        if (url != null) {
            DefaultsBridge.pendingUrl = null
            if (WebSurfaces.isProviderAuthUrl(url) || surfaces.isRememberedAuthHost(url)) {
                if (openAuthCustomTab(url, null)) return
                if (WebSurfaces.isProviderAuthUrl(url)) {
                    val errMsg = buildExternalBrowserIntent(url, useNewTask = false).second ?: "ERROR: no other browser installed to open this link"
                    webView.evaluateJavascript("(window.UI&&UI.toast&&UI.toast(" + org.json.JSONObject.quote(errMsg) + "))", null)
                    return
                }
            }
            // Prevent Chrome Custom Tab's "Open in Darkith browser" from bouncing straight back into Chrome.
            try { surfaces.suppressAutoSso(15_000L) } catch (_: Throwable) {}
            webView.evaluateJavascript("(window.hkOpenUrl?window.hkOpenUrl(" + org.json.JSONObject.quote(url) + "):false)", null)
        } else if (intent != null && intent.hasCategory(Intent.CATEGORY_HOME)) {
            webView.evaluateJavascript("(window.hkHome?window.hkHome():false)", null)
        }
    }

    override fun onBackPressed() {
        if (hideCustomFullscreen()) return
        webView.evaluateJavascript("(window.hkBack?window.hkBack():false)") { v ->
            // At the top of the shell: a Home app stays put (finish() would make the system relaunch it, a visible restart).
            if (v != "true" && !isDefaultHome()) finish()
        }
    }

    private fun getMimeType(path: String): String {
        return when {
            path.endsWith(".html") || path.endsWith(".htm") -> "text/html"
            path.endsWith(".js") -> "application/javascript"
            path.endsWith(".css") -> "text/css"
            path.endsWith(".json") -> "application/json"
            path.endsWith(".svg") -> "image/svg+xml"
            path.endsWith(".png") -> "image/png"
            path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
            else -> "application/octet-stream"
        }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_RUNNING_LOW) {
            webView.post {
                webView.evaluateJavascript("window.triggerMemoryYield && window.triggerMemoryYield()", null)
            }
        }
    }

    override fun onDestroy() {
        try { surfaces.closeAll() } catch (_: Throwable) {}
        alerts?.let { AlertBus.detach(it); it.detachAll() }
        alerts = null
        PendingPump.stop()
        super.onDestroy()
    }
}
