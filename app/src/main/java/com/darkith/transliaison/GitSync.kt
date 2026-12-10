package com.darkith.transliaison

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.KeyStore
import java.security.MessageDigest
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Native GitHub Git-Database synchronizer for a directory snapshot.
 *
 * This deliberately does not pretend to be a general git client: it transfers Git blobs,
 * trees and commits through GitHub's Git Database API. It performs a three-way path-level
 * reconciliation against an app-private baseline, refuses overlapping edits, never force
 * updates a ref, and records an offline retry intent when transport is unavailable.
 */
class GitSync(private val context: Context) {
    companion object {
        private const val API = "https://api.github.com"
        private const val KEY_ALIAS = "com.darkith.transliaison.github-token.v1"
        private const val MAX_FILE = 10L * 1024L * 1024L
        private const val MAX_TOTAL = 40L * 1024L * 1024L
        private const val MAX_FILES = 2000
    }

    private val rootDir = File(context.filesDir, "git-sync").apply { mkdirs() }
    private val tokenFile = File(rootDir, "credential.enc")
    private val queueFile = File(rootDir, "pending.json")

    private fun secretKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
        if (existing != null) return existing
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setRandomizedEncryptionRequired(true)
                .build()
        )
        return gen.generateKey()
    }

    @Synchronized
    fun configureToken(raw: String?): String {
        val token = (raw ?: "").trim()
        if (token.isEmpty()) return "ERROR: token is empty"
        if (token.length > 512 || token.any { it.isWhitespace() }) return "ERROR: malformed token"
        return try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, secretKey())
            val encrypted = cipher.doFinal(token.toByteArray(Charsets.UTF_8))
            val packed = cipher.iv + encrypted
            val tmp = File(rootDir, "credential.enc.tmp")
            tmp.writeBytes(packed)
            if (!tmp.renameTo(tokenFile)) throw IllegalStateException("credential atomic replace failed")
            "OK: GitHub credential encrypted with AndroidKeyStore"
        } catch (e: Throwable) {
            "ERROR: credential storage failed: ${e.message ?: e.javaClass.simpleName}"
        }
    }

    private fun token(): String {
        if (!tokenFile.isFile) throw IllegalStateException("GitHub token not configured; run git-auth")
        val packed = tokenFile.readBytes()
        if (packed.size < 29) throw IllegalStateException("encrypted credential is truncated")
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secretKey(), GCMParameterSpec(128, packed.copyOfRange(0, 12)))
        return String(cipher.doFinal(packed.copyOfRange(12, packed.size)), Charsets.UTF_8)
    }

    private fun api(method: String, path: String, body: JSONObject? = null): JSONObject {
        require(path.startsWith("/repos/") && !path.contains("..") && !path.contains("\\"))
        val verb = method.uppercase()
        require(verb in setOf("GET", "POST", "PATCH", "PUT", "DELETE"))
        val conn = (URL(API + path).openConnection() as HttpURLConnection)
        conn.requestMethod = verb
        conn.connectTimeout = 12000
        conn.readTimeout = 30000
        conn.setRequestProperty("Accept", "application/vnd.github+json")
        conn.setRequestProperty("X-GitHub-Api-Version", "2022-11-28")
        conn.setRequestProperty("User-Agent", "Darkith-Homekeeper")
        conn.setRequestProperty("Authorization", "Bearer ${token()}")
        if (body != null) {
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
            conn.outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
        }
        val status = conn.responseCode
        val stream = if (status in 200..299) conn.inputStream else conn.errorStream
        val response = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: "{}"
        conn.disconnect()
        if (status !in 200..299) throw IllegalStateException("GitHub API HTTP $status: ${response.take(1200)}")
        return if (response.isBlank()) JSONObject() else JSONObject(response)
    }

    /** Restricted native network call for the in-app terminal; API host and path are fixed. */
    fun netRun(method: String?, path: String?, body: String?): String = try {
        val p = (path ?: "").trim()
        val json = body?.takeIf { it.isNotBlank() }?.let { JSONObject(it) }
        val result = api(method ?: "GET", p, json)
        result.toString()
    } catch (e: Throwable) {
        "ERROR: ${e.message ?: e.javaClass.simpleName}"
    }

    private fun gitBlobSha(bytes: ByteArray): String {
        val header = "blob ${bytes.size}\u0000".toByteArray(Charsets.UTF_8)
        val md = MessageDigest.getInstance("SHA-1")
        md.update(header); md.update(bytes)
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun stateFile(owner: String, repo: String, branch: String, root: File): File {
        val key = sha256("${owner}/${repo}@${branch}:${root.canonicalPath}".toByteArray())
        return File(rootDir, "base-$key.json")
    }

    private fun sha256(bytes: ByteArray): String =
        MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it) }

    private fun scan(root: File): LinkedHashMap<String, ByteArray> {
        val out = LinkedHashMap<String, ByteArray>()
        var total = 0L
        fun walk(dir: File, prefix: String) {
            val children = dir.listFiles()?.sortedBy { it.name } ?: return
            for (f in children) {
                if (f.isSymbolicLinkCompat()) continue
                val rel = if (prefix.isEmpty()) f.name else "$prefix/${f.name}"
                if (f.isDirectory) {
                    if (f.name in setOf(".git", ".tools", ".forge_work", ".gradle", ".taskbin", ".darkith-sync")) continue
                    walk(f, rel)
                } else if (f.isFile) {
                    val lower = f.name.lowercase()
                    if (lower.endsWith(".apk") || lower.endsWith(".aab") || lower.endsWith(".dex") ||
                        lower.endsWith(".jar") || lower.endsWith(".so") || lower.endsWith(".log")) continue
                    require(f.length() <= MAX_FILE) { "file exceeds 10 MiB: $rel" }
                    total += f.length()
                    require(total <= MAX_TOTAL) { "snapshot exceeds 40 MiB" }
                    out[rel] = f.readBytes()
                    require(out.size <= MAX_FILES) { "snapshot exceeds 2000 files" }
                }
            }
        }
        walk(root, "")
        return out
    }

    private fun loadBaseline(file: File): JSONObject =
        if (file.isFile) JSONObject(file.readText()) else JSONObject()

    private fun writeAtomic(file: File, text: String) {
        val tmp = File(file.parentFile, file.name + ".tmp")
        tmp.writeText(text, Charsets.UTF_8)
        if (file.exists() && !file.delete()) throw IllegalStateException("cannot replace ${file.name}")
        if (!tmp.renameTo(file)) throw IllegalStateException("cannot commit ${file.name}")
    }

    private fun queue(owner: String, repo: String, branch: String, root: File, reason: String) {
        val q = JSONObject()
            .put("kind", "REPOSITORY_SNAPSHOT_RETRY")
            .put("owner", owner).put("repo", repo).put("branch", branch)
            .put("root", root.canonicalPath)
            .put("queuedAt", System.currentTimeMillis())
            .put("reason", reason.take(500))
        writeAtomic(queueFile, q.toString())
    }

    fun status(): String = try {
        val q = if (queueFile.isFile) JSONObject(queueFile.readText()) else null
        JSONObject()
            .put("credentialConfigured", tokenFile.isFile)
            .put("pendingRetry", q != null)
            .put("queue", q ?: JSONObject.NULL)
            .toString()
    } catch (e: Throwable) { "ERROR: ${e.message}" }

    /**
     * Three-way, path-level snapshot synchronization. Conflicts stop before any write or ref
     * update. Files deleted locally are deleted remotely only when the remote still matches
     * the previous baseline. Remote-only changes are materialized locally.
     */
    @Synchronized
    fun syncSnapshot(ownerRaw: String?, repoRaw: String?, branchRaw: String?, rootRaw: String?): String {
        val owner = (ownerRaw ?: "").trim()
        val repo = (repoRaw ?: "").trim()
        val branch = (branchRaw ?: "main").trim().ifEmpty { "main" }
        require(owner.matches(Regex("[A-Za-z0-9_.-]{1,100}")) && repo.matches(Regex("[A-Za-z0-9_.-]{1,100}"))) {
            "invalid owner/repository"
        }
        require(branch.matches(Regex("[A-Za-z0-9._/-]{1,200}")) && !branch.contains("..")) { "invalid branch" }
        require(!rootRaw.isNullOrBlank()) { "repository root is required" }
        val root = File(rootRaw).canonicalFile
        require(root.isDirectory) { "repository root is not a directory" }
        require(File(root, ".git").exists()) { "root must be a Git working tree (.git metadata missing)" }
        val baseFile = stateFile(owner, repo, branch, root)
        return try {
            val local = scan(root)
            val ref = api("GET", "/repos/$owner/$repo/git/ref/heads/" + URLEncoder.encode(branch, "UTF-8").replace("+", "%20"))
            val head = ref.getJSONObject("object").getString("sha")
            val commit = api("GET", "/repos/$owner/$repo/git/commits/$head")
            val treeSha = commit.getJSONObject("tree").getString("sha")
            val remoteTreeResponse = api("GET", "/repos/$owner/$repo/git/trees/$treeSha?recursive=1")
            require(!remoteTreeResponse.optBoolean("truncated", false)) { "remote tree is truncated; refusing partial reconciliation" }
            val remoteTree = remoteTreeResponse.getJSONArray("tree")
            val remote = LinkedHashMap<String, String>()
            for (i in 0 until remoteTree.length()) {
                val e = remoteTree.getJSONObject(i)
                if (e.optString("type") == "blob") remote[e.getString("path")] = e.getString("sha")
            }
            val baseline = loadBaseline(baseFile)
            val conflicts = JSONArray()
            val all = (baseline.keys().asSequence().toList() + local.keys + remote.keys).toSortedSet()
            val upload = LinkedHashMap<String, ByteArray>()
            val download = LinkedHashSet<String>()
            val deleteLocal = LinkedHashSet<String>()
            val deleteRemote = LinkedHashSet<String>()

            for (path in all) {
                val b = baseline.optJSONObject(path)
                val baseLocal = b?.optString("local", "") ?: ""
                val baseRemote = b?.optString("remote", "") ?: ""
                val lBytes = local[path]
                val lSha = lBytes?.let { gitBlobSha(it) } ?: ""
                val rSha = remote[path] ?: ""
                val localChanged = if (b == null) lBytes != null else lSha != baseLocal
                val remoteChanged = if (b == null) rSha.isNotEmpty() else rSha != baseRemote

                when {
                    !localChanged && !remoteChanged -> Unit
                    localChanged && !remoteChanged -> {
                        if (lBytes == null) { if (rSha.isNotEmpty()) deleteRemote.add(path) }
                        else upload[path] = lBytes
                    }
                    !localChanged && remoteChanged -> {
                        if (rSha.isEmpty()) deleteLocal.add(path) else download.add(path)
                    }
                    lSha == rSha -> Unit
                    else -> conflicts.put(path)
                }
            }
            if (conflicts.length() > 0) {
                queue(owner, repo, branch, root, "conflicts: $conflicts")
                return JSONObject().put("status", "CONFLICT").put("paths", conflicts).toString()
            }

            var newHead = head
            if (upload.isNotEmpty() || deleteRemote.isNotEmpty()) {
                val entries = JSONArray()
                for ((path, bytes) in upload) {
                    val blob = api("POST", "/repos/$owner/$repo/git/blobs",
                        JSONObject().put("content", Base64.encodeToString(bytes, Base64.NO_WRAP)).put("encoding", "base64"))
                    entries.put(JSONObject().put("path", path).put("mode", "100644").put("type", "blob").put("sha", blob.getString("sha")))
                }
                for (path in deleteRemote) {
                    entries.put(JSONObject().put("path", path).put("mode", "100644").put("type", "blob").put("sha", JSONObject.NULL))
                }
                val newTree = api("POST", "/repos/$owner/$repo/git/trees",
                    JSONObject().put("base_tree", treeSha).put("tree", entries))
                val newCommit = api("POST", "/repos/$owner/$repo/git/commits",
                    JSONObject().put("message", "Darkith snapshot sync").put("tree", newTree.getString("sha"))
                        .put("parents", JSONArray().put(head)))
                newHead = newCommit.getString("sha")
                api("PATCH", "/repos/$owner/$repo/git/refs/heads/" + URLEncoder.encode(branch, "UTF-8").replace("+", "%20"),
                    JSONObject().put("sha", newHead).put("force", false))
            }

            for (path in deleteLocal) {
                val f = File(root, path).canonicalFile
                require(f.path.startsWith(root.path + File.separator)) { "unsafe delete path: $path" }
                if (f.exists() && !f.delete()) throw IllegalStateException("cannot remove remote-deleted file: $path")
            }
            for (path in download) {
                val sha = remote[path] ?: continue
                val blob = api("GET", "/repos/$owner/$repo/git/blobs/$sha")
                require(blob.optLong("size", 0L) <= MAX_FILE) { "remote file exceeds 10 MiB: $path" }
                val bytes = Base64.decode(blob.getString("content").replace("\n", ""), Base64.DEFAULT)
                val f = File(root, path).canonicalFile
                require(f.path.startsWith(root.path + File.separator)) { "unsafe download path: $path" }
                f.parentFile?.mkdirs()
                val tmp = File(f.parentFile, f.name + ".darkith-sync.tmp")
                tmp.writeBytes(bytes)
                if (f.exists() && !f.delete()) throw IllegalStateException("cannot replace local file: $path")
                if (!tmp.renameTo(f)) throw IllegalStateException("cannot materialize remote file: $path")
            }

            val finalRef = api("GET", "/repos/$owner/$repo/git/ref/heads/" + URLEncoder.encode(branch, "UTF-8").replace("+", "%20"))
            val finalHead = finalRef.getJSONObject("object").getString("sha")
            val finalCommit = api("GET", "/repos/$owner/$repo/git/commits/$finalHead")
            val finalTreeResponse = api("GET", "/repos/$owner/$repo/git/trees/${finalCommit.getJSONObject("tree").getString("sha")}?recursive=1")
            require(!finalTreeResponse.optBoolean("truncated", false)) { "final remote tree is truncated" }
            val finalTree = finalTreeResponse.getJSONArray("tree")
            val remoteFinal = JSONObject()
            for (i in 0 until finalTree.length()) {
                val e = finalTree.getJSONObject(i)
                if (e.optString("type") == "blob") remoteFinal.put(e.getString("path"), e.getString("sha"))
            }
            val localFinal = scan(root)
            val nextBase = JSONObject()
            for (path in (localFinal.keys + remoteFinal.keys().asSequence().toList()).toSortedSet()) {
                val bytes = localFinal[path]
                val rsha = remoteFinal.optString(path, "")
                nextBase.put(path, JSONObject().put("local", bytes?.let { gitBlobSha(it) } ?: "").put("remote", rsha))
            }
            writeAtomic(baseFile, nextBase.toString())
            if (queueFile.exists()) queueFile.delete()
            JSONObject().put("status", "SYNCED").put("previousHead", head).put("head", finalHead)
                .put("uploaded", upload.size).put("downloaded", download.size)
                .put("deletedLocal", deleteLocal.size).put("deletedRemote", deleteRemote.size)
                .put("root", root.path).toString()
        } catch (e: Throwable) {
            runCatching { queue(owner, repo, branch, root, e.message ?: e.javaClass.simpleName) }
            JSONObject().put("status", "QUEUED").put("reason", e.message ?: e.javaClass.simpleName)
                .put("retry", "Run git-sync again when connectivity returns").toString()
        }
    }
}

private fun File.isSymbolicLinkCompat(): Boolean = try {
    val path = this.toPath()
    java.nio.file.Files.isSymbolicLink(path)
} catch (_: Throwable) { false }
