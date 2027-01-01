package com.darkith.transliaison

import android.content.Context
import java.io.File
import java.io.FileOutputStream
import java.util.zip.ZipEntry
import java.util.zip.ZipFile
import java.util.zip.ZipOutputStream

class BuildEngine(private val context: Context) {

    private val nativeDir = context.applicationInfo.nativeLibraryDir
    private val aapt2 = File(nativeDir, "libaapt2.so")

    fun build(html: String, appName: String, pkgName: String, workingDir: File): File {
        val manifestTpl = context.assets.open("engine/AndroidManifest.tpl.xml").bufferedReader().use { it.readText() }
        val manifest = manifestTpl.replace("{{APP_NAME}}", appName).replace("{{PKG_NAME}}", pkgName)
        val manifestFile = File(workingDir, "AndroidManifest.xml")
        manifestFile.writeText(manifest)

        val assetsDir = File(workingDir, "assets"); assetsDir.mkdirs()
        val injected = injectRuntimeExternal(html)
        File(assetsDir, "index.html").writeText(injected)
        val vendorDir = File(assetsDir, "vendor"); vendorDir.mkdirs()
        context.assets.open("vendor/darkith-rt.js").use { input -> FileOutputStream(File(vendorDir, "darkith-rt.js")).use { output -> input.copyTo(output) } }

        val resDir = File(workingDir, "res"); resDir.mkdirs()
        val valuesDir = File(resDir, "values"); valuesDir.mkdirs()
        File(valuesDir, "strings.xml").writeText(
            "<?xml version=\"1.0\" encoding=\"utf-8\"?>\n<resources><string name=\"app_name\">$appName</string></resources>"
        )
        val resZip = File(workingDir, "res.zip")
        runProcess(listOf(aapt2.absolutePath, "compile", "--dir", resDir.absolutePath, "-o", resZip.absolutePath))

        val androidJar = File(workingDir, "android.jar")
        context.assets.open("engine/android.jar").use { input -> FileOutputStream(androidJar).use { output -> input.copyTo(output) } }
        val hostPkgInfo = try { context.packageManager.getPackageInfo(context.packageName, 0) } catch (_: Throwable) { null }
        val versionName = hostPkgInfo?.versionName?.takeIf { it.isNotBlank() } ?: "2.1.0-omega"
        val versionCode = if (hostPkgInfo != null) {
            if (android.os.Build.VERSION.SDK_INT >= 28) hostPkgInfo.longVersionCode.toInt()
            else @Suppress("DEPRECATION") hostPkgInfo.versionCode
        } else 8
        val baseApk = File(workingDir, "base.apk")
        runProcess(listOf(
            aapt2.absolutePath, "link", "-o", baseApk.absolutePath,
            "-I", androidJar.absolutePath, "--manifest", manifestFile.absolutePath,
            "-R", resZip.absolutePath, "-0", "arsc", "--auto-add-overlay",
            "--version-code", versionCode.toString(), "--version-name", versionName, "--replace-version"
        ))

        val templateDex = File(workingDir, "classes.dex")
        context.assets.open("engine/template.dex").use { input -> FileOutputStream(templateDex).use { output -> input.copyTo(output) } }
        val nativeDirFile = File(nativeDir)
        val abi = when (nativeDirFile.name) {
            "arm64", "arm64-v8a" -> "arm64-v8a"
            "arm", "armeabi-v7a" -> "armeabi-v7a"
            "x86_64" -> "x86_64"
            "x86" -> "x86"
            else -> android.os.Build.SUPPORTED_ABIS.firstOrNull()?.takeIf { it.isNotBlank() } ?: "arm64-v8a"
        }
        val nativeEntries = ArrayList<Pair<String, ByteArray>>()
        val inheritedNativeLibs = ArrayList<String>()
        nativeDirFile.listFiles()?.filter { it.isFile && it.name.endsWith(".so") }?.sortedBy { it.name }?.forEach { so ->
            val en = "lib/$abi/${so.name}"
            nativeEntries.add(en to so.readBytes())
            inheritedNativeLibs.add(en)
        }
        val engineEntries = ArrayList<Pair<String, ByteArray>>()
        val inheritedEngineFiles = ArrayList<String>()
        context.assets.list("engine")?.sorted()?.forEach { fname ->
            try {
                val bytes = context.assets.open("engine/$fname").use { it.readBytes() }
                val en = "assets/engine/$fname"
                engineEntries.add(en to bytes)
                inheritedEngineFiles.add(en)
            } catch (_: Throwable) {}
        }
        val htmlBytes = injected.toByteArray(Charsets.UTF_8)
        val htmlSha = java.security.MessageDigest.getInstance("SHA-256").digest(htmlBytes).joinToString("") { "%02x".format(it) }
        val libsJson = inheritedNativeLibs.joinToString(",") { "\"$it\"" }
        val engJson = inheritedEngineFiles.joinToString(",") { "\"$it\"" }
        val lineageJson = """{
  "schema": "darkith-forge-lineage/1",
  "parentPackage": "${context.packageName}",
  "parentVersionName": "$versionName",
  "parentVersionCode": $versionCode,
  "childPackage": "$pkgName",
  "childAppName": "${appName.replace("\"", "\\\"")}",
  "childVersionName": "$versionName",
  "childVersionCode": $versionCode,
  "htmlSha256": "$htmlSha",
  "abi": "$abi",
  "dexLineage": "assets/engine/template.dex",
  "inheritedNativeLibs": [$libsJson],
  "inheritedEngineFiles": [$engJson],
  "permissions": [],
  "offlineOnly": true,
  "buildState": "COMPILED",
  "deviceState": "NOT_RUN"
}""".toByteArray(Charsets.UTF_8)
        val extras = ArrayList<Pair<String, ByteArray>>()
        extras.add("classes.dex" to templateDex.readBytes())
        extras.add("assets/index.html" to htmlBytes)
        extras.add("assets/vendor/darkith-rt.js" to File(vendorDir, "darkith-rt.js").readBytes())
        extras.addAll(engineEntries)
        extras.addAll(nativeEntries)
        extras.add("assets/LINEAGE_RECEIPT.json" to lineageJson)
        val mergedApk = File(workingDir, "merged.apk")
        mergeIntoApk(baseApk, mergedApk, extras)

        val signedApk = File(workingDir, "${sanitize(appName)}.apk")
        val aligned = File(workingDir, "aligned.apk")
        NativeTools.zipalign(context, mergedApk, aligned)
        ApkSignerRunner(context).sign(aligned, signedApk)
        listOf(baseApk, mergedApk, resZip, androidJar, templateDex).forEach { it.delete() }
        return signedApk
    }

