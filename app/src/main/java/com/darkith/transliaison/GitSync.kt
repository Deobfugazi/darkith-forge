package com.darkith.transliaison

import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.EOFException
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Base64
import java.util.zip.GZIPInputStream

/**
 * Online access for the Homekeeper terminal: plain HTTPS (curl/wget) and a real clone / pull / push
 * against a GitHub repository over the REST API. No android.* imports, so the whole file is
 * exercised on a plain JVM against a local mock server (tools/git_sync_test.sh).
 *
 * Credentials: the token is attached ONLY to https requests whose host is in [AUTH_HOSTS] (or the
 * test override), on every redirect hop separately. It is never printed, logged or returned.
 */
object NetCore {

    val AUTH_HOSTS = setOf("api.github.com", "github.com", "codeload.github.com", "uploads.github.com")
    const val MAX_BODY = 256L * 1024 * 1024
    const val UA = "Homekeeper-Omega/1"

    class Resp(val status: Int, val headers: Map<String, String>, val body: ByteArray)

    /** A download that was written straight to disk: the body never entered the heap. */
    class Saved(val status: Int, val headers: Map<String, String>, val bytes: Long, val path: String)

    class NetError(msg: String) : Exception(msg)

    /** [authHosts] / [allowHttp] are widened only by tests; production uses the defaults. */
    class Config(
        val token: String? = null,
        val authHosts: Set<String> = AUTH_HOSTS,
        val allowHttp: Boolean = false,
        val connectMs: Int = 15_000,
        val readMs: Int = 40_000,
        val maxBody: Long = MAX_BODY,
        val deadlineMs: Long = 300_000,
        val retries: Int = 2,
        val backoffMs: Long = 700
    )

    /** What a transport failure means to the user, in plain words. Never includes the URL's query or any header. */
    fun classify(e: Exception, host: String): String = when (e) {
        is java.net.UnknownHostException -> "no network: could not resolve $host (offline, or DNS blocked). Your local edits are safe; run the same command again when you are online"
        is java.net.ConnectException -> "network unreachable: cannot connect to $host (offline, captive portal, or firewall). Your local edits are safe; retry when online"
        is java.net.SocketTimeoutException -> "network too slow: timed out talking to $host. Retry on a better connection; nothing was changed locally"
        is javax.net.ssl.SSLException -> "TLS problem talking to $host (${e.javaClass.simpleName}): check the phone's date/time and any VPN or proxy"
        else -> "network error talking to $host: ${e.javaClass.simpleName}"
    }

    /** Retries transport failures and 5xx/429 with backoff, but only where repeating is harmless:
     *  GET/HEAD always, other methods only when [idempotent] (e.g. creating a blob: same bytes, same id). */
    fun request(
        method: String, url: String, headers: Map<String, String> = emptyMap(), body: ByteArray? = null,
        cfg: Config = Config(), follow: Boolean = true, idempotent: Boolean = false
    ): Resp {
        val safe = idempotent || method == "GET" || method == "HEAD"
        var attempt = 0
        while (true) {
            try {
                val r = requestOnce(method, url, headers, body, cfg, follow)
                if (safe && (r.status == 429 || r.status in 500..599) && attempt < cfg.retries) { attempt++; Thread.sleep(cfg.backoffMs * attempt); continue }
                return r
            } catch (e: NetError) { throw e
            } catch (e: java.io.IOException) {
                if (safe && attempt < cfg.retries && e !is javax.net.ssl.SSLException) { attempt++; Thread.sleep(cfg.backoffMs * attempt); continue }
                throw NetError(classify(e, try { URL(url).host } catch (x: Exception) { "the server" }))
            }
        }
    }

    /**
     * Download [url] to [dest] in 32 KiB chunks. The body is never held in memory, so an
     * APK-sized file cannot exhaust the ~192 MB heap the way a buffered read does.
     * The file is written to [dest].part and renamed only after the last byte lands, so an
     * interrupted download never leaves a truncated file that looks complete.
     */
    fun download(
        url: String, dest: java.io.File, headers: Map<String, String> = emptyMap(),
        cfg: Config = Config(), onProgress: ((Long, Long) -> Unit)? = null
    ): Saved {
        val part = java.io.File(dest.parentFile, dest.name + ".part")
        var attempt = 0
        while (true) {
            try {
                return downloadOnce(url, dest, part, headers, cfg, onProgress)
            } catch (e: NetError) { throw e
            } catch (e: java.io.IOException) {
                part.delete()
                if (attempt < cfg.retries && e !is javax.net.ssl.SSLException) { attempt++; Thread.sleep(cfg.backoffMs * attempt); continue }
                throw NetError(classify(e, try { URL(url).host } catch (x: Exception) { "the server" }))
            }
        }
    }

