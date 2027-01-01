package com.darkith.transliaison

import android.content.ClipData
import com.darkith.transliaison.core.NativeForgeBuilder
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

class HomekeeperBridge(private val host: HomekeeperActivity) {
    companion object {
        const val MAX_TEXT: Long = 3L * 1024L * 1024L
        const val VERSION = "hk-bridge-53"
        private const val HIST_MAX = 200
        private val shellCwd = java.util.concurrent.atomic.AtomicReference(
            Environment.getExternalStorageDirectory().absolutePath)
        private val shellEnvExtra = java.util.concurrent.ConcurrentHashMap<String, String>()
        private val shellHist = java.util.Collections.synchronizedList(ArrayList<String>())
    }

    private fun norm(p: String?): String {
        var s = (p ?: "").trim()
        if (s.startsWith("aegis://fs")) s = "/sdcard/" + s.removePrefix("aegis://fs").trimStart('/')
        if (s.startsWith("file://")) s = Uri.decode(s.removePrefix("file://"))
        if (s.isEmpty()) s = "/sdcard/"
        if (!s.startsWith("/")) s = "/sdcard/" + s
        return s
    }
    private fun err(e: Throwable): String = "ERROR: " + (e.message ?: e.javaClass.simpleName)

    @JavascriptInterface fun version(): String = VERSION

    /** The installed package's real version, read from the APK itself — never guessed. */
    @JavascriptInterface fun apkVersion(): String = try {
        val pi = host.packageManager.getPackageInfo(host.packageName, 0)
        val code = if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else pi.versionCode.toLong()
        "bridge=$VERSION pkg=${pi.versionName} ($code)"
    } catch (e: Exception) { "bridge=$VERSION pkg=UNKNOWN (${e.message})" }
    @JavascriptInterface fun storageGranted(): Boolean = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager() else true
    @JavascriptInterface fun requestStorage(): String { DryRun.ui(host, "requestStorage", "askAllFiles") { host.askAllFiles() }; return "OK" }

