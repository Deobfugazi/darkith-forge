package com.darkith.transliaison.ime

import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.inputmethodservice.InputMethodService
import android.text.InputType
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.KeyEvent
import android.view.inputmethod.InputConnection

/**
 * The Darkith system keyboard: a real Android IME (DK-SIC-001 §5.1).
 *
 * One service owns the session. It reads [EditorInfo] for the target editor's contract, keeps its
 * own bounded composing state (never trusting the editor to expose full text), and commits only
 * through the live [InputConnection]. Every asynchronous candidate result carries a revision; a
 * result for an obsolete revision is discarded rather than overwriting newer text.
 */
class DarkithImeService : InputMethodService(), DarkithKeyboardView.Listener {

    private var prefs: ImePrefs? = null
    private var clipboardHistory: ClipHistory? = null
    private var keyboard: DarkithKeyboardView? = null

    private var composing = StringBuilder()
    private var revision = 0
    private var sensitiveField = false
    private var lastClip: String? = null
    private var previousWord: String? = null

    private val clipListener = ClipboardManager.OnPrimaryClipChangedListener {
        captureClip()
    }

    override fun onCreate() {
        super.onCreate()
        prefs = ImePrefs(this)
        clipboardHistory = ClipHistory(this)
        runCatching {
            (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager)
                .addPrimaryClipChangedListener(clipListener)
        }
    }

    override fun onDestroy() {
        runCatching {
            (getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager)
                .removePrimaryClipChangedListener(clipListener)
        }
        clipboardHistory?.close()
        super.onDestroy()
    }

    /** G1/G2: the IME window body. Built natively so no layout file can silently stub it. */
    override fun onCreateInputView(): View {
        val v = DarkithKeyboardView(this)
        v.listener = this
        v.configure(prefs?.keyboardConfig() ?: KeyboardConfig())
        keyboard = v
        refreshCandidates()
        return v
    }

    override fun onStartInput(info: EditorInfo?, restarting: Boolean) {
        super.onStartInput(info, restarting)
        composing.setLength(0)
        revision++
        val type = info?.inputType ?: InputType.TYPE_CLASS_TEXT
        sensitiveField = prefs?.privacyFieldBlock == true && ImeLogic.isSensitiveEditor(type, info?.imeOptions ?: 0)
        previousWord = null
        keyboard?.setCandidates(emptyList())
    }

    override fun onFinishInput() {
        composing.setLength(0)
        revision++
        super.onFinishInput()
    }

    /** The editor moved the cursor or dropped our composing region: forget it instead of fighting it (§5.1). */
    override fun onUpdateSelection(
        oldSelStart: Int, oldSelEnd: Int, newSelStart: Int, newSelEnd: Int,
        candidatesStart: Int, candidatesEnd: Int
    ) {
        super.onUpdateSelection(oldSelStart, oldSelEnd, newSelStart, newSelEnd, candidatesStart, candidatesEnd)
        if (candidatesStart == -1 && candidatesEnd == -1 && composing.isNotEmpty()) {
            composing.setLength(0)
            revision++
            keyboard?.setCandidates(emptyList())
        }
        syncAutoCap()
    }

    private fun quiet(): Boolean = sensitiveField || prefs?.incognito == true

    private fun ic(): InputConnection? = currentInputConnection

    override fun onKey(label: String) {
        val conn = ic() ?: return
        if (quiet()) { conn.commitText(label, 1); return }
        if (label.length == 1 && !ImeLogic.isWordChar(label[0])) { commitBoundary(label, conn); return }
        composing.append(label)
        revision++
        conn.setComposingText(composing, 1)
        refreshCandidates()
    }

    /** Space or punctuation ends the word: apply the correction policy (only if the user enabled it),
     *  finish the composing region, commit the separator, then offer next-word candidates. */
    private fun commitBoundary(sep: String, conn: InputConnection) {
        val p = prefs
        if (composing.isNotEmpty()) {
            val raw = composing.toString()
            val fixed = if (p?.autocorrect == true) ImeLogic.autoCorrect(raw, p.personalWords()) else raw
            if (fixed != raw) conn.setComposingText(fixed, 1)
            conn.finishComposingText()
            previousWord = fixed.lowercase()
            composing.setLength(0)
        }
        conn.commitText(sep, 1)
        revision++
        val v = keyboard ?: return
        if (p?.prediction == true && p.candidates && sep == " ") v.setCandidates(Elrp.nextWords(previousWord))
        else v.setCandidates(emptyList())
    }

