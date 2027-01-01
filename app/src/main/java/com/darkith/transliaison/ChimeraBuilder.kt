package com.darkith.transliaison

import android.content.Context
import java.io.File
import java.util.concurrent.TimeUnit
import java.util.zip.CRC32
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

class ChimeraBuilder(private val context: Context) {

    private class ToolFailure(msg: String) : Exception(msg)

    fun forgeChimera(donorsJson: String, html: String, appName: String, pkgName: String): String {
        return try {
            build(html, appName, pkgName, donorsJson)
        } catch (e: ToolFailure) {
            "ERROR: " + e.message
        } catch (e: Throwable) {
            "ERROR: forge failed: ${e.javaClass.simpleName}: ${e.message}"
        }
    }

    private fun build(html: String, appName: String, pkgName: String, options: String): String {
        // 1. native tools
        val nativeDir = File(context.applicationInfo.nativeLibraryDir)
        val aapt2 = File(nativeDir, "libaapt2.so")
        val zipalign = File(nativeDir, "libzipalign.so")
        if (!aapt2.isFile) throw ToolFailure("libaapt2.so missing in ${nativeDir.absolutePath}")
        if (!zipalign.isFile) throw ToolFailure("libzipalign.so missing in ${nativeDir.absolutePath}")

        // 2. stage data files (never executables) into filesDir/engine
        val engineDir = File(context.filesDir, "engine").apply { mkdirs() }
        for (n in listOf("android.jar", "template.dex", "AndroidManifest.tpl.xml")) stage(n, engineDir)
        val androidJar = File(engineDir, "android.jar")
        val templateDex = File(engineDir, "template.dex")

        // 3. manifest from template with least-privilege allowlist
        val pkg = sanitizePkg(pkgName)
        if (pkg == context.packageName) throw ToolFailure("refusing to forge over the host app ($pkg)")
        val safeName = appName.replace(Regex("[^A-Za-z0-9._-]"), "_").ifBlank { "app" }
        val manifestText = File(engineDir, "AndroidManifest.tpl.xml").readText()
            .replace("{{PKG_NAME}}", pkg)
            .replace("{{APP_NAME}}", xmlEscape(appName))
        val permResult = filterPermissions(options)
        val work = File(context.cacheDir, "chimera_${System.currentTimeMillis()}").apply { mkdirs() }
        val manifestFile = File(work, "AndroidManifest.xml").apply {
            writeText(injectPermissions(manifestText, permResult.first))
        }

        // 4. resolve canonical version from host package info (never fall back to "1.0.0")
        val hostPkgInfo = try {
            context.packageManager.getPackageInfo(context.packageName, 0)
        } catch (_: Throwable) { null }
        val hostVersionName = hostPkgInfo?.versionName?.takeIf { it.isNotBlank() } ?: "2.1.0-omega"
        val hostVersionCode = if (hostPkgInfo != null) {
            if (android.os.Build.VERSION.SDK_INT >= 28) hostPkgInfo.longVersionCode.toInt()
            else @Suppress("DEPRECATION") hostPkgInfo.versionCode
        } else 8
        val optJson = try { org.json.JSONObject(options) } catch (_: Throwable) { org.json.JSONObject() }
        val versionName = optJson.optString("versionName", "").trim().let { vn ->
            if (vn.isNotEmpty() && Regex("^[A-Za-z0-9._-]+$").matches(vn)) vn else hostVersionName
        }
        val versionCode = optJson.optInt("versionCode", 0).let { vc ->
            if (vc > 0) vc else hostVersionCode
        }

        // 5. aapt2 link
        val unaligned = File(work, "unaligned.apk")
        val link = mutableListOf(
            aapt2.absolutePath, "link", "-o", unaligned.absolutePath,
            "-I", androidJar.absolutePath, "--manifest", manifestFile.absolutePath
        )
        if (!manifestText.contains("targetSdkVersion")) link += listOf("--min-sdk-version", "24", "--target-sdk-version", "34")
        link += listOf("--version-code", versionCode.toString(), "--version-name", versionName, "--replace-version")
        run("aapt2", link, nativeDir, work)
        if (!unaligned.isFile) throw ToolFailure("aapt2 produced no output")

        // 6. staged.apk = unaligned.apk + homekeeper.html + classes.dex + suite assets + inherited engine/native libs + LINEAGE_RECEIPT.json
        val htmlBytes = html.toByteArray(Charsets.UTF_8)
        val htmlSha256 = sha256Hex(htmlBytes)
        val parentApkFile = try { File(context.applicationInfo.sourceDir) } catch (_: Throwable) { null }
        val parentApkSha256 = if (parentApkFile != null && parentApkFile.isFile) sha256File(parentApkFile) else "UNAVAILABLE"
        val isFullProfile = optJson.optString("permissionProfile", "") == "full-homekeeper"
        val includeEngine = optJson.optBoolean("includeEngine", isFullProfile || permResult.first.contains("android.permission.REQUEST_INSTALL_PACKAGES"))
        val includeNativeLibs = optJson.optBoolean("includeNativeLibs", includeEngine || permResult.first.contains("android.permission.MANAGE_EXTERNAL_STORAGE") || permResult.first.contains("android.permission.WRITE_SECURE_SETTINGS"))
        val abi = inferAbi(nativeDir)
        val inheritedAssets = ArrayList<String>()
        val inheritedEngineFiles = ArrayList<String>()
        val inheritedNativeLibs = ArrayList<String>()
        val missingCapabilities = org.json.JSONArray()
        val optMissing = optJson.optJSONArray("missingCapabilities")
        if (optMissing != null) {
            for (i in 0 until optMissing.length()) missingCapabilities.put(optMissing.optString(i))
        }
        val staged = File(work, "staged.apk")
        ZipFile(unaligned).use { zf ->
            ZipOutputStream(staged.outputStream().buffered()).use { zo ->
                for (e in zf.entries().asSequence()) {
                    if (e.isDirectory || e.name == "assets/homekeeper.html" || e.name == "classes.dex" || e.name == "assets/LINEAGE_RECEIPT.json") continue
                    copyEntry(zf, e, zo)
                }
                putDeflated(zo, "assets/homekeeper.html", htmlBytes)
                putDeflated(zo, "classes.dex", templateDex.readBytes())
                fun copyAssetsRecursively(assetPath: String) {
                    val files = context.assets.list(assetPath) ?: return
                    for (file in files) {
                        val fullPath = if (assetPath.isEmpty()) file else "$assetPath/$file"
                        if (fullPath == "homekeeper.html" || fullPath == "LINEAGE_RECEIPT.json") continue
                        if (fullPath.startsWith("engine/") && !includeEngine) continue
                        try {
                            val bytes = context.assets.open(fullPath).use { it.readBytes() }
                            putDeflated(zo, "assets/$fullPath", bytes)
                            if (fullPath.startsWith("engine/")) inheritedEngineFiles.add("assets/$fullPath")
                            else inheritedAssets.add("assets/$fullPath")
                        } catch (e: Exception) {
                            copyAssetsRecursively(fullPath)
                        }
                    }
                }
                copyAssetsRecursively("")
                // Copy inherited native libraries & toolchain binaries STORED under lib/<abi>/ so
                // Android extracts them into the forged child's nativeLibraryDir on install.
                if (includeNativeLibs) {
                    copyNativeLibs(nativeDir, abi, zo, inheritedNativeLibs)
                }
                // Record exact inherited std libs, native tools, and permissions in lineage receipt.
                val lineage = org.json.JSONObject().apply {
                    put("schema", "darkith-forge-lineage/1")
                    put("parentPackage", context.packageName)
                    put("parentVersionName", hostVersionName)
                    put("parentVersionCode", hostVersionCode)
                    put("parentApkSha256", parentApkSha256)
                    put("childPackage", pkg)
                    put("childAppName", appName)
                    put("childVersionName", versionName)
                    put("childVersionCode", versionCode)
                    put("htmlSha256", htmlSha256)
                    put("htmlBytes", htmlBytes.size)
                    put("dexLineage", "assets/engine/template.dex")
                    put("permissionProfile", optJson.optString("permissionProfile", if (permResult.first.isEmpty()) "offline-only" else "adaptive-subset"))
                    put("abi", abi)
                    put("includeEngine", includeEngine)
                    put("includeNativeLibs", includeNativeLibs)
                    put("inheritedAssets", org.json.JSONArray(inheritedAssets.sorted()))
                    put("inheritedEngineFiles", org.json.JSONArray(inheritedEngineFiles.sorted()))
                    put("inheritedNativeLibs", org.json.JSONArray(inheritedNativeLibs.sorted()))
                    put("permissions", org.json.JSONArray(permResult.first))
                    put("rejectedPermissions", org.json.JSONArray(permResult.second))
                    put("offlineOnly", permResult.first.isEmpty())
                    put("missingCapabilities", missingCapabilities)
                    put("buildState", "COMPILED")
                    put("signingState", "PENDING_APKSIG")
                    put("deviceState", "NOT_RUN")
                }
                putDeflated(zo, "assets/LINEAGE_RECEIPT.json", lineage.toString(2).toByteArray(Charsets.UTF_8))
            }
        }

        // 7. zipalign AFTER injection (input = staged.apk)
        val aligned = File(work, "aligned.apk")
        run("zipalign", listOf(zipalign.absolutePath, "-f", "4", staged.absolutePath, aligned.absolutePath), nativeDir, work)
        if (!aligned.isFile) throw ToolFailure("zipalign produced no output")

        // 8. sign
        val signedTmp = File(work, "signed.apk")
        try {
            ApkSignerRunner(context).sign(aligned, signedTmp)
        } catch (e: Throwable) {
            throw ToolFailure("apksig signing failed: ${e.javaClass.simpleName}: ${e.message}")
        }
        if (!signedTmp.isFile || signedTmp.length() == 0L) throw ToolFailure("signing produced no output")
        val childApkSha256 = sha256File(signedTmp)

        // 9. deliver APK + sidecar lineage receipt (Download, falling back to app-private external dir)
        val name = safeName + "_signed.apk"
        val finalFile = try {
            val dl = File("/sdcard/Download", name)
            dl.parentFile?.mkdirs()
            signedTmp.copyTo(dl, overwrite = true)
            dl
        } catch (e: Exception) {
            val alt = File(context.getExternalFilesDir(null) ?: context.filesDir, name)
            signedTmp.copyTo(alt, overwrite = true)
            alt
        }
        try {
            val sidecar = org.json.JSONObject().apply {
                put("schema", "darkith-forge-lineage/1")
                put("parentPackage", context.packageName)
                put("parentVersionName", hostVersionName)
                put("parentVersionCode", hostVersionCode)
                put("parentApkSha256", parentApkSha256)
                put("childPackage", pkg)
                put("childAppName", appName)
                put("childVersionName", versionName)
                put("childVersionCode", versionCode)
                put("childApkPath", finalFile.absolutePath)
                put("childApkBytes", finalFile.length())
                put("childApkSha256", childApkSha256)
                put("htmlSha256", htmlSha256)
                put("dexLineage", "assets/engine/template.dex")
                put("permissionProfile", optJson.optString("permissionProfile", if (permResult.first.isEmpty()) "offline-only" else "adaptive-subset"))
                put("abi", abi)
                put("inheritedAssetCount", inheritedAssets.size)
                put("inheritedEngineFiles", org.json.JSONArray(inheritedEngineFiles.sorted()))
                put("inheritedNativeLibs", org.json.JSONArray(inheritedNativeLibs.sorted()))
                put("permissions", org.json.JSONArray(permResult.first))
                put("rejectedPermissions", org.json.JSONArray(permResult.second))
                put("offlineOnly", permResult.first.isEmpty())
                put("missingCapabilities", missingCapabilities)
                put("buildState", "COMPILED")
                put("signingState", "SIGNED_APKSIG")
                put("installPromptState", "NOT_REQUESTED")
                put("deviceState", "NOT_RUN")
            }
            File(finalFile.absolutePath + ".lineage.json").writeText(sidecar.toString(2))
        } catch (e: Exception) {
            android.util.Log.w("Darkith", "lineage sidecar write failed", e)
        }
        work.deleteRecursively()
        return "OK:" + finalFile.absolutePath
    }

