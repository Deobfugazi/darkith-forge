package darkith.keyboard

import android.content.Context

/**
 * Single preference owner (DK-SIC-001 5.10). A preference counts as implemented
 * only when it persists, loads, changes runtime behavior, and has a test (G9).
 */
class KeyboardPrefs(context: Context) {

    private val sp = context.getSharedPreferences("darkith_keyboard", Context.MODE_PRIVATE)

    var autocorrectEnabled: Boolean
        get() = sp.getBoolean("autocorrect_enabled", true)
        set(v) = sp.edit().putBoolean("autocorrect_enabled", v).apply()

    var predictionEnabled: Boolean
        get() = sp.getBoolean("prediction_enabled", true)
        set(v) = sp.edit().putBoolean("prediction_enabled", v).apply()

    var clipboardHistoryEnabled: Boolean
        get() = sp.getBoolean("clipboard_history_enabled", true)
        set(v) = sp.edit().putBoolean("clipboard_history_enabled", v).apply()

    var learningEnabled: Boolean
        get() = sp.getBoolean("learning_enabled", true)
        set(v) = sp.edit().putBoolean("learning_enabled", v).apply()

    var incognito: Boolean
        get() = sp.getBoolean("incognito", false)
        set(v) = sp.edit().putBoolean("incognito", v).apply()

    var soundEnabled: Boolean
        get() = sp.getBoolean("sound_enabled", false)
        set(v) = sp.edit().putBoolean("sound_enabled", v).apply()

    var historyRetention: Int
        get() = sp.getInt("history_retention", 100)
        set(v) = sp.edit().putInt("history_retention", v.coerceIn(10, 1000)).apply()

    fun personalWords(): Set<String> =
        sp.getStringSet("personal_words", emptySet()) ?: emptySet()

    fun addPersonalWord(word: String) {
        val w = word.trim().lowercase()
        if (w.isEmpty()) return
        val set = LinkedHashSet(personalWords())
        set.add(w)
        sp.edit().putStringSet("personal_words", set).apply()
    }

    fun removePersonalWord(word: String) {
        val set = LinkedHashSet(personalWords())
        set.remove(word.trim().lowercase())
        sp.edit().putStringSet("personal_words", set).apply()
    }

    fun resetPersonal() {
        sp.edit().putStringSet("personal_words", emptySet()).apply()
    }

    fun exportPersonal(): String = personalWords().sorted().joinToString("\n")
}
