package com.darkith.transliaison

import java.io.File

/**
 * DarkithRuntimeHost — on-device multi-language runtime host (Tier 1 of docs/ARCHITECTURE-OMEGA.md).
 * Darkith-native surface. Donor is origin, not identity.
 *
 * Omega laws honoured here:
 *  - A "started" string is not proof a process ran: run() returns the real streamed output and
 *    the real exit status under a hard deadline (BoundedExec), never "OK ... started".
 *  - Executables are PROBED, never assumed. Android 10+ (targetSdk 34) forbids execve() on any
 *    file in an app-writable directory (W^X), so the only exec-capable locations are the APK's
 *    extracted native libraries (nativeLibraryDir/lib<name>.so) and — probed, and only reported
 *    if it can actually execute — a donor binary under filesDir. A /sdcard candidate is never
 *    trusted, and a present-but-noexec binary is reported as noexec, not as missing.
 */
class DarkithRuntimeHost(private val context: android.content.Context) {

    private val nativeDir: File get() = File(context.applicationInfo.nativeLibraryDir)
    private val donorDir: File get() = File(context.filesDir, "donors/runtime-host")

    // name -> candidate relative paths; lib*.so entries live in nativeLibraryDir (shipped tier),
    // the others are donor slots under filesDir (usable only if the OS lets them execute).
    private val runtimes: Map<String, List<String>> = mapOf(
        "node" to listOf("libnode.so", "node/bin/node"),
        "php" to listOf("libphp.so", "php/bin/php"),
        "python" to listOf("libpython3.so", "python/bin/python3"),
        "go" to listOf("libgo.so", "go/bin/go"),
        "lua" to listOf("liblua.so"),
        "qjs" to listOf("libqjs.so")
    )

    private fun candidates(name: String): List<File> =
        (runtimes[name] ?: emptyList()).map { rel ->
            if (rel.startsWith("lib")) File(nativeDir, rel) else File(donorDir, rel)
        }

    private fun executable(name: String): File? = candidates(name).firstOrNull { it.isFile && it.canExecute() }

    fun isAvailable(): Boolean = runtimes.keys.any { executable(it) != null }

    /** Per-runtime truth: ok = executable where the loader allows; noexec = present but unusable; missing = not shipped. */
    fun list(): String = runtimes.keys.joinToString(";") { k ->
        val present = candidates(k).firstOrNull { it.isFile }
        val state = when {
            executable(k) != null -> "ok"
            present != null -> "noexec"
            else -> "missing"
        }
        k + "=" + state
    }

    /** Structured, truthful capability report for execCaps(). */
    fun caps(): org.json.JSONObject {
        val arr = org.json.JSONArray()
        runtimes.keys.forEach { k ->
            val present = candidates(k).firstOrNull { it.isFile }
            arr.put(org.json.JSONObject()
                .put("name", k)
                .put("state", when {
                    executable(k) != null -> "available"
                    present != null -> "noexec"
                    else -> "unavailable"
                }))
        }
        return org.json.JSONObject().put("tier", "native").put("runtimes", arr)
    }

    fun run(runtime: String, scriptPath: String, timeoutSecs: Int = 20): String {
        val bin = executable(runtime)
            ?: return "ERROR: " + runtime + " not executable (list: " + list() + ")"
        val script = File(scriptPath)
        if (!script.exists()) return "ERROR: script not found: " + scriptPath
        return try {
            BoundedExec.run(ProcessBuilder(bin.absolutePath, script.absolutePath).redirectErrorStream(true), timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }
}
