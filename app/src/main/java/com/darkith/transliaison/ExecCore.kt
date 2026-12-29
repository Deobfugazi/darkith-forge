package com.darkith.transliaison

import java.io.File
import java.io.InputStreamReader
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicLong

/**
 * ExecCore — the ONE execution engine behind every host-side command (omega: no duplicated machinery).
 *
 * Android-free on purpose (java.io / java.util only) so the exact bytes that ship are also compiled and
 * exercised on a plain JVM by tools/exec_core_test.sh. Callers:
 *   HomekeeperBridge  shellExec/shellExecT/shell (bounded), execBegin/Read/Write/Signal (streaming), execCaps
 *   DarkithRuntimeHost, DarkithAlpineGuest  (bounded, output returned — they used to discard it)
 *
 * Honest by construction (docs/ARCHITECTURE-OMEGA.md §0, §2a):
 *   - a command's output is READ, never "started"
 *   - every wait has a real deadline; output and per-session buffers are capped, loss is REPORTED (dropped)
 *   - stdout and stderr are merged into one ordered stream (no pty): caps() says so
 *   - signals the platform cannot deliver are refused, not faked
 */
object ExecCore {
    const val OUT_MAX = 4 * 1024 * 1024
    const val SESSION_BUF_MAX = 1 * 1024 * 1024
    const val MAX_SESSIONS = 8
    const val MAX_TRACKED = 32
    const val FINISHED_TTL_MS = 10 * 60 * 1000L
    const val SESSION_MAX_MS = 60 * 60 * 1000L

    // ------------------------------------------------------------------------------------------ bounded

    class Bounded(val exit: Int, val out: String, val timedOut: Boolean, val capped: Boolean)

    /** Run to completion or deadline. Output is drained on its own thread, so the deadline is real:
     *  reading to EOF before waitFor() would make a hung command un-killable. exit 124 = deadline hit. */
    fun runBounded(p: Process, secs: Long, outMax: Int = OUT_MAX): Bounded {
        // One-shot commands get no input: close stdin NOW so `cat`, `read x`, `sort` see EOF instead of
        // waiting for a keyboard that does not exist until the deadline kills them. (Streaming sessions
        // are different: begin() keeps stdin open on purpose.)
        try { p.outputStream.close() } catch (_: Throwable) {}
        val sb = StringBuilder()
        var capped = false
        val drain = Thread {
            try {
                val r = InputStreamReader(p.inputStream, Charsets.UTF_8)
                val buf = CharArray(8192)
                while (true) {
                    val n = r.read(buf); if (n < 0) break
                    synchronized(sb) {
                        val room = outMax - sb.length
                        if (room > 0) sb.append(buf, 0, minOf(n, room))
                        if (n > room) capped = true
                    }
                }
            } catch (_: Throwable) {}
        }
        drain.isDaemon = true; drain.start()
        val done = p.waitFor(secs, TimeUnit.SECONDS)
        if (!done) {
            killTree(p, true)
            if (!p.waitFor(2, TimeUnit.SECONDS)) p.destroyForcibly()
        }
        drain.join(1500)
        val text = synchronized(sb) { sb.toString() }
        return Bounded(if (done) p.exitValue() else 124, text, !done, capped)
    }

    // ------------------------------------------------------------------------------------------ signals

    private val SIGNALS = setOf("HUP", "INT", "QUIT", "TERM", "KILL", "STOP", "CONT", "USR1", "USR2")

    /** pid of a java.lang.Process: Process.pid() where the runtime has it, else the `pid` field
     *  (Android's ProcessImpl). -1 when neither exists. */
    fun pidOf(p: Process): Long {
        try { return (Process::class.java.getMethod("pid").invoke(p) as Number).toLong() } catch (_: Throwable) {}
        try {
            val f = p.javaClass.getDeclaredField("pid"); f.isAccessible = true
            return (f.get(p) as Number).toLong()
        } catch (_: Throwable) {}
        return -1L
    }

    private fun cmdOut(vararg argv: String): String = try {
        val k = ProcessBuilder(*argv).redirectErrorStream(true).start()
        val o = k.inputStream.readBytes().toString(Charsets.UTF_8); k.waitFor(2, TimeUnit.SECONDS); o
    } catch (_: Throwable) { "" }

    /** End the shell AND its entire descendant subtree (BFS via pgrep -P, bottom-up).
     *  Collecting descendants first and ending the shell before signalling children prevents
     *  the shell from spawning replacements as its children die. */
    fun killTree(p: Process, force: Boolean) {
        val rootPid = pidOf(p)
        val all = ArrayList<Long>()
        if (rootPid > 0) {
            val seen = HashSet<Long>()
            seen.add(rootPid)
            val queue = ArrayDeque<Long>()
            queue.add(rootPid)
            while (queue.isNotEmpty() && all.size < 256) {
                val cur = queue.removeFirst()
                val kids = cmdOut("pgrep", "-P", cur.toString())
                    .lines()
                    .mapNotNull { it.trim().toLongOrNull() }
                for (k in kids) {
                    if (seen.add(k)) {
                        all.add(k)
                        queue.add(k)
                    }
                }
            }
        }
        if (force) p.destroyForcibly() else p.destroy()
        if (all.isNotEmpty()) {
            val sigFlag = if (force) "-KILL" else "-TERM"
            val targets = all.reversed().map { it.toString() }.toTypedArray()
            cmdOut("kill", sigFlag, *targets)
        }
    }

