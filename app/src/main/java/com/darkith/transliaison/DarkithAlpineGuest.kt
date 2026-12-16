package com.darkith.transliaison

import java.io.File

/**
 * DarkithAlpineGuest — proot Alpine Linux guest (Tier 3 of docs/ARCHITECTURE-OMEGA.md).
 * Informed by the Acode proot Alpine integration. Darkith-native surface. Donor is origin, not identity.
 *
 * The former stub started "apk add" and returned "OK apk add <pkg> started" without reading the
 * process, and pointed at /sdcard — which is noexec on targetSdk 34 (W^X), so the exec could
 * never have worked. Now: the proot binary is probed first in nativeLibraryDir (libproot.so,
 * exec-capable) and only then as a filesDir donor that must actually be executable; the rootfs
 * lives under filesDir (writable data, never executed directly); and apkAdd() streams the real
 * output and exit status under a deadline via BoundedExec.
 */
class DarkithAlpineGuest(private val context: android.content.Context) {

    private val nativeDir: File get() = File(context.applicationInfo.nativeLibraryDir)
    private val base: File get() = File(context.filesDir, "donors/alpine-guest")
    private val rootfs: File get() = File(base, "alpine")

    private fun prootBin(): File? {
        val shipped = File(nativeDir, "libproot.so")
        if (shipped.isFile && shipped.canExecute()) return shipped
        val donor = File(base, "proot")
        if (donor.isFile && donor.canExecute()) return donor
        return null
    }

    fun isAvailable(): Boolean = prootBin() != null && rootfs.isDirectory

    fun status(): String = when {
        isAvailable() -> "alpine ready"
        prootBin() == null && rootfs.isDirectory -> "rootfs present but proot is not executable (noexec storage)"
        prootBin() != null -> "rootfs not installed"
        else -> "not installed"
    }

    /**
     * Run a command inside the guest. Without this the guest is install-only: graftAlpineAdd
     * can apk-add a package but nothing can ever execute it, so `tar`, `ssh`, `python3` and
     * the rest of the Alpine repo stay unreachable from TermKit. BoundedExec keeps the same
     * deadline/capture contract as apkAdd so a runaway guest process cannot wedge the app.
     */
    fun exec(cmd: String, timeoutSecs: Int = 30): String {
        val proot = prootBin() ?: return "ERROR: alpine guest not installed"
        if (!rootfs.isDirectory) return "ERROR: rootfs not installed"
        if (cmd.isBlank()) return "ERROR: command required"
        return try {
            BoundedExec.run(
                ProcessBuilder(proot.absolutePath, "-r", rootfs.absolutePath,
                    "/bin/sh", "-lc", cmd)
                    .redirectErrorStream(true),
                timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    fun apkAdd(pkg: String, timeoutSecs: Int = 60): String {
        val proot = prootBin() ?: return "ERROR: alpine guest not installed"
        if (pkg.isBlank()) return "ERROR: package name required"
        if (!rootfs.isDirectory) return "ERROR: rootfs not installed"
        return try {
            BoundedExec.run(
                ProcessBuilder(proot.absolutePath, "-r", rootfs.absolutePath,
                    "/bin/sh", "-c", "apk add --no-cache " + pkg)
                    .redirectErrorStream(true),
                timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }
}
