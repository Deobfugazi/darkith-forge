import com.darkith.transliaison.ExecCore
import com.darkith.transliaison.BoundedExec
import java.io.File

var fails = 0
fun check(name: String, ok: Boolean, detail: String = "") { println((if (ok) "PASS  " else "FAIL  ") + name + (if (detail.isNotEmpty() && !ok) "  -> $detail" else "")); if (!ok) fails++ }
fun sh(cmd: String): Process = ProcessBuilder("/bin/sh", "-c", cmd).redirectErrorStream(true).start()
fun field(j: String, k: String): String {
    val key = "\"$k\":"; val i = j.indexOf(key); if (i < 0) return ""
    var p = i + key.length
    if (j[p] != '"') { var e = p; while (e < j.length && j[e] != ',' && j[e] != '}') e++; return j.substring(p, e) }
    val st = p; p++
    while (p < j.length) { if (j[p] == '\\') { p += 2; continue }; if (j[p] == '"') break; p++ }
    return j.substring(st, p + 1)
}
fun unq(s0: String): String {
    val s = s0.removeSurrounding("\""); val b = StringBuilder(); var i = 0
    while (i < s.length) {
        val c = s[i]
        if (c != '\\') { b.append(c); i++; continue }
        when (val n = s[i + 1]) {
            'n' -> { b.append('\n'); i += 2 }; 't' -> { b.append('\t'); i += 2 }; 'r' -> { b.append('\r'); i += 2 }
            'u' -> { b.append(s.substring(i + 2, i + 6).toInt(16).toChar()); i += 6 }
            else -> { b.append(n); i += 2 }
        }
    }
    return b.toString()
}
fun drain(id: String, maxMs: Long = 8000): Triple<String, String, String> {
    val sb = StringBuilder(); val t0 = System.currentTimeMillis(); var last = ""
    while (System.currentTimeMillis() - t0 < maxMs) {
        last = ExecCore.read(id); if (last.startsWith("ERROR")) return Triple(sb.toString(), "", last)
        sb.append(unq(field(last, "out"))); if (field(last, "done") == "true") return Triple(sb.toString(), field(last, "status"), last)
        Thread.sleep(20)
    }
    return Triple(sb.toString(), "", "TIMEOUT " + last)
}

