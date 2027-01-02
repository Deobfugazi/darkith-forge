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
     * STAGE THE PROOT LOADER — the piece that made every command fail.
     *
     * Measured from libproot.so's .dynamic section:
     *   RUNPATH /data/data/com.termux/files/usr/lib
     *   DT_NEEDED libtalloc.so, libandroid-shmem.so, libc.so
     * and from its strings:
     *   /data/data/com.termux/files/usr/libexec/proot/loader
     *
     * This is Termux's proot binary. RUNPATH is searched BEFORE LD_LIBRARY_PATH, and it
     * points at a Termux directory that does not exist inside our app - so the linker
     * gave up before it ever consulted the LD_LIBRARY_PATH I set. That is why the
     * libtalloc fix could not work on its own.
     *
     * The binary also needs its companion loader, which Termux keeps in libexec/proot.
     * The APK now ships both as assets/donors/proot/loader. They are copied to filesDir
     * (exec-capable; /sdcard is noexec) and PROOT_LOADER points at the copy.
     */
    /* PROOT_LOADER MUST LIVE IN nativeLibraryDir, NOT filesDir.
     *
     * Android 10+ SELinux allows mmap(PROT_EXEC) from app_data_file but DENIES
     * execute_no_trans on execve(). PRoot's only real execve() is the loader, so a loader
     * staged in filesDir fails with EACCES - which proot then reports against the guest
     * path, e.g.  execve("/bin/busybox"): Permission denied.
     *
     * nativeLibraryDir is apk_data_file, which IS execve-able, because
     * android:extractNativeLibs="true" and build.sh stores lib/ .so entries as STORED 0755.
     * Packaging the loader as jniLibs/arm64-v8a/libproot-loader.so makes Android extract
     * it there under a name the loader table accepts. */
    private val loaderFile: File get() = File(nativeDir, "libproot-loader.so")

    /** The loader ships in jniLibs, so Android extracts it to nativeLibraryDir itself.
     *  This only reports whether that happened - it never copies to filesDir, which
     *  SELinux would refuse to execve. */
    @Synchronized
    fun ensureLoader(): String =
        if (loaderFile.isFile && loaderFile.length() > 0) "already"
        else "ERROR: libproot-loader.so missing from nativeLibraryDir (${loaderFile.absolutePath})"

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
        if (loaderFile.let { !it.isFile || it.length() == 0L }) ensureLoader()
        when {
        prootBin() == null -> "not installed (no proot binary)"
        !rootfs.isDirectory -> "rootfs not installed"
        !loaderFile.isFile -> "proot loader missing (assets/donors/proot/loader)"
        else -> {
            /* A stat is not a run. The previous version returned "alpine ready" from two
               file-existence checks and was green while every real command died with
               CANNOT LINK EXECUTABLE. Probe for real: ask the guest to echo a token. */
            val probe = exec("echo ALPINE_PROBE_OK", 20)
            if (probe.contains("ALPINE_PROBE_OK")) "alpine ready"
            else "alpine present but the guest did not run: " + probe.trim().take(200)
        }
        }
    }

    /**
     * Run a command inside the guest. Without this the guest is install-only: graftAlpineAdd
     * can apk-add a package but nothing can ever execute it, so `tar`, `ssh`, `python3` and
     * the rest of the Alpine repo stay unreachable from TermKit. BoundedExec keeps the same
     * deadline/capture contract as apkAdd so a runaway guest process cannot wedge the app.
     */
    /**
     * Build the proot ProcessBuilder with the DYNAMIC LINKER PATH SET.
     *
     * Device evidence:
     *   CANNOT LINK EXECUTABLE ".../lib/arm64/libproot.so":
     *   library "libtalloc.so" not found: needed by main executable
     *
     * libproot.so's DT_NEEDED (read from its .dynamic section, not guessed) is
     *   libtalloc.so, libandroid-shmem.so, libc.so
     * Both talloc and shmem ARE packaged in jniLibs/arm64-v8a and ARE extracted, because
     * android:extractNativeLibs="true". They are simply not on the linker's search path
     * for a child process: Android sets that path up for the APP's own dlopen, not for a
     * binary spawned with ProcessBuilder.
     *
     * HomekeeperBridge already sets env["LD_LIBRARY_PATH"] = nativeLibraryDir for its
     * shellExecT process and that path works on the device. This class never did, which
     * is the whole difference. Same fix, applied here.
     */
    private fun guestProcess(vararg argv: String): ProcessBuilder {
        val pb = ProcessBuilder(*argv)
        val nd = nativeDir.absolutePath
        pb.environment()["LD_LIBRARY_PATH"] = nd
        pb.environment()["PATH"] = "/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
        pb.environment()["HOME"] = "/root"
        pb.environment()["PROOT_TMP_DIR"] = File(context.cacheDir, "proot-tmp").apply { mkdirs() }.absolutePath
        pb.environment()["PROOT_NO_SECCOMP"] = "1"
        /* The loader is the separate file shipped in jniLibs (see loaderFile above). libproot.so
           does NOT embed one: its strings name /data/data/com.termux/.../libexec/proot/loader. */
        ensureLoader()
        pb.environment()["PROOT_LOADER"] = loaderFile.absolutePath
        return pb.redirectErrorStream(true)
    }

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
            BoundedExec.run(guestProcess(*argv), timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }

    /** Name every coordinate the guest depends on, so a failure is never "Wtf". */
    fun diagnose(): String {
        val nd = nativeDir
        val proot = File(nd, "libproot.so")
        val tally = File(nd, "libtalloc.so")
        val shmem = File(nd, "libandroid-shmem.so")
        val bb = File(rootfs, "bin/busybox")
        val musl = File(rootfs, "lib/ld-musl-aarch64.so.1")
        fun row(label: String, f: File) =
            "  %-22s %s  %s".format(label, if (f.isFile) "OK  " else "MISSING", f.absolutePath)
        return listOf(
            "guest diagnostics",
            row("proot binary", proot),
            row("libtalloc.so", tally),
            row("libandroid-shmem.so", shmem),
            row("rootfs busybox", bb),
            row("musl loader", musl),
            "  LD_LIBRARY_PATH        " + nd.absolutePath,
            "  rootfs                 " + rootfs.absolutePath + (if (rootfs.isDirectory) "  OK" else "  MISSING"),
            "  status                 " + status()
        ).joinToString("\n")
    }

    fun apkAdd(pkg: String, timeoutSecs: Int = 60): String {
        val proot = prootBin() ?: return "ERROR: alpine guest not installed"
        val tokens = pkg.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return "ERROR: package name required"
        val pkgTokRe = Regex("^[A-Za-z0-9_.+@:=<>~-]+$")
        if (tokens.any { !pkgTokRe.matches(it) }) {
            return "ERROR: invalid package specification"
        }
        if (!rootfs.isDirectory) ensureRootfs()
        if (!rootfs.isDirectory) return "ERROR: rootfs not installed"
        val apkCmd = if (File(rootfs, "sbin/apk").isFile) "/sbin/apk" else "apk"
        val shellCmd = apkCmd + " add --no-cache " + tokens.joinToString(" ")
        return try {
            val useBusybox = File(rootfs, "bin/busybox").isFile
            val shell = if (useBusybox) "/bin/busybox" else "/bin/sh"
            val argv = if (useBusybox)
                arrayOf(proot.absolutePath, "-r", rootfs.absolutePath, shell, "sh", "-lc", shellCmd)
            else
                arrayOf(proot.absolutePath, "-r", rootfs.absolutePath, shell, "-lc", shellCmd)
            BoundedExec.run(guestProcess(*argv), timeoutSecs)
        } catch (e: Exception) { "ERROR: " + (e.message ?: e.javaClass.simpleName) }
    }
}
