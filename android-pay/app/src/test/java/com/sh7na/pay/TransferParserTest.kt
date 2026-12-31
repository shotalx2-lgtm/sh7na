package com.sh7na.pay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class TransferParserTest {
    @Test
    fun parsesArabicIncomingTransferWithoutKeepingTheMessage() {
        val event = TransferParser.parse(
            "فودافون كاش: تم استلام مبلغ ١٢٥٫٥٠ جنيه من 01012345678 رقم العملية AB12345678",
            "Vodafone",
            1_735_000_000_000L
        )
        assertNotNull(event)
        assertEquals("125.50", event!!.amount)
        assertEquals("AB12345678", event.reference)
        assertEquals("01012345678", event.senderPhone)
    }

    @Test
    fun parsesEnglishReceipt() {
        val event = TransferParser.parse(
            "Vodafone Cash: You have received EGP 50.00 from 01012345678. Transaction ID: ZX987654",
            "Vodafone",
            1_735_000_000_000L
        )
        assertNotNull(event)
        assertEquals("50.00", event!!.amount)
        assertEquals("ZX987654", event.reference)
    }

    @Test
    fun ignoresOtpAndOutgoingPayments() {
        assertNull(TransferParser.parse(
            "Vodafone Cash OTP verification code 123456",
            "Vodafone",
            1_735_000_000_000L
        ))
        assertNull(TransferParser.parse(
            "Vodafone Cash: You sent 30 EGP to 01012345678",
            "Vodafone",
            1_735_000_000_000L
        ))
    }

    @Test
    fun ignoresMessagesWithoutVodafoneBrandOrReceiptLanguage() {
        assertNull(TransferParser.parse(
            "تم استلام مبلغ 20 جنيه من 01012345678 رقم العملية AB123456",
            "Unknown",
            1_735_000_000_000L
        ))
        assertNull(TransferParser.parse(
            "Vodafone Cash: رصيد محفظتك الحالي 20 جنيه",
            "Vodafone",
            1_735_000_000_000L
        ))
    }
}