    private fun downloadOnce(
        url: String, dest: java.io.File, part: java.io.File, headers: Map<String, String>,
        cfg: Config, onProgress: ((Long, Long) -> Unit)?
    ): Saved {
        val t0 = System.currentTimeMillis()
        var cur = url
        for (hop in 0..5) {
            if (System.currentTimeMillis() - t0 > cfg.deadlineMs) throw NetError("deadline exceeded")
            val c = open("GET", cur, headers, null, cfg)
            val code = c.responseCode
            val hdr = HashMap<String, String>()
            for ((k, v) in c.headerFields) if (k != null && v.isNotEmpty()) hdr[k.lowercase()] = v.last()
            if (code in listOf(301, 302, 303, 307, 308) && hdr["location"] != null) {
                cur = URL(URL(cur), hdr["location"]).toString()
                c.disconnect(); continue
            }
            if (code >= 400) {
                val raw = try { c.errorStream?.bufferedReader()?.use { it.readText() }?.take(300) } catch (e: Exception) { null }
                val clean = when {
                    raw.isNullOrBlank() -> ""
                    raw.contains("<html", true) || raw.contains("<head", true) || raw.contains("<!doctype", true) ->
                        "HTML error page (repo private/missing token, or release asset not published)"
                    else -> raw.replace(Regex("\\s+"), " ").trim()
                }
                c.disconnect(); part.delete()
                throw NetError("HTTP $code from ${URL(cur).host}${if (clean.isEmpty()) "" else ": $clean"}")
            }
            val total = hdr["content-length"]?.toLongOrNull() ?: -1L
            var written = 0L
            dest.parentFile?.mkdirs()
            part.delete()
            val stream = c.inputStream
            java.io.FileOutputStream(part).use { out ->
                val buf = ByteArray(32768)
                stream.use {
                    while (true) {
                        val n = it.read(buf); if (n < 0) break
                        out.write(buf, 0, n); written += n
                        if (written > cfg.maxBody) { c.disconnect(); part.delete(); throw NetError("response larger than ${cfg.maxBody} bytes") }
                        onProgress?.invoke(written, total)
                    }
                }
                out.flush(); out.fd.sync()
            }
            c.disconnect()
            if (total >= 0 && written != total) {
                part.delete()
                throw NetError("short read: got $written of $total bytes from ${URL(cur).host} — the file is NOT complete")
            }
            if (!part.renameTo(dest)) {
                dest.delete()
                if (!part.renameTo(dest)) { part.delete(); throw NetError("could not move the download into place at ${dest.path}") }
            }
            return Saved(code, hdr, written, dest.path)
        }
        throw NetError("too many redirects")
    }

    /** One connection, fully configured. Both request() and download() use this, so the
     *  auth/TLS/redirect policy cannot drift between the buffered and streamed paths. */
    private fun open(
        method: String, url: String, headers: Map<String, String>, body: ByteArray?, cfg: Config
    ): HttpURLConnection {
        val u = try { URL(url) } catch (e: Exception) { throw NetError("bad url: $url") }
        val https = u.protocol == "https"
        if (!https && !(cfg.allowHttp && u.protocol == "http")) throw NetError("only https is allowed (got ${u.protocol})")
        val c = u.openConnection() as HttpURLConnection
        c.instanceFollowRedirects = false
        c.connectTimeout = cfg.connectMs; c.readTimeout = cfg.readMs
        // Android's HttpURLConnection accepts PATCH; a desktop JVM does not, so fall back to the override header.
        try { c.requestMethod = method } catch (e: java.net.ProtocolException) { c.requestMethod = "POST"; c.setRequestProperty("X-HTTP-Method-Override", method) }
        c.setRequestProperty("User-Agent", UA)
        val authed = cfg.token != null && u.host in cfg.authHosts && (https || cfg.allowHttp)
        for ((k, v) in headers) {
            if (k.equals("authorization", true)) continue
            if (k.equals("accept", true) && u.host !in cfg.authHosts) continue
            c.setRequestProperty(k, v)
        }
        if (authed) c.setRequestProperty("Authorization", "Bearer " + cfg.token)
        if (body != null) { c.doOutput = true; c.outputStream.use { it.write(body) } }
        return c
    }