    override fun onBackspace() {
        val conn = ic() ?: return
        if (composing.isNotEmpty()) {
            composing.setLength(composing.length - 1)
            revision++
            if (composing.isEmpty()) conn.commitText("", 1) else conn.setComposingText(composing, 1)
            refreshCandidates()
        } else {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL)   // also reaches TYPE_NULL editors (§5.1)
        }
    }

    override fun onEnter() {
        val conn = ic() ?: return
        if (composing.isNotEmpty()) {
            conn.finishComposingText()
            previousWord = composing.toString().lowercase()
            composing.setLength(0)
        }
        revision++
        val action = ImeLogic.enterAction(currentInputEditorInfo?.imeOptions ?: 0)
        if (action >= 0) conn.performEditorAction(action) else sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER)
        keyboard?.setCandidates(emptyList())
    }

    override fun onShift() {
        refreshCandidates()
    }

    override fun onSwitchIme() {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager
        val ok = if (android.os.Build.VERSION.SDK_INT >= 28) runCatching { switchToNextInputMethod(false) }.getOrDefault(false) else false
        if (!ok) imm.showInputMethodPicker()
    }

    override fun onPickIme() {
        (getSystemService(Context.INPUT_METHOD_SERVICE) as android.view.inputmethod.InputMethodManager).showInputMethodPicker()
    }

    /** Sentence-start capital: the editor decides (getCursorCapsMode), not a guess of ours. */
    private fun syncAutoCap() {
        val p = prefs ?: return
        val on = p.autoCap && !sensitiveField &&
            (currentInputConnection?.getCursorCapsMode(currentInputEditorInfo?.inputType ?: 0) ?: 0) != 0
        keyboard?.autoShift(on)
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        keyboard?.configure(prefs?.keyboardConfig() ?: KeyboardConfig())
        syncAutoCap()
    }

    override fun onCandidate(text: String) {
        val conn = ic() ?: return
        val p = prefs
        if (text.startsWith("+ ")) {             // "add word" candidate (G7)
            val w = text.removePrefix("+ ").trim()
            if (p?.learning == true && !quiet() && w.isNotEmpty()) p.addPersonalWord(w)
            return
        }
        conn.setComposingText(text, 1)
        conn.finishComposingText()
        conn.commitText(" ", 1)
        previousWord = text.lowercase()
        composing.setLength(0)
        revision++
        val v = keyboard ?: return
        v.setCandidates(if (p?.prediction == true && p.candidates) Elrp.nextWords(previousWord) else emptyList())
    }

    /** Bounded, revision-stamped candidate refresh (§5.1, §5.6). */
    private fun refreshCandidates() {
        val v = keyboard ?: return
        val p = prefs ?: return
        if (!p.candidates || quiet()) { v.setCandidates(emptyList()); return }
        val token = composing.toString().trim()
        if (token.isEmpty()) { v.setCandidates(emptyList()); return }

        val myRevision = revision
        val out = ArrayList<String>()
        val low = token.lowercase()
        for (w in p.personalWords()) if (w.startsWith(low) && w != low) out.add(w)
        if (p.prediction) out.addAll(Elrp.completing(token, 6))
        if (!Elrp.isValid(token)) out.addAll(Elrp.near(token, 4))
        if (p.learning && !Elrp.isValid(token) && low !in p.personalWords()) out.add("+ " + token)
        val deduped = out.distinct().take(8)
        if (revision == myRevision) v.setCandidates(deduped)
    }

    /** §5.8: observe only while authorised; never claim completeness; never store sensitive. */
    private fun captureClip() {
        val p = prefs ?: return
        if (!p.clipHistory || quiet()) return
        runCatching {
            val cm = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            val clip = cm.primaryClip ?: return
            if (clip.itemCount == 0) return
            val platformSensitive = clip.description?.extras?.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE) == true
            val text = clip.getItemAt(0).coerceToText(this)?.toString() ?: return
            if (text == lastClip) return
            lastClip = text
            // §5.8: a platform-marked or secret-looking clip is dropped, never stored (and never pinned)
            if (!ImeLogic.clipAdmissible(text, platformSensitive)) return
            clipboardHistory?.admit(text, false, 30)
        }
    }

    /** G1: expose the picker entry point without pretending a stub settings flow exists. */
    override fun onEvaluateInputViewShown(): Boolean = true
}
