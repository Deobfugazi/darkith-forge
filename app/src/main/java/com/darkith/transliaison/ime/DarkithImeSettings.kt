package com.darkith.transliaison.ime

import android.app.Activity
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

/**
 * G9 settings surface: every control is bound to [ImePrefs], and [ImePrefs] is the same object the
 * service reads. A toggle here changes runtime behaviour or the test for it fails.
 */
class DarkithImeSettings : Activity() {

    private lateinit var prefs: ImePrefs

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = ImePrefs(this)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 48, 48, 48)
        }

        val title = TextView(this).apply {
            text = "Darkith Keyboard"
            textSize = 22f
            gravity = Gravity.START
        }
        root.addView(title)

        val status = TextView(this).apply {
            text = Elrp.IDENTITY + " v" + Elrp.VERSION + " · offline"
            textSize = 13f
        }
        root.addView(status)

        root.addView(toggle("Next-word prediction", prefs.prediction) { prefs.prediction = it })
        root.addView(toggle("Candidate strip", prefs.candidates) { prefs.candidates = it })
        root.addView(toggle("Autocorrect", prefs.autocorrect) { prefs.autocorrect = it })
        root.addView(toggle("Clipboard history", prefs.clipHistory) { prefs.clipHistory = it })
        root.addView(toggle("Protect sensitive fields", prefs.privacyFieldBlock) { prefs.privacyFieldBlock = it })
        root.addView(toggle("Learn my words", prefs.learning) { prefs.learning = it })
        root.addView(toggle("Incognito (no suggestions, learning or clipboard)", prefs.incognito) { prefs.incognito = it })

        root.addView(toggle("Number row", prefs.numberRow) { prefs.numberRow = it })
        root.addView(toggle("Auto-capitalise sentences", prefs.autoCap) { prefs.autoCap = it })
        root.addView(toggle("Vibrate on key press", prefs.haptic) { prefs.haptic = it })
        root.addView(toggle("Key preview popup", prefs.keyPreview) { prefs.keyPreview = it })
        root.addView(cycler("Theme", listOf("system", "dark", "light"), prefs.theme) { prefs.theme = it })
        root.addView(cycler("One-handed", listOf("off", "left", "right"), prefs.oneHanded) { prefs.oneHanded = it })
        root.addView(cycler("Key height", listOf("0.8", "1.0", "1.2", "1.4", "1.6"), "%.1f".format(prefs.heightScale)) { prefs.heightScale = it.toFloat() })
        root.addView(cycler("Long-press delay (ms)", listOf("250", "380", "500", "700"), prefs.longPressMs.toString()) { prefs.longPressMs = it.toLong() })

        val words = Button(this).apply {
            text = "Reset my vocabulary (" + prefs.personalWords().size + " words)"
            setOnClickListener {
                prefs.resetPersonal()
                text = "Reset my vocabulary (0 words)"
                status.text = "Personal vocabulary cleared"
            }
        }
        root.addView(words)

        val clear = Button(this).apply {
            text = "Clear clipboard history"
            setOnClickListener {
                val h = ClipHistory(this@DarkithImeSettings)
                h.clearUnpinned()
                h.close()
                status.text = "Clipboard history cleared"
            }
        }
        root.addView(clear)

        setContentView(root)
    }

    private fun cycler(label: String, options: List<String>, initial: String, onChange: (String) -> Unit): Button =
        Button(this).apply {
            var i = options.indexOf(initial).let { if (it < 0) 0 else it }
            text = "$label: ${options[i]}"
            setOnClickListener {
                i = (i + 1) % options.size
                onChange(options[i])
                text = "$label: ${options[i]}"
            }
        }

    private fun toggle(label: String, initial: Boolean, onChange: (Boolean) -> Unit): Button =
        Button(this).apply {
            text = (if (initial) "☑ " else "☐ ") + label
            setOnClickListener {
                val current = text.toString().startsWith("☑")
                val next = !current
                onChange(next)
                text = (if (next) "☑ " else "☐ ") + label
            }
        }
}