    private fun requestOnce(
        method: String, url: String, headers: Map<String, String>, body: ByteArray?,
        cfg: Config, follow: Boolean
    ): Resp {
        val t0 = System.currentTimeMillis()
        var cur = url; var m = method; var b = body
        for (hop in 0..5) {
            if (System.currentTimeMillis() - t0 > cfg.deadlineMs) throw NetError("deadline exceeded")
            val c = open(m, cur, headers, b, cfg)
            val code = c.responseCode
            val hdr = HashMap<String, String>()
            for ((k, v) in c.headerFields) if (k != null && v.isNotEmpty()) hdr[k.lowercase()] = v.last()
            if (follow && code in listOf(301, 302, 303, 307, 308) && hdr["location"] != null) {
                cur = URL(URL(cur), hdr["location"]).toString()
                if (code == 303 || ((code == 301 || code == 302) && m == "POST")) { m = "GET"; b = null }
                c.disconnect(); continue
            }
            val stream = if (code >= 400) c.errorStream else c.inputStream
            val out = ByteArrayOutputStream()
            if (stream != null) stream.use {
                val buf = ByteArray(32768)
                while (true) {
                    val n = it.read(buf); if (n < 0) break
                    out.write(buf, 0, n)
                    if (out.size() > cfg.maxBody) throw NetError("response larger than ${cfg.maxBody} bytes")
                }
            }
            c.disconnect()
            return Resp(code, hdr, out.toByteArray())
        }
        throw NetError("too many redirects")
    }
}

object MiniJson {
    fun parse(s: String): Any? { val p = P(s); p.ws(); val v = p.value(); p.ws(); if (p.i != s.length) throw IllegalArgumentException("trailing json"); return v }
    private class P(val s: String) {
        var i = 0
        fun ws() { while (i < s.length && s[i].isWhitespace()) i++ }
        fun value(): Any? {
            ws(); if (i >= s.length) throw IllegalArgumentException("eof")
            return when (val c = s[i]) {
                '{' -> { i++; val m = LinkedHashMap<String, Any?>(); ws(); if (s[i] == '}') { i++; return m }
                    while (true) { ws(); val k = str(); ws(); expect(':'); m[k] = value(); ws(); if (s[i] == ',') { i++; continue }; expect('}'); return m } }
                '[' -> { i++; val l = ArrayList<Any?>(); ws(); if (s[i] == ']') { i++; return l }
                    while (true) { l.add(value()); ws(); if (s[i] == ',') { i++; continue }; expect(']'); return l } }
                '"' -> str()
                't' -> { lit("true"); true }
                'f' -> { lit("false"); false }
                'n' -> { lit("null"); null }
                else -> { if (c == '-' || c.isDigit()) num() else throw IllegalArgumentException("bad json at $i") }
            }
        }
        fun expect(c: Char) { if (i >= s.length || s[i] != c) throw IllegalArgumentException("expected $c at $i"); i++ }
        fun lit(w: String) { if (!s.startsWith(w, i)) throw IllegalArgumentException("bad literal at $i"); i += w.length }
        fun num(): Any { val st = i; while (i < s.length && (s[i].isDigit() || s[i] in "+-.eE")) i++; val t = s.substring(st, i); return t.toLongOrNull() ?: t.toDouble() }
        fun str(): String {
            expect('"'); val sb = StringBuilder()
            while (true) {
                if (i >= s.length) throw IllegalArgumentException("unterminated string")
                val c = s[i++]
                if (c == '"') return sb.toString()
                if (c != '\\') { sb.append(c); continue }
                when (val e = s[i++]) {
                    'n' -> sb.append('\n'); 't' -> sb.append('\t'); 'r' -> sb.append('\r'); 'b' -> sb.append('\b'); 'f' -> sb.append('\u000c')
                    'u' -> { sb.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }
                    else -> sb.append(e)
                }
            }
        }
    }
    fun quote(s: String): String {
        val sb = StringBuilder("\"")
        for (c in s) when {
            c == '"' -> sb.append("\\\""); c == '\\' -> sb.append("\\\\"); c == '\n' -> sb.append("\\n"); c == '\r' -> sb.append("\\r"); c == '\t' -> sb.append("\\t")
            c < ' ' -> sb.append("\\u%04x".format(c.code)); else -> sb.append(c)
        }
        return sb.append('"').toString()
    }
    @Suppress("UNCHECKED_CAST") fun obj(v: Any?): Map<String, Any?> = v as? Map<String, Any?> ?: throw IllegalArgumentException("expected object")
    @Suppress("UNCHECKED_CAST") fun arr(v: Any?): List<Any?> = v as? List<Any?> ?: throw IllegalArgumentException("expected array")
}

