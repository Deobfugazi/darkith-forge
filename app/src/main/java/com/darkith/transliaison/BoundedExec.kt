package com.darkith.transliaison

import java.io.ByteArrayOutputStream
import java.util.concurrent.TimeUnit

/**
 * BoundedExec — the one bounded, streaming process run for every exec site in the host.
 *
 * Why this class exists (NEVER #19 / docs/ARCHITECTURE-OMEGA.md): the former stubs called
 * ProcessBuilder(...).start() and returned "OK <x> started" without ever reading the process,
 * and HomekeeperBridge.shellExec read the output to EOF BEFORE checking the clock, so its
 * 30 s deadline could never fire — a hung command hung the bridge call forever.
 *
 * Contract: start, drain the output on a daemon thread under a byte cap, wait up to
 * timeoutSecs, then either report "exit=<n>\n<output>" or kill and report
 * "ERROR: timeout after <n>s\n<partial output>". A "started" string is never returned.
 */
object BoundedExec {
    const val DEFAULT_TIMEOUT_SECS: Int = 30
    const val MAX_OUTPUT_BYTES: Int = 4 shl 20

    fun run(pb: ProcessBuilder, timeoutSecs: Int = DEFAULT_TIMEOUT_SECS, maxBytes: Int = MAX_OUTPUT_BYTES): String =
        run(pb.start(), timeoutSecs, maxBytes)

    /** Consume an already-started process under the same bounded-output/deadline contract. */
    fun run(p: Process, timeoutSecs: Int = DEFAULT_TIMEOUT_SECS, maxBytes: Int = MAX_OUTPUT_BYTES): String {
        val out = ByteArrayOutputStream()
        val drain = Thread {
            try {
                val buf = ByteArray(8192)
                val ins = p.inputStream
                while (true) {
                    val n = ins.read(buf)
                    if (n < 0) break
                    synchronized(out) { if (out.size() < maxBytes) out.write(buf, 0, n) }
                }
            } catch (_: Exception) { /* process killed or stream closed: stop draining */ }
        }
        drain.isDaemon = true
        drain.start()
        val done = try { p.waitFor(timeoutSecs.toLong(), TimeUnit.SECONDS) } catch (e: InterruptedException) { p.destroyForcibly(); false }
        if (!done) {
            p.destroyForcibly()
            drain.join(1000)
            return "ERROR: timeout after " + timeoutSecs + "s\n" + out.toString("UTF-8")
        }
        drain.join(2000)
        return "exit=" + p.exitValue() + "\n" + out.toString("UTF-8")
    }
}
