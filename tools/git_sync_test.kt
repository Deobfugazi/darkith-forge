import com.darkith.transliaison.GitSync
import com.darkith.transliaison.NetCore
import com.sun.net.httpserver.HttpExchange
import com.sun.net.httpserver.HttpServer
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetSocketAddress
import java.util.Base64
import java.util.zip.GZIPOutputStream

var fails = 0
fun check(name: String, ok: Boolean, detail: String = "") { if (ok) println("PASS  $name") else { fails++; println("FAIL  $name  [$detail]") } }

// ───────── a mock GitHub: just enough of the REST API, with REAL git blob hashing ─────────
class Commit(val sha: String, val files: Map<String, ByteArray>, val exec: Set<String>, val msg: String)
class Mock {
    val commits = LinkedHashMap<String, Commit>()
    var head = ""
    val blobs = HashMap<String, ByteArray>()
    val authSeen = ArrayList<Pair<String, String?>>()   // (host header, Authorization)
    var n = 0
    var flaky = 0
    val bodies = ArrayList<String>()
    fun mk(files: Map<String, ByteArray>, exec: Set<String>, msg: String): Commit {
        val sha = GitSync.blobSha((msg + (n++)).toByteArray())
        val c = Commit(sha, files, exec, msg); commits[sha] = c; head = sha; return c
    }
}
fun tarOf(prefix: String, files: Map<String, ByteArray>, exec: Set<String>, extra: Map<String, ByteArray> = emptyMap()): ByteArray {
    val out = ByteArrayOutputStream()
    fun hdr(name: String, size: Int, mode: Int, type: Char) {
        val h = ByteArray(512)
        val nb = name.toByteArray(); System.arraycopy(nb, 0, h, 0, minOf(100, nb.size))
        fun put(off: Int, v: String) { val b = v.toByteArray(); System.arraycopy(b, 0, h, off, b.size) }
        put(100, "%07o\u0000".format(mode)); put(108, "0000000\u0000"); put(116, "0000000\u0000")
        put(124, "%011o\u0000".format(size)); put(136, "00000000000\u0000"); h[156] = type.code.toByte()
        put(257, "ustar\u000000")
        for (i in 148 until 156) h[i] = ' '.code.toByte()
        var sum = 0; for (b in h) sum += (b.toInt() and 0xff)
        put(148, "%06o\u0000 ".format(sum))
        out.write(h)
    }
    fun entry(name: String, data: ByteArray, mode: Int) {
        if (name.length > 100) {      // pax extended header carries the long path
            val rec = " path=$name\n"; var len = rec.length + 2; while ((len.toString().length + rec.length) != len) len = len.toString().length + rec.length
            val pax = "$len$rec".toByteArray()
            hdr("pax", pax.size, 420, 'x'); out.write(pax); out.write(ByteArray((512 - pax.size % 512) % 512))
        }
        hdr(name.take(100), data.size, mode, '0'); out.write(data); out.write(ByteArray((512 - data.size % 512) % 512))
    }
    val g = "52 comment=0000000000000000000000000000000000000000\n".toByteArray()
    hdr("pax_global_header", g.size, 420, 'g'); out.write(g); out.write(ByteArray((512 - g.size % 512) % 512))
    for ((k, v) in files) entry("$prefix/$k", v, if (k in exec) 493 else 420)
    for ((k, v) in extra) entry(k, v, 420)
    out.write(ByteArray(1024))
    val gz = ByteArrayOutputStream(); GZIPOutputStream(gz).use { it.write(out.toByteArray()) }
    return gz.toByteArray()
}
fun send(x: HttpExchange, code: Int, body: ByteArray, type: String = "application/json") { x.responseHeaders.add("Content-Type", type); x.sendResponseHeaders(code, if (body.isEmpty()) -1 else body.size.toLong()); if (body.isNotEmpty()) x.responseBody.use { it.write(body) } else x.close() }
fun js(s: String) = s.toByteArray()

