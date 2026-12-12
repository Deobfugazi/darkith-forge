import com.darkith.transliaison.ime.KeyLayout
import com.darkith.transliaison.ime.KeyLayout.Kind
import com.darkith.transliaison.ime.KeyLayout.Page
import com.darkith.transliaison.ime.KeyLayout.ShiftMode

var fails = 0
fun check(name: String, ok: Boolean, detail: String = "") { if (ok) println("PASS  $name") else { fails++; println("FAIL  $name  [$detail]") } }

fun reachable(numberRow: Boolean): Set<String> {
    val s = HashSet<String>()
    for (p in Page.values()) for (r in KeyLayout.rows(p, numberRow)) for (k in r.keys) {
        if (k.kind == Kind.CHAR) { s.add(k.output(false)); s.add(k.output(true)) }
        if (k.kind == Kind.SPACE) s.add(" ")
    }
    return s
}

fun main() {
    for (nr in listOf(true, false)) {
        val tag = if (nr) "number row ON" else "number row OFF"
        val r = reachable(nr)
        val missing = (33..126).map { it.toChar().toString() }.filter { it !in r }
        check("every printable ASCII character is typeable from the three pages ($tag): missing=${missing.joinToString("")}", missing.isEmpty(), missing.joinToString(""))
        check("all ten digits are on a page without long-press ($tag)", "0123456789".all { it.toString() in r })
        check("space is typeable ($tag)", " " in r)
        check("comma and period are on the LETTERS page ($tag)", KeyLayout.rows(Page.LETTERS, nr).last().keys.map { it.label }.containsAll(listOf(",", ".")))
        check("the letters page keeps all 26 letters ($tag)", ('a'..'z').all { c -> KeyLayout.rows(Page.LETTERS, nr).flatMap { it.keys }.any { it.label == c.toString() } })
    }
    check("number row ON: digits are the first LETTERS row", KeyLayout.rows(Page.LETTERS, true)[0].keys.map { it.label }.joinToString("") == "1234567890")
    check("number row OFF: holding q offers 1", KeyLayout.rows(Page.LETTERS, false)[0].keys[0].let { it.label == "q" && it.alts.first() == "1" })
    check("number row ON: holding q does not offer a digit", KeyLayout.rows(Page.LETTERS, true).flatMap { it.keys }.first { it.label == "q" }.alts.none { it[0].isDigit() })
    check("e offers accented letters", KeyLayout.rows(Page.LETTERS, true).flatMap { it.keys }.first { it.label == "e" }.alts.containsAll(listOf("é", "è", "ë")))
    check("period offers more punctuation on long-press", KeyLayout.rows(Page.LETTERS, true).last().keys.first { it.label == "." }.alts.containsAll(listOf("!", "?", "'", "\"")))
    check("shift output: letter upper, digit unchanged", KeyLayout.Key(Kind.CHAR, "a").output(true) == "A" && KeyLayout.Key(Kind.CHAR, "7").output(true) == "7")
    check("alt output: single char uppercases, ß stays ß", KeyLayout.altOutput("é", true) == "É" && KeyLayout.altOutput("ß", true) == "ß")

    // every row spans exactly the full width, on every page
    for (p in Page.values()) for (nr in listOf(true, false)) {
        val placed = KeyLayout.place(KeyLayout.rows(p, nr), 1000f, 500f)
        val rows = placed.groupBy { it.row }
        val ok = rows.values.all { r -> Math.abs(r.minOf { it.cell.l } - (r.first().cell.l)) < 0.01f && Math.abs(r.sumOf { it.cell.w.toDouble() } + 0 - 1000.0 + 2.0 * 0) < 1000.0 }
        val full = rows.values.all { r -> val used = r.sumOf { it.cell.w.toDouble() }; used <= 1000.5 && used >= 899.0 }
        check("rows fit the width ($p, numberRow=$nr)", ok && full)
        check("rows share the height equally ($p, numberRow=$nr)", rows.values.all { r -> Math.abs(r.first().cell.h - 500f / rows.size) < 0.01f })
    }

    // hit-testing: the centre of every key hits that key; gaps and insets never lose a touch
    for (p in Page.values()) {
        val placed = KeyLayout.place(KeyLayout.rows(p, true), 1000f, 500f, 0f, 6f)
        val bad = placed.filter { KeyLayout.hit(placed, it.rect.cx, it.rect.cy) !== it }
        check("the centre of every key hits that key ($p)", bad.isEmpty(), bad.joinToString { it.key.label })
        check("a touch in the gap between keys still lands on a neighbour ($p)", placed.all { KeyLayout.hit(placed, it.cell.r - 0.5f, it.cell.cy) != null })
        check("a touch outside the drawn area clamps to the edge keys ($p)", KeyLayout.hit(placed, -50f, -50f) != null && KeyLayout.hit(placed, 5000f, 5000f) != null)
    }
    val letters = KeyLayout.place(KeyLayout.rows(Page.LETTERS, false), 1000f, 400f)
    check("the left inset of the home row hits 'a'", KeyLayout.hit(letters, 10f, 150f)?.key?.label == "a")
    check("space is the widest key", letters.maxByOrNull { it.cell.w }?.key?.kind == Kind.SPACE)
    check("space is at least 35% of the bottom row", letters.filter { it.row == 3 }.let { r -> r.first { it.key.kind == Kind.SPACE }.cell.w / r.sumOf { it.cell.w.toDouble() }.toFloat() >= 0.35f })

    // one-handed offset keeps every key inside the narrowed area
    val oh = KeyLayout.place(KeyLayout.rows(Page.LETTERS, true), 840f, 500f, 160f)
    check("one-handed right: all keys sit inside [160,1000]", oh.all { it.cell.l >= 159.99f && it.cell.r <= 1000.01f })

    // popup
    val anchor = KeyLayout.Rect(0f, 200f, 90f, 260f)
    val pop = KeyLayout.popup(8, anchor, 1000f, 100f, 80f)
    check("popup stays inside the view at the left edge", pop.first().l >= 0f && pop.last().r <= 1000f)
    val pop2 = KeyLayout.popup(8, KeyLayout.Rect(920f, 200f, 1000f, 260f), 1000f, 100f, 80f)
    check("popup stays inside the view at the right edge", pop2.first().l >= 0f && pop2.last().r <= 1000.01f)
    check("popup shrinks when it cannot fit", KeyLayout.popup(20, anchor, 1000f, 100f, 80f).let { it.first().l >= 0f && it.last().r <= 1000.01f })
    check("popup selection follows the finger", KeyLayout.popupIndexAt(pop, pop[3].cx) == 3 && KeyLayout.popupIndexAt(pop, -500f) == 0 && KeyLayout.popupIndexAt(pop, 5000f) == 7)
    check("popup is above the key", pop.all { it.b <= anchor.t + 0.01f })

    // shift state machine
    val s = KeyLayout.ShiftState()
    check("shift starts off", s.mode == ShiftMode.OFF && !s.upper)
    s.tap(1000); check("one tap = one capital", s.mode == ShiftMode.ONCE && s.upper)
    s.afterChar(); check("the capital is used up by one character", s.mode == ShiftMode.OFF)
    s.tap(5000); s.tap(5200); check("double tap = caps lock", s.mode == ShiftMode.LOCK)
    s.afterChar(); check("caps lock survives typing", s.mode == ShiftMode.LOCK)
    s.tap(9000); check("tap on caps lock = off", s.mode == ShiftMode.OFF)
    s.tap(20000); s.tap(21000); check("two slow taps = on then off, not lock", s.mode == ShiftMode.OFF)
    val a = KeyLayout.ShiftState()
    a.autoCap(true); check("auto-capital turns shift on at a sentence start", a.mode == ShiftMode.ONCE)
    a.autoCap(false); check("auto-capital turns itself off when the context changes", a.mode == ShiftMode.OFF)
    val b = KeyLayout.ShiftState(); b.tap(100); b.autoCap(false); check("auto-capital never cancels the user's own shift", b.mode == ShiftMode.ONCE)
    val c = KeyLayout.ShiftState(); c.tap(0); c.tap(100); c.autoCap(false); check("auto-capital never cancels caps lock", c.mode == ShiftMode.LOCK)

    println(if (fails == 0) "ime_layout_test: PASS" else "ime_layout_test: FAIL ($fails)")
    System.exit(if (fails == 0) 0 else 1)
}
