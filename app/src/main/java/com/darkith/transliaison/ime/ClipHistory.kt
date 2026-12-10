package com.darkith.transliaison.ime

import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Darkith local clipboard history — separate from Android's primary clipboard.
 * Only text explicitly admitted by the IME is stored. Sensitive material is rejected,
 * not merely marked, because a flag cannot make a retained password safe.
 */
class ClipHistory(context: Context) : SQLiteOpenHelper(context, "darkith_clip.db", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """CREATE TABLE clip(
                 id INTEGER PRIMARY KEY AUTOINCREMENT,
                 text TEXT NOT NULL,
                 created INTEGER NOT NULL,
                 pinned INTEGER NOT NULL DEFAULT 0,
                 sensitive INTEGER NOT NULL DEFAULT 0
               )"""
        )
        db.execSQL("CREATE INDEX clip_created ON clip(created DESC)")
    }

    override fun onUpgrade(db: SQLiteDatabase, old: Int, new: Int) {
        // Preserve user data. Version 1 has no schema migration requirement.
        if (old < 1) onCreate(db)
    }

    /** Admit only non-sensitive text. Retention is bounded to 1..365 days. */
    fun admit(text: String, sensitive: Boolean, retentionDays: Int) {
        if (sensitive) return
        val value = text.trim()
        if (value.isEmpty()) return
        val retention = retentionDays.coerceIn(1, 365)
        val db = writableDatabase
        db.rawQuery("SELECT text FROM clip ORDER BY created DESC LIMIT 1", null).use { c ->
            if (c.moveToFirst() && c.getString(0) == value) return
        }
        db.execSQL(
            "INSERT INTO clip(text, created, pinned, sensitive) VALUES(?,?,0,0)",
            arrayOf(value, System.currentTimeMillis())
        )
        val cutoff = System.currentTimeMillis() - retention.toLong() * 86_400_000L
        db.execSQL("DELETE FROM clip WHERE pinned=0 AND created < ?", arrayOf(cutoff))
    }

    fun recent(limit: Int = 25): List<Pair<Long, String>> {
        val out = ArrayList<Pair<Long, String>>()
        readableDatabase.rawQuery(
            "SELECT id, text FROM clip WHERE sensitive=0 ORDER BY pinned DESC, created DESC LIMIT ?",
            arrayOf(limit.coerceIn(1, 200).toString())
        ).use { c ->
            while (c.moveToNext()) out.add(c.getLong(0) to c.getString(1))
        }
        return out
    }

    fun pin(id: Long) {
        writableDatabase.execSQL("UPDATE clip SET pinned=1 WHERE id=? AND sensitive=0", arrayOf(id))
    }

    fun delete(id: Long) {
        writableDatabase.execSQL("DELETE FROM clip WHERE id=?", arrayOf(id))
    }

    fun clearUnpinned() {
        writableDatabase.execSQL("DELETE FROM clip WHERE pinned=0")
    }

    fun count(): Int {
        readableDatabase.rawQuery("SELECT COUNT(*) FROM clip WHERE sensitive=0", null).use { c ->
            return if (c.moveToFirst()) c.getInt(0) else 0
        }
    }
}
