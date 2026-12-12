package com.darkith.transliaison.ime

import android.content.Context
import android.content.res.Configuration
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.os.Handler
import android.os.Looper
import android.view.HapticFeedbackConstants
import android.view.MotionEvent
import android.view.View
import com.darkith.transliaison.ime.KeyLayout.Kind
import com.darkith.transliaison.ime.KeyLayout.Page
import com.darkith.transliaison.ime.KeyLayout.Placed

/**
 * The drawn keyboard. Geometry and state machines live in KeyLayout (JVM-tested); this class only
 * draws them and turns touches into exactly one Listener callback per key. Multi-touch: every
 * pointer is tracked on its own, characters commit on finger-UP (so a slide corrects a wrong key),
 * long-press opens an alternates popup, backspace repeats while held.
 */
class DarkithKeyboardView(context: Context) : View(context) {

    interface Listener {
        fun onKey(label: String)
        fun onBackspace()
        fun onEnter()
        fun onShift()
        fun onCandidate(text: String)
        fun onSwitchIme() {}
        fun onPickIme() {}
    }

    var listener: Listener? = null

    private var cfg = KeyboardConfig()
    private var page = Page.LETTERS
    private val shiftState = KeyLayout.ShiftState()
    private var candidates: List<String> = emptyList()
    private var placed: List<Placed> = emptyList()
    private var placedKey = ""

    private val dpr = context.resources.displayMetrics.density
    private var keyH = 50f * dpr
    private val candH = 36f * dpr
    private val gap = 5f * dpr
    private val handler = Handler(Looper.getMainLooper())

    private class Ptr(var key: Placed?, val downAt: Long) {
        var popup: List<KeyLayout.Rect>? = null
        var alts: List<String> = emptyList()
        var popupIdx = -1
        var longFired = false
        var repeating = false
        var longRunnable: Runnable? = null
        var repeatRunnable: Runnable? = null
    }
    private val ptrs = HashMap<Int, Ptr>()