    // ---- helpers ----
    // Host-aligned allowlist: only these explicitly recognized permissions can reach a forged manifest.
    private val allowedPermissions = setOf(
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.ACCESS_WIFI_STATE",
        "android.permission.CHANGE_WIFI_STATE",
        "android.permission.CHANGE_NETWORK_STATE",
        "android.permission.CHANGE_WIFI_MULTICAST_STATE",
        "android.permission.NEARBY_WIFI_DEVICES",
        "android.permission.VIBRATE",
        "android.permission.WAKE_LOCK",
        "android.permission.CAMERA",
        "android.permission.RECORD_AUDIO",
        "android.permission.MODIFY_AUDIO_SETTINGS",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.ACCESS_BACKGROUND_LOCATION",
        "android.permission.ACCESS_MEDIA_LOCATION",
        "android.permission.READ_CONTACTS",
        "android.permission.WRITE_CONTACTS",
        "android.permission.GET_ACCOUNTS",
        "android.permission.READ_CALL_LOG",
        "android.permission.WRITE_CALL_LOG",
        "android.permission.CALL_PHONE",
        "android.permission.READ_PHONE_STATE",
        "android.permission.READ_PHONE_NUMBERS",
        "android.permission.ANSWER_PHONE_CALLS",
        "android.permission.BODY_SENSORS",
        "android.permission.BODY_SENSORS_BACKGROUND",
        "android.permission.ACTIVITY_RECOGNITION",
        "android.permission.HIGH_SAMPLING_RATE_SENSORS",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.MANAGE_EXTERNAL_STORAGE",
        "android.permission.REQUEST_INSTALL_PACKAGES",
        "android.permission.REQUEST_DELETE_PACKAGES",
        "android.permission.REQUEST_IGNORE_BATTERY_OPTIMIZATIONS",
        "android.permission.QUERY_ALL_PACKAGES",
        "android.permission.KILL_BACKGROUND_PROCESSES",
        "android.permission.SYSTEM_ALERT_WINDOW",
        "android.permission.READ_SMS",
        "android.permission.SEND_SMS",
        "android.permission.RECEIVE_SMS",
        "android.permission.RECEIVE_MMS",
        "android.permission.RECEIVE_WAP_PUSH",
        "android.permission.BLUETOOTH",
        "android.permission.BLUETOOTH_ADMIN",
        "android.permission.BLUETOOTH_CONNECT",
        "android.permission.BLUETOOTH_SCAN",
        "android.permission.BLUETOOTH_ADVERTISE",
        "android.permission.NFC",
        "android.permission.USE_BIOMETRIC",
        "android.permission.USE_FINGERPRINT",
        "android.permission.WRITE_SECURE_SETTINGS",
        "android.permission.WRITE_SETTINGS",
        "android.permission.READ_CALENDAR",
        "android.permission.WRITE_CALENDAR",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.USE_FULL_SCREEN_INTENT",
        "android.permission.ACCESS_NOTIFICATION_POLICY",
        "android.permission.EXPAND_STATUS_BAR",
        "android.permission.DISABLE_KEYGUARD",
        "android.permission.SET_WALLPAPER",
        "android.permission.RECEIVE_BOOT_COMPLETED",
        "android.permission.SCHEDULE_EXACT_ALARM",
        "android.permission.USE_EXACT_ALARM",
        "android.permission.READ_MEDIA_IMAGES",
        "android.permission.READ_MEDIA_VIDEO",
        "android.permission.READ_MEDIA_AUDIO",
        "android.permission.READ_MEDIA_VISUAL_USER_SELECTED",
        "android.permission.FOREGROUND_SERVICE",
        "android.permission.FOREGROUND_SERVICE_DATA_SYNC",
        "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
        "android.permission.FOREGROUND_SERVICE_CONNECTED_DEVICE",
        "android.permission.FOREGROUND_SERVICE_SPECIAL_USE"
    )

