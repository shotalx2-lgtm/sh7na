package com.sh7na.pay

data class TransferEvent(
    val externalId: String,
    val reference: String?,
    val senderPhone: String?,
    val amount: String,
    val occurredAt: String
)
