package com.darkith.transliaison.role

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Bundle
import android.telecom.TelecomManager
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

/** The activity Android requires before it will offer ROLE_DIALER. Places the call; does not set the role. */
class DarkithDialerActivity : Activity() {
    private var pending: String? = null
    private lateinit var number: EditText

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF101412.toInt())
            setPadding(48, 72, 48, 48)
        }
        root.addView(TextView(this).apply {
            text = "Homekeeper phone"
            setTextColor(0xFFE8C268.toInt())
            textSize = 22f
        })
        number = EditText(this).apply {
            hint = "Number"
            setTextColor(0xFFE8E4D8.toInt())
            setHintTextColor(0xFF8A8478.toInt())
            setText(numberFrom(intent))
            inputType = android.text.InputType.TYPE_CLASS_PHONE
        }
        root.addView(number)
        root.addView(Button(this).apply {
            text = "Call"
            setOnClickListener { place(number.text?.toString()?.trim().orEmpty()) }
        })
        setContentView(root)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (::number.isInitialized) number.setText(numberFrom(intent))
    }

    private fun numberFrom(i: Intent?): String {
        val data = i?.data ?: return ""
        return if (data.scheme == "tel") data.schemeSpecificPart.orEmpty() else ""
    }

    private fun place(raw: String) {
        val n = raw.filter { it.isDigit() || it == '+' || it == '*' || it == '#' }
        if (n.isEmpty()) return
        if (checkSelfPermission(android.Manifest.permission.CALL_PHONE) != PackageManager.PERMISSION_GRANTED) {
            pending = n
            requestPermissions(arrayOf(android.Manifest.permission.CALL_PHONE), 41)
            return
        }
        val uri = Uri.fromParts("tel", n, null)
        val telecom = getSystemService(TelecomManager::class.java)
        try {
            if (telecom?.defaultDialerPackage == packageName) telecom.placeCall(uri, Bundle())
            else startActivity(Intent(Intent.ACTION_CALL, uri))
        } catch (_: Throwable) {
            try { startActivity(Intent(Intent.ACTION_DIAL, uri)) } catch (_: Throwable) {}
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 41 && grantResults.firstOrNull() == PackageManager.PERMISSION_GRANTED) {
            pending?.let { place(it) }
        }
        pending = null
    }
}
