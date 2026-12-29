package com.darkith.transliaison.role

import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.provider.Telephony
import android.telephony.SmsManager
import android.view.ViewGroup
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView

object DarkithSmsStore {
    private const val CH = "darkith.sms"

    fun save(context: Context, address: String, body: String, inbox: Boolean) {
        val cv = ContentValues().apply {
            put("address", address)
            put("body", body)
            put("date", System.currentTimeMillis())
            put("read", 0)
            put("seen", 0)
            put("type", if (inbox) Telephony.Sms.MESSAGE_TYPE_INBOX else Telephony.Sms.MESSAGE_TYPE_SENT)
        }
        val uri = if (inbox) Telephony.Sms.Inbox.CONTENT_URI else Telephony.Sms.Sent.CONTENT_URI
        try { context.contentResolver.insert(uri, cv) } catch (_: Throwable) {}
        if (inbox) notify(context, address.ifBlank { "SMS" }, body)
    }

    fun send(context: Context, address: String, body: String): String {
        if (address.isBlank() || body.isBlank()) return "ERROR: missing number or text"
        return try {
            val sm = if (Build.VERSION.SDK_INT >= 31) {
                context.getSystemService(SmsManager::class.java) ?: @Suppress("DEPRECATION") SmsManager.getDefault()
            } else {
                @Suppress("DEPRECATION") SmsManager.getDefault()
            }
            sm.sendTextMessage(address, null, body, null, null)
            save(context, address, body, inbox = false)
            "OK:sent"
        } catch (e: Throwable) { "ERROR: ${e.message}" }
    }

    private fun notify(context: Context, title: String, body: String) {
        try {
            val nm = context.getSystemService(NotificationManager::class.java) ?: return
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CH) == null) {
                nm.createNotificationChannel(NotificationChannel(CH, "Homekeeper messages", NotificationManager.IMPORTANCE_HIGH))
            }
            val open = PendingIntent.getActivity(
                context, 0,
                Intent(context, DarkithSmsComposeActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_UPDATE_CURRENT or (if (Build.VERSION.SDK_INT >= 23) PendingIntent.FLAG_IMMUTABLE else 0)
            )
            val n = if (Build.VERSION.SDK_INT >= 26) {
                android.app.Notification.Builder(context, CH)
            } else {
                @Suppress("DEPRECATION")
                android.app.Notification.Builder(context)
            }
            nm.notify((System.currentTimeMillis() % Int.MAX_VALUE).toInt(), n
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle(title)
                .setContentText(body)
                .setContentIntent(open)
                .setAutoCancel(true)
                .build())
        } catch (_: Throwable) {}
    }
}

class DarkithSmsDeliverReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val msgs = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (msgs.isEmpty()) return
        val body = msgs.joinToString("") { it.messageBody ?: "" }
        val from = msgs.firstOrNull()?.originatingAddress ?: ""
        DarkithSmsStore.save(context, from, body, inbox = true)
    }
}

class DarkithWapPushReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val from = intent.getStringExtra("address") ?: "unknown"
        DarkithSmsStore.save(context, from, "MMS from $from. This build stores the notice and does not download the picture.", inbox = true)
    }
}

class DarkithRespondViaMessageService : Service() {
    override fun onBind(intent: Intent?): IBinder? = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val dest = intent?.data?.schemeSpecificPart?.substringBefore(';').orEmpty()
        val text = intent?.getStringExtra(Intent.EXTRA_TEXT).orEmpty()
        DarkithSmsStore.send(this, dest, text)
        stopSelf(startId)
        return START_NOT_STICKY
    }
}

class DarkithSmsComposeActivity : Activity() {
    private var pendingTo: String? = null
    private var pendingBody: String? = null
    private lateinit var status: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val to = EditText(this).apply {
            hint = "To"
            setText(intent?.data?.schemeSpecificPart?.substringBefore(';').orEmpty())
            setTextColor(0xFFE8E4D8.toInt())
        }
        val body = EditText(this).apply {
            hint = "Message"
            setText(intent?.getStringExtra(Intent.EXTRA_TEXT).orEmpty())
            setTextColor(0xFFE8E4D8.toInt())
            minLines = 4
        }
        status = TextView(this).apply { setTextColor(0xFFE8C268.toInt()) }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(0xFF101412.toInt())
            setPadding(48, 72, 48, 48)
            layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
        }
        root.addView(TextView(this).apply { text = "Homekeeper messages"; setTextColor(0xFFE8C268.toInt()); textSize = 22f })
        root.addView(to)
        root.addView(body)
        root.addView(Button(this).apply {
            text = "Send"
            setOnClickListener {
                if (checkSelfPermission(android.Manifest.permission.SEND_SMS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                    pendingTo = to.text?.toString()?.trim()
                    pendingBody = body.text?.toString()
                    requestPermissions(arrayOf(android.Manifest.permission.SEND_SMS), 42)
                    return@setOnClickListener
                }
                status.text = DarkithSmsStore.send(this@DarkithSmsComposeActivity, to.text?.toString()?.trim().orEmpty(), body.text?.toString().orEmpty())
            }
        })
        root.addView(status)
        setContentView(root)
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 42) {
            val t = pendingTo
            val b = pendingBody
            pendingTo = null
            pendingBody = null
            if (grantResults.firstOrNull() == android.content.pm.PackageManager.PERMISSION_GRANTED && t != null && b != null) {
                val res = DarkithSmsStore.send(this, t, b)
                if (::status.isInitialized) status.text = res
            } else if (::status.isInitialized) {
                status.text = "ERROR: SEND_SMS permission denied"
            }
        }
    }
}
