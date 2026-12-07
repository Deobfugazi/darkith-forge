package darkith.keyboard

import android.content.ClipboardManager
import android.content.ClipDescription
import android.content.Context
import android.inputmethodservice.InputMethodService
import android.inputmethodservice.Keyboard
import android.inputmethodservice.KeyboardView
import android.os.Handler
import android.os.Looper
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

/**
 * Native Darkith IME (DK-SIC-001 5.1, 5.2, T3). The single runtime invariant:
 * user input -> IME contract -> input/composition state -> lexical engine ->
 * user-controlled text action -> local state -> evidence. No cloud, no raw
 * keystroke logging, no learning from sensitive fields.
 */
class DarkithImeService : InputMethodService(), KeyboardView.OnKeyboardActionListener {

    private lateinit var prefs: KeyboardPrefs
    private lateinit var elrp: Elrp
    private lateinit var engine: CandidateEngine
    private lateinit var history: ClipboardHistory
    private val state = InputState()
    private val main = Handler(Looper.getMainLooper())

    private var keyboardView: KeyboardView? = null
    private var candidateRow: LinearLayout? = null
    private var qwerty: Keyboard? = null
    private var symbols: Keyboard? = null
    private var symbolsActive = false

    private val composing = StringBuilder()
    private var previousWord: String? = null
    private var sensitiveField = false
    private var currentRevision = 0L

    private var clipboardManager: ClipboardManager? = null
    private var clipboardListener: ClipboardManager.OnPrimaryClipChangedListener? = null
    private var lastClipText: String? = null

    override fun onCreate() {
        super.onCreate()
        prefs = KeyboardPrefs(this)
        elrp = Elrp(this)
        engine = CandidateEngine(prefs, elrp)
        history = ClipboardHistory(filesDir, prefs.historyRetention)
        history.load()
        elrp.loadAsync {
            main.post {
                if (composing.isNotEmpty()) refreshCandidates()
            }
        }
    }

    override fun onEvaluateFullscreenMode(): Boolean = false

    override fun onCreateInputView(): View {
        qwerty = Keyboard(this, R.xml.qwerty)
        symbols = Keyboard(this, R.xml.symbols)

        val container = LinearLayout(this)
        container.orientation = LinearLayout.VERTICAL

        val scroll = HorizontalScrollView(this)
        scroll.layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, dp(44)
        )
        candidateRow = LinearLayout(this)
        candidateRow?.orientation = LinearLayout.HORIZONTAL
        scroll.addView(candidateRow)

