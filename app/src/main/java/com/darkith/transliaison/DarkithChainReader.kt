package com.darkith.transliaison

import java.io.File

/**
 * DarkithChainReader — trustless Ethereum read layer.
 * Informed by the a16z/helios light client architecture.
 * Darkith-native surface. Donor is origin, not identity.
 */
class DarkithChainReader(private val context: android.content.Context) {

    private val bin = File("/sdcard/Darkith/donors/chain-reader/helios")
    private val dataDir = File("/sdcard/Darkith/donors/chain-reader/data").apply { mkdirs() }

    fun isAvailable(): Boolean = bin.exists() && bin.canExecute()

    fun start(executionRpc: String, network: String = "mainnet"): String {
        if (!isAvailable()) return "ERROR: chain-reader binary not at ${bin.absolutePath}"
        if (executionRpc.isBlank()) return "ERROR: executionRpc required"
        if (listening()) return "ERROR: port 8545 already in use"
        return try {
            val cmd = listOf(bin.absolutePath, "ethereum",
                "--execution-rpc", executionRpc,
                "--network", network,
                "--data-dir", dataDir.absolutePath,
                "--rpc-port", "8545")
            val p = ProcessBuilder(cmd).redirectErrorStream(true).start()
            val tail = StringBuffer()
            Thread {
                try {
                    p.inputStream.bufferedReader().forEachLine {
                        tail.append(it).append('\n')
                        if (tail.length > 2000) tail.delete(0, tail.length - 2000)
                    }
                } catch (_: Exception) { }
            }.apply { isDaemon = true }.start()
            val deadline = System.currentTimeMillis() + 10_000
            while (System.currentTimeMillis() < deadline) {
                val exit = try { p.exitValue() } catch (_: IllegalThreadStateException) { null }
                if (exit != null) return "ERROR: chain-reader exited $exit: $tail"
                if (listening()) return "OK chain-reader listening on 127.0.0.1:8545"
                Thread.sleep(200)
            }
            p.destroy()
            "ERROR: chain-reader did not open port 8545 in 10s: $tail"
        } catch (e: Exception) { "ERROR: ${e.message}" }
    }

    private fun listening(): Boolean = try {
        java.net.Socket().use { it.connect(java.net.InetSocketAddress("127.0.0.1", 8545), 200) }; true
    } catch (_: Exception) { false }

    fun localEndpoint(): String = "http://127.0.0.1:8545"
    fun status(): String = if (isAvailable()) "ready" else "not installed"
}
