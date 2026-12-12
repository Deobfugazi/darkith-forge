package com.darkith.transliaison.ime

import android.text.InputType
import android.view.inputmethod.EditorInfo

/**
 * The keyboard's decisions, kept free of Android objects so they run on a plain JVM
 * (tools/ime_logic_test.sh). Only compile-time constants of android.jar are referenced.
 * DK-SIC-001 §5.4/5.5 (candidates, correction policy), §5.1 (editor contract), §5.8 (clipboard).
 */
object ImeLogic {

    /** QWERTY adjacency, correction evidence id ADJ-qwerty-v1. */
    private val ADJACENCY: Map<Char, String> = mapOf(
        'q' to "wa", 'w' to "qesad", 'e' to "wsdrf", 'r' to "edfgt", 't' to "rfghy", 'y' to "tghju",
        'u' to "yhjkl", 'i' to "ujkol", 'o' to "iklp", 'p' to "ol", 'a' to "qwsz", 's' to "awedxz",
        'd' to "sefcx", 'f' to "drgvc", 'g' to "fthvb", 'h' to "gyjbn", 'j' to "hukmn", 'k' to "jilm",
        'l' to "ko", 'z' to "asx", 'x' to "zsdc", 'c' to "xdfv", 'v' to "cfgb", 'b' to "vghn",
        'n' to "bhjm", 'm' to "njk"
    )

    /** Placeholder margin pending calibration on a declared corpus: G5 stays OPEN. */
    const val AUTOCORRECT_MARGIN = 2000

    fun isWordChar(c: Char): Boolean = c.isLetter() || c == '\''

    /** Distance-1 corrections (deletion, transposition, adjacent-key substitution) that are real words. */
    fun corrections(word: String, personal: Set<String>): List<String> {
        val w = word.lowercase()
        val found = LinkedHashSet<String>()
        for (i in w.indices) found.add(w.removeRange(i, i + 1))
        for (i in 0 until w.length - 1) {
            val c = w.toCharArray(); val t = c[i]; c[i] = c[i + 1]; c[i + 1] = t; found.add(String(c))
        }
        for (i in w.indices) {
            val n = ADJACENCY[w[i]] ?: continue
            for (x in n) { val c = w.toCharArray(); c[i] = x; found.add(String(c)) }
        }
        found.remove(w)
        return found.filter { it.isNotEmpty() && (Elrp.isValid(it) || it in personal) }
            .sortedWith(compareBy({ Elrp.rank(it) }, { it }))
    }

    /** Correction policy: replace only an INVALID word, only by a distance-1 word within the margin;
     *  otherwise the raw input is preserved (§5.5: never silent when unsure). */
    fun autoCorrect(raw: String, personal: Set<String>): String {
        val w = raw.lowercase()
        if (w.length < 2 || Elrp.isValid(w) || w in personal) return raw
        val top = corrections(w, personal).firstOrNull() ?: return raw
        if (top !in personal && Elrp.rank(top) > AUTOCORRECT_MARGIN) return raw
        return if (raw[0].isUpperCase()) top.replaceFirstChar { it.uppercase() } else top
    }

    /** Enter: the editor's action id, or -1 meaning "send a real Enter key" (multi-line / no action). */
    fun enterAction(imeOptions: Int): Int {
        if ((imeOptions and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0) return -1
        val a = imeOptions and EditorInfo.IME_MASK_ACTION
        return if (a == EditorInfo.IME_ACTION_NONE || a == EditorInfo.IME_ACTION_UNSPECIFIED) -1 else a
    }

    /** §5.1: password-like and no-learning editors get no composing, suggestions, learning or capture. */
    fun isSensitiveEditor(inputType: Int, imeOptions: Int): Boolean {
        val cls = inputType and InputType.TYPE_MASK_CLASS
        val v = inputType and InputType.TYPE_MASK_VARIATION
        if (cls == InputType.TYPE_CLASS_TEXT) {
            if (v == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                v == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
                v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD) return true
        }
        if (cls == InputType.TYPE_CLASS_NUMBER && v == InputType.TYPE_NUMBER_VARIATION_PASSWORD) return true
        return (imeOptions and EditorInfo.IME_FLAG_NO_PERSONALIZED_LEARNING) != 0
    }

    /** Conservative heuristic only: the declared policy, not a security guarantee (§5.8). */
    fun looksSensitiveClip(s: String): Boolean {
        val t = s.trim()
        if (t.length in 4..8 && t.all { it.isDigit() }) return true
        val l = t.lowercase()
        return l.contains("password") || l.contains("otp") || l.contains("token")
    }

    /** A clip is stored only when the platform did not mark it sensitive and it does not look like a secret. */
    fun clipAdmissible(text: String, platformMarkedSensitive: Boolean): Boolean =
        text.isNotBlank() && !platformMarkedSensitive && !looksSensitiveClip(text)
}
