package com.darkith.transliaison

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
 * "exit=124\n<partial output>\n[timeout after <n>s]" (124 = the deadline killed it; the terminal page keys on it). A "started" string is never returned.
 */
object BoundedExec {
    const val DEFAULT_TIMEOUT_SECS: Int = 30
    const val MAX_OUTPUT_BYTES: Int = 4 shl 20

    fun run(pb: ProcessBuilder, timeoutSecs: Int = DEFAULT_TIMEOUT_SECS, maxBytes: Int = MAX_OUTPUT_BYTES): String =
        run(pb.start(), timeoutSecs, maxBytes)

    /** Same contract for an already-started process (HomekeeperBridge.startShell returns one).
     *  ONE engine: ExecCore.runBounded (tested on a plain JVM by tools/exec_core_test.sh) — it closes stdin so
     *  `cat` sees EOF, kills the shell AND its direct children at the deadline, and reports a capped output. */
    fun run(p: Process, timeoutSecs: Int = DEFAULT_TIMEOUT_SECS, maxBytes: Int = MAX_OUTPUT_BYTES): String {
        val b = ExecCore.runBounded(p, timeoutSecs.toLong(), maxBytes)
        return "exit=" + b.exit + "\n" + b.out +
            (if (b.timedOut) "\n[timeout after " + timeoutSecs + "s]\n" else "") +
            (if (b.capped) "\n[output capped at " + maxBytes + " chars]\n" else "")
    }
}
