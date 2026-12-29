package com.darkith.transliaison.role

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.telecom.Call
import android.telecom.InCallService
import android.telecom.VideoProfile
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

object DarkithCalls {
    @Volatile var call: Call? = null
    @Volatile var listener: ((Int) -> Unit)? = null

    fun answer() { try { call?.answer(VideoProfile.STATE_AUDIO_ONLY) } catch (_: Throwable) {} }
    fun reject() { try { call?.reject(false, null) } catch (_: Throwable) {} }
    fun disconnect() { try { call?.disconnect() } catch (_: Throwable) {} }

    fun stateOf(c: Call): Int = if (Build.VERSION.SDK_INT >= 31) c.details.state else @Suppress("DEPRECATION") c.state

    fun label(): String {
        val c = call ?: return "No call"
        val who = c.details?.handle?.schemeSpecificPart ?: "Unknown"
        val state = when (stateOf(c)) {
            Call.STATE_RINGING -> "Ringing"
            Call.STATE_DIALING -> "Dialing"
            Call.STATE_ACTIVE -> "Active"
            Call.STATE_HOLDING -> "On hold"
            Call.STATE_DISCONNECTED -> "Ended"
            else -> "Call"
        }
        return "$state\n$who"
    }
}

class DarkithInCallService : InCallService() {
    private val cb = object : Call.Callback() {
        override fun onStateChanged(call: Call, state: Int) {
            if (state == Call.STATE_DISCONNECTED && DarkithCalls.call == call) {
                DarkithCalls.call = null
            }
            DarkithCalls.listener?.invoke(state)
        }
    }

    override fun onCallAdded(call: Call) {
        super.onCallAdded(call)
        DarkithCalls.call = call
        call.registerCallback(cb)
        startActivity(Intent(this, DarkithInCallActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    override fun onCallRemoved(call: Call) {
        super.onCallRemoved(call)
        try { call.unregisterCallback(cb) } catch (_: Throwable) {}
        if (DarkithCalls.call == call) {
            DarkithCalls.call = null
            DarkithCalls.listener?.invoke(Call.STATE_DISCONNECTED)
        }
    }
}

class DarkithInCallActivity : Activity() {
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setBackgroundColor(0xFF101412.toInt())
            setPadding(48, 48, 48, 48)
        }
        status = TextView(this).apply {
            setTextColor(0xFFE8E4D8.toInt())
            textSize = 28f
            gravity = Gravity.CENTER
        }
        root.addView(status)
        root.addView(Button(this).apply { text = "Answer"; setOnClickListener { DarkithCalls.answer(); refresh() } })
        root.addView(Button(this).apply { text = "Decline"; setOnClickListener { DarkithCalls.reject(); finish() } })
        root.addView(Button(this).apply { text = "Hang up"; setOnClickListener { DarkithCalls.disconnect(); finish() } })
        setContentView(root)
        DarkithCalls.listener = { state ->
            runOnUiThread {
                if (state == Call.STATE_DISCONNECTED) {
                    finish()
                } else {
                    refresh()
                }
            }
        }
        refresh()
    }

    override fun onResume() {
        super.onResume()
        refresh()
        if (DarkithCalls.call == null) finish()
    }

    override fun onDestroy() {
        DarkithCalls.listener = null
        super.onDestroy()
    }

    private fun refresh() { if (::status.isInitialized) status.text = DarkithCalls.label() }
}