    private fun inferAbi(nativeDir: File): String = when (nativeDir.name) {
        "arm64", "arm64-v8a" -> "arm64-v8a"
        "arm", "armeabi-v7a" -> "armeabi-v7a"
        "x86_64" -> "x86_64"
        "x86" -> "x86"
        else -> android.os.Build.SUPPORTED_ABIS.firstOrNull()?.takeIf { it.isNotBlank() } ?: "arm64-v8a"
    }

    private fun copyNativeLibs(nativeDir: File, abi: String, zo: ZipOutputStream, outNames: MutableList<String>) {
        val sos = nativeDir.listFiles()?.filter { it.isFile && it.name.endsWith(".so") }?.sortedBy { it.name } ?: return
        for (so in sos) {
            val bytes = so.readBytes()
            val entryName = "lib/$abi/${so.name}"
            putStored(zo, entryName, bytes)
            outNames.add(entryName)
        }
    }

    private fun filterPermissions(options: String): Pair<List<String>, List<String>> {
        val accepted = LinkedHashSet<String>()
        val rejected = LinkedHashSet<String>()
        try {
            val arr = org.json.JSONObject(options).optJSONArray("permissions")
            if (arr != null) for (i in 0 until arr.length()) {
                val p = arr.optString(i).trim()
                if (p.isEmpty()) continue
                if (allowedPermissions.contains(p)) accepted.add(p) else rejected.add(p)
            }
        } catch (e: Exception) {
            android.util.Log.w("Darkith", "permission options parse failed (defaulting to offline-only)", e)
        }
        return accepted.toList() to rejected.toList()
    }

