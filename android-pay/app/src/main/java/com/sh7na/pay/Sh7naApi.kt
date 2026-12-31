package com.sh7na.pay

import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

data class ApiResponse(val statusCode: Int, val body: String) {
    fun json(): JSONObject = JSONObject(body.ifBlank { "{}" })
}

object Sh7naApi {
    fun sync(token: String, events: List<StoredTransfer>): ApiResponse {
        val payload = JSONArray()
        events.forEach { event ->
            payload.put(
                JSONObject().apply {
                    put("external_id", event.externalId)
                    put("reference", event.reference ?: JSONObject.NULL)
                    put("sender_phone", event.senderPhone ?: JSONObject.NULL)
                    put("amount", event.amount)
                    put("occurred_at", event.occurredAt)
                }
            )
        }
        return post(token, JSONObject().put("events", payload))
    }

    fun verifyDeviceToken(token: String): ApiResponse =
        post(token, JSONObject().put("events", JSONArray()))

    private fun post(token: String, body: JSONObject): ApiResponse {
        val url = URL(BuildConfig.API_BASE_URL.trimEnd('/') + "/api/payment-device/sync")
        val connection = (url.openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 15_000
            readTimeout = 20_000
            doOutput = true
            useCaches = false
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Content-Type", "application/json; charset=utf-8")
            setRequestProperty("Accept", "application/json")
        }

        return try {
            connection.outputStream.use { output ->
                output.write(body.toString().toByteArray(Charsets.UTF_8))
            }
            val status = connection.responseCode
            val stream = if (status in 200..299) connection.inputStream else connection.errorStream
            val responseBody = stream?.use { input ->
                BufferedReader(InputStreamReader(input, Charsets.UTF_8)).use { it.readText() }
            }.orEmpty()
            ApiResponse(status, responseBody)
        } finally {
            connection.disconnect()
        }
    }
}
