package com.darkith.transliaison.ime

import android.content.Context
import android.content.SharedPreferences

/**
 * The single authoritative preference owner (DK-SIC-001 §5.10).
 *
 * Every setting here must change a real runtime behaviour and have a test; a toggle without a
 * runtime consequence is a stub and fails G9. Values are read through one object so no subsystem
 * keeps a divergent copy.
 */
class ImePrefs(context: Context) {

    private val sp: SharedPreferences =
        context.getSharedPreferences("darkith_ime", Context.MODE_PRIVATE)

    /** G9: prediction on/off, read by DarkithIme on every keystroke. */
    var prediction: Boolean
        get() = sp.getBoolean("prediction", true)
        set(v) = sp.edit().putBoolean("prediction", v).apply()

    /** G9: suggestion strip visibility. */
    var candidates: Boolean
        get() = sp.getBoolean("candidates", true)
        set(v) = sp.edit().putBoolean("candidates", v).apply()

    /** G9: define the correction policy — suggestion-only, never silent replacement. */
    var autocorrect: Boolean
        get() = sp.getBoolean("autocorrect", false)
        set(v) = sp.edit().putBoolean("autocorrect", v).apply()

    /** G9: clipboard history capture gate. */
    var clipHistory: Boolean
        get() = sp.getBoolean("clip_history", true)
        set(v) = sp.edit().putBoolean("clip_history", v).apply()

    /** G9: sensitive-field exclusion for learning and capture. */
    var privacyFieldBlock: Boolean
        get() = sp.getBoolean("privacy_field_block", true)
        set(v) = sp.edit().putBoolean("privacy_field_block", v).apply()

    /** G9: keyboard height scale. */
    var heightScale: Float
        get() = sp.getFloat("height_scale", 1.0f)
        set(v) = sp.edit().putFloat("height_scale", v.coerceIn(0.8f, 1.6f)).apply()

    /** Number row above the letters (default on, like every mainstream keyboard). */
    var numberRow: Boolean
        get() = sp.getBoolean("number_row", true)
        set(v) = sp.edit().putBoolean("number_row", v).apply()

    var haptic: Boolean
        get() = sp.getBoolean("haptic", true)
        set(v) = sp.edit().putBoolean("haptic", v).apply()

    var keyPreview: Boolean
        get() = sp.getBoolean("key_preview", true)
        set(v) = sp.edit().putBoolean("key_preview", v).apply()

    /** Capitalise the first letter of a sentence (driven by the editor's own caps mode). */
    var autoCap: Boolean
        get() = sp.getBoolean("auto_cap", true)
        set(v) = sp.edit().putBoolean("auto_cap", v).apply()

    var theme: String
        get() = sp.getString("theme", "system") ?: "system"
        set(v) = sp.edit().putString("theme", if (v in listOf("system", "dark", "light")) v else "system").apply()

    var oneHanded: String
        get() = sp.getString("one_handed", "off") ?: "off"
        set(v) = sp.edit().putString("one_handed", if (v in listOf("off", "left", "right")) v else "off").apply()

    var longPressMs: Long
        get() = sp.getLong("long_press_ms", 380L)
        set(v) = sp.edit().putLong("long_press_ms", v.coerceIn(200L, 800L)).apply()

    fun keyboardConfig() = KeyboardConfig(numberRow, haptic, keyPreview, theme, oneHanded, heightScale, longPressMs)

    /** G7: learn personal words (add-word candidate); off = nothing is ever added by the keyboard. */
    var learning: Boolean
        get() = sp.getBoolean("learning", true)
        set(v) = sp.edit().putBoolean("learning", v).apply()

    /** G7: incognito = no composing tracking, suggestions, learning or clipboard capture anywhere. */
    var incognito: Boolean
        get() = sp.getBoolean("incognito", false)
        set(v) = sp.edit().putBoolean("incognito", v).apply()

    /** G7: personal vocabulary — add / persist / remove / reset / export. */
    fun personalWords(): Set<String> = sp.getStringSet("personal_words", emptySet()) ?: emptySet()

    fun addPersonalWord(word: String) {
        val w = word.trim().lowercase()
        if (w.isEmpty() || w.length > 64) return
        sp.edit().putStringSet("personal_words", LinkedHashSet(personalWords()).apply { add(w) }).apply()
    }

    fun removePersonalWord(word: String) {
        sp.edit().putStringSet("personal_words", LinkedHashSet(personalWords()).apply { remove(word.trim().lowercase()) }).apply()
    }

    fun resetPersonal() { sp.edit().putStringSet("personal_words", emptySet()).apply() }

    fun exportPersonal(): String = personalWords().sorted().joinToString("\n")
}
