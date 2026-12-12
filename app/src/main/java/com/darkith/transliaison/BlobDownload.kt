package com.darkith.transliaison

import android.app.DownloadManager
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.URLUtil
import android.webkit.WebView
import android.widget.Toast
import java.io.File
import java.security.SecureRandom

/**
 * Android refuses blob:/data: in DownloadManager ("Can only download HTTP/HTTPS URIs"). This resolves the bytes
 * in the page and hands them here. Every request carries a one-time nonce minted by the download listener, so
 * an arbitrary web page that happens to see this interface cannot drop files into Downloads.
 */
class BlobDownloadBridge(private val context: Context) {
    private val pending = HashSet<String>()
    private val rnd = SecureRandom()

    @Synchronized fun mint(): String { val b = ByteArray(16); rnd.nextBytes(b); val n = b.joinToString("") { "%02x".format(it) }; pending.add(n); if (pending.size > 32) pending.remove(pending.first()); return n }
    @Synchronized private fun take(n: String) = pending.remove(n)

    @JavascriptInterface
    fun saveBase64File(nonce: String, dataUrlOrBase64: String, rawFileName: String, rawMimeType: String) {
        if (!take(nonce)) { toast("Blob save refused: no matching download request"); return }
        try {
            val p = BlobCore.parse(dataUrlOrBase64, rawMimeType) ?: run { toast("Blob save failed: unreadable or over ${BlobCore.MAX_BYTES / 1048576} MB"); return }
            val ext = android.webkit.MimeTypeMap.getSingleton().getExtensionFromMimeType(p.mime)
            val name = BlobCore.safeName(rawFileName, ext, "homekeeper_export_${System.currentTimeMillis()}")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                val v = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name); put(MediaStore.Downloads.MIME_TYPE, p.mime)
                    put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS); put(MediaStore.Downloads.IS_PENDING, 1)
                }
                val r = context.contentResolver
                val uri = r.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v) ?: error("MediaStore insert returned null")
                r.openOutputStream(uri)?.use { it.write(p.bytes) }
                v.clear(); v.put(MediaStore.Downloads.IS_PENDING, 0); r.update(uri, v, null, null)
            } else {
                @Suppress("DEPRECATION") val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
                dir.mkdirs(); File(dir, name).writeBytes(p.bytes)
            }
            toast("Saved to Downloads: $name")
        } catch (t: Throwable) { toast("Blob save failed: ${t.message}") }
    }

    private fun toast(m: String) { android.os.Handler(context.mainLooper).post { Toast.makeText(context, m, Toast.LENGTH_LONG).show() } }
}

fun attachSovereignDownloadHandler(webView: WebView, context: Context) {
    val bridge = BlobDownloadBridge(context)
    webView.addJavascriptInterface(bridge, "HomekeeperBlobBridge")
    webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
        val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
        if (BlobCore.isBlobOrData(url)) {
            val q = { s: String -> "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\n", "\\n") + "\"" }
            val script = "(async()=>{try{const res=await fetch(" + q(url) + ");const blob=await res.blob();const rd=new FileReader();" +
                "rd.onloadend=()=>{if(window.HomekeeperBlobBridge&&typeof rd.result==='string'){window.HomekeeperBlobBridge.saveBase64File(" +
                q(bridge.mint()) + ",rd.result," + q(fileName) + ",blob.type||" + q(mimetype ?: "application/octet-stream") + ");}};rd.readAsDataURL(blob);}" +
                "catch(e){console.error('HomekeeperBlobBridge fetch failed',e);}})();"
            webView.evaluateJavascript(script, null)
            return@setDownloadListener
        }
        val req = DownloadManager.Request(Uri.parse(url)).apply {
            setMimeType(mimetype); addRequestHeader("User-Agent", userAgent); setTitle(fileName)
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
        }
        (context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(req)
    }
}
