package com.darkith.transliaison.ime

/**
 * The keyboard's geometry and state machines, free of Android objects so they run on a plain JVM
 * (tools/ime_layout_test.sh). The view draws what this computes and forwards touches to it.
 *
 * Pages: LETTERS, SYM1 (digits + common punctuation), SYM2 (rare symbols). Every printable ASCII
 * character is reachable from these three pages without long-pressing anything.
 */
object KeyLayout {

    enum class Page { LETTERS, SYM1, SYM2 }

    enum class Kind { CHAR, SHIFT, BACKSPACE, ENTER, SPACE, TO_SYM1, TO_SYM2, TO_LETTERS, SWITCH_IME }

    class Key(val kind: Kind, val label: String, val weight: Float = 1f, val alts: List<String> = emptyList()) {
        /** What the key types. Letters follow shift; everything else is typed as drawn. */
        fun output(upper: Boolean): String = when (kind) {
            Kind.SPACE -> " "
            Kind.CHAR -> if (upper && label.length == 1 && label[0].isLetter()) label.uppercase() else label
            else -> ""
        }
    }

    class Row(val keys: List<Key>, val inset: Float = 0f)

    class Rect(val l: Float, val t: Float, val r: Float, val b: Float) {
        val cx: Float get() = (l + r) / 2f
        val cy: Float get() = (t + b) / 2f
        val w: Float get() = r - l
        val h: Float get() = b - t
        fun contains(x: Float, y: Float) = x >= l && x < r && y >= t && y < b
    }

    /** [cell] is the full touch area (no dead gaps); [rect] is the drawn key inside it. */
    class Placed(val key: Key, val cell: Rect, val rect: Rect, val row: Int)

    private val ACCENTS: Map<Char, String> = mapOf(
        'a' to "àáâäæãåā", 'e' to "èéêëēėę", 'i' to "ìíîïīį", 'o' to "òóôöõøœō", 'u' to "ùúûüū",
        'c' to "çćč", 'n' to "ñń", 's' to "ßśš", 'y' to "ýÿ", 'z' to "žźż", 'l' to "ł", 'd' to "ð", 'g' to "ğ"
    )
    private val DIGIT_ALTS: Map<Char, String> = mapOf(
        '1' to "¹½⅓¼⅛", '2' to "²⅔", '3' to "³¾⅜", '4' to "⁴", '5' to "⁵⅝", '6' to "⁶", '7' to "⁷⅞", '8' to "⁸", '9' to "⁹", '0' to "⁰ⁿ∅"
    )
    private const val TOP = "qwertyuiop"
    private const val DIGITS = "1234567890"

    private fun letter(c: Char, numberRow: Boolean): Key {
        val alts = ArrayList<String>()
        val idx = TOP.indexOf(c)
        if (idx >= 0 && !numberRow) alts.add(DIGITS[idx].toString())   // no number row: hold the top row for its digit
        ACCENTS[c]?.forEach { alts.add(it.toString()) }
        return Key(Kind.CHAR, c.toString(), 1f, alts)
    }

    private fun digit(c: Char) = Key(Kind.CHAR, c.toString(), 1f, DIGIT_ALTS[c]?.map { it.toString() } ?: emptyList())

    private fun plain(s: String, w: Float = 1f) = s.map { Key(Kind.CHAR, it.toString(), w) }

    private val COMMA = Key(Kind.CHAR, ",", 1f, listOf(";", ":", "'", "\"", "(", ")"))
    private val PERIOD = Key(Kind.CHAR, ".", 1f, listOf("!", "?", ":", ";", "'", "\"", "-", "…", "@", "#"))

    private fun bottom(toggle: Key) = Row(
        listOf(toggle, COMMA, Key(Kind.SWITCH_IME, "🌐"), Key(Kind.SPACE, "space", 4f), PERIOD, Key(Kind.ENTER, "⏎", 1.5f))
    )

    fun rows(page: Page, numberRow: Boolean): List<Row> = when (page) {
        Page.LETTERS -> {
            val out = ArrayList<Row>()
            if (numberRow) out.add(Row(DIGITS.map { digit(it) }))
            out.add(Row(TOP.map { letter(it, numberRow) }))
            out.add(Row("asdfghjkl".map { letter(it, numberRow) }, 0.5f))
            out.add(Row(listOf(Key(Kind.SHIFT, "⇧", 1.5f)) + "zxcvbnm".map { letter(it, numberRow) } + Key(Kind.BACKSPACE, "⌫", 1.5f)))
            out.add(bottom(Key(Kind.TO_SYM1, "?123", 1.5f)))
            out
        }
        Page.SYM1 -> listOf(
            Row(DIGITS.map { digit(it) }),
            Row(plain("@#\$_&-+()/")),
            Row(listOf(Key(Kind.TO_SYM2, "=\\<", 1.5f)) + plain("*\"':;!?") + Key(Kind.BACKSPACE, "⌫", 1.5f)),
            bottom(Key(Kind.TO_LETTERS, "ABC", 1.5f))
        )
        Page.SYM2 -> listOf(
            Row(plain("~`|•√π÷×¶∆")),
            Row(plain("£¢€¥^°={}\\")),
            Row(listOf(Key(Kind.TO_SYM1, "?123", 1f)) + plain("%©®™[]<>") + Key(Kind.BACKSPACE, "⌫", 1f)),
            bottom(Key(Kind.TO_LETTERS, "ABC", 1.5f))
        )
    }