    /** NT XXI-A canonical typed file listing router: fsList(null) returns roots; fsList(path) lists dir or describes file. */
    @JavascriptInterface fun fsList(path: String?): String {
        return try {
            val raw = path?.trim()
            if (raw.isNullOrEmpty()) {
                val roots = JSONArray()
                val seen = LinkedHashSet<String>()
                seen.add(Environment.getExternalStorageDirectory().absolutePath)
                host.getExternalFilesDirs(null).forEach { it?.let { f -> seen.add(f.absolutePath) } }
                seen.forEach { p ->
                    val f = File(p)
                    roots.put(JSONObject().apply {
                        put("name", f.name.ifEmpty { p })
                        put("path", p)
                        put("type", "root")
                        put("bytes", 0L)
                        put("mtime", f.lastModified())
                    })
                }
                return JSONObject().apply {
                    put("ok", true); put("kind", "root"); put("entries", roots); put("error", JSONObject.NULL)
                }.toString()
            }
            val f = File(norm(raw))
            if (!f.exists()) {
                return JSONObject().apply {
                    put("ok", false); put("kind", "file"); put("entries", JSONArray()); put("error", "ERROR: not found")
                }.toString()
            }
            if (!f.isDirectory) {
                val arr = JSONArray().put(JSONObject().apply {
                    put("name", f.name); put("path", f.absolutePath); put("type", "file"); put("bytes", f.length()); put("mtime", f.lastModified())
                })
                return JSONObject().apply {
                    put("ok", true); put("kind", "file"); put("entries", arr); put("error", JSONObject.NULL)
                }.toString()
            }
            val arr = JSONArray()
            f.listFiles()?.sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))?.forEach { itF ->
                arr.put(JSONObject().apply {
                    put("name", itF.name); put("path", itF.absolutePath); put("type", if (itF.isDirectory) "dir" else "file"); put("bytes", if (itF.isDirectory) 0L else itF.length()); put("mtime", itF.lastModified())
                })
            }
            JSONObject().apply {
                put("ok", true); put("kind", "dir"); put("entries", arr); put("error", JSONObject.NULL)
            }.toString()
        } catch (e: Throwable) {
            JSONObject().apply {
                put("ok", false); put("kind", "dir"); put("entries", JSONArray()); put("error", err(e))
            }.toString()
        }
    }

    @JavascriptInterface fun fileList(path: String?): String {
        return try {
            val d = File(norm(path))
            if (!d.exists()) "ERROR: not found" else if (!d.isDirectory) "ERROR: not a folder" else {
                val arr = JSONArray()
                d.listFiles()?.sortedWith(compareBy({ !it.isDirectory }, { it.name.lowercase() }))?.forEach { f ->
                    arr.put(JSONObject().apply { put("name", f.name); put("type", if (f.isDirectory) "dir" else "file"); put("bytes", if (f.isDirectory) 0L else f.length()); put("mtime", f.lastModified()) })
                }
                arr.toString()
            }
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface fun fileRead(path: String?): String {
        return try {
            val f = File(norm(path))
            if (!f.exists()) return "ERROR: not found"
            if (f.isDirectory) return "ERROR: is a folder"
            if (f.length() > MAX_TEXT) return "ERROR: too large"
            val bytes = f.readBytes()
            if (bytes.size >= 4) {
                val b0 = bytes[0].toInt() and 0xFF; val b1 = bytes[1].toInt() and 0xFF; val b2 = bytes[2].toInt() and 0xFF
                if ((b0 == 0x50 && b1 == 0x4B) || (b0 == 0x64 && b1 == 0x65 && b2 == 0x78) || (b0 == 0x30 && b1 == 0x82)) return "ERROR: BINARY_REFUSAL"
            }
            String(bytes, Charsets.UTF_8)
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface fun fileWrite(path: String?, content: String?): String {
        return try {
            val f = File(norm(path))
            if (f.isDirectory) "ERROR: is a folder" else { f.parentFile?.mkdirs(); f.writeText(content ?: "", Charsets.UTF_8); "OK" }
        } catch (e: Throwable) { err(e) }
    }
    @JavascriptInterface fun fileDirs(path: String?): String = try { val d = File(norm(path)); if (d.isDirectory || d.mkdirs()) "OK" else "ERROR: mkdir failed" } catch (e: Throwable) { err(e) }
    /** Same contract as DarkithBridge.fileRoots: U+0001-joined absolute roots, SD card first (SPI-8). */
    @JavascriptInterface fun fileRoots(): String = try {
        val r = mutableListOf<String>()
        r.add(Environment.getExternalStorageDirectory().absolutePath)
        host.getExternalFilesDirs(null).forEach { it?.let { f -> r.add(f.absolutePath) } }
        r.distinct().joinToString("\u0001")
    } catch (e: Throwable) { "" }
    @JavascriptInterface fun fileMove(src: String?, dst: String?): String = try { val s = File(norm(src)); val d = File(norm(dst)); if (s.renameTo(d)) "OK" else "ERROR: move failed" } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun fileCopy(src: String?, dst: String?): String = try { val s = File(norm(src)); val d = File(norm(dst)); s.copyTo(d, overwrite = true); "OK" } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun fileDelete(path: String?): String = try { val f = File(norm(path)); if (f.deleteRecursively()) "OK" else "ERROR: delete failed" } catch (e: Throwable) { err(e) }

    @JavascriptInterface fun fileStat(path: String?): String = try {
        val f = File(norm(path))
        if (!f.exists()) "ERROR: not found" else JSONObject().apply {
            put("name", f.name); put("path", f.path); put("type", if (f.isDirectory) "dir" else "file"); put("bytes", if (f.isDirectory) 0L else f.length()); put("mtime", f.lastModified())
        }.toString()
    } catch (e: Throwable) { err(e) }

    /* SPI-8: the home is the SD card. filesDir is app-private, so `cd ~` there
     * lands in an empty directory and every relative path misses the repo.
     * Fall back to filesDir only when shared storage is genuinely unwritable. */
    private val shellHome: String by lazy {
        val sd = java.io.File(Environment.getExternalStorageDirectory(), "Darkith")
        try {
            if (sd.isDirectory || sd.mkdirs()) sd.absolutePath else host.filesDir.absolutePath
        } catch (e: Throwable) { host.filesDir.absolutePath }
    }

    // ---- persistent shell session: one session, one surface (omega principle) ----
    private fun startShell(cmd: String, cwdOverride: String? = null, extraEnv: Map<String, String> = emptyMap()): Process {
        val nativeDir = java.io.File(host.applicationInfo.nativeLibraryDir)
        val bash = java.io.File(nativeDir, "libbash.so")
        val execPath = if (bash.exists() && bash.canExecute()) bash.absolutePath else "/system/bin/sh"
        val cwdPath = cwdOverride ?: shellCwd.get()
        val cwd = java.io.File(cwdPath)
        val pb = ProcessBuilder(execPath, "-c", cmd)
        val env = pb.environment()
        env["PATH"] = nativeDir.absolutePath + ":/system/bin:/system/xbin"
        env["LD_LIBRARY_PATH"] = nativeDir.absolutePath
        env["HOME"] = shellHome
        env["TMPDIR"] = host.cacheDir.absolutePath
        env["PWD"] = cwdPath
        shellEnvExtra.forEach { (k, v) -> env[k] = v }
        extraEnv.forEach { (k, v) -> env[k] = v }
        if (cwd.isDirectory) pb.directory(cwd)
        pb.redirectErrorStream(true)
        return pb.start()
    }

    private fun recordHist(cmd: String) {
        synchronized(shellHist) {
            shellHist.add(cmd)
            while (shellHist.size > HIST_MAX) shellHist.removeAt(0)
        }
    }

    @JavascriptInterface
    fun shell(cmd: String?): String {
        return try {
            val c = (cmd ?: "").trim()
            if (c.isNotEmpty()) recordHist(c)
            val out = BoundedExec.run(startShell(c), 30)
            if (out.isEmpty()) "(no output)" else out
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun shellExec(cmd: String?): String {
        return try {
            val c = (cmd ?: "").trim()
            if (c.isNotEmpty()) recordHist(c)
            BoundedExec.run(startShell(c), 30)
        } catch (e: Throwable) { err(e) }
    }

    /** Same session, caller-chosen deadline (1..600 s). Returns exit=<n> + output; n=124 means the deadline killed it. */
    @JavascriptInterface
    fun shellExecT(cmd: String?, secs: Int): String {
        return try {
            val c = (cmd ?: "").trim()
            if (c.isNotEmpty()) recordHist(c)
            val t = if (secs in 1..600) secs else 30
            BoundedExec.run(startShell(c), t)
        } catch (e: Throwable) { err(e) }
    }

    // ---- Ω exec protocol (docs/ARCHITECTURE-OMEGA.md §2a): streams, not a return string ----

    // ───────── online: curl/wget/git (NetCore + GitSync). Blocking by design; the page shows a notice first. ─────────
    private val netPrefs by lazy { host.getSharedPreferences("dk_net", android.content.Context.MODE_PRIVATE) }
    private val vault by lazy { TokenVault(netPrefs) }
    private fun netToken(): String? = vault.get()

    private fun underStorage(f: java.io.File): Boolean {
        val c = f.canonicalPath
        return c.startsWith("/sdcard/") || c == "/sdcard" || c.startsWith("/storage/emulated/0/") || c == "/storage/emulated/0" ||
            c.startsWith(Environment.getExternalStorageDirectory().canonicalPath + "/")
    }
    private fun netOk(vararg kv: Pair<String, String>): String =
        "{\"ok\":true" + kv.joinToString("") { ",\"" + it.first + "\":" + (if (it.second.startsWith("\u0000raw:")) it.second.removePrefix("\u0000raw:") else MiniJson.quote(it.second)) } + "}"
    private fun netFail(msg: String): String = "{\"ok\":false,\"err\":" + MiniJson.quote(msg) + "}"

    /** One entry for every online command. Argument and result are JSON; the token is never in either. */
    @JavascriptInterface
    fun netRun(argsJson: String?): String {
        return try {
            val a = try {
                MiniJson.obj(MiniJson.parse(argsJson ?: "{}"))
            } catch (pe: Throwable) {
                if (DryRun.hit("netRun", "op=invalid_json")) return netFail("dry-run intercepted invalid json")
                throw pe
            }
            val op = a["op"] as? String
            if (DryRun.hit("netRun", "op=${op ?: "none"}")) {
                return if (op == "token" || op == "curl" || op == "git") netOk("out" to "dry-run intercepted") else netFail("unknown op")
            }
            when (op) {
                "token" -> when (a["action"]) {
                    "set" -> {
                        val v = (a["value"] as? String ?: "").trim()
                        if (!Regex("[A-Za-z0-9_.=-]{10,300}").matches(v)) netFail("that does not look like a GitHub token")
                        else { vault.put(v); netOk("out" to "saved") }
                    }
                    "clear" -> { vault.clear(); netOk("out" to "cleared") }
                    else -> netOk("out" to (netToken()?.let { "token: set (" + it.length + " chars, not shown)" } ?: "token: not set — public repos can be cloned without one; push needs one"))
                }
                "curl" -> {
                    val hdr = HashMap<String, String>()
                    (a["headers"] as? Map<*, *>)?.forEach { (k, v) -> if (k is String && v is String) hdr[k] = v }
                    val save = a["saveTo"] as? String
                    val saveFile = save?.let { java.io.File(it) }
                    if (saveFile != null && !underStorage(saveFile)) netFail("refusing to write outside shared storage")
                    else if (saveFile != null) {
                        val sv = NetCore.download(a["url"] as String, saveFile, hdr, NetCore.Config(token = netToken()))
                        val hj = "{" + sv.headers.entries.joinToString(",") { MiniJson.quote(it.key) + ":" + MiniJson.quote(it.value) } + "}"
                        netOk("status" to "\u0000raw:" + sv.status, "headers" to "\u0000raw:" + hj, "saved" to sv.path, "bytes" to "\u0000raw:" + sv.bytes)
                    } else {
                        val r = NetCore.request((a["method"] as? String ?: "GET").uppercase(), a["url"] as String, hdr, (a["data"] as? String)?.toByteArray(),
                            NetCore.Config(token = netToken()))
                        val hj = "{" + r.headers.entries.joinToString(",") { MiniJson.quote(it.key) + ":" + MiniJson.quote(it.value) } + "}"
                        val head = r.body.copyOf(minOf(4096, r.body.size))
                        if (head.any { it.toInt() == 0 }) netFail("binary response (${r.body.size} bytes) — use curl -o FILE")
                        else netOk("status" to "\u0000raw:" + r.status, "headers" to "\u0000raw:" + hj, "text" to String(r.body.copyOf(minOf(1_048_576, r.body.size)), Charsets.UTF_8))
                    }
                }
                "git" -> {
                    val g = GitSync(netToken())
                    val dir = java.io.File(a["dir"] as? String ?: "")
                    if (!underStorage(dir)) netFail("repos must live under shared storage (/sdcard)")
                    else {
                        fun root(): java.io.File { var d: java.io.File? = dir; var n = 0; while (d != null && n < 10) { if (java.io.File(d, GitSync.META).isFile) return d; d = d.parentFile; n++ }; throw GitSync.GitError("not inside a synced repo — git clone owner/repo first") }
                        val out = when (a["sub"]) {
                            "clone" -> g.clone(a["repo"] as String, a["branch"] as? String, dir)
                            "status" -> g.status(root())
                            "pull" -> g.pull(root())
                            "push" -> g.push(root(), a["message"] as? String)
                            "sync" -> g.sync(root(), a["message"] as? String)
                            "log" -> g.log(root(), ((a["n"] as? Long) ?: 5L).toInt())
                            "doctor" -> g.doctor(try { root() } catch (e: GitSync.GitError) { null })
                            else -> throw GitSync.GitError("unsupported git command")
                        }
                        netOk("out" to out)
                    }
                }
                else -> netFail("unknown op")
            }
        } catch (e: GitSync.GitError) { netFail(e.message ?: "git error") }
        catch (e: NetCore.NetError) { netFail(e.message ?: "network error") }
        catch (e: Throwable) { netFail((e.javaClass.simpleName) + ": " + (e.message ?: "")) }
    }

    /** Capability probe: what is really on disk now, per tier, never a hoped-for one. */
    @JavascriptInterface
    fun execCaps(): String = try {
        ExecCore.caps(java.io.File(host.applicationInfo.nativeLibraryDir), java.io.File(host.filesDir, "proot"),
            Build.SUPPORTED_ABIS.firstOrNull() ?: "unknown")
    } catch (e: Throwable) { err(e) }

    /** Start a tracked, non-blocking command. opts (JSON, all optional): cwd, env{}, stdin, closeStdin,
     *  backend ("native" only today; "proot"/"wasm" are refused while their tier is not available).
     *  cols/rows are accepted and ignored: there is no pty (execCaps().pty == false). Returns {"id"} or ERROR. */
    @JavascriptInterface
    fun execBegin(cmd: String?, opts: String?): String = try {
        val c = (cmd ?: "").trim()
        if (c.isEmpty()) "ERROR: empty command" else {
            val o = if (opts.isNullOrBlank()) JSONObject() else JSONObject(opts)
            val backend = o.optString("backend", "native")
            if (backend != "native") "ERROR: backend '$backend' is not available (execCaps().tiers shows state)" else {
                val envMap = HashMap<String, String>()
                o.optJSONObject("env")?.let { e -> e.keys().forEach { k -> if (Regex("[A-Za-z_][A-Za-z0-9_]*").matches(k)) envMap[k] = e.getString(k) } }
                recordHist(c)
                val cwd = if (o.has("cwd")) norm(o.getString("cwd")) else null
                ExecCore.begin(startShell(c, cwd, envMap), c, if (o.has("stdin")) o.getString("stdin") else null, o.optBoolean("closeStdin", false))
            }
        }
    } catch (e: Throwable) { err(e) }

    /** Drain output since the last read: {"out","err","status","done","dropped"}. Poll until done. */
    @JavascriptInterface fun execRead(id: String?): String = try { ExecCore.read(id) } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun execWrite(id: String?, data: String?): String = try { ExecCore.write(id, data) } catch (e: Throwable) { err(e) }
    /** TERM/KILL (+ the shell's children), INT/HUP/QUIT/STOP/CONT/USR1/USR2 via kill -s, EOF closes stdin. */
    @JavascriptInterface fun execSignal(id: String?, sig: String?): String = try { ExecCore.signalSession(id, sig) } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun execList(): String = try { ExecCore.list() } catch (e: Throwable) { err(e) }

    @JavascriptInterface
    fun shellSetCwd(path: String?): String {
        return try {
            val d = java.io.File(norm(path))
            if (!d.isDirectory) "ERROR: not a directory: ${d.path}"
            else { shellCwd.set(d.absolutePath); "OK cwd=${d.absolutePath}" }
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun shellSetEnv(name: String?, value: String?): String {
        return try {
            val k = (name ?: "").trim()
            if (!k.matches(Regex("[A-Za-z_][A-Za-z0-9_]*"))) "ERROR: invalid env name: '$k'"
            else {
                val v = value ?: ""
                if (v.isEmpty()) shellEnvExtra.remove(k) else shellEnvExtra[k] = v
                "OK $k=${shellEnvExtra[k] ?: "(unset)"}"
            }
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun shellEnv(): String {
        return try {
            val e = JSONObject()
            e.put("PATH", host.applicationInfo.nativeLibraryDir + ":/system/bin:/system/xbin")
            e.put("HOME", shellHome)
            e.put("TMPDIR", host.cacheDir.absolutePath)
            e.put("PWD", shellCwd.get())
            shellEnvExtra.forEach { (k, v) -> e.put(k, v) }
            JSONObject().apply { put("cwd", shellCwd.get()); put("env", e) }.toString()
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun shellHistory(): String {
        return try {
            val arr = JSONArray()
            synchronized(shellHist) { shellHist.forEach { arr.put(it) } }
            arr.toString()
        } catch (e: Throwable) { err(e) }
    }

    // ---- hk558 launcher bridge: list / icon / launch other apps ----
    @JavascriptInterface
    fun getInstalledApps(): String {
        return try {
            val pm = host.packageManager
            val q = android.content.Intent(android.content.Intent.ACTION_MAIN)
            q.addCategory(android.content.Intent.CATEGORY_LAUNCHER)
            val seen = HashSet<String>()
            val arr = org.json.JSONArray()
            for (ri in pm.queryIntentActivities(q, 0)) {
                val pkg = ri.activityInfo.packageName
                if (pkg == host.packageName || !seen.add(pkg)) continue
                val o = org.json.JSONObject()
                o.put("name", ri.loadLabel(pm).toString())
                o.put("pkg", pkg)
                arr.put(o)
            }
            arr.toString()
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface
    fun getAppIcon(pkg: String): String {
        return try {
            val d = host.packageManager.getApplicationIcon(pkg)
            val sz = 96
            val bmp = android.graphics.Bitmap.createBitmap(sz, sz, android.graphics.Bitmap.Config.ARGB_8888)
            val c = android.graphics.Canvas(bmp)
            d.setBounds(0, 0, sz, sz)
            d.draw(c)
            val bos = java.io.ByteArrayOutputStream()
            bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, bos)
            "data:image/png;base64," + android.util.Base64.encodeToString(bos.toByteArray(), android.util.Base64.NO_WRAP)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface
    fun launchApp(pkg: String): String {
        return try {
            val i = host.packageManager.getLaunchIntentForPackage(pkg)
            if (i == null) {
                "ERROR: no launch intent for " + pkg
            } else {
                i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
                DryRun.ui(host, "launchApp", DryRun.intentDetail(i)) { host.startActivity(i) }
                "OK"
            }
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    private fun validPkg(pkg: String?): String? {
        val p = (pkg ?: "").trim()
        return if (p.isNotEmpty() && Regex("^[A-Za-z0-9._-]+$").matches(p)) p else null
    }

    @JavascriptInterface
    fun pkgListDetailed(includeSystem: Boolean): String {
        return try {
            val pm = host.packageManager
            val apps = pm.getInstalledApplications(0)
            val rows = ArrayList<org.json.JSONObject>(apps.size)
            for (ai in apps) {
                val isSys = (ai.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0
                if (!includeSystem && isSys) continue
                val isUpdatedSys = (ai.flags and android.content.pm.ApplicationInfo.FLAG_UPDATED_SYSTEM_APP) != 0
                val launchable = pm.getLaunchIntentForPackage(ai.packageName) != null
                val pi = try { pm.getPackageInfo(ai.packageName, 0) } catch (_: Throwable) { null }
                val verCode = if (pi == null) 0L else if (Build.VERSION.SDK_INT >= 28) pi.longVersionCode else @Suppress("DEPRECATION") pi.versionCode.toLong()
                val apkBytes = try {
                    val src = ai.sourceDir
                    if (src.isNullOrEmpty()) 0L else { val f = java.io.File(src); if (f.isFile) f.length() else 0L }
                } catch (_: Throwable) { 0L }
                val label = try { pm.getApplicationLabel(ai).toString() } catch (_: Throwable) { ai.packageName }
                val o = org.json.JSONObject()
                o.put("name", label)
                o.put("pkg", ai.packageName)
                o.put("system", isSys)
                o.put("updatedSystem", isUpdatedSys)
                o.put("launchable", launchable)
                o.put("enabled", ai.enabled)
                o.put("self", ai.packageName == host.packageName)
                o.put("versionName", pi?.versionName ?: "")
                o.put("versionCode", verCode)
                o.put("firstInstallMs", pi?.firstInstallTime ?: 0L)
                o.put("lastUpdateMs", pi?.lastUpdateTime ?: 0L)
                o.put("apkBytes", apkBytes)
                o.put("targetSdk", ai.targetSdkVersion)
                rows.add(o)
            }
            rows.sortWith(compareBy({ it.optBoolean("system", false) }, { it.optString("name", "").lowercase() }))
            val arr = org.json.JSONArray()
            for (r in rows) arr.put(r)
            arr.toString()
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun openAppDetails(pkg: String?): String {
        val p = validPkg(pkg) ?: return "ERROR: invalid package name"
        return try {
            val i = android.content.Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:$p"))
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            DryRun.ui(host, "openAppDetails", DryRun.intentDetail(i)) { host.startActivity(i) }
            "OK"
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun pkgUninstall(pkg: String?): String {
        val p = validPkg(pkg) ?: return "ERROR: invalid package name"
        if (p == host.packageName) return "ERROR: refused to uninstall self"
        return try {
            val i = android.content.Intent(android.content.Intent.ACTION_DELETE, android.net.Uri.parse("package:$p"))
            i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            DryRun.ui(host, "pkgUninstall", DryRun.intentDetail(i)) { host.startActivity(i) }
            "OK"
        } catch (e: Throwable) { err(e) }
    }

    @JavascriptInterface
    fun pkgKillBackground(pkg: String?): String {
        val p = validPkg(pkg) ?: return "ERROR: invalid package name"
        if (p == host.packageName) return "ERROR: refused to kill self"
        return try {
            if (DryRun.hit("pkgKillBackground", "pkg=$p")) return "OK"
            val am = host.getSystemService(android.content.Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            am.killBackgroundProcesses(p)
            "OK"
        } catch (e: Throwable) { err(e) }
    }

    // ---- hk558 kit bridge ----
    @JavascriptInterface
    fun memInfo(): String {
        return try {
            val am = host.getSystemService(android.content.Context.ACTIVITY_SERVICE) as android.app.ActivityManager
            val mi = android.app.ActivityManager.MemoryInfo()
            am.getMemoryInfo(mi)
            val dmi = am.getProcessMemoryInfo(intArrayOf(android.os.Process.myPid()))[0]
            val pss = dmi.totalPss
            val nativePss = dmi.nativePss
            val dalvikPss = dmi.dalvikPss
            val otherPss = dmi.otherPss
            val procMap = HashMap<String, Long>()
            try {
                java.io.File("/proc/meminfo").forEachLine { line ->
                    val idx = line.indexOf(':')
                    if (idx > 0) {
                        val key = line.substring(0, idx).trim()
                        val numStr = line.substring(idx + 1).trim().split(Regex("\\s+"))[0]
                        val v = numStr.toLongOrNull()
                        if (v != null) procMap[key] = v
                    }
                }
            } catch (_: Throwable) {}
            val obj = org.json.JSONObject()
            obj.put("total", mi.totalMem)
            obj.put("avail", mi.availMem)
            obj.put("threshold", mi.threshold)
            obj.put("low", mi.lowMemory)
            obj.put("pssKb", pss)
            obj.put("nativePssKb", nativePss)
            obj.put("dalvikPssKb", dalvikPss)
            obj.put("otherPssKb", otherPss)
            procMap["Cached"]?.let { obj.put("cachedKb", it) }
            procMap["Buffers"]?.let { obj.put("buffersKb", it) }
            procMap["Slab"]?.let { obj.put("slabKb", it) }
            procMap["SReclaimable"]?.let { obj.put("sReclaimableKb", it) }
            procMap["KernelStack"]?.let { obj.put("kernelStackKb", it) }
            procMap["MemAvailable"]?.let { obj.put("memAvailableKb", it) }
            procMap["SwapTotal"]?.let { obj.put("swapTotalKb", it) }
            procMap["SwapFree"]?.let { obj.put("swapFreeKb", it) }
            procMap["AnonPages"]?.let { obj.put("anonPagesKb", it) }
            obj.toString()
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface
    fun zipPaths(pathsJson: String, dest: String): String {
        val out = java.io.File(dest)
        return try {
            if (out.exists()) return "ERROR: destination already exists"
            val arr = org.json.JSONArray(pathsJson)
            var n = 0
            val outC = out.canonicalPath
            java.util.zip.ZipOutputStream(java.io.BufferedOutputStream(java.io.FileOutputStream(out))).use { zos ->
                fun add(f: java.io.File, name: String) {
                    if (f.canonicalPath == outC) return
                    if (f.isDirectory) {
                        val kids = f.listFiles()
                        if (kids == null || kids.isEmpty()) {
                            zos.putNextEntry(java.util.zip.ZipEntry(name + "/")); zos.closeEntry()
                        } else for (k in kids) add(k, name + "/" + k.name)
                    } else {
                        zos.putNextEntry(java.util.zip.ZipEntry(name))
                        f.inputStream().use { it.copyTo(zos) }
                        zos.closeEntry(); n++
                    }
                }
                for (i in 0 until arr.length()) { val f = java.io.File(arr.getString(i)); add(f, f.name) }
            }
            "Created " + out.name + " (" + n + " files)"
        } catch (e: Exception) { out.delete(); "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface
    fun unzipTo(src: String, dest: String): String {
        return try {
            val root = java.io.File(dest); root.mkdirs()
            val rootP = root.canonicalPath
            val rootS = rootP + java.io.File.separator
            var n = 0
            java.util.zip.ZipInputStream(java.io.BufferedInputStream(java.io.FileInputStream(src))).use { zis ->
                var e = zis.nextEntry
                while (e != null) {
                    val t = java.io.File(root, e.name)
                    val c = t.canonicalPath
                    if (c != rootP && !c.startsWith(rootS)) throw SecurityException("blocked unsafe path in zip: " + e.name)
                    if (e.isDirectory) t.mkdirs() else {
                        t.parentFile?.mkdirs()
                        java.io.FileOutputStream(t).use { zis.copyTo(it) }
                        n++
                    }
                    zis.closeEntry()
                    e = zis.nextEntry
                }
            }
            "Extracted " + n + " files into " + dest
        } catch (ex: Exception) { "ERROR: " + (ex.message ?: ex.javaClass.simpleName) }
    }

    // SPI-5 forbids androidx, so there is no FileProvider: HkFileProvider is the hand-rolled
    // read-only equivalent. It is declared in the manifest, so the grant below is what makes
    // openWith/shareFiles actually reach another app instead of answering "needs a FileProvider".
    private fun hkUri(p: String): android.net.Uri? = HkFileProvider.uriFor(norm(p))

    @JavascriptInterface
    fun openWith(path: String, mime: String, pkg: String): String {
        return try {
            val uri = hkUri(path) ?: return "ERROR: open-with needs a FileProvider; not in this raw-chain build"
            val i = android.content.Intent(android.content.Intent.ACTION_VIEW)
            i.setDataAndType(uri, if (mime.isEmpty()) "*/*" else mime)
            i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION or android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            if (pkg.isNotEmpty()) i.setPackage(pkg)
            DryRun.ui(host, "openWith", DryRun.intentDetail(i)) { try { host.startActivity(i) } catch (ex: Exception) { android.util.Log.w("Darkith", "open-with launch failed", ex) } }
            "OK"
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface
    fun shareFiles(pathsJson: String): String {
        return try {
            val arr = org.json.JSONArray(pathsJson)
            val uris = ArrayList<android.net.Uri>()
            for (k in 0 until arr.length()) hkUri(arr.getString(k))?.let { uris.add(it) }
            if (uris.isEmpty()) return "ERROR: sharing needs a FileProvider; not in this raw-chain build"
            val i = android.content.Intent(if (uris.size == 1) android.content.Intent.ACTION_SEND else android.content.Intent.ACTION_SEND_MULTIPLE)
            if (uris.size == 1) i.putExtra(android.content.Intent.EXTRA_STREAM, uris[0])
            else i.putParcelableArrayListExtra(android.content.Intent.EXTRA_STREAM, uris)
            i.type = "*/*"
            val cd = android.content.ClipData.newRawUri("files", uris[0])
            for (u in uris.drop(1)) cd.addItem(android.content.ClipData.Item(u))
            i.clipData = cd
            i.addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
            val ch = android.content.Intent.createChooser(i, "Share")
            ch.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            host.runOnUiThread { try { host.startActivity(ch) } catch (ex: Exception) { android.util.Log.w("Darkith", "share launch failed", ex) } }
            "OK"
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface
    fun openFolderIn(pkg: String, path: String): String {
        return try {
            val li = host.packageManager.getLaunchIntentForPackage(pkg) ?: return "ERROR: app not installed: " + pkg
            li.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
            host.runOnUiThread {
                try {
                    val cm = host.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                    cm.setPrimaryClip(android.content.ClipData.newPlainText("path", path))
                    host.startActivity(li)
                } catch (ex: Exception) { android.util.Log.w("Darkith", "open-folder launch failed", ex) }
            }
            "OK"
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    @JavascriptInterface fun installApkNative(path: String?): String {
        return try {
            if (path.isNullOrBlank()) "ERROR: empty path"
            else if (DryRun.hit("installApkNative", "pathLen=${path.length}")) "OK: dry-run intercepted"
            else ApkInstaller(host).install(java.io.File(path))
        } catch (e: Throwable) { "ERROR: installApkNative: ${e.message}" }
    }

    // OMEGA-SELFREPACK:BEGIN
    /**
     * Rebuild THIS app with a new homekeeper.html and no compiler: the installed DEX is reused,
     * the page asset is swapped, the APK is aligned, signed with the on-device key, written to
     * Downloads and verified byte-for-byte. Returns "OK:<apk path>" or "ERROR: ...".
     * Install it with installApkNative. Kotlin changes still need a compiler; page changes do not.
     */
    @JavascriptInterface
    fun selfRepack(htmlPath: String?): String {
        return try {
            val src = java.io.File(norm(htmlPath))
            if (!src.isFile) return "ERROR: not a file: " + src.path
            val bytes = src.readBytes()
            if (bytes.size < 1024) return "ERROR: too small to be a Homekeeper page"
            val head = String(bytes, 0, minOf(bytes.size, 4096), Charsets.UTF_8).lowercase()
            if (!head.contains("<html") && !head.contains("<!doctype html")) return "ERROR: not an HTML page"
            if (DryRun.hit("selfRepack", "bytes=${bytes.size}")) return "OK:dry-run"
            val base = java.io.File(host.applicationInfo.sourceDir)
            val work = java.io.File(host.cacheDir, "selfrepack")
            work.deleteRecursively(); work.mkdirs()
            val unsigned = java.io.File(work, "unsigned.apk")
            SelfRepack.rewrite(base, unsigned, "assets/homekeeper.html", bytes)
            val aligned = java.io.File(work, "aligned.apk")
            NativeTools.zipalign(host, unsigned, aligned)
            val signed = java.io.File(work, "signed.apk")
            ApkSignerRunner(host).sign(aligned, signed)
            val dl = java.io.File("/sdcard/Download"); dl.mkdirs()
            val dst = java.io.File(dl, "Homekeeper_self_" + System.currentTimeMillis() + ".apk")
            signed.copyTo(dst, overwrite = true)
            java.util.zip.ZipFile(dst).use { zf ->
                val ent = zf.getEntry("assets/homekeeper.html") ?: return "ERROR: verify: page entry missing"
                if (!zf.getInputStream(ent).readBytes().contentEquals(bytes)) return "ERROR: verify: packed page differs from source"
                if (zf.getEntry("AndroidManifest.xml") == null || zf.getEntry("classes.dex") == null) return "ERROR: verify: manifest or classes.dex missing"
            }
            work.deleteRecursively()
            "OK:" + dst.path
        } catch (e: Throwable) { err(e) }
    }
    // OMEGA-SELFREPACK:END

    // OMEGA-SELFREPACK-ASSETS:BEGIN
    /**
     * Rebuild THIS app with every file under [dirPath] swapped into assets/ (path relative to the
     * folder becomes the path under assets/), so one command delivers every changed page.
     * Hidden files are skipped. Caps (page assets only, and the heap is about 192 MB): 64 files,
     * 8 MiB per file, 24 MiB in all. Each packed entry is read back from the signed APK and must be
     * byte-identical to its source file. Returns "OK:<apk path>\n<replaced> replaced, <added> added"
     * or "ERROR: ...". Install the APK with installApkNative.
     */
    @JavascriptInterface
    fun selfRepackAssets(dirPath: String?): String {
        return try {
            val root = java.io.File(norm(dirPath))
            if (!root.isDirectory) return "ERROR: not a folder: " + root.path
            val reps = java.util.LinkedHashMap<String, ByteArray>()
            var total = 0L
            for (f in root.walkTopDown()) {
                if (!f.isFile) continue
                val rel = f.relativeTo(root).path.replace(java.io.File.separatorChar, '/')
                if (rel.split('/').any { it.startsWith(".") }) continue
                if (reps.size >= 64) return "ERROR: more than 64 files under " + root.path
                if (f.length() > 8L * 1024 * 1024) return "ERROR: over 8 MiB, not a page asset: " + rel
                total += f.length()
                if (total > 24L * 1024 * 1024) return "ERROR: over 24 MiB in all under " + root.path
                reps["assets/" + rel] = f.readBytes()
            }
            if (reps.isEmpty()) return "ERROR: no files under " + root.path
            for ((name, bytes) in reps) {
                if (!SelfRepack.isAssetEntry(name)) return "ERROR: refusing entry name: " + name
                if (name.endsWith(".html")) {
                    val head = String(bytes, 0, minOf(bytes.size, 4096), Charsets.UTF_8).lowercase()
                    if (!head.contains("<html") && !head.contains("<!doctype html")) return "ERROR: not an HTML page: " + name
                }
            }
            val hk = reps["assets/homekeeper.html"]
            if (hk != null && hk.size < 1024) return "ERROR: assets/homekeeper.html is too small to be the launcher page"
            if (DryRun.hit("selfRepackAssets", "files=${reps.size} total=$total")) return "OK:dry-run"
            val base = java.io.File(host.applicationInfo.sourceDir)
            val work = java.io.File(host.cacheDir, "selfrepack-assets")
            work.deleteRecursively(); work.mkdirs()
            val unsigned = java.io.File(work, "unsigned.apk")
            val res = SelfRepack.rewriteMany(base, unsigned, reps)
            val aligned = java.io.File(work, "aligned.apk")
            NativeTools.zipalign(host, unsigned, aligned)
            val signed = java.io.File(work, "signed.apk")
            ApkSignerRunner(host).sign(aligned, signed)
            val dl = java.io.File("/sdcard/Download"); dl.mkdirs()
            val dst = java.io.File(dl, "Homekeeper_self_" + System.currentTimeMillis() + ".apk")
            signed.copyTo(dst, overwrite = true)
            java.util.zip.ZipFile(dst).use { zf ->
                for ((name, bytes) in reps) {
                    val ent = zf.getEntry(name) ?: return "ERROR: verify: entry missing: " + name
                    if (!zf.getInputStream(ent).readBytes().contentEquals(bytes)) return "ERROR: verify: packed " + name + " differs from its source"
                }
                if (zf.getEntry("AndroidManifest.xml") == null || zf.getEntry("classes.dex") == null) return "ERROR: verify: manifest or classes.dex missing"
            }
            work.deleteRecursively()
            "OK:" + dst.path + "\n" + res.replaced + " replaced, " + res.added + " added, " + res.carried + " carried"
        } catch (e: Throwable) { err(e) }
    }
    // OMEGA-SELFREPACK-ASSETS:END


    // ---- Omega: HTML -> Compose translator, Healer, Substrate Ingestor (wire_final.sh) ----
    private fun omegaEsc(s: String): String = s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\\n", " ").replace("\\r", " ")

    private fun omegaTaskbin(): java.io.File {
        val d = java.io.File(host.filesDir, ".taskbin")
        d.mkdirs()
        return d
    }

    /** mu: append one JSON line to .taskbin. Returns false if the write failed (callers must surface that). */
    private fun omegaRecord(kind: String, detail: org.json.JSONObject): Boolean {
        return try {
            val o = org.json.JSONObject()
            o.put("ts", System.currentTimeMillis())
            o.put("kind", kind)
            o.put("detail", detail)
            java.io.File(omegaTaskbin(), "taskbin.jsonl").appendText(o.toString() + "\n", Charsets.UTF_8)
            true
        } catch (e: Throwable) { false }
    }

    private fun omegaSanitizePkg(p: String?): String {
        val kw = setOf("as", "break", "class", "continue", "do", "else", "false", "for", "fun", "if", "in", "interface", "is", "null", "object", "package", "return", "super", "this", "throw", "true", "try", "typealias", "typeof", "val", "var", "when", "while")
        val segs = (p ?: "").lowercase().split('.').filter { it.isNotEmpty() }.map { s ->
            var t = s.replace(Regex("[^a-z0-9_]"), "_")
            if (t.isEmpty() || !t[0].isLetter()) t = "a" + t
            if (t in kw) t = t + "_"
            t
        }
        return if (segs.size >= 2) segs.joinToString(".") else "com.darkith." + (segs.firstOrNull() ?: "app")
    }

    private fun omegaFunctionName(n: String?): String {
        val core = (n ?: "").filter { it.isLetterOrDigit() && it.code < 128 }
        if (core.isEmpty()) return "DarkithNativeUi"
        val head = if (core[0].isDigit()) "App" + core else core.substring(0, 1).uppercase() + core.substring(1)
        return head + "Ui"
    }

    @JavascriptInterface
    fun translateHtml(html: String?, pkgName: String?, appName: String?): String {
        return try {
            if (html.isNullOrBlank()) return "DEFICITS: {(M1, \"empty HTML: nothing to reduce\")}"
            val result = com.darkith.transliaison.core.TransliaisonEngine().translateWithReport(html)
            if (result.nodes.isEmpty()) return "DEFICITS: {(M1, \"HTML parsed but produced no translatable nodes (empty body or only unsupported elements)\")}"
            return "DEFICIT: ComposeEmitter was purged. HTML to Compose translation is closed."
        } catch (e: Throwable) {
            "DEFICITS: {(M1, \"" + omegaEsc(e.message ?: e.javaClass.simpleName) + "\")}"
        }
    }

    @JavascriptInterface
    fun healSource(sourcePath: String?, compilerOutput: String?): String {
        return try {
            val f = java.io.File(norm(sourcePath))
            if (!f.isFile) return "DEFICITS: {(M1, \"no such source file: " + omegaEsc(f.path) + "\")}"
            if (f.length() > MAX_TEXT) return "DEFICITS: {(M1, \"source too large to heal\")}"
            val log = compilerOutput ?: ""
            if (log.isBlank()) return "DEFICITS: {(M1, \"no compiler output supplied: nothing to heal against\")}"
            val origBytes = f.readBytes()
            val orig = String(origBytes, Charsets.UTF_8)
            if (!java.util.Arrays.equals(orig.toByteArray(Charsets.UTF_8), origBytes)) return "DEFICITS: {(M1, \"source is not valid UTF-8 text; refusing to rewrite it\")}"
            if (DryRun.hit("healSource", "bytes=${origBytes.size} logLen=${log.length}")) return "HEALED"
            var dict: Map<String, String> = com.darkith.transliaison.core.HealerDictionary.imports
            var out = com.darkith.transliaison.core.AutofillCorrector(dict).heal(orig, log)
            // M6: names the fixed dictionary lacks are looked up in remembered substrate artifacts (.taskbin)
            val ing = com.darkith.transliaison.core.SubstrateIngestor(omegaTaskbin())
            val recalled = LinkedHashMap<String, String>()
            for (d in out.deficits) {
                val sym = d.symbol
                if (d.code == "unresolved" && sym != null) {
                    val fqn = ing.recallImport(sym)
                    if (fqn != null) recalled[sym] = fqn
                }
            }
            if (recalled.isNotEmpty()) {
                val merged = LinkedHashMap<String, String>(dict)
                merged.putAll(recalled)
                dict = merged
                out = com.darkith.transliaison.core.AutofillCorrector(dict).heal(orig, log)
            }
            if (out.actions.isEmpty() && out.deficits.isEmpty()) return "DEFICITS: {(M1, \"compiler output contained no error lines the Healer recognises; nothing was changed\")}"
            var applied = ""
            if (out.actions.isNotEmpty()) {
                val again = com.darkith.transliaison.core.AutofillCorrector(dict).preAnalyze(out.source)
                if (again.actions.isNotEmpty()) return "DEFICITS: {(M4, \"repair is not idempotent (a second pass wants to change it again); nothing was written\")}"
                val beforeSha = com.darkith.transliaison.core.SubstrateIngestor.sha256(origBytes)
                val arch = java.io.File(omegaTaskbin(), "archive")
                arch.mkdirs()
                val archFile = java.io.File(arch, beforeSha + ".src")
                if (!archFile.exists()) archFile.writeBytes(origBytes)
                if (!archFile.isFile || com.darkith.transliaison.core.SubstrateIngestor.sha256(archFile.readBytes()) != beforeSha) return "DEFICITS: {(M9, \"could not archive the original under its SHA256; nothing was written\")}"
                val newBytes = out.source.toByteArray(Charsets.UTF_8)
                val afterSha = com.darkith.transliaison.core.SubstrateIngestor.sha256(newBytes)
                f.writeBytes(newBytes)
                if (com.darkith.transliaison.core.SubstrateIngestor.sha256(f.readBytes()) != afterSha) {
                    f.writeBytes(archFile.readBytes())
                    return "DEFICITS: {(M9, \"written file did not hash to the intended bytes; original resurrected from archive\")}"
                }
                val rec = org.json.JSONObject()
                rec.put("file", f.path)
                rec.put("shaBefore", beforeSha)
                rec.put("shaAfter", afterSha)
                rec.put("actions", org.json.JSONArray(out.actions))
                rec.put("recalledFromSubstrate", org.json.JSONObject(recalled as Map<*, *>))
                if (!omegaRecord("heal", rec)) return "DEFICITS: {(M5, \"repair WAS applied to " + omegaEsc(f.path) + " but could not be recorded in .taskbin\")}"
                applied = " [applied " + out.actions.size + " verified repair(s): " + omegaEsc(out.actions.joinToString("; ")) + "; recompile to confirm]"
            }
            if (out.deficits.isEmpty()) "HEALED"
            else "DEFICITS: {" + out.deficits.joinToString(", ") { "(" + it.code + ", \"" + omegaEsc(it.plain) + "\")" } + "}" + applied
        } catch (e: Throwable) {
            "DEFICITS: {(M7, \"" + omegaEsc(e.message ?: e.javaClass.simpleName) + "\")}"
        }
    }

    @JavascriptInterface
    fun ingestSubstrate(query: String?, language: String?): String {
        return try {
            val q = query ?: ""
            val lang = language ?: ""
            if (DryRun.hit("ingestSubstrate", "lang=$lang queryLen=${q.length}")) return "OK: dry-run intercepted"
            com.darkith.transliaison.core.SubstrateIngestor(omegaTaskbin()).ingest(q, lang).toBridgeString()
        } catch (e: Throwable) {
            "DEFICITS: {(M1, \"" + omegaEsc(e.message ?: e.javaClass.simpleName) + "\")}"
        }
    }

    @JavascriptInterface fun forgeChimera(donorsJson: String, html: String, appName: String, pkgName: String): String {
        if (DryRun.hit("forgeChimera", "pkg=$pkgName htmlLen=${html.length} donorsLen=${donorsJson.length}")) return "OK:dry-run"
        return ChimeraBuilder(host).forgeChimera(donorsJson, html, appName, pkgName)
    }

    /**
     * Coditorus "Build APK". Builds a real, signed APK from the given HTML and returns
     * "OK:<absolute apk path>" — the contract homekeeper.html expects (it strips the
     * "OK:" prefix and hands the path to installApkNative). ChimeraBuilder drives the raw
     * aapt2 / zipalign / apksig toolchain; "[]" donors forges a clean standalone app.
     */
    @JavascriptInterface
    fun forgeNative(html: String?, appName: String?, pkgName: String?): String {
        return try {
            if (html.isNullOrBlank()) return "ERROR: HTML intent is empty."
            val name = appName?.takeIf { it.isNotBlank() } ?: "App"
            val pkg = pkgName?.takeIf { it.isNotBlank() } ?: "com.darkith.app"
            if (DryRun.hit("forgeNative", "pkg=$pkg htmlLen=${html.length}")) return "OK:dry-run"
            ChimeraBuilder(host).forgeChimera("[]", html, name, pkg)
        } catch (e: Throwable) {
            "ERROR: " + e.javaClass.simpleName + ": " + e.message
        }
    }

    /**
     * Floating Forge ("Forge (no Gradle)"). Parses HTML into LayoutNode IR, heals it with
     * IRAuditor, then renders via OmegaRenderer. Builds no APK: returns "OK: Forged N nodes".
     */
    @JavascriptInterface
    fun forgeRenderNative(html: String?, appName: String?, pkgName: String?): String {
        return try {
            if (DryRun.hit("forgeRenderNative", "pkg=${pkgName ?: ""} htmlLen=${(html ?: "").length}")) return "OK: dry-run intercepted"
            NativeForgeBuilder(host).execute(html, appName, pkgName)
        } catch (e: Throwable) {
            "DEFICIT: " + e.javaClass.simpleName + ": " + e.message
        }
    }

    /** Opens the live Omega surface. C7 needs it attached before any IR forge can land. */
    @JavascriptInterface
    fun openOmegaScreen(): String = try {
        val i = Intent(host, com.darkith.transliaison.core.OmegaActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        DryRun.start(host, i, "openOmegaScreen")
        "OK: Omega screen opening — attach the live renderer, then press Forge."
    } catch (e: Throwable) { err(e) }


    // "Open outside" must never hand the link back to this app: once Homekeeper holds the Browser role a plain
    // ACTION_VIEW resolves to ourselves, so Google sign-in (which refuses embedded WebViews) looped forever.
    // Prefers a real CustomTabsService browser outside our package; falls back to an Intent chooser excluding
    // HomekeeperActivity::class.java via EXTRA_EXCLUDE_COMPONENTS so the owner never loops back into Homekeeper.
    @JavascriptInterface fun openExternal(url: String?): String {
        return try {
            val raw = (url ?: "").trim()
            if (raw.isEmpty()) return "ERROR: empty url"
            val (ctTarget, ctErr) = host.buildExternalBrowserIntent(raw, useNewTask = false)
            val target = ctTarget ?: run {
                if (ctErr != null && ctErr.contains("no other browser installed")) {
                    return "ERROR: no other browser installed to open this link"
                }
                val view = Intent(Intent.ACTION_VIEW, Uri.parse(raw)).addCategory(Intent.CATEGORY_BROWSABLE)
                val me = android.content.ComponentName(host, HomekeeperActivity::class.java)
                val chooser = Intent.createChooser(view, "Open with")
                    .putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, arrayOf(me))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                val others = try {
                    host.packageManager.queryIntentActivities(view, 0)
                        .filter { it.activityInfo?.packageName != host.packageName }
                } catch (_: Throwable) { emptyList() }
                when (others.size) {
                    0 -> return "ERROR: no other browser installed to open this link"
                    1 -> {
                        val ai = others[0].activityInfo
                        Intent(view).setClassName(ai.packageName, ai.name).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    else -> chooser
                }
            }
            DryRun.start(host, target, "openExternal")
            "OK"
        } catch (e: Throwable) { err(e) }
    }
    @JavascriptInterface fun copyText(text: String?): String = try { DryRun.ui(host, "copyText", "len=${(text ?: "").length}") { (host.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("d", text)) }; "OK" } catch (e: Throwable) { err(e) }
    /* ── ALPINE GUEST ─────────────────────────────────────────────────────────────
     * TermKit's git/apk/real-busybox path runs inside the Alpine guest. Those two
     * methods live on DarkithBridge, which HomekeeperActivity does NOT register - it
     * registers THIS class as "darkith". So a page calling graftAlpineExec got
     * "undefined is not a function" and every git command silently failed on the
     * device. The guest is a shared capability, so the shell's own bridge must expose
     * it too. One guest instance per bridge, lazily created.
     */
    private val alpineGuest by lazy { DarkithAlpineGuest(host) }

    @JavascriptInterface fun graftAlpineAdd(pkg: String?): String =
        try { if (DryRun.hit("graftAlpineAdd", "pkg=${(pkg ?: "").take(48)}")) "OK: dry-run intercepted" else alpineGuest.apkAdd(pkg ?: "") } catch (e: Throwable) { err(e) }

    @JavascriptInterface fun graftAlpineExec(cmd: String?, timeoutSecs: Int): String =
        try { if (DryRun.hit("graftAlpineExec", "timeout=$timeoutSecs cmdLen=${(cmd ?: "").length}")) "OK: dry-run intercepted" else alpineGuest.exec(cmd ?: "", timeoutSecs) } catch (e: Throwable) { err(e) }

    @JavascriptInterface fun graftAlpineStatus(): String =
        try { alpineGuest.status() } catch (e: Throwable) { err(e) }

    /** Every coordinate the guest needs, named. So a failure is never "Wtf". */
    @JavascriptInterface fun graftAlpineDiagnose(): String =
        try { alpineGuest.diagnose() } catch (e: Throwable) { err(e) }

    @JavascriptInterface fun browserOpen(url: String?): String = try { DryRun.ui(host, "browserOpen", "len=${(url ?: "").length}") { host.showBrowser(url) }; "OK" } catch (e: Throwable) { err(e) }
    /* ── WEB SURFACES: the rendering half of the one browser (see WebSurfaces.kt) ──────────────
     * The page owns tabs, chrome and dedupe; these only draw and steer one WebView per web tab.
     * This object is injected into EVERY frame of the shell, so each method validates for itself:
     * the id must be a page-minted tab id and the URL must pass SurfaceGuard (http/https, not a
     * private address). Validation runs here, synchronously, so the page gets the real reason. */
    @JavascriptInterface fun webSurfaceOpen(id: String?, url: String?): String = try {
        val tabId = id
        val target = url
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else if (target == null) "ERROR: missing url"
        else SurfaceGuard.refusal(target)?.let { "ERROR: $it" } ?: run {
            DryRun.ui(host, "webSurfaceOpen", "id=$tabId") { try { host.surfaces.open(tabId, target) } catch (e: Throwable) { android.util.Log.w("Darkith", "webSurfaceOpen", e) } }
            "OK"
        }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceGoto(id: String?, url: String?): String = try {
        val tabId = id
        val target = url
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else if (target == null) "ERROR: missing url"
        else SurfaceGuard.refusal(target)?.let { "ERROR: $it" } ?: run {
            DryRun.ui(host, "webSurfaceGoto", "id=$tabId") { try { host.surfaces.navigateTo(tabId, target) } catch (_: Throwable) {} }
            "OK"
        }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceBounds(id: String?, x: Double, y: Double, w: Double, h: Double, visible: Boolean): String = try {
        val tabId = id
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else if (x.isNaN() || y.isNaN() || w.isNaN() || h.isNaN() || w > 10000 || h > 10000 || x < -10000 || y < -10000) "ERROR: bad rectangle"
        else { DryRun.ui(host, "webSurfaceBounds", "id=$tabId vis=$visible") { try { host.surfaces.bounds(tabId, x, y, w, h, visible) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceNav(id: String?, action: String?): String = try {
        val tabId = id
        val act = action
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else if (act != "back" && act != "forward" && act != "reload" && act != "stop") "ERROR: unknown action"
        else { DryRun.ui(host, "webSurfaceNav", "id=$tabId action=$act") { try { host.surfaces.nav(tabId, act) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceClose(id: String?): String = try {
        val tabId = id
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else { DryRun.ui(host, "webSurfaceClose", "id=$tabId") { try { host.surfaces.close(tabId) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceOpenData(id: String?, dataUri: String?, mime: String?): String = try {
        val tabId = id
        val uri = dataUri
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else if (uri == null || !SurfaceGuard.isSafeDataUri(uri)) "ERROR: unsupported data URI"
        else { DryRun.ui(host, "webSurfaceOpenData", "id=$tabId mime=${mime ?: ""}") { try { host.surfaces.openData(tabId, uri, mime) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceConfig(json: String?): String = try {
        val s = (json ?: "{}").take(16384)
        DryRun.ui(host, "webSurfaceConfig", "len=${s.length}") { try { host.surfaces.configure(s) } catch (_: Throwable) {} }
        "OK"
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfacePermReply(reqId: String?, allow: Boolean, remember: Boolean): String = try {
        if (reqId.isNullOrBlank() || !Regex("^perm_[0-9]+$").matches(reqId)) "ERROR: bad perm id"
        else { DryRun.ui(host, "webSurfacePermReply", "id=$reqId allow=$allow") { try { host.surfaces.replyPermission(reqId, allow, remember) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceDownload(id: String?, url: String?, name: String?, mime: String?): String = try {
        val tabId = id
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else {
            val u = (url ?: "").trim()
            if (u.startsWith("data:", ignoreCase = true) && !SurfaceGuard.isSafeDataUri(u)) "ERROR: unsafe data download"
            else if (!u.startsWith("data:", ignoreCase = true) && SurfaceGuard.refusal(u) != null) "ERROR: ${SurfaceGuard.refusal(u)}"
            else { DryRun.ui(host, "webSurfaceDownload", "id=$tabId mime=${mime ?: ""}") { try { host.surfaces.startDownload(tabId, u, name, mime) } catch (_: Throwable) {} }; "OK" }
        }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceFind(id: String?, query: String?, dir: Int): String = try {
        val tabId = id
        if (tabId == null || !SurfaceGuard.validId(tabId)) "ERROR: bad tab id"
        else { DryRun.ui(host, "webSurfaceFind", "id=$tabId qLen=${(query ?: "").length} dir=$dir") { try { host.surfaces.find(tabId, (query ?: "").take(200), dir.coerceIn(-1, 1)) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceClearData(scope: String?): String = try {
        val sc = (scope ?: "").trim()
        if (sc != "cache" && sc != "cookies" && sc != "history" && sc != "all") "ERROR: unknown scope"
        else { DryRun.ui(host, "webSurfaceClearData", "scope=$sc") { try { host.surfaces.clearData(sc) } catch (_: Throwable) {} }; "OK" }
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun webSurfaceImmersive(on: Boolean): String = try {
        DryRun.ui(host, "webSurfaceImmersive", "on=$on") {
            try {
                host.setSystemBars(!on)
                host.surfaces.setImmersivePill(on)
            } catch (_: Throwable) {}
        }
        "OK"
    } catch (e: Throwable) { err(e) }
    @JavascriptInterface fun browserClose(): String = try { DryRun.ui(host, "browserClose", "hideBrowser") { host.hideBrowser() }; "OK" } catch (e: Throwable) { err(e) }

    // ---- signer identity ----
    // The signature is keyed by the APK's signing certificate and the device identity, and
    // carries a fresh nanosecond nonce per call, so every identity is unique and unreplayable,
    // and is coupled to whoever signed this APK (the user's build identity).
    private fun signerDigest(): String = try {
        @Suppress("DEPRECATION")
        val sigs = if (Build.VERSION.SDK_INT >= 28)
            host.packageManager.getPackageInfo(host.packageName, android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES).signingInfo?.apkContentsSigners
        else host.packageManager.getPackageInfo(host.packageName, android.content.pm.PackageManager.GET_SIGNATURES).signatures
        val md = java.security.MessageDigest.getInstance("SHA-256")
        md.digest(sigs?.firstOrNull()?.toByteArray() ?: ByteArray(0)).joinToString("") { "%02x".format(it) }
    } catch (e: Throwable) { "unsigned" }

    private fun deviceId(): String = try {
        @Suppress("HardwareIds")
        val id = android.provider.Settings.Secure.getString(host.contentResolver, android.provider.Settings.Secure.ANDROID_ID)
        if (id.isNullOrEmpty()) "unknown" else id
    } catch (e: Throwable) { "unknown" }

    private fun hmacHex(keyHex: String, msg: String): String {
        val mac = javax.crypto.Mac.getInstance("HmacSHA256")
        val key = keyHex.chunked(2).mapNotNull { it.toIntOrNull(16)?.toByte() }.toByteArray()
        mac.init(javax.crypto.spec.SecretKeySpec(key, "HmacSHA256"))
        return mac.doFinal(msg.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }
    }

    /** Signer-coupled identity: {signer, device, nonce (ns), sig=HMAC-SHA256(signer, …)}. */
    @JavascriptInterface
    fun signerSignature(): String = try {
        val nonce = System.nanoTime()
        val digest = signerDigest()
        val dev = deviceId()
        val sig = hmacHex(digest, "darkith:signer=$digest:device=$dev:nonce=$nonce")
        JSONObject().apply {
            put("signer", digest)
            put("device", dev)
            put("nonce", nonce.toString())
            put("sig", sig)
            put("algo", "HmacSHA256(signerDigest)")
        }.toString()
    } catch (e: Throwable) { err(e) }

    /** Recompute the HMAC for a returned {signer, nonce} and compare — proves coupling. */
    @JavascriptInterface
    fun verifySignerSignature(signer: String?, nonce: String?, sig: String?): Boolean = try {
        val digest = signerDigest()
        if (signer != digest) false
        else hmacHex(digest, "darkith:signer=$digest:device=${deviceId()}:nonce=$nonce") == sig
    } catch (e: Throwable) { false }

    private fun isPkgInstalled(pkg: String): Boolean = try {
        if (Build.VERSION.SDK_INT >= 33) {
            host.packageManager.getPackageInfo(pkg, android.content.pm.PackageManager.PackageInfoFlags.of(0))
        } else {
            @Suppress("DEPRECATION")
            host.packageManager.getPackageInfo(pkg, 0)
        }
        true
    } catch (_: Throwable) { false }

    private fun selfRepackCertDigest(): String = try {
        val f = java.io.File(ApkSignerRunner.KEY_DIR, ApkSignerRunner.KEY_FILE)
        if (!f.isFile) "UNGENERATED"
        else {
            val all = f.readBytes()
            val magic = ApkSignerRunner.MAGIC.toByteArray(Charsets.US_ASCII)
            if (all.size < magic.size + 4 || !all.copyOfRange(0, magic.size).contentEquals(magic)) "INVALID"
            else {
                val inp = java.io.DataInputStream(java.io.ByteArrayInputStream(all, magic.size, all.size - magic.size))
                val n = inp.readInt()
                val start = magic.size + 4
                if (n <= 0 || start + n >= all.size) "TRUNCATED"
                else {
                    val certDer = all.copyOfRange(start + n, all.size)
                    java.security.MessageDigest.getInstance("SHA-256").digest(certDer).joinToString("") { "%02x".format(it) }
                }
            }
        }
    } catch (_: Throwable) { "UNREADABLE" }

    /**
     * Read-only diagnostic answering WHY Android blocks ownership/install/exec actions:
     * returns live UID, SELinux attr, DeviceOwner/Admin state, signing cert parity,
     * ADB/Wireless Debugging flags, App Manager / Shizuku availability, and /sdcard noexec state.
     */
    @JavascriptInterface
    fun osOwnershipStatus(): String = try {
        val dpm = host.getSystemService(Context.DEVICE_POLICY_SERVICE) as android.app.admin.DevicePolicyManager
        val adminComp = android.content.ComponentName(host, DarkithAdminReceiver::class.java)
        val um = host.getSystemService(Context.USER_SERVICE) as android.os.UserManager
        val pm = host.getSystemService(Context.POWER_SERVICE) as android.os.PowerManager
        val seLinux = try {
            java.io.File("/proc/self/attr/current").readText(Charsets.UTF_8).trim().trim('\u0000')
        } catch (_: Throwable) { "SELINUX_RESTRICTED" }
        val sdNoexec = try {
            val mounts = java.io.File("/proc/mounts").readText(Charsets.UTF_8)
            mounts.lines().any { (it.contains("/storage/emulated") || it.contains("/sdcard")) && it.contains("noexec") }
        } catch (_: Throwable) { true }
        val adbOn = try {
            android.provider.Settings.Global.getInt(host.contentResolver, android.provider.Settings.Global.ADB_ENABLED, 0) == 1
        } catch (_: Throwable) { false }
        val adbWifiOn = try {
            android.provider.Settings.Global.getInt(host.contentResolver, "adb_wifi_enabled", 0) == 1
        } catch (_: Throwable) { false }
        val devOpts = try {
            android.provider.Settings.Global.getInt(host.contentResolver, android.provider.Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1
        } catch (_: Throwable) { false }
        val apkCert = signerDigest()
        val repackCert = selfRepackCertDigest()
        val certMatch = apkCert == repackCert
        JSONObject().apply {
            put("pkg", host.packageName)
            put("uid", android.os.Process.myUid())
            put("pid", android.os.Process.myPid())
            put("seLinux", seLinux)
            put("isDeviceOwner", dpm.isDeviceOwnerApp(host.packageName))
            put("isProfileOwner", dpm.isProfileOwnerApp(host.packageName))
            put("isAdminActive", dpm.isAdminActive(adminComp))
            put("isSystemUser", if (Build.VERSION.SDK_INT >= 23) um.isSystemUser else true)
            put("allFilesAccess", if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) Environment.isExternalStorageManager() else true)
            put("canInstallPackages", if (Build.VERSION.SDK_INT >= 26) host.packageManager.canRequestPackageInstalls() else true)
            put("batteryExempt", if (Build.VERSION.SDK_INT >= 23) pm.isIgnoringBatteryOptimizations(host.packageName) else true)
            put("adbEnabled", adbOn)
            put("adbWifiEnabled", adbWifiOn)
            put("developerOptions", devOpts)
            put("appManagerInstalled", isPkgInstalled("io.github.muntashirakon.AppManager"))
            put("shizukuInstalled", isPkgInstalled("moe.shizuku.privileged.api"))
            put("apkCertSha256", apkCert)
            put("repackCertSha256", repackCert)
            put("signingCertsMatch", certMatch)
            put("sdcardNoexec", sdNoexec)
            put("nativeLibDir", host.applicationInfo.nativeLibraryDir)
            put("filesDir", host.filesDir.absolutePath)
        }.toString()
    } catch (e: Throwable) { err(e) }

    /** Device Owner escape hatch (OwnerLauncherController pattern): requires exact "CLEAR_DEVICE_OWNER". */
    @JavascriptInterface
    fun clearDeviceOwner(confirm: String?): String {
        return try {
            if (confirm != "CLEAR_DEVICE_OWNER") {
                "ERROR: confirmation token required (pass 'CLEAR_DEVICE_OWNER')"
            } else {
                val dpm = host.getSystemService(Context.DEVICE_POLICY_SERVICE) as android.app.admin.DevicePolicyManager
                if (!dpm.isDeviceOwnerApp(host.packageName)) {
                    "ERROR: ${host.packageName} is not active Device Owner (uid=${android.os.Process.myUid()})"
                } else {
                    if (DryRun.hit("clearDeviceOwner", "pkg=${host.packageName}")) {
                        return "OK: dry-run intercepted"
                    }
                    @Suppress("DEPRECATION")
                    dpm.clearDeviceOwnerApp(host.packageName)
                    "OK: Device Owner cleared for ${host.packageName}"
                }
            }
        } catch (e: Throwable) { err(e) }
    }

    /** Open the exact native Android gate or probe instrument requested by the owner. */
    @JavascriptInterface
    fun openSystemOwnerGate(target: String?): String = try {
        val t = (target ?: "").trim().lowercase()
        val intent: Intent? = when (t) {
            "app_details", "restricted_settings" -> Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${host.packageName}"))
            "dev_options", "wireless_adb" -> Intent(android.provider.Settings.ACTION_APPLICATION_DEVELOPMENT_SETTINGS)
            "unknown_apps" -> if (Build.VERSION.SDK_INT >= 26) {
                Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${host.packageName}"))
            } else Intent(android.provider.Settings.ACTION_SECURITY_SETTINGS)
            "all_files" -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Intent(android.provider.Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:${host.packageName}"))
            } else Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${host.packageName}"))
            "battery" -> if (Build.VERSION.SDK_INT >= 23) {
                Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${host.packageName}"))
            } else Intent(android.provider.Settings.ACTION_SETTINGS)
            "device_admin" -> Intent(android.app.admin.DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN).apply {
                putExtra(android.app.admin.DevicePolicyManager.EXTRA_DEVICE_ADMIN, android.content.ComponentName(host, DarkithAdminReceiver::class.java))
                putExtra(android.app.admin.DevicePolicyManager.EXTRA_ADD_EXPLANATION, "Enable Darkith Homekeeper Device Admin identity")
            }
            "app_manager" -> host.packageManager.getLaunchIntentForPackage("io.github.muntashirakon.AppManager")
            "shizuku" -> host.packageManager.getLaunchIntentForPackage("moe.shizuku.privileged.api")
            else -> null
        }
        if (intent == null) {
            if (t == "app_manager" || t == "shizuku") "ERROR: package not installed for gate '$t'"
            else "ERROR: unknown owner gate '$t'"
        } else {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            DryRun.ui(host, "openSystemOwnerGate", DryRun.intentDetail(intent)) { host.startActivity(intent) }
            "OK: opened $t"
        }
    } catch (e: Throwable) { err(e) }

    /* ------------------------------------------------------------ device families
       One JS object ("darkith") must expose everything, so DeviceBridge's families are
       forwarded here rather than registered as a second interface. SPI-19: each family
       (dial/sms/contacts/camera/clock/media/notif/sys) is whole. */
    private val dev by lazy { DeviceBridge(host) }

    @JavascriptInterface fun deviceVersion(): String = dev.version()
    @JavascriptInterface fun deviceResult(id: String?): String = dev.deviceResult(id)

    /* sys */
    @JavascriptInterface fun sysInfo(): String = dev.sysInfo()
    @JavascriptInterface fun sysPermissions(): String = dev.sysPermissions()
    @JavascriptInterface fun sysRequest(perms: String?): String = dev.sysRequest(perms ?: "")

    /* OMEGA-HARDWARE:BEGIN */
    private val hw by lazy { HardwareBridge(host) }
    @JavascriptInterface fun hwCaps(): String = hw.caps()
    @JavascriptInterface fun hwBtScan(seconds: Int): String = hw.btScan(seconds)
    @JavascriptInterface fun hwBtBonded(): String = hw.btBonded()
    @JavascriptInterface fun hwLanDiscover(type: String?, seconds: Int): String = hw.lanDiscover(type, seconds)
    @JavascriptInterface fun hwLanInfo(): String = hw.lanInfo()
    @JavascriptInterface fun hwSensors(): String = hw.sensors()
    @JavascriptInterface fun hwSensorRead(which: String?, ms: Int): String = hw.sensorRead(which, ms)
    @JavascriptInterface fun hwNfc(): String = hw.nfc()
    @JavascriptInterface fun hwUsb(): String = hw.usb()
    @JavascriptInterface fun hwOpen(what: String?): String = hw.open(what)
    @JavascriptInterface fun hwPermCensus(): String = hw.permCensus()
    @JavascriptInterface fun hwPermRequest(mode: String?): String = hw.permRequest(mode)
    /* OMEGA-HARDWARE:END */

    /* dial */
    @JavascriptInterface fun dialNumber(number: String?): String = dev.dialNumber(number)
    @JavascriptInterface fun dialCall(number: String?): String = dev.dialCall(number)
    @JavascriptInterface fun dialTelephony(): String = dev.dialTelephony()

    /* sms */
    @JavascriptInterface fun smsSend(number: String?, text: String?): String = dev.smsSend(number, text)
    @JavascriptInterface fun smsCompose(number: String?, text: String?): String = dev.smsCompose(number, text)
    @JavascriptInterface fun smsInbox(limit: Int): String = dev.smsInbox(limit)

    /* contacts */
    @JavascriptInterface fun contactsList(limit: Int): String = dev.contactsList(limit)
    @JavascriptInterface fun contactsSearch(q: String?): String = dev.contactsSearch(q)
    @JavascriptInterface fun contactsAdd(name: String?, number: String?, email: String?): String = dev.contactsAdd(name, number, email)

    /* camera */
    @JavascriptInterface fun cameraList(): String = dev.cameraList()
    @JavascriptInterface fun cameraCapture(): String = dev.cameraCapture()
    @JavascriptInterface fun cameraPickImage(): String = dev.cameraPickImage()

    /* clock */
    @JavascriptInterface fun clockSetAlarm(h: Int, m: Int, label: String?, skipUi: Boolean): String = dev.clockSetAlarm(h, m, label, skipUi)
    @JavascriptInterface fun clockTimer(seconds: Int, label: String?): String = dev.clockTimer(seconds, label)
    @JavascriptInterface fun clockShowAlarms(): String = dev.clockShowAlarms()

    /* media */
    @JavascriptInterface fun mediaList(kind: String?, limit: Int): String = dev.mediaList(kind, limit)

    /* notif */
    @JavascriptInterface fun notifPost(title: String?, body: String?): String = dev.notifPost(title, body)
    @JavascriptInterface fun notifCancelAll(): String = dev.notifCancelAll()

    /* ------------------------------------------------------------ dry-run dispatch (Path D)
       Called ONLY by DryRunBridge ("darkithDry"), intentionally NOT @JavascriptInterface here
       so HomekeeperBridge keeps its exact pinned 111-leaf Merkle root. */
    private fun dryS(a: JSONArray, i: Int): String = if (i < a.length() && !a.isNull(i)) a.optString(i, "") else ""
    private fun dryN(a: JSONArray, i: Int): String? = if (i < a.length() && !a.isNull(i)) a.optString(i) else null

    internal fun dryRunDispatch(method: String?, argsJson: String?): String {
        val m = (method ?: "").trim()
        val a = try {
            if (argsJson.isNullOrBlank()) JSONArray() else JSONArray(argsJson)
        } catch (e: Throwable) {
            return JSONObject()
                .put("dryRun", true)
                .put("method", m)
                .put("result", "ERROR: bad argsJson")
                .put("intercepted", false)
                .put("hits", JSONArray())
                .toString()
        }
        return DryRun.run(m) {
            when (m) {
                "browserClose" -> browserClose()
                "browserOpen" -> browserOpen(dryN(a, 0))
                "cameraCapture" -> cameraCapture()
                "cameraPickImage" -> cameraPickImage()
                "clearDeviceOwner" -> clearDeviceOwner(dryN(a, 0))
                "clockSetAlarm" -> clockSetAlarm(a.optInt(0), a.optInt(1), dryN(a, 2), a.optBoolean(3))
                "clockShowAlarms" -> clockShowAlarms()
                "clockTimer" -> clockTimer(a.optInt(0), dryN(a, 1))
                "contactsAdd" -> contactsAdd(dryN(a, 0), dryN(a, 1), dryN(a, 2))
                "copyText" -> copyText(dryN(a, 0))
                "dialCall" -> dialCall(dryN(a, 0))
                "dialNumber" -> dialNumber(dryN(a, 0))
                "forgeChimera" -> forgeChimera(dryS(a, 0), dryS(a, 1), dryS(a, 2), dryS(a, 3))
                "forgeNative" -> forgeNative(dryN(a, 0), dryN(a, 1), dryN(a, 2))
                "forgeRenderNative" -> forgeRenderNative(dryN(a, 0), dryN(a, 1), dryN(a, 2))
                "graftAlpineAdd" -> graftAlpineAdd(dryN(a, 0))
                "graftAlpineExec" -> graftAlpineExec(dryN(a, 0), a.optInt(1))
                "healSource" -> healSource(dryN(a, 0), dryN(a, 1))
                "hwBtScan" -> hwBtScan(a.optInt(0))
                "hwLanDiscover" -> hwLanDiscover(dryN(a, 0), a.optInt(1))
                "hwOpen" -> hwOpen(dryN(a, 0))
                "hwPermRequest" -> hwPermRequest(dryN(a, 0))
                "ingestSubstrate" -> ingestSubstrate(dryN(a, 0), dryN(a, 1))
                "installApkNative" -> installApkNative(dryN(a, 0))
                "launchApp" -> launchApp(dryS(a, 0))
                "netRun" -> netRun(dryN(a, 0))
                "notifCancelAll" -> notifCancelAll()
                "notifPost" -> notifPost(dryN(a, 0), dryN(a, 1))
                "openAppDetails" -> openAppDetails(dryN(a, 0))
                "openExternal" -> openExternal(dryN(a, 0))
                "openOmegaScreen" -> openOmegaScreen()
                "openSystemOwnerGate" -> openSystemOwnerGate(dryN(a, 0))
                "openWith" -> openWith(dryS(a, 0), dryS(a, 1), dryS(a, 2))
                "pkgKillBackground" -> pkgKillBackground(dryN(a, 0))
                "pkgUninstall" -> pkgUninstall(dryN(a, 0))
                "requestStorage" -> requestStorage()
                "selfRepack" -> selfRepack(dryN(a, 0))
                "selfRepackAssets" -> selfRepackAssets(dryN(a, 0))
                "smsCompose" -> smsCompose(dryN(a, 0), dryN(a, 1))
                "smsSend" -> smsSend(dryN(a, 0), dryN(a, 1))
                "sysRequest" -> sysRequest(dryN(a, 0))
                "webSurfaceBounds" -> webSurfaceBounds(dryN(a, 0), a.optDouble(1), a.optDouble(2), a.optDouble(3), a.optDouble(4), a.optBoolean(5))
                "webSurfaceClearData" -> webSurfaceClearData(dryN(a, 0))
                "webSurfaceClose" -> webSurfaceClose(dryN(a, 0))
                "webSurfaceConfig" -> webSurfaceConfig(dryN(a, 0))
                "webSurfaceDownload" -> webSurfaceDownload(dryN(a, 0), dryN(a, 1), dryN(a, 2), dryN(a, 3))
                "webSurfaceFind" -> webSurfaceFind(dryN(a, 0), dryN(a, 1), a.optInt(2))
                "webSurfaceGoto" -> webSurfaceGoto(dryN(a, 0), dryN(a, 1))
                "webSurfaceImmersive" -> webSurfaceImmersive(a.optBoolean(0))
                "webSurfaceNav" -> webSurfaceNav(dryN(a, 0), dryN(a, 1))
                "webSurfaceOpenData" -> webSurfaceOpenData(dryN(a, 0), dryN(a, 1), dryN(a, 2))
                "webSurfacePermReply" -> webSurfacePermReply(dryN(a, 0), a.optBoolean(1), a.optBoolean(2))
                else -> "ERROR: method not registered for dry-run: $m"
            }
        }.toString()
    }
}
