package com.sh7na.pay

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony

/**
 * Requires the user to grant RECEIVE_SMS and explicitly enable capture in the app.
 * It reads the incoming broadcast in memory, stores extracted fields only, then queues sync.
 */
class SmsReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return

        val prefs = context.getSharedPreferences("sh7na_pay_settings", Context.MODE_PRIVATE)
        if (!prefs.getBoolean("auto_capture", false)) return
        if (SecureTokenStore(context).get().isNullOrBlank()) return

        val messages = runCatching { Telephony.Sms.Intents.getMessagesFromIntent(intent) }.getOrNull()
            ?: return
        if (messages.isEmpty()) return

        val sourceText = messages.joinToString(separator = "") { it.messageBody.orEmpty() }
        val origin = messages.firstOrNull()?.originatingAddress
        val timestamp = messages.maxOfOrNull { it.timestampMillis } ?: System.currentTimeMillis()

        val event = TransferParser.parse(sourceText, origin, timestamp) ?: return
        val inserted = runCatching { TransferDatabase(context).insert(event) }.getOrDefault(false)
        if (inserted) SyncScheduler.enqueue(context)
    }
}