    /** TERM/KILL always work (Process API). The others are delivered with `kill -s` when the pid is known;
     *  otherwise they are refused with the reason. */
    fun signal(p: Process, sig: String?): String {
        val s = (sig ?: "").uppercase().removePrefix("SIG")
        if (s == "TERM") { killTree(p, false); return "OK" }
        if (s == "KILL") { killTree(p, true); return "OK" }
        if (s !in SIGNALS) return "ERROR: unsupported signal '${sig ?: ""}' (supported: ${SIGNALS.sorted().joinToString(",")}, plus EOF to close stdin)"
        val pid = pidOf(p)
        if (pid <= 0) return "ERROR: cannot deliver $s: this runtime does not expose the process id"
        return try {
            val k = ProcessBuilder("kill", "-s", s, pid.toString()).redirectErrorStream(true).start()
            k.inputStream.readBytes()
            if (k.waitFor(3, TimeUnit.SECONDS) && k.exitValue() == 0) "OK" else "ERROR: kill -s $s $pid failed"
        } catch (e: Throwable) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    // ------------------------------------------------------------------------------------------ streaming sessions

    private class Session(val proc: Process, val cmd: String, val started: Long) {
        val buf = StringBuilder()
        val lock = Any()
        @Volatile var exit: Int? = null
        @Volatile var dropped = 0L
        @Volatile var lastRead = started
    }

    private val sessions = ConcurrentHashMap<String, Session>()
    private val counter = AtomicLong(0)

    fun jq(s: String): String {
        val b = StringBuilder(s.length + 2); b.append('"')
        for (ch in s) when {
            ch == '"' -> b.append("\\\"")
            ch == '\\' -> b.append("\\\\")
            ch == '\n' -> b.append("\\n")
            ch == '\r' -> b.append("\\r")
            ch == '\t' -> b.append("\\t")
            ch.code < 0x20 || ch == ' ' || ch == ' ' -> b.append(String.format("\\u%04x", ch.code))
            else -> b.append(ch)
        }
        return b.append('"').toString()
    }

    /** Drop finished sessions nobody collected, and kill runaway ones. */
    fun reap(now: Long = System.currentTimeMillis()) {
        for ((id, s) in sessions) {
            val e = s.exit
            if (e != null && now - s.lastRead > FINISHED_TTL_MS) sessions.remove(id)
            else if (e == null && now - s.started > SESSION_MAX_MS) { killTree(s.proc, true); }
        }
    }

    /** Track an already-started process (stdout+stderr merged by the caller). Returns {"id":"x1"} or ERROR. */
    fun begin(p: Process, cmd: String, stdin: String?, closeStdin: Boolean): String {
        reap()
        // finished-but-unread jobs do not occupy a slot; their memory is bounded separately (oldest finished dropped past MAX_TRACKED)
        if (sessions.size >= MAX_TRACKED) sessions.entries.filter { it.value.exit != null }.minByOrNull { it.value.lastRead }?.let { sessions.remove(it.key) }
        if (sessions.values.count { it.exit == null } >= MAX_SESSIONS) { killTree(p, true); return "ERROR: too many live sessions ($MAX_SESSIONS); read or kill one first" }
        val id = "x" + counter.incrementAndGet()
        val s = Session(p, cmd, System.currentTimeMillis())
        sessions[id] = s
        val reader = Thread {
            try {
                val r = InputStreamReader(p.inputStream, Charsets.UTF_8)   // decoder keeps multi-byte chars whole across reads
                val cb = CharArray(4096)
                while (true) {
                    val n = r.read(cb); if (n < 0) break
                    synchronized(s.lock) {
                        s.buf.append(cb, 0, n)
                        val over = s.buf.length - SESSION_BUF_MAX
                        if (over > 0) { s.buf.delete(0, over); s.dropped += over.toLong() }
                    }
                }
            } catch (_: Throwable) {}
        }
        reader.isDaemon = true; reader.start()
        Thread {
            val code = try { p.waitFor() } catch (_: Throwable) { -1 }
            try { reader.join(2000) } catch (_: Throwable) {}
            s.exit = code                    // set only after the reader drained: done never races ahead of output
        }.apply { isDaemon = true; start() }
        try {
            if (!stdin.isNullOrEmpty()) { p.outputStream.write(stdin.toByteArray(Charsets.UTF_8)); p.outputStream.flush() }
            if (closeStdin) p.outputStream.close()
        } catch (_: Throwable) {}
        return "{\"id\":${jq(id)}}"
    }

    /** {"out","err","status","done","dropped"}: drains what arrived since the last read. err is always ""
     *  because stdout and stderr are one ordered stream (no pty). A finished, fully drained session is removed. */
    fun read(id: String?): String {
        val s = sessions[id ?: ""] ?: return "ERROR: no such session: ${id ?: ""}"
        s.lastRead = System.currentTimeMillis()
        val got = synchronized(s.lock) { val o = s.buf.toString(); s.buf.setLength(0); val d = s.dropped; s.dropped = 0; Pair(o, d) }
        val out = got.first; val dropped = got.second
        val e = s.exit
        if (e != null) {
            // the reader is done (exit is set after its join); pick up anything appended between the two reads
            val tail = synchronized(s.lock) { val t = s.buf.toString(); s.buf.setLength(0); t }
            sessions.remove(id ?: "")
            return "{\"out\":${jq(out + tail)},\"err\":\"\",\"status\":$e,\"done\":true,\"dropped\":$dropped}"
        }
        return "{\"out\":${jq(out)},\"err\":\"\",\"status\":null,\"done\":false,\"dropped\":$dropped}"
    }

    fun write(id: String?, data: String?): String {
        val s = sessions[id ?: ""] ?: return "ERROR: no such session: ${id ?: ""}"
        return try {
            s.proc.outputStream.write((data ?: "").toByteArray(Charsets.UTF_8)); s.proc.outputStream.flush(); "OK"
        } catch (e: Throwable) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    /** "EOF" closes stdin (the pty-less stand-in for Ctrl-D); everything else goes to signal(). */
    fun signalSession(id: String?, sig: String?): String {
        val s = sessions[id ?: ""] ?: return "ERROR: no such session: ${id ?: ""}"
        if ((sig ?: "").uppercase() == "EOF") return try { s.proc.outputStream.close(); "OK" } catch (e: Throwable) { "ERROR: " + (e.message ?: "stdin already closed") }
        return signal(s.proc, sig)
    }

    fun list(): String {
        val now = System.currentTimeMillis()
        return sessions.entries.sortedBy { it.value.started }.joinToString(",", "[", "]") { (id, s) ->
            "{\"id\":${jq(id)},\"cmd\":${jq(s.cmd.take(200))},\"running\":${s.exit == null},\"ageMs\":${now - s.started}}"
        }
    }

    // ------------------------------------------------------------------------------------------ capability probe

    private val INTERPRETER_PREFIXES = listOf("bash", "busybox", "python", "py.", "qjs", "node", "goja", "lua", "wazero", "sqlite3", "jq", "php", "perl", "ruby")

    /** What is REALLY present, never what is hoped for. Matches the spec shape
     *  {native:[…], wasm:[…], proot:bool} and adds per-tier state (available | unverified | needs-download | unavailable); a tier is "available" only after a proven run. */
    fun caps(nativeDir: File, prootRoot: File, abi: String): String {
        val libs = nativeDir.listFiles { f -> f.isFile && f.name.startsWith("lib") && f.name.endsWith(".so") }
            ?.map { it.name.removePrefix("lib").removeSuffix(".so") }?.sorted() ?: emptyList()
        val interp = libs.filter { n -> INTERPRETER_PREFIXES.any { n == it || n.startsWith(it) } }
        val bash = File(nativeDir, "libbash.so")
        val shell = if (bash.exists() && bash.canExecute()) "libbash.so" else "/system/bin/sh"
        val hasProotBin = File(nativeDir, "libproot.so").exists()
        val hasRootfs = File(prootRoot, "alpine").isDirectory
        val hasWasi = File(nativeDir, "libwazero.so").let { it.exists() && it.canExecute() }
        val prootState = if (hasProotBin && hasRootfs) "available" else if (hasProotBin) "needs-download" else "unavailable"
        val prootWhy = when (prootState) {
            "available" -> "libproot.so + rootfs present (execution unverified on this device)"
            "needs-download" -> "libproot.so shipped; Alpine rootfs not installed"
            else -> "libproot.so is not in the APK"
        }
        fun arr(l: List<String>) = l.joinToString(",", "[", "]") { jq(it) }
        return "{\"abi\":${jq(abi)},\"nativeDir\":${jq(nativeDir.absolutePath)},\"native\":${arr(libs)},\"interpreters\":${arr(interp)},\"shell\":${jq(shell)}," +
            "\"wasm\":${if (hasWasi) "[\"libwazero.so\"]" else "[]"},\"proot\":${prootState == "available"}," +
            "\"tiers\":{\"native\":{\"state\":\"available\",\"reason\":\"shell + ${libs.size} lib*.so\"}," +
            "\"wasm\":{\"state\":${jq(if (hasWasi) "unverified" else "unavailable")},\"reason\":${jq(if (hasWasi) "libwazero.so is present and executable; no execution has been proven on this device and execBegin refuses backend wasm" else "no WASI runtime shipped")}}," +
            "\"proot\":{\"state\":${jq(prootState)},\"reason\":${jq(prootWhy)}}}," +
            "\"pty\":false,\"streams\":\"merged\",\"maxSessions\":$MAX_SESSIONS,\"sessionBufBytes\":$SESSION_BUF_MAX}"
    }
}