    private val keyPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }
    private val labelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { textAlign = Paint.Align.CENTER; typeface = Typeface.DEFAULT }
    private val rect = RectF()

    private class Theme(val bg: Int, val key: Int, val special: Int, val pressed: Int, val text: Int, val cand: Int, val candText: Int)
    private val dark = Theme(Color.parseColor("#14171B"), Color.parseColor("#2B3037"), Color.parseColor("#1F2329"),
        Color.parseColor("#4A5260"), Color.parseColor("#F1F3F5"), Color.parseColor("#1F2329"), Color.parseColor("#39D3A0"))
    private val light = Theme(Color.parseColor("#E4E7EB"), Color.parseColor("#FFFFFF"), Color.parseColor("#C9CED6"),
        Color.parseColor("#AEB5C0"), Color.parseColor("#111418"), Color.parseColor("#D4D8DE"), Color.parseColor("#0A7A5A"))
    private fun theme(): Theme = when (cfg.theme) {
        "dark" -> dark
        "light" -> light
        else -> if ((resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_NO) light else dark
    }

    fun configure(c: KeyboardConfig) {
        cfg = c
        keyH = 50f * dpr * c.heightScale
        placedKey = ""
        invalidate(); requestLayout()
    }

    /** Kept for existing callers: height only. */
    fun scaleFor(scale: Float) = configure(cfg.copy(heightScale = scale))

    fun setCandidates(list: List<String>) { candidates = list; invalidate() }

    /** Sentence-start auto-capitalisation, driven by the service from getCursorCapsMode. */
    fun autoShift(on: Boolean) { shiftState.autoCap(on); invalidate() }

    private fun rowCount() = KeyLayout.rows(page, cfg.numberRow).size

    override fun onMeasure(w: Int, h: Int) {
        val rows = rowCount()
        setMeasuredDimension(View.getDefaultSize(suggestedMinimumWidth, w), (candH + keyH * rows).toInt())
    }

    private fun areaLeft(): Float = when (cfg.oneHanded) { "right" -> width * 0.16f; else -> 0f }
    private fun areaWidth(): Float = if (cfg.oneHanded == "off") width.toFloat() else width * 0.84f

    private fun layout() {
        val sig = "$page|${cfg.numberRow}|${cfg.oneHanded}|$width|$keyH"
        if (sig == placedKey) return
        placedKey = sig
        placed = KeyLayout.place(KeyLayout.rows(page, cfg.numberRow), areaWidth(), height - candH, areaLeft(), gap)
    }

    private fun hitKey(x: Float, y: Float): Placed? { layout(); return if (placed.isEmpty()) null else KeyLayout.hit(placed, x, y - candH) }

    // ───────── touch ─────────
    override fun onTouchEvent(e: MotionEvent): Boolean {
        val l = listener ?: return true
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN, MotionEvent.ACTION_POINTER_DOWN -> {
                val i = e.actionIndex; val id = e.getPointerId(i)
                val x = e.getX(i); val y = e.getY(i)
                if (y < candH) { candidateTap(x); return true }
                val k = hitKey(x, y) ?: return true
                val p = Ptr(k, e.eventTime); ptrs[id] = p
                buzz()
                when (k.key.kind) {
                    Kind.BACKSPACE -> { l.onBackspace(); startRepeat(p) }
                    Kind.CHAR, Kind.SPACE, Kind.SWITCH_IME -> armLongPress(p)
                    else -> {}
                }
                invalidate()
            }
            MotionEvent.ACTION_MOVE -> {
                for (i in 0 until e.pointerCount) {
                    val p = ptrs[e.getPointerId(i)] ?: continue
                    val pop = p.popup
                    if (pop != null) { p.popupIdx = KeyLayout.popupIndexAt(pop, e.getX(i)); invalidate(); continue }
                    if (p.longFired || p.repeating) continue
                    val k = hitKey(e.getX(i), e.getY(i))
                    if (k !== p.key) { p.key = k; cancelTimers(p); if (k != null && (k.key.kind == Kind.CHAR || k.key.kind == Kind.SPACE)) armLongPress(p); invalidate() }
                }
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_POINTER_UP -> {
                val i = e.actionIndex; val id = e.getPointerId(i)
                val p = ptrs.remove(id) ?: return true
                cancelTimers(p)
                finish(p, l, e.eventTime)
                invalidate()
            }
            MotionEvent.ACTION_CANCEL -> { ptrs.values.forEach { cancelTimers(it) }; ptrs.clear(); invalidate() }
        }
        return true
    }

    private fun candidateTap(x: Float) {
        if (candidates.isEmpty()) return
        val w = width.toFloat() / candidates.size
        listener?.onCandidate(candidates[(x / w).toInt().coerceIn(0, candidates.size - 1)])
    }

    private fun finish(p: Ptr, l: Listener, now: Long) {
        val k = p.key ?: return
        val pop = p.popup
        if (pop != null) {
            if (p.popupIdx in p.alts.indices) emit(KeyLayout.altOutput(p.alts[p.popupIdx], shiftState.upper), l)
            return
        }
        if (p.longFired || p.repeating) return
        when (k.key.kind) {
            Kind.CHAR -> emit(k.key.output(shiftState.upper), l)
            Kind.SPACE -> { l.onKey(" "); shiftState.afterChar() }
            Kind.SHIFT -> { shiftState.tap(now); l.onShift() }
            Kind.ENTER -> l.onEnter()
            Kind.TO_SYM1 -> page = Page.SYM1
            Kind.TO_SYM2 -> page = Page.SYM2
            Kind.TO_LETTERS -> page = Page.LETTERS
            Kind.SWITCH_IME -> l.onSwitchIme()
            Kind.BACKSPACE -> {}
        }
        placedKey = ""; requestLayout()
    }

    private fun emit(text: String, l: Listener) { l.onKey(text); shiftState.afterChar() }

    private fun armLongPress(p: Ptr) {
        val r = Runnable {
            val k = p.key ?: return@Runnable
            val l = listener ?: return@Runnable
            when {
                k.key.kind == Kind.SPACE -> { p.longFired = true; l.onPickIme() }
                k.key.kind == Kind.SWITCH_IME -> { p.longFired = true; l.onPickIme() }
                k.key.alts.isNotEmpty() -> {
                    p.longFired = true
                    p.alts = k.key.alts
                    val itemW = 44f * dpr
                    val anchor = KeyLayout.Rect(k.rect.l, k.rect.t + candH, k.rect.r, k.rect.b + candH)
                    p.popup = KeyLayout.popup(p.alts.size, anchor, width.toFloat(), itemW, keyH)
                    p.popupIdx = 0
                    buzz()
                }
                else -> { p.longFired = true; emit(k.key.output(shiftState.upper), l) }
            }
            invalidate()
        }
        p.longRunnable = r
        handler.postDelayed(r, cfg.longPressMs)
    }

    private fun startRepeat(p: Ptr) {
        p.repeating = true
        val r = object : Runnable {
            var n = 0
            override fun run() {
                listener?.onBackspace()
                n++
                handler.postDelayed(this, if (n < 8) 60L else 32L)
            }
        }
        p.repeatRunnable = r
        handler.postDelayed(r, 420L)
    }

    private fun cancelTimers(p: Ptr) {
        p.longRunnable?.let { handler.removeCallbacks(it) }
        p.repeatRunnable?.let { handler.removeCallbacks(it) }
    }

    private fun buzz() { if (cfg.haptic) performHapticFeedback(HapticFeedbackConstants.KEYBOARD_TAP) }

    // ───────── drawing ─────────
    override fun onDraw(canvas: Canvas) {
        val t = theme()
        canvas.drawColor(t.bg)
        layout()
        if (candidates.isNotEmpty()) {
            val w = width.toFloat() / candidates.size
            labelPaint.textSize = 16f * dpr
            labelPaint.color = t.candText
            for ((i, c) in candidates.withIndex()) {
                val ty = candH / 2f - (labelPaint.descent() + labelPaint.ascent()) / 2f
                canvas.drawText(c, i * w + w / 2f, ty, labelPaint)
                if (i > 0) { keyPaint.color = t.pressed; canvas.drawRect(i * w, candH * 0.25f, i * w + dpr, candH * 0.75f, keyPaint) }
            }
        }
        val down = ptrs.values.mapNotNull { it.key }.toSet()
        for (pl in placed) {
            val special = pl.key.kind != Kind.CHAR && pl.key.kind != Kind.SPACE
            val on = pl in down || (pl.key.kind == Kind.SHIFT && shiftState.upper)
            keyPaint.color = if (on) t.pressed else if (special) t.special else t.key
            rect.set(pl.rect.l, pl.rect.t + candH, pl.rect.r, pl.rect.b + candH)
            canvas.drawRoundRect(rect, 7f * dpr, 7f * dpr, keyPaint)
            labelPaint.color = t.text
            labelPaint.textSize = (if (pl.key.label.length > 2) 13f else 20f) * dpr
            val label = when (pl.key.kind) {
                Kind.CHAR -> pl.key.output(shiftState.upper)
                Kind.SHIFT -> if (shiftState.mode == KeyLayout.ShiftMode.LOCK) "⇪" else "⇧"
                Kind.SPACE -> ""
                else -> pl.key.label
            }
            val ty = rect.centerY() - (labelPaint.descent() + labelPaint.ascent()) / 2f
            canvas.drawText(label, rect.centerX(), ty, labelPaint)
            if (pl.key.kind == Kind.CHAR && pl.key.alts.isNotEmpty() && pl.key.label[0].isLetter()) {
                labelPaint.textSize = 9f * dpr; labelPaint.color = t.pressed
                canvas.drawText(pl.key.alts.first(), rect.right - 7f * dpr, rect.top + 11f * dpr, labelPaint)
            }
        }
        for (p in ptrs.values) {
            val k = p.key ?: continue
            val pop = p.popup
            if (pop != null) {
                for ((i, r) in pop.withIndex()) {
                    keyPaint.color = if (i == p.popupIdx) t.candText else t.key
                    rect.set(r.l, r.t, r.r, r.b)
                    canvas.drawRoundRect(rect, 7f * dpr, 7f * dpr, keyPaint)
                    labelPaint.color = if (i == p.popupIdx) t.bg else t.text
                    labelPaint.textSize = 20f * dpr
                    val ty = rect.centerY() - (labelPaint.descent() + labelPaint.ascent()) / 2f
                    canvas.drawText(KeyLayout.altOutput(p.alts[i], shiftState.upper), rect.centerX(), ty, labelPaint)
                }
            } else if (cfg.preview && k.key.kind == Kind.CHAR) {
                val w = k.rect.w * 1.3f; val h = keyH * 1.1f
                val left = (k.rect.cx - w / 2f).coerceIn(0f, width - w)
                rect.set(left, k.rect.t + candH - h, left + w, k.rect.t + candH)
                keyPaint.color = t.key; canvas.drawRoundRect(rect, 9f * dpr, 9f * dpr, keyPaint)
                labelPaint.color = t.text; labelPaint.textSize = 26f * dpr
                val ty = rect.centerY() - (labelPaint.descent() + labelPaint.ascent()) / 2f
                canvas.drawText(k.key.output(shiftState.upper), rect.centerX(), ty, labelPaint)
            }
        }
    }
}
