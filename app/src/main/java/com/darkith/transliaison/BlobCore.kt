package com.darkith.transliaison

/** Pure decisions (JVM-tested in tools/blob_download_test.sh): data-URL parsing and file-name safety. */
object BlobCore {
    const val MAX_BYTES = 64L * 1024 * 1024

    class Parsed(val mime: String, val bytes: ByteArray)

    /** Accepts "data:<mime>[;base64],<payload>" or a bare base64 string. Never throws on junk: returns null. */
    fun parse(dataUrlOrBase64: String, rawMime: String): Parsed? {
        val comma = dataUrlOrBase64.indexOf(',')
        val header = if (comma in 1..200 && dataUrlOrBase64.startsWith("data:")) dataUrlOrBase64.substring(0, comma) else ""
        val payload = if (header.isNotEmpty()) dataUrlOrBase64.substring(comma + 1) else dataUrlOrBase64
        if (payload.length > MAX_BYTES * 4 / 3 + 8) return null
        val inferred = Regex("^data:([^;,]+)").find(header)?.groupValues?.get(1)
        val mime = when {
            rawMime.isNotBlank() && rawMime != "application/octet-stream" -> rawMime
            !inferred.isNullOrBlank() -> inferred
            else -> "application/octet-stream"
        }
        val bytes = try {
            if (header.isNotEmpty() && !header.contains(";base64")) java.net.URLDecoder.decode(payload, "UTF-8").toByteArray()
            else java.util.Base64.getDecoder().decode(payload.filter { !it.isWhitespace() })
        } catch (e: Exception) { return null }
        if (bytes.size > MAX_BYTES) return null
        return Parsed(mime, bytes)
    }

    /** One path segment, no separators, no dot-names, bounded length; blank -> fallback. */
    fun safeName(raw: String, ext: String?, fallback: String): String {
        var n = raw.replace(Regex("[^a-zA-Z0-9._-]"), "_").trim('.', '_', ' ')
        if (n.isBlank()) n = fallback
        if (n.length > 120) n = n.take(120)
        if (!n.contains('.') && !ext.isNullOrBlank()) n = "$n.$ext"
        return n
    }

    fun isBlobOrData(url: String) = url.startsWith("blob:", true) || url.startsWith("data:", true)
}
