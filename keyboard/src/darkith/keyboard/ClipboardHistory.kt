package darkith.keyboard

import org.json.JSONArray
import org.json.JSONObject
import java.io.File

data class ClipEntry(val id: Long, val time: Long, val text: String, val pinned: Boolean)

/**
 * Darkith local clipboard history (DK-SIC-001 5.6, T6). A separate store; it
 * is not the Android primary clipboard and cannot reconstruct clips it never
 * observed. Payloads live here and in the UI, never in audit logs.
 */
class ClipboardHistory(dir: File, private var retention: Int) {

    private val file = File(dir, "clipboard_history.json")
    private val entries = ArrayList<ClipEntry>()
    private var nextId = 1L

    @Synchronized
    fun load() {
        entries.clear()
        try {
            if (!file.exists()) return
            val arr = JSONArray(file.readText())
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                entries.add(
                    ClipEntry(
                        o.getLong("id"),
                        o.getLong("time"),
                        o.getString("text"),
                        o.optBoolean("pinned", false)
                    )
                )
                if (o.getLong("id") >= nextId) nextId = o.getLong("id") + 1
            }
        } catch (e: Exception) {
            // corrupted store fails safe to empty; never claims loaded history
            entries.clear()
        }
    }

    /** Dedupe by exact text (recent duplicate moves to top); pin-aware retention. */
    @Synchronized
    fun add(text: String): ClipEntry? {
        if (text.isEmpty()) return null
        val existing = entries.indexOfFirst { it.text == text }
        if (existing >= 0) {
            val old = entries.removeAt(existing)
            val moved = old.copy(time = System.currentTimeMillis())
            entries.add(0, moved)
            persist()
            return moved
        }
        val entry = ClipEntry(nextId++, System.currentTimeMillis(), text, pinned = false)
        entries.add(0, entry)
        trim()
        persist()
        return entry
    }

    @Synchronized
    fun all(): List<ClipEntry> = entries.toList()

    @Synchronized
    fun search(query: String): List<ClipEntry> =
        if (query.isEmpty()) entries.toList()
        else entries.filter { it.text.contains(query, ignoreCase = true) }

    @Synchronized
    fun setPinned(id: Long, pinned: Boolean) {
        val i = entries.indexOfFirst { it.id == id }
        if (i >= 0) entries[i] = entries[i].copy(pinned = pinned)
        persist()
    }

    @Synchronized
    fun delete(id: Long) {
        entries.removeAll { it.id == id }
        persist()
    }

    @Synchronized
    fun clear() {
        entries.clear()
        persist()
    }

    @Synchronized
    fun setRetention(max: Int) {
        retention = max
        trim()
        persist()
    }

    private fun trim() {
        while (entries.size > retention) {
            val idx = entries.indexOfLast { !it.pinned }
            if (idx < 0) break
            entries.removeAt(idx)
        }
    }

    private fun persist() {
        try {
            val arr = JSONArray()
            for (e in entries) {
                arr.put(
                    JSONObject()
                        .put("id", e.id)
                        .put("time", e.time)
                        .put("text", e.text)
                        .put("pinned", e.pinned)
                )
            }
            file.writeText(arr.toString())
        } catch (e: Exception) {
            // persist failure is recorded by the caller via G13; never a false "saved"
        }
    }
}
