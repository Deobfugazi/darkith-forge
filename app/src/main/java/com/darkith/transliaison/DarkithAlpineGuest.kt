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

    /**
     * FIRST-RUN INSTALL — the missing half of the guest.
     *
     * The APK ships assets/donors/alpine-guest/alpine.tar.gz (3.9 MB), but nothing ever
     * unpacked it, so filesDir/donors/alpine-guest/alpine never existed and every call
     * returned "rootfs not installed". The tarball was dead weight in the package.
     *
     * This extracts it once, on the app's own private storage (exec-capable, unlike
     * /sdcard which is noexec), and is idempotent: a marker file records a completed
     * extraction, so a second call is a no-op and a half-finished extraction is redone.
     * Runs off the UI thread callers already use; BoundedExec-style errors are returned,
     * never thrown.
     */
    @Synchronized
    fun ensureRootfs(): String {
        /* bin/sh is an ABSOLUTE symlink to /bin/busybox. File.isFile follows it, so
         * outside proot it resolves to the host's /bin/busybox and reports false even
         * though the link is present. Test the link itself (exists() on the File object
         * uses stat, which follows; File.exists() on a dangling link is false). Use the
         * parent listing instead: the link's NAME is what we need to know is there. */
        if (rootfs.isDirectory && File(rootfs, "bin").isDirectory &&
            (File(rootfs, "bin/sh").exists() || File(rootfs, "bin/busybox").isFile)) return "already"
        val marker = File(base, ".extracted")
        if (marker.isFile && !rootfs.isDirectory) marker.delete()   // half-done: redo
        if (marker.isFile) return "already"
        return try {
            base.mkdirs()
            val tar = File(base, "alpine.tar.gz")
            // Copy the shipped archive out of assets exactly once.
            if (!tar.isFile || tar.length() == 0L) {
                context.assets.open("donors/alpine-guest/alpine.tar.gz").use { input ->
                    java.io.FileOutputStream(tar).use { out -> input.copyTo(out) }
                }
            }
            val tarBin = which("tar")
                ?: return "ERROR: no tar on this device; cannot unpack the rootfs"
            /* EXTRACT INTO rootfs, NOT INTO base.
             * The tarball's members are ./bin/sh, ./etc/, ./usr/ ... with no top-level
             * directory of its own. Extracting with -C base put them at base/bin/sh, but
             * `rootfs` is base/alpine, so rootfs.isDirectory stayed false and every call
             * still said "rootfs not installed" even after a successful extraction.
             * -C rootfs makes base/alpine/bin/sh the real path the bridge checks. */
            rootfs.mkdirs()
            val pb = ProcessBuilder(tarBin, "-xzf", tar.absolutePath, "-C", rootfs.absolutePath)
                .redirectErrorStream(true)
            val out = BoundedExec.run(pb, 180)
            val binDir = File(rootfs, "bin")
            if (!rootfs.isDirectory || !binDir.isDirectory)
                return "ERROR: extraction produced no rootfs: " + out.take(300)
            // /sdcard cannot hold exec bits; filesDir can. Make the shell runnable.
            val sh = File(rootfs, "bin/sh")
            if (sh.isFile) sh.setExecutable(true, false)
            File(rootfs, "bin/busybox").takeIf { it.isFile }?.setExecutable(true, false)
            marker.writeText("ok")
            "extracted"
        } catch (e: Throwable) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    private fun which(name: String): String? {
        for (d in listOf("/system/bin", "/system/xbin", "/vendor/bin")) {
            val f = File(d, name)
            if (f.isFile && f.canExecute()) return f.absolutePath
        }
        return null
    }

    fun isAvailable(): Boolean = prootBin() != null && rootfs.isDirectory

    fun status(): String = run {
        if (!rootfs.isDirectory) ensureRootfs()      // first run installs, then reports
        when {
        isAvailable() -> "alpine ready"
        prootBin() == null && rootfs.isDirectory -> "rootfs present but proot is not executable (noexec storage)"
        prootBin() != null -> "rootfs not installed"
        else -> "not installed"
        }
    }

    /**
     * Run a command inside the guest. Without this the guest is install-only: graftAlpineAdd
     * can apk-add a package but nothing can ever execute it, so `tar`, `ssh`, `python3` and
     * the rest of the Alpine repo stay unreachable from TermKit. BoundedExec keeps the same
     * deadline/capture contract as apkAdd so a runaway guest process cannot wedge the app.
     */
    fun exec(cmd: String, timeoutSecs: Int = 30): String {
        val proot = prootBin() ?: return "ERROR: alpine guest not installed"
        if (!rootfs.isDirectory) ensureRootfs()
        if (!rootfs.isDirectory) return "ERROR: rootfs not installed"
        if (cmd.isBlank()) return "ERROR: command required"
        return try {
            /* /bin/sh is a symlink to /bin/busybox. Ask busybox for its sh applet by
             * absolute path inside the rootfs so proot never has to resolve an absolute
             * symlink before the root is in place. Falls back to /bin/sh if busybox is
             * absent (some images ship a real sh). */
            val shell = if (File(rootfs, "bin/busybox").isFile) "/bin/busybox" else "/bin/sh"
            val argv = if (shell == "/bin/busybox")
                arrayOf(proot.absolutePath, "-r", rootfs.absolutePath, shell, "sh", "-lc", cmd)
            else
                arrayOf(proot.absolutePath, "-r", rootfs.absolutePath, shell, "-lc", cmd)
            BoundedExec.run(ProcessBuilder(*argv).redirectErrorStream(true), timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    fun apkAdd(pkg: String, timeoutSecs: Int = 60): String {
        val proot = prootBin() ?: return "ERROR: alpine guest not installed"
        if (pkg.isBlank()) return "ERROR: package name required"
        if (!rootfs.isDirectory) ensureRootfs()
        if (!rootfs.isDirectory) return "ERROR: rootfs not installed"
        return try {
            BoundedExec.run(
                ProcessBuilder(proot.absolutePath, "-r", rootfs.absolutePath,
                    if (File(rootfs, "bin/busybox").isFile) "/bin/busybox" else "/bin/sh",
                    *(if (File(rootfs, "bin/busybox").isFile) arrayOf("sh", "-c") else arrayOf("-c")),
                    "apk add --no-cache " + pkg)
                    .redirectErrorStream(true),
                timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }
}
