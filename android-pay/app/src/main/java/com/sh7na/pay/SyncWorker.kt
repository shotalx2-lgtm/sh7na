package com.sh7na.pay

import android.content.Context
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject

class SyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

    override fun doWork(): Result {
        val token = SecureTokenStore(applicationContext).get()
            ?: return Result.failure()

        val db = TransferDatabase(applicationContext)
        val batch = db.pending(50)
        if (batch.isEmpty()) return Result.success()

        return try {
            val response = Sh7naApi.sync(token, batch)
            when (response.statusCode) {
                in 200..299 -> {
                    val json = response.json()
                    if (!json.optBoolean("ok", false)) return Result.retry()

                    // The server only stores these as unverified review records.
                    db.markUploaded(batch.map { it.externalId })
                    applicationContext.getSharedPreferences("sh7na_pay_settings", Context.MODE_PRIVATE)
                        .edit()
                        .putLong("last_sync_at", System.currentTimeMillis())
                        .putInt("last_sync_accepted", json.optInt("accepted", 0))
                        .putInt("last_sync_duplicates", json.optInt("duplicates", 0))
                        .putInt("last_sync_invalid", json.optInt("invalid", 0))
                        .apply()

                    if (db.pendingCount() > 0) SyncScheduler.enqueue(applicationContext)
                    Result.success()
                }
                400, 401, 403 -> Result.failure()
                else -> Result.retry()
            }
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
