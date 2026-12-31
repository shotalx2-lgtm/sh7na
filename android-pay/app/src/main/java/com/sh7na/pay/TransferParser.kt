package com.sh7na.pay

import java.math.BigDecimal
import java.math.RoundingMode
import java.security.MessageDigest
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Parses only a positive Vodafone Cash receipt locally.
 * The source SMS body is never returned or persisted.
 */
object TransferParser {
    private val amountPatterns = listOf(
        Regex(
            """(?:تم\s*استلام(?:\s*مبلغ)?|استلمت(?:\s*مبلغ)?|تم\s*إيداع|received|credited)\D{0,35}([0-9]{1,7}(?:[,.][0-9]{1,2})?)""",
            RegexOption.IGNORE_CASE
        ),
        Regex(
            """([0-9]{1,7}(?:[,.][0-9]{1,2})?)\s*(?:جنيه|ج\.م|EGP)""",
            RegexOption.IGNORE_CASE
        )
    )

    private val referencePattern = Regex(
        """(?:رقم\s*العملية|رقم\s*المرجع|مرجع\s*العملية|transaction\s*(?:id|reference)|reference|trx(?:\s*id)?|ref)\s*[:#\-]?\s*([A-Z0-9]{6,30})""",
        RegexOption.IGNORE_CASE
    )

    private val senderPattern = Regex(
        """(?:من|from)\s*(?:\+?20\s*)?(0?1[0125][0-9]{8})""",
        RegexOption.IGNORE_CASE
    )

    fun parse(body: String, origin: String?, timestampMillis: Long): TransferEvent? {
        val normalized = normalizeDigits(body).replace('\u00A0', ' ').trim()
        if (normalized.isBlank()) return null

        val lower = normalized.lowercase(Locale.ROOT)
        val hasBrand = lower.contains("vodafone cash") || lower.contains("فودافون كاش")
        if (!hasBrand) return null

        val isReceipt = lower.contains("تم استلام") ||
            lower.contains("استلمت") ||
            lower.contains("تم إيداع") ||
            lower.contains("received") ||
            lower.contains("credited")
        if (!isReceipt) return null

        val excluded = listOf(
            "رمز التحقق", "كود التحقق", "رمز التأكيد", "كود التفعيل",
            "verification code", "one time password", "otp",
            "تم تحويل مبلغ", "تم إرسال مبلغ", "تم خصم مبلغ",
            "you sent", "transfer sent", "payment sent", "withdrawal"
        )
        if (excluded.any { lower.contains(it) }) return null

        val rawAmount = amountPatterns.firstNotNullOfOrNull { it.find(normalized)?.groupValues?.getOrNull(1) }
            ?: return null
        val amount = normalizeAmount(rawAmount) ?: return null
        if (amount <= BigDecimal.ZERO || amount > BigDecimal("100000")) return null

        val reference = referencePattern.find(normalized)?.groupValues?.getOrNull(1)
            ?.uppercase(Locale.ROOT)
            ?.takeIf { it.matches(Regex("[A-Z0-9]{6,30}")) }

        val sender = senderPattern.find(normalized)?.groupValues?.getOrNull(1)?.let {
            when {
                it.length == 10 && it.startsWith("1") -> "0$it"
                it.length == 11 && it.startsWith("01") -> it
                else -> null
            }
        }?.takeIf { it.matches(Regex("01[0125][0-9]{8}")) }

        val safeTimestamp = timestampMillis.takeIf { it > 0L } ?: System.currentTimeMillis()
        val occurredAt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.format(Date(safeTimestamp))

        // Hash is generated on-device from the raw message; only the hash leaves the phone.
        val eventMaterial = "${origin.orEmpty()}|$safeTimestamp|$normalized"
        val externalId = MessageDigest.getInstance("SHA-256")
            .digest(eventMaterial.toByteArray(Charsets.UTF_8))
            .joinToString("") { "%02x".format(it) }

        return TransferEvent(
            externalId = externalId,
            reference = reference,
            senderPhone = sender,
            amount = amount.setScale(2, RoundingMode.HALF_UP).toPlainString(),
            occurredAt = occurredAt
        )
    }

    private fun normalizeDigits(value: String): String = buildString(value.length) {
        value.forEach { ch ->
            when {
                ch in '٠'..'٩' -> append(('0'.code + (ch - '٠')).toChar())
                ch in '۰'..'۹' -> append(('0'.code + (ch - '۰')).toChar())
                ch == '٫' -> append('.')
                ch == '٬' -> Unit
                else -> append(ch)
            }
        }
    }

    private fun normalizeAmount(value: String): BigDecimal? {
        val cleaned = when {
            value.contains('.') -> value.replace(",", "")
            value.count { it == ',' } == 1 && value.substringAfter(',').length in 1..2 ->
                value.replace(',', '.')
            else -> value.replace(",", "")
        }
        return runCatching { BigDecimal(cleaned) }.getOrNull()
    }
}