        val kv = KeyboardView(this, null)
        kv.layoutParams = LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
        )
        kv.setOnKeyboardActionListener(this)
        kv.keyboard = qwerty
        kv.isPreviewEnabled = false
        keyboardView = kv

        container.addView(scroll)
        container.addView(kv)
        return container
    }

    override fun onStartInputView(info: EditorInfo, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        currentRevision = state.bump()
        sensitiveField = isSensitive(info)
        composing.clear()
        previousWord = null
        symbolsActive = false
        keyboardView?.keyboard = qwerty
        showCandidates(emptyList())
        registerClipboardWatch()
    }

    override fun onFinishInputView(finishingInput: Boolean) {
        unregisterClipboardWatch()
        composing.clear()
        showCandidates(emptyList())
        super.onFinishInputView(finishingInput)
    }

    override fun onUpdateSelection(
        oldSelStart: Int, oldSelEnd: Int,
        newSelStart: Int, newSelEnd: Int,
        candidatesStart: Int, candidatesEnd: Int
    ) {
        super.onUpdateSelection(
            oldSelStart, oldSelEnd, newSelStart, newSelEnd, candidatesStart, candidatesEnd
        )
        currentRevision = state.bump()
        // Composing region vanished editor-side (external edit or cursor jump).
        if (candidatesStart == -1 && candidatesEnd == -1 && composing.isNotEmpty()) {
            composing.clear()
            showCandidates(emptyList())
        }
    }

    // ---- KeyboardView.OnKeyboardActionListener ----

    override fun onPress(primaryCode: Int) {}

    override fun onRelease(primaryCode: Int) {}

    override fun onKey(primaryCode: Int, keyCodes: IntArray) {
        when {
            primaryCode == -2 -> toggleSymbols()
            primaryCode == -4 -> handleEnter()
            primaryCode == -5 -> handleDelete()
            primaryCode == KeyEvent.KEYCODE_SHIFT_LEFT -> {} // sticky shift handled by the view
            primaryCode == 32 -> commitSpace()
            isLetterOrPunctuation(primaryCode) -> appendChar(primaryCode.toChar())
        }
    }

    override fun onText(text: CharSequence?) {}

    override fun swipeLeft() {}
    override fun swipeRight() {}
    override fun swipeUp() {}
    override fun swipeDown() {}

    // ---- text operations ----

    private fun isLetterOrPunctuation(code: Int): Boolean =
        code in 33..126 // printable ASCII range used by both layouts

    private fun appendChar(c: Char) {
        val ic = currentInputConnection ?: return
        if (sensitiveField || prefs.incognito) {
            // No composing tracking, no suggestions, no learning in protected fields.
            ic.commitText(c.toString(), 1)
            return
        }
        composing.append(c)
        ic.setComposingText(composing, 1)
        refreshCandidates()
    }

    private fun commitSpace() {
        val ic = currentInputConnection ?: return
        if (composing.isNotEmpty()) {
            val raw = composing.toString()
            val fixed =
                if (prefs.autocorrectEnabled && !sensitiveField && !prefs.incognito)
                    engine.autoCorrect(raw)
                else raw
            if (fixed != raw) ic.setComposingText(fixed, 1)
            ic.finishComposingText()
            previousWord = fixed.lowercase()
            composing.clear()
            showCandidates(emptyList())
        }
        ic.commitText(" ", 1)
        if (prefs.predictionEnabled && !sensitiveField && !prefs.incognito) {
            showCandidates(engine.nextWords(previousWord))
        }
    }

    private fun handleDelete() {
        val ic = currentInputConnection ?: return
        if (composing.isNotEmpty()) {
            composing.deleteCharAt(composing.length - 1)
            if (composing.isEmpty()) ic.commitText("", 1) else ic.setComposingText(composing, 1)
            refreshCandidates()
        } else {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_DEL)
        }
    }

    private fun handleEnter() {
        val ic = currentInputConnection ?: return
        if (composing.isNotEmpty()) {
            ic.finishComposingText()
            composing.clear()
            showCandidates(emptyList())
        }
        val options = currentInputEditorInfo?.imeOptions ?: 0
        val actionId = options and EditorInfo.IME_MASK_ACTION
        val noEnterAction = (options and EditorInfo.IME_FLAG_NO_ENTER_ACTION) != 0
        if (!noEnterAction &&
            actionId != EditorInfo.IME_ACTION_NONE &&
            actionId != EditorInfo.IME_ACTION_UNSPECIFIED
        ) {
            ic.performEditorAction(actionId)
        } else {
            sendDownUpKeyEvents(KeyEvent.KEYCODE_ENTER)
        }
    }

    private fun commitCandidate(word: String) {
        val ic = currentInputConnection ?: return
        ic.setComposingText(word, 1)
        ic.finishComposingText()
        previousWord = word.lowercase()
        composing.clear()
        showCandidates(if (prefs.predictionEnabled) engine.nextWords(previousWord) else emptyList())
    }

    // ---- candidates ----

    private fun refreshCandidates() {
        if (sensitiveField || prefs.incognito) return
        val w = composing.toString()
        if (w.isEmpty()) {
            showCandidates(emptyList())
            return
        }
        val list = ArrayList<String>()
        if (prefs.predictionEnabled || prefs.autocorrectEnabled) list.addAll(engine.suggest(w))
        showCandidates(list, addWordOption = !elrp.isValid(w.lowercase()) && prefs.learningEnabled)
    }

    private fun showCandidates(words: List<String>, addWordOption: Boolean = false) {
        val row = candidateRow ?: return
        row.removeAllViews()
        val composingWord = composing.toString()
        for (word in words) {
            row.addView(candidateLabel(word) {
                val rev = state.revision
                commitCandidate(word)
                if (!state.isCurrent(rev)) return@candidateLabel // stale tap, discard path guard
            })
        }
        if (addWordOption && composingWord.isNotEmpty()) {
            row.addView(candidateLabel("+ \u201c$composingWord\u201d") {
                prefs.addPersonalWord(composingWord)
                Toast.makeText(this, "Added to vocabulary", Toast.LENGTH_SHORT).show()
            })
        }
    }

    private fun candidateLabel(text: String, onClick: () -> Unit): TextView {
        val tv = TextView(this)
        tv.text = text
        tv.textSize = 16f
        tv.setPadding(dp(12), dp(8), dp(12), dp(8))
        tv.isClickable = true
        tv.setOnClickListener { onClick() }
        return tv
    }

    // ---- clipboard history (T6) ----

    private fun registerClipboardWatch() {
        if (!prefs.clipboardHistoryEnabled || prefs.incognito) return
        if (clipboardListener != null) return
        val cm = getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager ?: return
        val listener = ClipboardManager.OnPrimaryClipChangedListener { onPrimaryClipChanged() }
        clipboardManager = cm
        clipboardListener = listener
        cm.addPrimaryClipChangedListener(listener)
    }

    private fun unregisterClipboardWatch() {
        clipboardListener?.let { clipboardManager?.removePrimaryClipChangedListener(it) }
        clipboardListener = null
    }

    private fun onPrimaryClipChanged() {
        if (sensitiveField || prefs.incognito || !prefs.clipboardHistoryEnabled) return
        val cm = clipboardManager ?: return
        val clip = cm.primaryClip ?: return
        if (clip.itemCount == 0) return
        val description = clip.description
        // Android 13+ sensitive marker; conservative exclusion either way.
        val sensitive = description?.extra?.getBoolean(ClipDescription.EXTRA_IS_SENSITIVE) == true
        if (sensitive) return
        val text = clip.getItemAt(0)?.text?.toString() ?: return
        if (text == lastClipText) return // dedupe double notifications
        lastClipText = text
        history.add(text)
    }

    // ---- helpers ----

    private fun isSensitive(info: EditorInfo): Boolean {
        val t = info.inputType and InputType.TYPE_MASK_CLASS
        val v = info.inputType and InputType.TYPE_MASK_VARIATION
        if (t == InputType.TYPE_CLASS_TEXT) {
            return v == InputType.TYPE_TEXT_VARIATION_PASSWORD ||
                v == InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD ||
                v == InputType.TYPE_TEXT_VARIATION_WEB_PASSWORD ||
                v == InputType.TYPE_TEXT_VARIATION_FILTER
        }
        if (t == InputType.TYPE_CLASS_NUMBER) {
            return v == InputType.TYPE_NUMBER_VARIATION_PASSWORD
        }
        return false
    }

    private fun toggleSymbols() {
        symbolsActive = !symbolsActive
        keyboardView?.keyboard = if (symbolsActive) symbols else qwerty
    }

    private fun dp(v: Int): Int = (v * resources.displayMetrics.density).toInt()
}