    private fun injectRuntimeExternal(html: String): String {
        if (html.contains("darkith-rt")) return html
        val tag = "<script src=\"vendor/darkith-rt.js\"></script>"
        return when {
            html.contains("<head>") -> html.replaceFirst("<head>", "<head>\n$tag")
            html.contains("<html") -> html.replaceFirst(Regex("<html[^>]*>"), "$0\n$tag")
            else -> "$tag\n$html"
        }
    }

    private fun mergeIntoApk(baseApk: File, outputApk: File, entries: List<Pair<String, ByteArray>>) {
        ZipFile(baseApk).use { zip ->
            ZipOutputStream(FileOutputStream(outputApk)).use { out ->
                val seen = mutableSetOf<String>()
                val en = zip.entries()
                while (en.hasMoreElements()) {
                    val entry = en.nextElement(); seen.add(entry.name)
                    val data = zip.getInputStream(entry).use { it.readBytes() }
                    // resources.arsc MUST stay STORED or Android 11+ rejects the APK (App not installed).
                    if (entry.name == "resources.arsc") {
                        val crc = java.util.zip.CRC32(); crc.update(data)
                        val ne = ZipEntry(entry.name)
                        ne.method = ZipEntry.STORED; ne.size = data.size.toLong()
                        ne.compressedSize = data.size.toLong(); ne.crc = crc.value
                        out.putNextEntry(ne); out.write(data); out.closeEntry()
                    } else {
                        out.putNextEntry(ZipEntry(entry.name)); out.write(data); out.closeEntry()
                    }
                }
                for ((name, data) in entries) {
                    if (seen.contains(name)) continue
                    val e = ZipEntry(name)
                    // Native libs MUST stay STORED under lib/<abi>/ so extractNativeLibs works on Android 11+.
                    if (name.startsWith("lib/") && name.endsWith(".so")) {
                        val crc = java.util.zip.CRC32(); crc.update(data)
                        e.method = ZipEntry.STORED; e.size = data.size.toLong()
                        e.compressedSize = data.size.toLong(); e.crc = crc.value
                    } else {
                        e.method = ZipEntry.DEFLATED
                    }
                    out.putNextEntry(e); out.write(data); out.closeEntry()
                }
            }
        }
    }

    private fun sanitize(name: String): String = name.replace(Regex("[^a-zA-Z0-9_]"), "_")

    private fun runProcess(cmd: List<String>) {
        val pb = ProcessBuilder(cmd); pb.redirectErrorStream(true)
        val process = pb.start()
        val output = process.inputStream.bufferedReader().readText()
        val code = process.waitFor()
        if (code != 0) throw RuntimeException("Command failed ($code): ${cmd.joinToString(" ")}\n$output")
    }
}