    /** Place rows into [xOff, xOff+width) x [0,height). Rows share the height equally. */
    fun place(rows: List<Row>, width: Float, height: Float, xOff: Float = 0f, gap: Float = 0f): List<Placed> {
        val out = ArrayList<Placed>()
        if (rows.isEmpty()) return out
        val rh = height / rows.size
        for ((ri, row) in rows.withIndex()) {
            val total = row.keys.sumOf { it.weight.toDouble() }.toFloat() + 2f * row.inset
            val unit = width / total
            var x = xOff + row.inset * unit
            val top = ri * rh
            for (k in row.keys) {
                val w = k.weight * unit
                val cell = Rect(x, top, x + w, top + rh)
                val rect = Rect(x + gap / 2f, top + gap / 2f, x + w - gap / 2f, top + rh - gap / 2f)
                out.add(Placed(k, cell, rect, ri))
                x += w
            }
        }
        return out
    }

    /** The key under a point. Gaps and edge insets resolve to the nearest key, so a touch is never lost. */
    fun hit(placed: List<Placed>, x: Float, y: Float): Placed? {
        if (placed.isEmpty()) return null
        val maxRow = placed.maxOf { it.row }
        val bottom = placed.maxOf { it.cell.b }
        val rh = bottom / (maxRow + 1)
        val row = (y / rh).toInt().coerceIn(0, maxRow)
        val inRow = placed.filter { it.row == row }
        return inRow.firstOrNull { x >= it.cell.l && x < it.cell.r }
            ?: inRow.minByOrNull { Math.abs(it.cell.cx - x) }
    }

    /** What a long-press alternate types: letters follow shift, but only when that stays one character. */
    fun altOutput(alt: String, upper: Boolean): String {
        if (!upper) return alt
        val u = alt.uppercase()
        return if (u.length == alt.length) u else alt
    }

    /** One row of alternates above a key, centred on it and kept inside the view. */
    fun popup(count: Int, anchor: Rect, viewWidth: Float, itemW: Float, itemH: Float): List<Rect> {
        if (count <= 0) return emptyList()
        val w = if (count * itemW > viewWidth) viewWidth / count else itemW
        val total = count * w
        val left = (anchor.cx - total / 2f).coerceIn(0f, viewWidth - total)
        val top = Math.max(0f, anchor.t - itemH)
        return List(count) { Rect(left + it * w, top, left + (it + 1) * w, top + itemH) }
    }

    fun popupIndexAt(rects: List<Rect>, x: Float): Int {
        if (rects.isEmpty()) return -1
        var best = 0; var bd = Float.MAX_VALUE
        for ((i, r) in rects.withIndex()) { val d = Math.abs(r.cx - x); if (d < bd) { bd = d; best = i } }
        return best
    }

    enum class ShiftMode { OFF, ONCE, LOCK }

    /** Tap = one capital; double-tap quickly = caps lock; tap again = off. Auto-capital never fights the user. */
    class ShiftState {
        var mode: ShiftMode = ShiftMode.OFF
            private set
        private var auto = false
        private var lastTap = -1_000_000L

        val upper: Boolean get() = mode != ShiftMode.OFF

        fun tap(nowMs: Long) {
            mode = when (mode) {
                ShiftMode.OFF -> ShiftMode.ONCE
                ShiftMode.ONCE -> if (nowMs - lastTap <= DOUBLE_TAP_MS) ShiftMode.LOCK else ShiftMode.OFF
                ShiftMode.LOCK -> ShiftMode.OFF
            }
            auto = false
            lastTap = nowMs
        }

        fun afterChar() { if (mode == ShiftMode.ONCE) { mode = ShiftMode.OFF; auto = false } }

        fun autoCap(on: Boolean) {
            if (mode == ShiftMode.OFF && on) { mode = ShiftMode.ONCE; auto = true }
            else if (mode == ShiftMode.ONCE && auto && !on) { mode = ShiftMode.OFF; auto = false }
        }

        companion object { const val DOUBLE_TAP_MS = 300L }
    }
}

/** Everything the user can customise about the surface. Pure data: the service builds it from ImePrefs. */
data class KeyboardConfig(
    val numberRow: Boolean = true,
    val haptic: Boolean = true,
    val preview: Boolean = true,
    val theme: String = "system",       // system | dark | light
    val oneHanded: String = "off",      // off | left | right
    val heightScale: Float = 1.0f,
    val longPressMs: Long = 380L
)
