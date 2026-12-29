package com.darkith.transliaison.role

import android.content.Intent
import android.os.Bundle
import android.service.voice.VoiceInteractionService
import android.service.voice.VoiceInteractionSession
import android.service.voice.VoiceInteractionSessionService
import android.speech.RecognitionService
import com.darkith.transliaison.HomekeeperActivity

/** Assistant role host. The assistant button opens Homekeeper. This is not a speech engine. */
class DarkithVoiceInteractionService : VoiceInteractionService()

class DarkithVoiceSessionService : VoiceInteractionSessionService() {
    override fun onNewSession(args: Bundle?): VoiceInteractionSession = DarkithVoiceSession(this)
}

class DarkithVoiceSession(context: android.content.Context) : VoiceInteractionSession(context) {
    override fun onShow(args: Bundle?, showFlags: Int) {
        val i = Intent(context, HomekeeperActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
        try { context.startActivity(i) } catch (_: Throwable) {}
        hide()
    }
}

class DarkithRecognitionService : RecognitionService() {
    override fun onStartListening(recognizerIntent: Intent?, listener: Callback?) {
        try { listener?.error(android.speech.SpeechRecognizer.ERROR_CLIENT) } catch (_: Throwable) {}
    }
    override fun onCancel(listener: Callback?) {}
    override fun onStopListening(listener: Callback?) {}
}
