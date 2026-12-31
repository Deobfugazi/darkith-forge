package com.darkith.transliaison

import java.io.File

/**
 * DarkithSolidityCompiler — on-device Solidity compiler.
 * Informed by the SmartIDE Solidity toolchain integration.
 * Darkith-native surface. Donor is origin, not identity.
 */
class DarkithSolidityCompiler(private val context: android.content.Context) {

    private val base = File("/sdcard/Darkith/donors/solidity-compiler")
    private val solc = File(base, "bin/solc")

    fun isAvailable(): Boolean = solc.exists() && solc.canExecute()

    fun status(): String = if (isAvailable()) "solidity ready" else "not installed"

    fun compile(solPath: String, outDir: String): String {
        if (!isAvailable()) return "ERROR: solc not installed"
        val src = File(solPath)
        if (!src.exists()) return "ERROR: solidity file not found: $solPath"
        val out = File(outDir).apply { mkdirs() }
        return try {
            val started = System.currentTimeMillis() / 1000 * 1000
            val pb = ProcessBuilder(solc.absolutePath, "--bin", "--abi", "--overwrite",
                "-o", out.absolutePath, src.absolutePath).redirectErrorStream(true)
            val res = BoundedExec.run(pb, 60)
            val made = out.listFiles { f -> f.name.endsWith(".bin") && f.length() > 0 && f.lastModified() >= started }
            if (res.startsWith("exit=0\n") && !made.isNullOrEmpty()) "OK compiled ${made.size} .bin file(s)"
            else "ERROR: solc produced no verified output: $res"
        } catch (e: Exception) { "ERROR: ${e.message}" }
    }
}
