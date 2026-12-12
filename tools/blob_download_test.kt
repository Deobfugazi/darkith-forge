import com.darkith.transliaison.BlobCore
var fails = 0
fun check(n: String, ok: Boolean, d: String = "") { if (ok) println("PASS  $n") else { fails++; println("FAIL  $n [$d]") } }
fun main() {
    val b64 = java.util.Base64.getEncoder().encodeToString("hello".toByteArray())
    val p = BlobCore.parse("data:text/plain;base64,$b64", "")!!
    check("data-url base64 decodes", String(p.bytes) == "hello" && p.mime == "text/plain")
    check("explicit mime wins over octet-stream", BlobCore.parse("data:text/plain;base64,$b64", "application/zip")!!.mime == "application/zip")
    check("octet-stream falls back to the data-url mime", BlobCore.parse("data:image/png;base64,$b64", "application/octet-stream")!!.mime == "image/png")
    check("bare base64 accepted", String(BlobCore.parse(b64, "text/plain")!!.bytes) == "hello")
    check("percent-encoded data url decodes", String(BlobCore.parse("data:text/plain,hi%20there", "")!!.bytes) == "hi there")
    check("junk payload returns null, does not throw", BlobCore.parse("data:text/plain;base64,@@@@", "") == null)
    check("oversize payload refused", BlobCore.parse("A".repeat((BlobCore.MAX_BYTES * 4 / 3 + 100).toInt()), "") == null)
    check("path traversal in file name neutralised", BlobCore.safeName("../../etc/passwd", null, "f") == "etc_passwd" || !BlobCore.safeName("../../etc/passwd", null, "f").contains("/"))
    check("no slash ever survives", !BlobCore.safeName("a/b\\c", null, "f").contains("/") && !BlobCore.safeName("a/b\\c", null, "f").contains("\\"))
    check("dot-only name falls back", BlobCore.safeName("...", null, "fallback") == "fallback")
    check("extension added when missing", BlobCore.safeName("report", "zip", "f") == "report.zip")
    check("extension not doubled", BlobCore.safeName("report.zip", "zip", "f") == "report.zip")
    check("long names are bounded", BlobCore.safeName("a".repeat(500), null, "f").length <= 120)
    check("blob: and data: are detected, https is not", BlobCore.isBlobOrData("blob:https://x/1") && BlobCore.isBlobOrData("DATA:text/plain,1") && !BlobCore.isBlobOrData("https://a/b"))
    println(if (fails == 0) "blob_download_test: PASS" else "blob_download_test: FAIL ($fails)"); System.exit(if (fails == 0) 0 else 1)
}