fun startMock(m: Mock, evilTraversal: Boolean = false): HttpServer {
    val srv = HttpServer.create(InetSocketAddress("127.0.0.1", 0), 0)
    srv.createContext("/") { x ->
        val path = x.requestURI.path
        val method = (x.requestHeaders.getFirst("X-HTTP-Method-Override") ?: x.requestMethod)
        m.authSeen.add(Pair(x.requestHeaders.getFirst("Host") ?: "", x.requestHeaders.getFirst("Authorization")))
        val body = String(x.requestBody.readBytes()); m.bodies.add(body)
        try {
            val mm = Regex("/repos/([^/]+/[^/]+)(/.*)?").matchEntire(path)
            if (path == "/rate_limit") return@createContext send(x, 200, js("{\"rate\":{}}"))
            if (path.startsWith("/dl/")) {
                val c = m.commits[path.removePrefix("/dl/").removeSuffix(".tgz")]!!
                val extra = if (evilTraversal) mapOf("o-r-x/../../evil.txt" to "pwn".toByteArray(), "o-r-x/.git/config" to "x".toByteArray()) else emptyMap()
                return@createContext send(x, 200, tarOf("o-r-x", c.files, c.exec, extra), "application/gzip")
            }
            if (mm == null) return@createContext send(x, 404, js("{\"message\":\"Not Found\"}"))
            val repo = mm.groupValues[1]; val rest = mm.groupValues[2]
            if (repo != "o/r") return@createContext send(x, 404, js("{\"message\":\"Not Found\"}"))
            when {
                rest == "/flaky" -> if (m.flaky++ < 2) send(x, 503, js("{\"message\":\"busy\"}")) else send(x, 200, js("{\"ok\":true}"))
                rest == "" -> send(x, 200, js("{\"default_branch\":\"main\"}"))
                rest == "/git/ref/heads/main" -> send(x, 200, js("{\"object\":{\"sha\":\"${m.head}\"}}"))
                rest.startsWith("/git/commits/") && method == "GET" -> send(x, 200, js("{\"tree\":{\"sha\":\"T${rest.removePrefix("/git/commits/")}\"}}"))
                rest.startsWith("/tarball/") -> { x.responseHeaders.add("Location", "http://localhost:${srv0.address.port}/dl/${rest.removePrefix("/tarball/")}.tgz"); send(x, 302, ByteArray(0)) }
                rest == "/git/blobs" && method == "POST" -> {
                    val b64 = Regex("\"content\":\"([^\"]*)\"").find(body)!!.groupValues[1]
                    val bytes = Base64.getDecoder().decode(b64); val sha = GitSync.blobSha(bytes); m.blobs[sha] = bytes
                    send(x, 201, js("{\"sha\":\"$sha\"}"))
                }
                rest == "/git/trees" && method == "POST" -> {
                    val base = Regex("\"base_tree\":\"T([0-9a-f]+)\"").find(body)!!.groupValues[1]
                    val files = HashMap(m.commits[base]!!.files); val exec = HashSet(m.commits[base]!!.exec)
                    for (e in Regex("\\{\"path\":\"([^\"]+)\",\"mode\":\"(\\d+)\",\"type\":\"blob\",\"sha\":(null|\"[0-9a-f]+\")\\}").findAll(body)) {
                        val p = e.groupValues[1]; val sh = e.groupValues[3]
                        if (sh == "null") { files.remove(p); exec.remove(p) } else { files[p] = m.blobs[sh.trim('"')]!!; if (e.groupValues[2] == "100755") exec.add(p) else exec.remove(p) }
                    }
                    val sha = GitSync.blobSha(files.entries.sortedBy { it.key }.joinToString("|") { it.key + GitSync.blobSha(it.value) }.toByteArray())
                    m.commits["pending:$sha"] = Commit(sha, files, exec, "tree"); send(x, 201, js("{\"sha\":\"$sha\"}"))
                }
                rest == "/git/commits" && method == "POST" -> {
                    val tree = Regex("\"tree\":\"([0-9a-f]+)\"").find(body)!!.groupValues[1]
                    val parent = Regex("\"parents\":\\[\"([0-9a-f]+)\"\\]").find(body)!!.groupValues[1]
                    val t = m.commits["pending:$tree"]!!; val msg = Regex("\"message\":\"([^\"]*)\"").find(body)!!.groupValues[1]
                    val sha = GitSync.blobSha((tree + parent + msg).toByteArray())
                    m.commits[sha] = Commit(sha, t.files, t.exec, msg); send(x, 201, js("{\"sha\":\"$sha\"}"))
                }
                rest == "/git/refs/heads/main" && method == "PATCH" -> {
                    val sha = Regex("\"sha\":\"([0-9a-f]+)\"").find(body)!!.groupValues[1]
                    val parentOfNew = m.commits[sha] != null
                    if (!parentOfNew) send(x, 422, js("{\"message\":\"Object does not exist\"}")) else { m.head = sha; send(x, 200, js("{\"object\":{\"sha\":\"$sha\"}}")) }
                }
                rest.startsWith("/commits") -> send(x, 200, js("[" + m.commits.values.filter { !it.sha.startsWith("pending") }.reversed().joinToString(",") { "{\"sha\":\"${it.sha}\",\"commit\":{\"message\":\"${it.msg}\"}}" } + "]"))
                else -> send(x, 404, js("{\"message\":\"Not Found\"}"))
            }
        } catch (e: Throwable) { send(x, 500, js("{\"message\":\"mock crash ${e.javaClass.simpleName}\"}")) }
    }
    srv.start(); srv0 = srv; return srv
}
lateinit var srv0: HttpServer

