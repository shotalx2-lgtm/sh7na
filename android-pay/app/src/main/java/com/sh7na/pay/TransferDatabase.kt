package com.sh7na.pay

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class StoredTransfer(
    val externalId: String,
    val reference: String?,
    val senderPhone: String?,
    val amount: String,
    val occurredAt: String,
    val uploaded: Boolean
)

/**
 * Stores only extracted transaction fields. Source SMS text is never stored.
 */
class TransferDatabase(context: Context) :
    SQLiteOpenHelper(context, "sh7na_pay_queue.db", null, 1) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE transfers (
                external_id TEXT PRIMARY KEY NOT NULL,
                reference TEXT,
                sender_phone TEXT,
                amount TEXT NOT NULL,
                occurred_at TEXT NOT NULL,
                uploaded INTEGER NOT NULL DEFAULT 0,
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX transfers_pending_idx ON transfers(uploaded, created_at)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

    fun insert(event: TransferEvent): Boolean {
        val values = ContentValues().apply {
            put("external_id", event.externalId)
            put("reference", event.reference)
            put("sender_phone", event.senderPhone)
            put("amount", event.amount)
            put("occurred_at", event.occurredAt)
            put("uploaded", 0)
            put("created_at", System.currentTimeMillis())
        }
        return writableDatabase.insertWithOnConflict(
            "transfers", null, values, SQLiteDatabase.CONFLICT_IGNORE
        ) != -1L
    }

    fun pending(limit: Int = 50): List<StoredTransfer> {
        val result = mutableListOf<StoredTransfer>()
        readableDatabase.query(
            "transfers",
            arrayOf("external_id", "reference", "sender_phone", "amount", "occurred_at", "uploaded"),
            "uploaded = 0",
            null,
            null,
            null,
            "created_at ASC",
            limit.coerceIn(1, 50).toString()
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result += StoredTransfer(
                    externalId = cursor.getString(0),
                    reference = cursor.getString(1),
                    senderPhone = cursor.getString(2),
                    amount = cursor.getString(3),
                    occurredAt = cursor.getString(4),
                    uploaded = cursor.getInt(5) == 1
                )
            }
        }
        return result
    }

    fun markUploaded(ids: List<String>) {
        if (ids.isEmpty()) return
        val placeholders = ids.joinToString(",") { "?" }
        writableDatabase.execSQL(
            "UPDATE transfers SET uploaded = 1 WHERE external_id IN ($placeholders)",
            ids.toTypedArray()
        )
    }

    fun pendingCount(): Int = count("uploaded = 0")
    fun totalCount(): Int = count(null)

    fun recent(limit: Int = 8): List<StoredTransfer> {
        val result = mutableListOf<StoredTransfer>()
        readableDatabase.query(
            "transfers",
            arrayOf("external_id", "reference", "sender_phone", "amount", "occurred_at", "uploaded"),
            null,
            null,
            null,
            null,
            "created_at DESC",
            limit.coerceIn(1, 20).toString()
        ).use { cursor ->
            while (cursor.moveToNext()) {
                result += StoredTransfer(
                    cursor.getString(0), cursor.getString(1), cursor.getString(2),
                    cursor.getString(3), cursor.getString(4), cursor.getInt(5) == 1
                )
            }
        }
        return result
    }

    private fun count(selection: String?): Int {
        readableDatabase.rawQuery(
            "SELECT COUNT(*) FROM transfers" + (selection?.let { " WHERE $it" } ?: ""),
            null
        ).use { cursor ->
            return if (cursor.moveToFirst()) cursor.getInt(0) else 0
        }
    }
}
