diff --git a/app/src/main/assets/darkith-omega-clinic.html b/app/src/main/assets/darkith-omega-clinic.html
index 40096cc..bd46e09 100644
--- a/app/src/main/assets/darkith-omega-clinic.html
+++ b/app/src/main/assets/darkith-omega-clinic.html
@@ -1097,7 +1097,7 @@
         <article class="card">
           <div class="card-head">
             <h2 class="card-title">Sovereign Android Sandbox Boundary · Native Optimization</h2>
-            <span class="st-pass mono" style="font-size:11px">100% SELF-CONTAINED BRIDGE</span>
+            <span class="mono" style="font-size:11px">NATIVE BRIDGE (description, not a test result)</span>
           </div>
           <p class="card-subtitle" style="margin:0">
             Uses Darkith's native Kotlin Android APIs directly—zero external helper apps or desktop shells required. Background processes reclaim via <code>ActivityManager</code>, and per-app private caches open cleanly in Android App Info.
diff --git a/app/src/main/java/com/darkith/transliaison/DarkithChainReader.kt b/app/src/main/java/com/darkith/transliaison/DarkithChainReader.kt
index bdf8862..8f2d382 100644
--- a/app/src/main/java/com/darkith/transliaison/DarkithChainReader.kt
+++ b/app/src/main/java/com/darkith/transliaison/DarkithChainReader.kt
@@ -17,17 +17,39 @@ class DarkithChainReader(private val context: android.content.Context) {
     fun start(executionRpc: String, network: String = "mainnet"): String {
         if (!isAvailable()) return "ERROR: chain-reader binary not at ${bin.absolutePath}"
         if (executionRpc.isBlank()) return "ERROR: executionRpc required"
+        if (listening()) return "ERROR: port 8545 already in use"
         return try {
             val cmd = listOf(bin.absolutePath, "ethereum",
                 "--execution-rpc", executionRpc,
                 "--network", network,
                 "--data-dir", dataDir.absolutePath,
                 "--rpc-port", "8545")
-            ProcessBuilder(cmd).redirectErrorStream(true).start()
-            "OK chain-reader starting on 127.0.0.1:8545"
+            val p = ProcessBuilder(cmd).redirectErrorStream(true).start()
+            val tail = StringBuffer()
+            Thread {
+                try {
+                    p.inputStream.bufferedReader().forEachLine {
+                        tail.append(it).append('\n')
+                        if (tail.length > 2000) tail.delete(0, tail.length - 2000)
+                    }
+                } catch (_: Exception) { }
+            }.apply { isDaemon = true }.start()
+            val deadline = System.currentTimeMillis() + 10_000
+            while (System.currentTimeMillis() < deadline) {
+                val exit = try { p.exitValue() } catch (_: IllegalThreadStateException) { null }
+                if (exit != null) return "ERROR: chain-reader exited $exit: $tail"
+                if (listening()) return "OK chain-reader listening on 127.0.0.1:8545"
+                Thread.sleep(200)
+            }
+            p.destroy()
+            "ERROR: chain-reader did not open port 8545 in 10s: $tail"
         } catch (e: Exception) { "ERROR: ${e.message}" }
     }
 
+    private fun listening(): Boolean = try {
+        java.net.Socket().use { it.connect(java.net.InetSocketAddress("127.0.0.1", 8545), 200) }; true
+    } catch (_: Exception) { false }
+
     fun localEndpoint(): String = "http://127.0.0.1:8545"
     fun status(): String = if (isAvailable()) "ready" else "not installed"
 }
diff --git a/app/src/main/java/com/darkith/transliaison/DarkithContentStore.kt b/app/src/main/java/com/darkith/transliaison/DarkithContentStore.kt
index 5ea81bb..90a5444 100644
--- a/app/src/main/java/com/darkith/transliaison/DarkithContentStore.kt
+++ b/app/src/main/java/com/darkith/transliaison/DarkithContentStore.kt
@@ -14,13 +14,13 @@ class DarkithContentStore(private val context: android.content.Context) {
 
     fun isAvailable(): Boolean = lib.exists()
 
-    fun status(): String = if (isAvailable()) "ready at ${lib.absolutePath}" else "not installed"
+    fun status(): String = if (isAvailable()) "library present, pin not implemented" else "not installed"
 
     fun pin(path: String): String {
         if (!isAvailable()) return "ERROR: content-store library missing"
         val f = File(path)
         if (!f.exists()) return "ERROR: file not found: $path"
-        return "OK queued pin for $path (${f.length()} B)"
+        return "ERROR: pin not implemented, nothing was queued"
     }
 
     fun gateway(): String = "http://127.0.0.1:8080/ipfs/"
diff --git a/app/src/main/java/com/darkith/transliaison/DarkithSolidityCompiler.kt b/app/src/main/java/com/darkith/transliaison/DarkithSolidityCompiler.kt
index 665f514..53e3ccc 100644
--- a/app/src/main/java/com/darkith/transliaison/DarkithSolidityCompiler.kt
+++ b/app/src/main/java/com/darkith/transliaison/DarkithSolidityCompiler.kt
@@ -22,12 +22,13 @@ class DarkithSolidityCompiler(private val context: android.content.Context) {
         if (!src.exists()) return "ERROR: solidity file not found: $solPath"
         val out = File(outDir).apply { mkdirs() }
         return try {
-            ProcessBuilder(solc.absolutePath,
-                "--bin", "--abi",
-                "-o", out.absolutePath,
-                src.absolutePath)
-                .redirectErrorStream(true).start()
-            "OK solc started"
+            val started = System.currentTimeMillis() / 1000 * 1000
+            val pb = ProcessBuilder(solc.absolutePath, "--bin", "--abi", "--overwrite",
+                "-o", out.absolutePath, src.absolutePath).redirectErrorStream(true)
+            val res = BoundedExec.run(pb, 60)
+            val made = out.listFiles { f -> f.name.endsWith(".bin") && f.length() > 0 && f.lastModified() >= started }
+            if (res.startsWith("exit=0\n") && !made.isNullOrEmpty()) "OK compiled ${made.size} .bin file(s)"
+            else "ERROR: solc produced no verified output: $res"
         } catch (e: Exception) { "ERROR: ${e.message}" }
     }
 }