fun txt(f: File) = f.readText()
fun main() {
    val bin = ByteArray(300) { (it * 7).toByte() }
    val m = Mock()
    m.mk(mapOf("README.md" to "hello\n".toByteArray(), "src/a.kt" to "val a = 1\n".toByteArray(), "bin/blob.dat" to bin,
        "run.sh" to "#!/bin/sh\necho hi\n".toByteArray(), "deep/" + "d".repeat(60) + "/" + "e".repeat(60) + "/file.txt" to "long\n".toByteArray()), setOf("run.sh"), "init")
    val srv = startMock(m)
    val port = srv.address.port
    val cfg = NetCore.Config(token = "SECRET-TOKEN-123", authHosts = setOf("127.0.0.1"), allowHttp = true)
    val g = GitSync("SECRET-TOKEN-123", "http://127.0.0.1:$port", cfg)
    val tmp = File.createTempFile("gsync", "").also { it.delete(); it.mkdirs() }

    // clone
    val a = File(tmp, "a")
    val msg = g.clone("o/r", null, a)
    check("clone reports file count", msg.contains("5 files"), msg)
    check("clone wrote text file", txt(File(a, "README.md")) == "hello\n")
    check("clone is byte-exact for binary", File(a, "bin/blob.dat").readBytes().contentEquals(bin))
    check("clone keeps the executable bit", File(a, "run.sh").canExecute() && !File(a, "README.md").canExecute())
    check("clone handles pax long paths", File(a, "deep/" + "d".repeat(60) + "/" + "e".repeat(60) + "/file.txt").isFile)
    check("clone follows the tarball redirect", m.authSeen.any { it.first.startsWith("localhost") })
    check("token reached the API host", m.authSeen.filter { it.first.startsWith("127.0.0.1") }.all { it.second == "Bearer SECRET-TOKEN-123" })
    check("token was NOT sent to the other (redirect) host", m.authSeen.filter { it.first.startsWith("localhost") }.all { it.second == null })
    check("status is clean after clone", g.status(a).contains("clean"), g.status(a))
    check("pull when up to date says so", g.pull(a).startsWith("already up to date"))

    // local edits
    File(a, "README.md").writeText("hello world\n"); File(a, "new/dir").mkdirs(); File(a, "new/dir/n.txt").writeText("n\n"); File(a, "src/a.kt").delete()
    val st = g.status(a)
    check("status lists M, A, D", st.contains("M README.md") && st.contains("A new/dir/n.txt") && st.contains("D src/a.kt"), st)
    val before = m.head
    val pm = g.push(a, "device edit")
    check("push creates a commit and moves the branch", m.head != before && pm.startsWith("pushed"), pm)
    val h = m.commits[m.head]!!
    check("server has the modified file", String(h.files["README.md"]!!) == "hello world\n")
    check("server has the new file", String(h.files["new/dir/n.txt"]!!) == "n\n")
    check("server dropped the deleted file", !h.files.containsKey("src/a.kt"))
    check("untouched binary survives the push", h.files["bin/blob.dat"]!!.contentEquals(bin))
    check("exec bit survives the push", "run.sh" in h.exec)
    check("commit message used", h.msg == "device edit")
    check("status is clean after push", g.status(a).contains("clean"))
    check("push with no changes pushes nothing", g.push(a, null) == "nothing to push")
    check("log lists the commit", g.log(a, 3).contains("device edit"))

    // second device pulls
    val b = File(tmp, "b"); g.clone("o/r", "main", b)
    check("second clone sees the pushed state", txt(File(b, "README.md")) == "hello world\n" && !File(b, "src/a.kt").exists())

    // remote moves while device A has local edits
    File(b, "extra.txt").writeText("from b\n"); g.push(b, "b adds extra")
    File(a, "mine.txt").writeText("mine\n")
    val headBefore = m.head
    val err = try { g.push(a, "should fail"); "no error" } catch (e: GitSync.GitError) { e.message ?: "" }
    check("push refuses when the remote moved, tells you to pull", err.contains("git pull"), err)
    check("a refused push changes nothing on the server", m.head == headBefore)
    val pl = g.pull(a)
    check("pull fetches the new file and keeps the local one", File(a, "extra.txt").isFile && File(a, "mine.txt").isFile, pl)
    check("sync pushes after a clean pull", g.push(a, "a adds mine").startsWith("pushed") && m.commits[m.head]!!.files.containsKey("mine.txt"))

    // conflict
    File(b, "README.md").writeText("b version\n"); g.pull(b); File(b, "README.md").writeText("b version\n"); g.push(b, "b edits readme")
    File(a, "README.md").writeText("a version\n")
    val pc = g.pull(a)
    check("conflict is reported", pc.contains("CONFLICTS") && pc.contains("README.md"), pc)
    check("conflict keeps the local file", txt(File(a, "README.md")) == "a version\n")
    check("conflict saves the upstream copy", txt(File(a, "README.md.theirs")) == "b version\n")
    val sy = g.sync(a, "x")
    check("sync does not push while conflicts exist", sy.contains("not pushing") || sy.contains("already up to date") , sy)

    // safety
    val m2 = Mock(); m2.mk(mapOf("ok.txt" to "ok".toByteArray()), emptySet(), "i"); val s2 = startMock(m2, evilTraversal = true)
    val g2 = GitSync("t", "http://127.0.0.1:${s2.address.port}", NetCore.Config(token = "t", authHosts = setOf("127.0.0.1"), allowHttp = true))
    val c = File(tmp, "c/inner"); g2.clone("o/r", null, c)
    check("path traversal entries are skipped", !File(tmp, "c/evil.txt").exists() && !File(tmp, "evil.txt").exists() && File(c, "ok.txt").isFile)
    check("an entry under .git/ is skipped", !File(c, ".git/config").exists())
    val e1 = try { g.clone("../etc/passwd", null, File(tmp, "x")); "" } catch (e: GitSync.GitError) { e.message ?: "" }
    check("bad repo name rejected", e1.contains("owner/name"))
    val e2 = try { g.clone("o/r", null, a); "" } catch (e: GitSync.GitError) { e.message ?: "" }
    check("clone into an existing synced repo refused", e2.contains("already"))
    val e3 = try { g.clone("o/missing", null, File(tmp, "m")); "" } catch (e: GitSync.GitError) { e.message ?: "" }
    check("404 explains the token requirement", e3.contains("404") && e3.contains("token"), e3)
    check("the token never appears in any error text", !e1.contains("SECRET") && !e2.contains("SECRET") && !e3.contains("SECRET") && !err.contains("SECRET") && !pm.contains("SECRET"))
    val e4 = try { NetCore.request("GET", "http://example.com/", emptyMap(), null, NetCore.Config(token = "t")); "" } catch (e: NetCore.NetError) { e.message ?: "" }
    check("plain http refused by default", e4.contains("https"))
    val gNoTok = GitSync(null, "http://127.0.0.1:$port", null)
    val e5 = try { File(tmp, "n").let { gNoTok.clone("o/r", null, it) }; "" } catch (e: Exception) { e.message ?: "" }
    check("production config refuses http even for the mock", e5.contains("https"), e5)
    File(a, "tok.txt").writeText("t\n")
    val e6 = try { GitSync(null).push(a, null); "" } catch (e: GitSync.GitError) { e.message ?: "" }
    check("push without a token says how to set one", e6.contains("git token set"), e6)
    check("json round-trip of awkward strings", com.darkith.transliaison.MiniJson.parse(com.darkith.transliaison.MiniJson.quote("a\"b\\c\n\u0001é")) == "a\"b\\c\n\u0001é")

    // retries, offline behaviour, doctor
    val fast = NetCore.Config(token = "t", authHosts = setOf("127.0.0.1"), allowHttp = true, retries = 3, backoffMs = 1)
    val rf = NetCore.request("GET", "http://127.0.0.1:$port/repos/o/r/flaky", emptyMap(), null, fast)
    check("a flaky 503 is retried until it succeeds", rf.status == 200 && m.flaky == 3, "status=${rf.status} hits=${m.flaky}")
    m.flaky = -100
    val rp = NetCore.request("POST", "http://127.0.0.1:$port/repos/o/r/flaky", emptyMap(), "x".toByteArray(), fast)
    check("a non-idempotent POST is NOT retried on 503", rp.status == 503 && m.flaky == -99, "status=${rp.status} hits=${m.flaky}")
    val dead = NetCore.Config(token = "SECRET-TOKEN-123", authHosts = setOf("127.0.0.1"), allowHttp = true, retries = 1, backoffMs = 1, connectMs = 1500)
    val offline = GitSync("SECRET-TOKEN-123", "http://127.0.0.1:1", dead)
    val oe = try { offline.pull(a); "" } catch (e: Exception) { e.message ?: "" }
    check("offline pull says offline/unreachable and that edits are safe", (oe.contains("unreachable") || oe.contains("no network")) && oe.contains("safe"), oe)
    check("offline error never contains the token", !oe.contains("SECRET"))
    File(a, "offline-edit.txt").writeText("x\n")
    val doc = offline.doctor(a)
    check("doctor works with no network and reports OFFLINE", doc.contains("OFFLINE"), doc)
    check("doctor counts the waiting local changes", doc.contains("change(s) waiting") && doc.contains("nothing is lost offline"), doc)
    check("doctor never prints the token", !doc.contains("SECRET"))
    check("doctor online reports reachable", g.doctor(a).contains("online — GitHub reachable, token accepted"), g.doctor(a))
    check("doctor outside a repo says so", offline.doctor(null).contains("not inside a synced repo"))
    // durable pending-sync record: offline persistence + reconnect replay
    val po = offline.push(a, "queued while offline")
    val metaTxt = File(a, ".hk-git.json").readText()
    check("offline push is recorded as a pending sync, not lost", po.contains("OFFLINE") && po.contains("pending") && metaTxt.contains("\"pending\""), po)
    check("pending record survives on disk and never holds the token", metaTxt.contains("queued while offline") && !metaTxt.contains("SECRET"))
    check("status and doctor show the pending sync", g.status(a).contains("PENDING SYNC") && offline.doctor(a).contains("pending:"))
    check("local file untouched by the failed push", File(a, "offline-edit.txt").readText() == "x\n")
    val replay = g.sync(a, null)
    check("reconnect replays the pending sync and pushes", replay.contains("pushed"), replay)
    check("pending record is cleared after a successful replay", !File(a, ".hk-git.json").readText().contains("\"pending\"") && !g.status(a).contains("PENDING"))
    srv.stop(0); s2.stop(0)
    println(if (fails == 0) "git_sync_test: PASS" else "git_sync_test: FAIL ($fails)")
    System.exit(if (fails == 0) 0 else 1)
}