    private fun injectPermissions(manifest: String, wanted: List<String>): String {
        if (wanted.isEmpty()) return manifest
        val xml = wanted.joinToString("\n    ") { "<uses-permission android:name=\"$it\" />" }
        var fgsXml = ""
        if (wanted.contains("android.permission.CAMERA")) fgsXml += "\n    <uses-permission android:name=\"android.permission.FOREGROUND_SERVICE_CAMERA\" />"
        if (wanted.contains("android.permission.RECORD_AUDIO")) fgsXml += "\n    <uses-permission android:name=\"android.permission.FOREGROUND_SERVICE_MICROPHONE\" />"
        if (wanted.contains("android.permission.ACCESS_FINE_LOCATION")) fgsXml += "\n    <uses-permission android:name=\"android.permission.FOREGROUND_SERVICE_LOCATION\" />"
        val idx = manifest.indexOf("<application")
        if (idx < 0) throw Exception("manifest template has no <application> element")
        return manifest.substring(0, idx) + xml + fgsXml + "\n    " + manifest.substring(idx)
    }

    private fun putStored(zo: ZipOutputStream, name: String, bytes: ByteArray) {
        val crc = CRC32(); crc.update(bytes)
        val ne = ZipEntry(name)
        ne.method = ZipEntry.STORED
        ne.size = bytes.size.toLong()
        ne.compressedSize = bytes.size.toLong()
        ne.crc = crc.value
        zo.putNextEntry(ne); zo.write(bytes); zo.closeEntry()
    }