fun main() {
    // bounded
    var t0 = System.currentTimeMillis(); var b = ExecCore.runBounded(sh("echo hi; exit 3"), 5)
    check("bounded exit code + output", b.exit == 3 && b.out == "hi\n" && !b.timedOut)
    t0 = System.currentTimeMillis(); b = ExecCore.runBounded(sh("echo start; sleep 30; echo never"), 2)
    var ms = System.currentTimeMillis() - t0
    check("bounded deadline kills a hung command (124, <6s)", b.timedOut && b.exit == 124 && ms < 6000 && !b.out.contains("never"), "ms=$ms exit=${b.exit}")
    b = ExecCore.runBounded(sh("yes abcdefghij | head -c 100000"), 5, 64)
    check("bounded output cap reported", b.capped && b.out.length == 64)

    // one-shot commands must see EOF on stdin, not hang until the deadline
    t0 = System.currentTimeMillis(); b = ExecCore.runBounded(sh("cat; echo after-cat"), 5)
    ms = System.currentTimeMillis() - t0
    check("one-shot stdin is closed: cat returns promptly (no 124)", !b.timedOut && b.exit == 0 && b.out == "after-cat\n" && ms < 3000, "ms=$ms exit=${b.exit} out=${b.out}")
    b = ExecCore.runBounded(sh("read x; echo rc=\$?"), 5)
    check("one-shot stdin is closed: read gets EOF", !b.timedOut && b.out == "rc=1\n", b.out)

    // streaming
    var r = ExecCore.begin(sh("echo one; sleep 0.3; echo two; exit 5"), "demo", null, false)
    var id = field(r, "id").removeSurrounding("\"")
    var d = drain(id)
    check("stream: ordered output, exit status, done", d.first == "one\ntwo\n" && d.second == "5", d.toString())
    check("stream: finished session removed after final read", ExecCore.read(id).startsWith("ERROR: no such session"))

    r = ExecCore.begin(sh("cat"), "cat", "hello\n", false); id = field(r, "id").removeSurrounding("\"")
    Thread.sleep(300); val a = unq(field(ExecCore.read(id), "out"))
    ExecCore.write(id, "world\n"); Thread.sleep(300); val a2 = unq(field(ExecCore.read(id), "out"))
    check("stdin: initial + execWrite reach the process", a == "hello\n" && a2 == "world\n", "a=$a a2=$a2")
    check("EOF closes stdin and the session ends", ExecCore.signalSession(id, "EOF") == "OK" && drain(id).second == "0")

    r = ExecCore.begin(sh("sleep 60"), "sleep", null, false); id = field(r, "id").removeSurrounding("\"")
    check("signal TERM ends a sleeping process", ExecCore.signalSession(id, "TERM") == "OK")
    d = drain(id, 6000); check("terminated session reports done with a signal status", d.third.contains("\"done\":true") && d.second != "0", d.toString())

    r = ExecCore.begin(sh("sleep 60; echo x"), "tree", null, false); id = field(r, "id").removeSurrounding("\"")
    Thread.sleep(300); ExecCore.signalSession(id, "KILL"); d = drain(id, 6000)
    check("signal KILL ends a shell with a child", d.third.contains("\"done\":true"), d.toString())

    r = ExecCore.begin(sh("trap 'echo got-int; exit 9' INT; echo ready; while :; do sleep 0.1; done"), "int", null, false); id = field(r, "id").removeSurrounding("\"")
    Thread.sleep(500); val sig = ExecCore.signalSession(id, "INT")
    d = drain(id, 6000)
    check("signal INT is delivered via kill -s (or refused with a reason)", sig == "OK" && d.first.contains("got-int") && d.second == "9" || sig.startsWith("ERROR"), "sig=$sig d=$d")
    ExecCore.signalSession(id, "KILL")
    check("unsupported signal refused, not faked", ExecCore.signalSession(id, "WINCH").startsWith("ERROR") || ExecCore.read(id).startsWith("ERROR"))
    check("unknown session id refused", ExecCore.read("nope").startsWith("ERROR: no such session"))

    // utf-8 across read boundaries + control chars survive JSON
    r = ExecCore.begin(sh("printf 'h\\303\\251llo \\342\\202\\254 \\360\\237\\230\\200\\n'"), "utf8", null, false); id = field(r, "id").removeSurrounding("\"")
    d = drain(id); check("utf-8 (2/3/4-byte) intact", d.first == "héllo € 😀\n", d.first)
    r = ExecCore.begin(sh("printf 'q\"\\\\\\t\\001z'"), "ctl", null, false); id = field(r, "id").removeSurrounding("\"")
    val raw = StringBuilder(); var guard = 0
    while (guard++ < 200) { val j = ExecCore.read(id); raw.append(j); if (j.contains("\"done\":true")) break; Thread.sleep(20) }
    check("JSON escaping of quote, backslash, tab, control char", raw.contains("q\\\"\\\\\\t\\u0001z"), raw.toString())

    // per-session cap: loss is reported
    r = ExecCore.begin(sh("yes 0123456789abcdef | head -c 3000000"), "flood", null, false); id = field(r, "id").removeSurrounding("\"")
    Thread.sleep(1500); val j = ExecCore.read(id)
    check("session buffer bounded and drop is reported", unq(field(j, "out")).length <= ExecCore.SESSION_BUF_MAX && field(j, "dropped").toLongOrNull().let { it != null && it > 0 }, j.take(80))
    drain(id)

    // session limit
    val ids = ArrayList<String>()
    for (i in 0 until ExecCore.MAX_SESSIONS) ids.add(field(ExecCore.begin(sh("sleep 20"), "s$i", null, false), "id").removeSurrounding("\""))
    val over = ExecCore.begin(sh("sleep 20"), "over", null, false)
    check("session limit enforced", over.startsWith("ERROR: too many live sessions"), over)
    check("list shows live sessions", ExecCore.list().contains("\"running\":true"))
    ids.forEach { ExecCore.signalSession(it, "KILL") }; ids.forEach { drain(it, 4000) }

    // finished-but-unread jobs must not eat the live-session ceiling (device suite section I regression)
    val fin = field(ExecCore.begin(sh("true"), "fin", null, false), "id").removeSurrounding("\"")
    Thread.sleep(600)   // done, never read
    val ids2 = ArrayList<String>()
    for (i in 0 until ExecCore.MAX_SESSIONS) ids2.add(field(ExecCore.begin(sh("sleep 20"), "t$i", null, false), "id").removeSurrounding("\""))
    check("an unread FINISHED job does not count against the 8-session ceiling", ids2.none { it.isEmpty() || it.startsWith("ERROR") } && ids2.size == ExecCore.MAX_SESSIONS, ids2.toString())
    ids2.forEach { ExecCore.signalSession(it, "KILL") }; ids2.forEach { drain(it, 4000) }; drain(fin, 2000)

    // BoundedExec deadline contract: exit=124 (never "ERROR:"), partial output kept
    val bt = BoundedExec.run(sh("echo partial; sleep 20"), 1)
    check("BoundedExec timeout is exit=124 with partial output", bt.startsWith("exit=124\n") && bt.contains("partial") && bt.contains("[timeout after 1s]") && !bt.startsWith("ERROR"), bt.take(80))
    val t1 = System.currentTimeMillis()
    val bc = BoundedExec.run(sh("cat"), 5)
    check("BoundedExec: a one-shot reading stdin gets EOF (device suite: stdin must be closed)", System.currentTimeMillis() - t1 < 3000 && bc.startsWith("exit=0"), bc.take(40))
    val bcap = BoundedExec.run(sh("head -c 3000000 /dev/zero | tr '\\0' b"), 20, 1000000)
    check("BoundedExec: a capped output announces itself", bcap.contains("capped") && bcap.length < 1100000, bcap.length.toString())
    val tk = System.currentTimeMillis()
    BoundedExec.run(sh("sleep 31 & sleep 31 & wait"), 2)
    Thread.sleep(300)
    val orphans = ProcessBuilder("sh", "-c", "pgrep -f '[s]leep 31' | wc -l").start().inputStream.bufferedReader().readText().trim()
    check("BoundedExec: deadline kills the shell's children (no orphan sleep)", orphans == "0" && System.currentTimeMillis() - tk < 6000, "orphans=$orphans")
    val bo = BoundedExec.run(sh("echo hi; exit 3"), 5)
    check("BoundedExec reports the real exit status", bo.startsWith("exit=3\nhi"), bo.take(40))

    // caps honesty
    val tmp = File.createTempFile("caps", "").let { it.delete(); it.mkdirs(); it }
    File(tmp, "libaapt2.so").writeText("x"); File(tmp, "libpython3.so").writeText("x"); File(tmp, "notalib.txt").writeText("x")
    val c = ExecCore.caps(tmp, File(tmp, "root"), "arm64-v8a")
    check("caps lists only real lib*.so", c.contains("\"native\":[\"aapt2\",\"python3\"]") && !c.contains("notalib"), c)
    check("caps: no proot claimed without libproot.so", c.contains("\"proot\":false") && c.contains("\"state\":\"unavailable\"") && c.contains("\"wasm\":[]"), c)
    File(tmp, "libproot.so").writeText("x"); val c2 = ExecCore.caps(tmp, File(tmp, "root"), "arm64-v8a")
    check("caps: proot needs-download when only the binary exists", c2.contains("needs-download") && c2.contains("\"proot\":false"), c2)
    File(tmp, "root/alpine").mkdirs(); val c3 = ExecCore.caps(tmp, File(tmp, "root"), "arm64-v8a")
    check("caps: proot available only with binary + rootfs", c3.contains("\"proot\":true"), c3)
    File(tmp, "libwazero.so").apply { writeText("x"); setExecutable(false) }
    check("caps: wasm stays unavailable when libwazero.so is not executable", ExecCore.caps(tmp, File(tmp, "root"), "arm64-v8a").contains("\"wasm\":[]"))
    File(tmp, "libwazero.so").setExecutable(true); File(tmp, "libgoja.so").writeText("x")
    val c4 = ExecCore.caps(tmp, File(tmp, "root"), "arm64-v8a")
    check("caps: wasm + goja reported once libwazero.so is executable", c4.contains("\"wasm\":[\"libwazero.so\"]") && c4.contains("\"goja\"") && c4.contains("\"wazero\""), c4)
    check("caps: pty is declared absent", c3.contains("\"pty\":false") && c3.contains("\"streams\":\"merged\""))

    println(if (fails == 0) "exec_core_test: PASS" else "exec_core_test: FAIL ($fails)")
    System.exit(if (fails == 0) 0 else 1)
}
