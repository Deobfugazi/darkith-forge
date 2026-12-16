package com.darkith.transliaison

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.content.pm.ProviderInfo
import android.database.Cursor
import android.database.MatrixCursor
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import java.io.File
import java.io.FileNotFoundException

/**
 * Hand-rolled read-only content:// provider for open-with and share.
 *
 * SPI-5 forbids androidx, so there is no FileProvider here: this is the whole of what
 * FileProvider does for our case. Its absence was the reason openWith() and shareFiles()
 * could only ever answer "needs a FileProvider; not in this raw-chain build", which made
 * "open this file in another app" and "share this file" dead buttons on the device.
 *
 * Scope is deliberately narrow. Only paths under the shared-storage root are served, and
 * only for reading, so a forged content:// URI cannot walk into app-private data. Path
 * traversal is resolved with the canonical path, never by string prefix matching.
 *
 * URI shape: content://<authority>/<url-encoded absolute path without its leading '/'>
 */
class HkFileProvider : ContentProvider() {

    companion object {
        const val AUTHORITY = "com.darkith.transliaison.hkfiles"

        /** Roots a caller may read from. Canonicalised once so a symlink cannot escape. */
        private fun roots(): List<File> = listOf(
            android.os.Environment.getExternalStorageDirectory(),
            File("/storage"),
            File("/sdcard")
        ).mapNotNull { runCatching { it.canonicalFile }.getOrNull() }

        fun uriFor(path: String): Uri? {
            val f = runCatching { File(path).canonicalFile }.getOrNull() ?: return null
            if (!f.isFile) return null
            if (!underRoot(f)) return null
            return Uri.Builder().scheme("content").authority(AUTHORITY)
                .encodedPath("/" + Uri.encode(f.absolutePath.trimStart('/'), "/"))
                .build()
        }

        private fun underRoot(f: File): Boolean {
            val p = f.absolutePath
            return roots().any { r -> p == r.absolutePath || p.startsWith(r.absolutePath.trimEnd('/') + "/") }
        }

        private fun fileFor(uri: Uri): File? {
            val raw = uri.encodedPath?.trimStart('/') ?: return null
            val f = runCatching { File("/" + Uri.decode(raw)).canonicalFile }.getOrNull() ?: return null
            if (!underRoot(f) || !f.isFile) return null
            return f
        }
    }

    override fun onCreate(): Boolean = true

    override fun attachInfo(context: Context?, info: ProviderInfo?) {
        super.attachInfo(context, info)
        // exported=false is the whole security boundary; refuse to run if a manifest edit widens it.
        require(info == null || !info.exported) { "HkFileProvider must not be exported" }
    }

    override fun getType(uri: Uri): String {
        val name = fileFor(uri)?.name ?: return "application/octet-stream"
        return mimeOf(name)
    }

    override fun openFile(uri: Uri, mode: String): ParcelFileDescriptor {
        if (mode != "r") throw FileNotFoundException("HkFileProvider is read-only")
        val f = fileFor(uri) ?: throw FileNotFoundException("not a shared file: $uri")
        return ParcelFileDescriptor.open(f, ParcelFileDescriptor.MODE_READ_ONLY)
    }

    /** The chooser and the receiving app both read name+size from here. */
    override fun query(
        uri: Uri, projection: Array<out String>?, selection: String?,
        selectionArgs: Array<out String>?, sortOrder: String?
    ): Cursor? {
        val f = fileFor(uri) ?: return null
        val cols = projection ?: arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        val row = arrayOfNulls<Any>(cols.size)
        cols.forEachIndexed { i, c ->
            row[i] = when (c) {
                OpenableColumns.DISPLAY_NAME -> f.name
                OpenableColumns.SIZE -> f.length()
                else -> null
            }
        }
        return MatrixCursor(cols, 1).apply { addRow(row) }
    }

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null
    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0
    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    private fun mimeOf(name: String): String =
        android.webkit.MimeTypeMap.getSingleton().getMimeTypeFromExtension(
            name.substringAfterLast('.', "").lowercase()
        ) ?: "application/octet-stream"
}