class GitSync(
    private val token: String?,
    private val api: String = "https://api.github.com",
    private val testCfg: NetCore.Config? = null,
    private val log: (String) -> Unit = {}
) {
    class GitError(msg: String) : Exception(msg)

    private val cfg: NetCore.Config get() = testCfg ?: NetCore.Config(token = token)

    companion object {
        const val META = ".hk-git.json"
        const val MAX_FILES = 20000
        const val MAX_BLOB = 50L * 1024 * 1024
        const val MAX_TAR_BYTES = 256L * 1024 * 1024

        fun blobSha(bytes: ByteArray): String {
            val md = MessageDigest.getInstance("SHA-1")
            md.update(("blob " + bytes.size + "\u0000").toByteArray(Charsets.US_ASCII)); md.update(bytes)
            return md.digest().joinToString("") { "%02x".format(it) }
        }
        fun validRepo(s: String) = Regex("[A-Za-z0-9._-]{1,100}/[A-Za-z0-9._-]{1,100}").matches(s) && !s.contains("..")
        private fun safeRel(p: String): Boolean = p.isNotEmpty() && !p.startsWith("/") && p.split("/").none { it == ".." || it == "." || it.isEmpty() } && p != META && !p.startsWith(".git/")
    }

    class Entry(val sha: String, val exec: Boolean)
    class Meta(val repo: String, val branch: String, val base: String, val files: MutableMap<String, Entry>,
               val pendingMsg: String? = null, val pendingAt: String? = null) {
        val hasPending get() = pendingAt != null
        fun withPending(msg: String?, at: String?) = Meta(repo, branch, base, files, msg, at)
        fun toJson(): String {
            val sb = StringBuilder("{\"repo\":${MiniJson.quote(repo)},\"branch\":${MiniJson.quote(branch)},\"base\":${MiniJson.quote(base)},")
            if (pendingAt != null) sb.append("\"pending\":{\"msg\":${MiniJson.quote(pendingMsg ?: "")},\"at\":${MiniJson.quote(pendingAt)}},")
            sb.append("\"files\":{")
            sb.append(files.entries.sortedBy { it.key }.joinToString(",") { "${MiniJson.quote(it.key)}:[${MiniJson.quote(it.value.sha)},${it.value.exec}]" })
            return sb.append("}}").toString()
        }
        companion object {
            fun fromJson(s: String): Meta {
                val o = MiniJson.obj(MiniJson.parse(s))
                val f = LinkedHashMap<String, Entry>()
                for ((k, v) in MiniJson.obj(o["files"])) { val a = MiniJson.arr(v); f[k] = Entry(a[0] as String, a[1] as Boolean) }
                val pd = o["pending"]?.let { MiniJson.obj(it) }
                return Meta(o["repo"] as String, o["branch"] as String, o["base"] as String, f,
                    (pd?.get("msg") as? String)?.takeIf { it.isNotEmpty() }, pd?.get("at") as? String)
            }
        }
    }

    // ───────── REST helpers ─────────
    private fun hdr() = mapOf("Accept" to "application/vnd.github+json", "X-GitHub-Api-Version" to "2022-11-28")

    private fun call(method: String, path: String, body: String? = null): Map<String, Any?> {
        val h = HashMap(hdr()); if (body != null) h["Content-Type"] = "application/json"
        val r = NetCore.request(method, api + path, h, body?.toByteArray(), cfg)
        val txt = String(r.body, Charsets.UTF_8)
        if (r.status !in 200..299) {
            val msg = try { MiniJson.obj(MiniJson.parse(txt))["message"] as? String } catch (e: Exception) { null }
            val hint = when (r.status) {
                401 -> " (token missing, wrong, or expired — git token set <PAT>)"
                403 -> " (token lacks permission, or rate-limited)"
                404 -> " (repo or branch not found — a private repo needs a token with Contents access)"
                409 -> " (conflict)"; 422 -> " (rejected: remote moved or invalid — git pull first)"
                else -> ""
            }
            throw GitError("GitHub ${r.status}: ${msg ?: txt.take(120)}$hint")
        }
        return if (txt.isBlank()) emptyMap() else MiniJson.obj(MiniJson.parse(txt))
    }

    private fun headSha(repo: String, branch: String): String {
        val o = MiniJson.obj(call("GET", "/repos/$repo/git/ref/heads/$branch")["object"])
        return o["sha"] as String
    }
    private fun treeOf(repo: String, commit: String): String =
        MiniJson.obj(call("GET", "/repos/$repo/git/commits/$commit")["tree"])["sha"] as String

    private fun readExactOrEof(ins: InputStream, buf: ByteArray): Boolean {
        var off = 0
        while (off < buf.size) {
            val n = ins.read(buf, off, buf.size - off)
            if (n < 0) {
                if (off == 0) return false
                throw EOFException("truncated tar block")
            }
            off += n
        }
        return true
    }

    private fun readExactBytes(ins: InputStream, len: Int): ByteArray {
        val out = ByteArray(len)
        var off = 0
        while (off < len) {
            val n = ins.read(out, off, len - off)
            if (n < 0) throw EOFException("truncated tar entry")
            off += n
        }
        return out
    }

    private fun skipExactBytes(ins: InputStream, len: Long) {
        var rem = len
        val scratch = ByteArray(8192)
        while (rem > 0) {
            val ask = minOf(rem, scratch.size.toLong()).toInt()
            val n = ins.read(scratch, 0, ask)
            if (n < 0) throw EOFException("truncated tar padding/entry")
            rem -= n
        }
    }

    /** Downloads the tarball at [ref] via disk streaming and returns relative path -> (bytes, exec). */
    private fun tarball(repo: String, ref: String): Map<String, Pair<ByteArray, Boolean>> {
        val tgz = File.createTempFile("dk-sync-", ".tgz")
        val part = File(tgz.parentFile, tgz.name + ".part")
        try {
            try {
                NetCore.download("$api/repos/$repo/tarball/$ref", tgz, mapOf("Accept" to "application/vnd.github+json"), cfg)
            } catch (e: NetCore.NetError) {
                if (e.message?.contains("HTTP 404") == true) {
                    throw GitError("GitHub 404 downloading $repo@$ref (repo/branch not found — private repos need a token)")
                }
                throw e
            }
            val out = LinkedHashMap<String, Pair<ByteArray, Boolean>>()
            val hdr = ByteArray(512)
            var tarBytes = 0L
            var longName: String? = null
            try {
                GZIPInputStream(BufferedInputStream(FileInputStream(tgz), 32768), 32768).use { gz ->
                    while (readExactOrEof(gz, hdr)) {
                        tarBytes += 512L
                        if (tarBytes > MAX_TAR_BYTES) throw GitError("tarball exceeds $MAX_TAR_BYTES bytes")
                        if (hdr.all { it.toInt() == 0 }) break
                        fun field(a: Int, n: Int) = String(hdr, a, n, Charsets.UTF_8).substringBefore('\u0000')
                        var name = field(0, 100)
                        val prefix = field(345, 155)
                        if (prefix.isNotEmpty()) name = "$prefix/$name"
                        val size = field(124, 12).trim().ifEmpty { "0" }.toLong(8)
                        if (size < 0 || size > MAX_BLOB) throw GitError("tar entry $name size $size exceeds limit")
                        val mode = field(100, 8).trim().ifEmpty { "0" }.toInt(8)
                        val type = hdr[156].toInt().toChar()
                        val pad = ((512L - (size % 512L)) % 512L)
                        tarBytes += size + pad
                        if (tarBytes > MAX_TAR_BYTES) throw GitError("tarball exceeds $MAX_TAR_BYTES bytes")
                        when (type) {
                            'L' -> {
                                if (size > 1_048_576L) throw GitError("tar long name header too large")
                                longName = String(readExactBytes(gz, size.toInt()), Charsets.UTF_8).substringBefore('\u0000')
                                if (pad > 0) skipExactBytes(gz, pad)
                            }
                            'x', 'g' -> {
                                if (size > 1_048_576L) throw GitError("tar pax header too large")
                                val txt = String(readExactBytes(gz, size.toInt()), Charsets.UTF_8)
                                Regex("\\d+ path=([^\\n]*)\\n").find(txt)?.let { longName = it.groupValues[1] }
                                if (pad > 0) skipExactBytes(gz, pad)
                            }
                            '0', '\u0000' -> {
                                val full = longName ?: name; longName = null
                                val rel = full.substringAfter('/', "")
                                if (rel.isNotEmpty() && safeRel(rel)) {
                                    if (out.size >= MAX_FILES) throw GitError("repo has more than $MAX_FILES files")
                                    out[rel] = Pair(readExactBytes(gz, size.toInt()), (mode and 0x49) != 0)
                                    if (pad > 0) skipExactBytes(gz, pad)
                                } else {
                                    skipExactBytes(gz, size + pad)
                                }
                            }
                            else -> {
                                longName = null
                                skipExactBytes(gz, size + pad)
                            }
                        }
                    }
                }
            } catch (e: GitError) {
                throw e
            } catch (e: Exception) {
                throw GitError("tarball is not gzip: ${e.message}")
            }
            return out
        } finally {
            tgz.delete()
            part.delete()
        }
    }

    private fun writeFile(root: File, rel: String, bytes: ByteArray, exec: Boolean) {
        val f = File(root, rel)
        val canon = f.canonicalFile
        if (!canon.path.startsWith(root.canonicalPath + File.separator)) throw GitError("refusing to write outside the repo: $rel")
        canon.parentFile?.mkdirs(); canon.writeBytes(bytes)
        if (exec) canon.setExecutable(true, false)
    }

    private fun scan(root: File): Map<String, Pair<File, String>> {
        val out = LinkedHashMap<String, Pair<File, String>>()
        val base = root.canonicalPath
        fun walk(d: File) {
            val kids = d.listFiles() ?: return
            for (k in kids.sortedBy { it.name }) {
                if (k.name == ".git" || (d == root && k.name == META)) continue
                if (java.nio.file.Files.isSymbolicLink(k.toPath())) continue
                if (k.isDirectory) walk(k)
                else if (k.isFile) {
                    if (out.size >= MAX_FILES) throw GitError("more than $MAX_FILES files in the working tree")
                    if (k.length() > MAX_BLOB) throw GitError("${k.name} is larger than ${MAX_BLOB / 1048576} MB")
                    val rel = k.canonicalPath.removePrefix(base + File.separator)
                    if (safeRel(rel)) out[rel] = Pair(k, blobSha(k.readBytes()))
                }
            }
        }
        walk(root)
        return out
    }

    private fun loadMeta(root: File): Meta {
        val f = File(root, META)
        if (!f.isFile) throw GitError("${root.path} is not a synced repo (no $META) — git clone owner/repo first")
        return Meta.fromJson(f.readText())
    }
    private fun saveMeta(root: File, m: Meta) { File(root, META).writeText(m.toJson()) }

    // ───────── commands ─────────
    fun clone(repoIn: String, branchIn: String?, root: File): String {
        if (!validRepo(repoIn)) throw GitError("repo must look like owner/name")
        if (File(root, META).exists()) throw GitError("${root.path} is already a synced repo — use git pull")
        if (root.exists() && (root.listFiles()?.isNotEmpty() == true)) throw GitError("${root.path} is not empty")
        val branch = branchIn ?: (call("GET", "/repos/$repoIn")["default_branch"] as? String ?: "main")
        val head = headSha(repoIn, branch)
        val files = tarball(repoIn, head)
        root.mkdirs()
        val m = Meta(repoIn, branch, head, LinkedHashMap())
        for ((rel, d) in files) { writeFile(root, rel, d.first, d.second); m.files[rel] = Entry(blobSha(d.first), d.second) }
        saveMeta(root, m)
        return "cloned $repoIn@$branch ${head.take(10)}: ${files.size} files -> ${root.path}"
    }

    fun status(root: File): String {
        val m = loadMeta(root)
        val (mod, add, del) = diff(root, m)
        val sb = StringBuilder(repoLine(m) + "\n")
        if (m.hasPending) sb.append("PENDING SYNC since ${m.pendingAt}: a push was interrupted by the network; git sync replays it\n")
        if (mod.isEmpty() && add.isEmpty() && del.isEmpty()) sb.append("clean — nothing to push")
        else { mod.forEach { sb.append("  M $it\n") }; add.forEach { sb.append("  A $it\n") }; del.forEach { sb.append("  D $it\n") } }
        return sb.toString().trimEnd()
    }
    private fun repoLine(m: Meta) = "${m.repo}@${m.branch} base ${m.base.take(10)}"

    private data class Diff(val mod: List<String>, val add: List<String>, val del: List<String>)
    private fun diff(root: File, m: Meta): Diff {
        val now = scan(root)
        val mod = now.filter { (k, v) -> m.files[k]?.let { it.sha != v.second } ?: false }.keys.toList()
        val add = now.keys.filter { m.files[it] == null }
        val del = m.files.keys.filter { now[it] == null }
        return Diff(mod, add, del)
    }

    fun pull(root: File): String {
        val m = loadMeta(root)
        val head = headSha(m.repo, m.branch)
        if (head == m.base) return "already up to date (${head.take(10)})"
        val remote = tarball(m.repo, head)
        val now = scan(root)
        var updated = 0; var added = 0; var removed = 0
        val conflicts = ArrayList<String>()
        val newFiles = LinkedHashMap<String, Entry>()
        for ((rel, d) in remote) {
            val rsha = blobSha(d.first); val base = m.files[rel]?.sha; val local = now[rel]?.second
            newFiles[rel] = Entry(rsha, d.second)
            when {
                rsha == base -> if (base != null && local != base) newFiles[rel] = Entry(base, d.second)   // only local changed: keep it, still "modified"
                local == null || local == base -> { writeFile(root, rel, d.first, d.second); if (local == null && base == null) added++ else updated++ }
                local == rsha -> {}
                else -> { conflicts.add(rel); writeFile(root, "$rel.theirs", d.first, d.second); newFiles[rel] = Entry(base ?: "", d.second) }
            }
        }
        for ((rel, e) in m.files) if (remote[rel] == null) {
            val local = now[rel]?.second
            if (local == null) {} else if (local == e.sha) { File(root, rel).delete(); removed++ } else { conflicts.add("$rel (deleted upstream, edited here)"); newFiles[rel] = Entry(e.sha, e.exec) }
        }
        m.files.clear(); m.files.putAll(newFiles)
        saveMeta(root, Meta(m.repo, m.branch, head, m.files, m.pendingMsg, m.pendingAt))
        val sb = StringBuilder("pulled ${head.take(10)}: $updated updated, $added new, $removed removed")
        if (conflicts.isNotEmpty()) sb.append("\nCONFLICTS (your file kept; upstream copy saved as <name>.theirs):\n" + conflicts.joinToString("\n") { "  $it" })
        return sb.toString()
    }

    /** Push; if the network drops, the intent is recorded durably and replayed by sync/push later. */
    fun push(root: File, message: String?): String {
        val m0 = loadMeta(root)
        val msg = message ?: m0.pendingMsg
        return try { pushNow(root, msg) } catch (e: NetCore.NetError) {
            val m = loadMeta(root)
            saveMeta(root, m.withPending(msg ?: m.pendingMsg, m.pendingAt ?: java.time.Instant.now().toString()))
            "OFFLINE — ${e.message}\nsaved as a pending sync; your files are untouched. Run git sync when online to replay it."
        }
    }

    private fun pushNow(root: File, message: String?): String {
        val m = loadMeta(root)
        val d = diff(root, m)
        if (d.mod.isEmpty() && d.add.isEmpty() && d.del.isEmpty()) {
            if (m.hasPending) saveMeta(root, m.withPending(null, null))
            return "nothing to push"
        }
        if (token == null && testCfg == null) throw GitError("push needs a token: git token set <fine-grained PAT with Contents: read/write on this repo>")
        val head = headSha(m.repo, m.branch)
        if (head != m.base) throw GitError("remote moved (${head.take(10)} vs your base ${m.base.take(10)}) — run git pull first; nothing was pushed")
        val baseTree = treeOf(m.repo, head)
        val now = scan(root)
        val entries = ArrayList<String>()
        for (rel in d.mod + d.add) {
            val f = now[rel]?.first ?: throw GitError("$rel vanished while pushing; run git push again")
            val bytes = f.readBytes()
            val sha = MiniJson.obj(MiniJson.parse(String(NetCore.request("POST", "$api/repos/${m.repo}/git/blobs",
                hdr() + mapOf("Content-Type" to "application/json"),
                ("{\"content\":\"" + Base64.getEncoder().encodeToString(bytes) + "\",\"encoding\":\"base64\"}").toByteArray(), cfg, true, true).also {
                    if (it.status !in 200..299) throw GitError("GitHub ${it.status} creating blob for $rel")
                }.body)))["sha"] as String
            val exec = f.canExecute()
            entries.add("{\"path\":${MiniJson.quote(rel)},\"mode\":\"${if (exec) "100755" else "100644"}\",\"type\":\"blob\",\"sha\":\"$sha\"}")
        }
        for (rel in d.del) entries.add("{\"path\":${MiniJson.quote(rel)},\"mode\":\"100644\",\"type\":\"blob\",\"sha\":null}")
        val tree = call("POST", "/repos/${m.repo}/git/trees", "{\"base_tree\":\"$baseTree\",\"tree\":[${entries.joinToString(",")}]}")["sha"] as String
        val msg = message ?: "Homekeeper sync: ${d.mod.size} changed, ${d.add.size} new, ${d.del.size} deleted"
        val commit = call("POST", "/repos/${m.repo}/git/commits", "{\"message\":${MiniJson.quote(msg)},\"tree\":\"$tree\",\"parents\":[\"$head\"]}")["sha"] as String
        call("PATCH", "/repos/${m.repo}/git/refs/heads/${m.branch}", "{\"sha\":\"$commit\",\"force\":false}")
        for (rel in d.mod + d.add) { val e = now[rel] ?: continue; m.files[rel] = Entry(e.second, e.first.canExecute()) }
        for (rel in d.del) m.files.remove(rel)
        saveMeta(root, Meta(m.repo, m.branch, commit, m.files))  // success clears any pending record
        return "pushed ${commit.take(10)} to ${m.repo}@${m.branch}: ${d.mod.size} changed, ${d.add.size} new, ${d.del.size} deleted"
    }

    fun log(root: File, n: Int): String {
        val m = loadMeta(root)
        val r = NetCore.request("GET", "$api/repos/${m.repo}/commits?sha=${m.branch}&per_page=${n.coerceIn(1, 30)}", hdr(), null, cfg)
        if (r.status !in 200..299) throw GitError("GitHub ${r.status} reading commits")
        return MiniJson.arr(MiniJson.parse(String(r.body))).joinToString("\n") {
            val o = MiniJson.obj(it); val c = MiniJson.obj(o["commit"])
            (o["sha"] as String).take(10) + "  " + ((c["message"] as String).lineSequence().first())
        }
    }

    /** Diagnosis that works with no network at all: says what is wrong and what is safe. */
    fun doctor(root: File?): String {
        val sb = StringBuilder()
        sb.append("token:   ").append(if (token != null) "set (not shown)" else "NOT set — public repos clone without one; push needs one (git token set <PAT>)").append('\n')
        val net = try {
            val r = NetCore.request("GET", "$api/rate_limit", hdr(), null, NetCore.Config(token = cfg.token, authHosts = cfg.authHosts, allowHttp = cfg.allowHttp, retries = 0, connectMs = 8000, readMs = 8000))
            when {
                r.status == 200 -> "online — GitHub reachable" + if (token != null) ", token accepted" else ""
                r.status == 401 -> "online — GitHub reachable, but the TOKEN IS REJECTED (expired or wrong): git token set <new PAT>"
                r.status == 403 || r.status == 429 -> "online — GitHub reachable but rate-limited or forbidden (${r.status}); wait or use a token"
                else -> "GitHub answered ${r.status}"
            }
        } catch (e: NetCore.NetError) { "OFFLINE — " + (e.message ?: "unreachable") }
        sb.append("network: ").append(net).append('\n')
        if (root != null && File(root, META).isFile) {
            val m = loadMeta(root); val d = diff(root, m)
            sb.append("repo:    ${repoLine(m)}\n")
            if (m.hasPending) sb.append("pending: interrupted push recorded ${m.pendingAt}; git sync replays it (stale-head guard still applies)\n")
            val n = d.mod.size + d.add.size + d.del.size
            sb.append("local:   ").append(if (n == 0) "clean" else "$n change(s) waiting (${d.mod.size} edited, ${d.add.size} new, ${d.del.size} deleted) — safe on disk, nothing is lost offline; git sync pushes them when you are online").append('\n')
        } else sb.append("repo:    not inside a synced repo (git clone owner/repo)\n")
        sb.append("retry:   every command is safe to run again; a push that did not finish changes nothing on GitHub until the final branch update")
        return sb.toString()
    }

    /** pull, then push if the pull left no conflicts. */
    fun sync(root: File, message: String?): String {
        val p = pull(root)
        if (p.contains("CONFLICTS")) return p + "\nnot pushing: resolve conflicts, then git push"
        return p + "\n" + push(root, message)
    }
}