    private fun sha256Hex(bytes: ByteArray): String {
        val md = java.security.MessageDigest.getInstance("SHA-256")
        return md.digest(bytes).joinToString("") { "%02x".format(it) }
    }

    private fun sha256File(file: File): String {
        val md = java.security.MessageDigest.getInstance("SHA-256")
        file.inputStream().buffered().use { ins ->
            val buf = ByteArray(65536)
            while (true) {
                val n = ins.read(buf)
                if (n < 0) break
                md.update(buf, 0, n)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun stage(name: String, dir: File) {
        val dest = File(dir, name)
        var len = 0L
        context.assets.open("engine/$name").use { ins ->
            val buf = ByteArray(65536)
            while (true) { val n = ins.read(buf); if (n < 0) break; len += n }
        }
        if (dest.exists() && dest.length() == len) return
        context.assets.open("engine/$name").use { ins -> dest.outputStream().use { ins.copyTo(it) } }
    }

    private fun sanitizePkg(p: String): String {
        val segs = p.lowercase().split('.').map { s ->
            var t = s.replace(Regex("[^a-z0-9_]"), "_")
            if (t.isEmpty() || !t[0].isLetter()) t = "a$t"
            t
        }
        return if (segs.size >= 2) segs.joinToString(".") else "com.darkith." + (segs.firstOrNull() ?: "app")
    }

    private fun xmlEscape(s: String): String =
        s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")

    private fun copyEntry(zf: ZipFile, e: ZipEntry, zo: ZipOutputStream) {
        val bytes = zf.getInputStream(e).use { it.readBytes() }
        val ne = ZipEntry(e.name)
        if (e.method == ZipEntry.STORED) {
            val crc = CRC32(); crc.update(bytes)
            ne.method = ZipEntry.STORED
            ne.size = bytes.size.toLong()
            ne.compressedSize = bytes.size.toLong()
            ne.crc = crc.value
        } else {
            ne.method = ZipEntry.DEFLATED
        }
        zo.putNextEntry(ne); zo.write(bytes); zo.closeEntry()
    }

    private fun putDeflated(zo: ZipOutputStream, name: String, bytes: ByteArray) {
        val ne = ZipEntry(name); ne.method = ZipEntry.DEFLATED
        zo.putNextEntry(ne); zo.write(bytes); zo.closeEntry()
    }

    private fun run(tool: String, cmd: List<String>, nativeDir: File, cwd: File) {
        val pb = ProcessBuilder(cmd).directory(cwd).redirectErrorStream(true)
        pb.environment()["LD_LIBRARY_PATH"] = nativeDir.absolutePath
        val p = pb.start()
        val sb = StringBuilder()
        val reader = Thread {
            try {
                p.inputStream.bufferedReader().use { r ->
                    val buf = CharArray(4096)
                    while (true) {
                        val n = r.read(buf)
                        if (n < 0) break
                        synchronized(sb) { if (sb.length < 20000) sb.append(buf, 0, n) }
                    }
                }
            } catch (e: Exception) { android.util.Log.w("Darkith", "tool output read failed", e) }
        }
        reader.start()
        if (!p.waitFor(120, TimeUnit.SECONDS)) {
            p.destroyForcibly(); reader.join(2000)
            throw ToolFailure("$tool failed (timeout 120s): " + synchronized(sb) { sb.take(600) })
        }
        reader.join(2000)
        val code = p.exitValue()
        if (code != 0) throw ToolFailure("$tool failed (code $code): " + synchronized(sb) { sb.take(600) })
    }
}
