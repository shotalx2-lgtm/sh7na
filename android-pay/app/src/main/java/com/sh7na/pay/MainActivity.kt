package com.sh7na.pay

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.text.InputType
import android.view.Gravity
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Space
import android.widget.Switch
import android.widget.TextView
import android.widget.Toast
import java.math.BigDecimal
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.Executors

class MainActivity : Activity() {
    private val executor = Executors.newSingleThreadExecutor()
    private val prefs by lazy { getSharedPreferences("sh7na_pay_settings", Context.MODE_PRIVATE) }
    private lateinit var root: LinearLayout
    private lateinit var content: LinearLayout
    private lateinit var statusText: TextView
    private lateinit var pairStatus: TextView
    private lateinit var queueText: TextView
    private lateinit var recentBox: LinearLayout
    private lateinit var tokenInput: EditText
    private lateinit var amountInput: EditText
    private lateinit var referenceInput: EditText
    private lateinit var senderInput: EditText
    private lateinit var captureSwitch: Switch
    private var suppressSwitchCallback = false
    private var pendingEnableAfterPermission = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        buildUi()
        refreshUi()
        if (SecureTokenStore(this).get() != null && TransferDatabase(this).pendingCount() > 0) {
            SyncScheduler.enqueue(this)
        }
    }

    override fun onResume() {
        super.onResume()
        if (::root.isInitialized) refreshUi()
    }

    private fun buildUi() {
        root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(BG)
        }
        val scroll = ScrollView(this).apply { isFillViewport = true }
        content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(18), dp(22), dp(18), dp(28))
        }
        scroll.addView(content)
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))

        val brand = text("شحنة  |  SH7NA PAY", 23f, LIME, true).apply {
            gravity = Gravity.CENTER_VERTICAL
        }
        content.addView(brand)
        content.addView(text("مرافق محفظة فودافون كاش", 14f, MUTED).apply {
            setPadding(0, dp(4), 0, dp(16))
        })

        val statusCard = card()
        statusText = text("جارٍ فحص حالة الربط...", 15f, WHITE, true)
        statusCard.addView(statusText)
        statusCard.addView(text("لا يتم تأكيد المدفوعات من الهاتف؛ كل تحويل يحتاج مراجعة داخل لوحة شحنة.", 12f, MUTED)
            .apply { setPadding(0, dp(8), 0, 0) })
        content.addView(statusCard)

        val pairCard = card()
        pairCard.addView(sectionTitle("1. ربط الهاتف بلوحة شحنة"))
        pairStatus = text("", 13f, MUTED)
        pairCard.addView(pairStatus)
        tokenInput = edit("الصق رمز الربط الذي ظهر مرة واحدة في لوحة الإدارة", InputType.TYPE_CLASS_TEXT)
        tokenInput.textDirection = View.TEXT_DIRECTION_LTR
        pairCard.addView(tokenInput)
        val pairButton = button("ربط الجهاز", primary = true)
        pairButton.setOnClickListener { pairDevice(pairButton) }
        pairCard.addView(pairButton)
        val unpairButton = button("إلغاء ربط هذا الهاتف", primary = false)
        unpairButton.setOnClickListener { confirmUnpair() }
        pairCard.addView(unpairButton)
        content.addView(pairCard)
        pairCard.tag = PairViews(pairButton, unpairButton)

        val captureCard = card()
        captureCard.addView(sectionTitle("2. استقبال تحويلات فودافون"))
        captureCard.addView(text(
            "بعد موافقتك، يلتقط التطبيق رسائل SMS الواردة التي تطابق صيغة إيصال استلام من فودافون كاش فقط. لا يقرأ سجل الرسائل ولا يرسل نص الرسالة أو رموز التحقق.",
            13f,
            MUTED
        ))
        captureSwitch = Switch(this).apply {
            text = "تفعيل الالتقاط التلقائي"
            textSize = 15f
            setTextColor(WHITE)
            showText = false
        }
        captureCard.addView(captureSwitch)
        captureSwitch.setOnCheckedChangeListener { _, checked ->
            if (suppressSwitchCallback) return@setOnCheckedChangeListener
            if (!checked) {
                prefs.edit().putBoolean("auto_capture", false).apply()
                refreshUi()
            } else {
                if (SecureTokenStore(this).get().isNullOrBlank()) {
                    setCaptureSwitch(false)
                    toast("اربط الهاتف بلوحة شحنة أولًا")
                } else if (checkSelfPermission(Manifest.permission.RECEIVE_SMS) != PackageManager.PERMISSION_GRANTED) {
                    setCaptureSwitch(false)
                    showSmsConsent()
                } else {
                    prefs.edit().putBoolean("auto_capture", true).apply()
                    toast("تم تفعيل الالتقاط التلقائي")
                    refreshUi()
                }
            }
        }
        val permissionButton = button("مراجعة صلاحية استقبال الرسائل", primary = false)
        permissionButton.setOnClickListener { showSmsConsent() }
        captureCard.addView(permissionButton)
        content.addView(captureCard)

        val manualCard = card()
        manualCard.addView(sectionTitle("3. إضافة تحويل يدوي"))
        manualCard.addView(text(
            "استخدمها عند عدم وصول إشعار الرسالة. أدخل بيانات العملية فقط، وليس نص الرسالة كاملًا.",
            13f,
            MUTED
        ))
        amountInput = edit("المبلغ بالجنيه", InputType.TYPE_CLASS_NUMBER or InputType.TYPE_NUMBER_FLAG_DECIMAL)
        manualCard.addView(amountInput)
        referenceInput = edit("مرجع العملية (6 إلى 30 حرفًا/رقمًا)", InputType.TYPE_CLASS_TEXT)
        manualCard.addView(referenceInput)
        senderInput = edit("رقم المرسل (اختياري)", InputType.TYPE_CLASS_PHONE)
        manualCard.addView(senderInput)
        val addButton = button("حفظ التحويل في قائمة المزامنة", primary = true)
        addButton.setOnClickListener { addManualTransfer() }
        manualCard.addView(addButton)
        content.addView(manualCard)

        val queueCard = card()
        queueCard.addView(sectionTitle("4. المزامنة وسجل الهاتف"))
        queueText = text("", 14f, WHITE, true)
        queueCard.addView(queueText)
        val syncButton = button("مزامنة الآن", primary = true)
        syncButton.setOnClickListener {
            if (SecureTokenStore(this).get().isNullOrBlank()) {
                toast("اربط الهاتف أولًا")
            } else {
                SyncScheduler.enqueue(this)
                toast("أُضيفت المزامنة إلى قائمة المهام")
            }
        }
        queueCard.addView(syncButton)
        recentBox = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        queueCard.addView(recentBox)
        content.addView(queueCard)

        content.addView(text(
            "خصوصية البيانات: يخزّن التطبيق المبلغ والمرجع والوقت ورقم المرسل إن وُجد فقط. لا يحفظ نص SMS، ولا يرسل رسائل، ولا يطلب صلاحية قراءة صندوق الرسائل.",
            11f,
            MUTED
        ).apply { setPadding(dp(3), dp(14), dp(3), 0) })

        setContentView(root)
    }

    private fun pairDevice(button: Button) {
        val token = tokenInput.text.toString().trim()
        if (token.length < 32) {
            toast("رمز الربط غير مكتمل")
            return
        }
        button.isEnabled = false
        pairStatus.text = "جارٍ التحقق من رمز الربط..."
        executor.execute {
            val result = runCatching { Sh7naApi.verifyDeviceToken(token) }
            runOnUiThread {
                button.isEnabled = true
                result.onSuccess { response ->
                    if (response.statusCode in 200..299 && response.json().optBoolean("ok", false)) {
                        runCatching { SecureTokenStore(this).save(token) }
                            .onSuccess {
                                prefs.edit().putBoolean("paired", true).apply()
                                tokenInput.setText("")
                                toast("تم ربط الهاتف بنجاح")
                                SyncScheduler.enqueue(this)
                            }
                            .onFailure { toast("تعذر حفظ رمز الربط بأمان") }
                    } else {
                        pairStatus.text = "لم يتم قبول الرمز. تأكد من نسخه من لوحة SH7NA Pay."
                    }
                    refreshUi()
                }.onFailure {
                    pairStatus.text = "تعذر الاتصال. تحقق من الإنترنت ثم حاول مرة أخرى."
                }
            }
        }
    }

    private fun confirmUnpair() {
        AlertDialog.Builder(this)
            .setTitle("إلغاء ربط الهاتف")
            .setMessage("سيتوقف الهاتف عن إرسال تحويلات جديدة. ستبقى التحويلات غير المزامنة محفوظة محليًا حتى تربط الهاتف مرة أخرى.")
            .setNegativeButton("رجوع", null)
            .setPositiveButton("إلغاء الربط") { _, _ ->
                SecureTokenStore(this).clear()
                prefs.edit().putBoolean("paired", false).putBoolean("auto_capture", false).apply()
                setCaptureSwitch(false)
                refreshUi()
                toast("تم إلغاء الربط من هذا الهاتف")
            }
            .show()
    }

    private fun showSmsConsent() {
        AlertDialog.Builder(this)
            .setTitle("موافقة استقبال رسائل التحويل")
            .setMessage(
                "يحتاج التطبيق إلى RECEIVE_SMS لالتقاط رسائل التحويل الواردة. " +
                    "سيحلل محليًا إيصالات فودافون كاش الواردة فقط، ويستخرج المبلغ والمرجع والوقت ورقم المرسل إن ظهر. " +
                    "لن يحفظ أو يرسل نص الرسالة كاملًا، ولن يقرأ سجل SMS أو يرسل رسائل. " +
                    "كل تحويل يبقى غير مؤكد حتى تراجعه في لوحة شحنة."
            )
            .setNegativeButton("ليس الآن", null)
            .setPositiveButton("موافق، متابعة") { _, _ ->
                pendingEnableAfterPermission = true
                requestPermissions(arrayOf(Manifest.permission.RECEIVE_SMS), REQUEST_SMS)
            }
            .show()
    }

    @Deprecated("Uses the platform runtime permission callback for Android 6+.")
    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQUEST_SMS) {
            val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
            if (granted && pendingEnableAfterPermission && !SecureTokenStore(this).get().isNullOrBlank()) {
                prefs.edit().putBoolean("auto_capture", true).apply()
                toast("تم السماح باستقبال الرسائل وتفعيل الالتقاط")
            } else {
                prefs.edit().putBoolean("auto_capture", false).apply()
                toast("لم يتم تفعيل الالتقاط التلقائي")
            }
            pendingEnableAfterPermission = false
            refreshUi()
        }
    }

    private fun addManualTransfer() {
        if (SecureTokenStore(this).get().isNullOrBlank()) {
            toast("اربط الهاتف بلوحة شحنة أولًا")
            return
        }
        val amountRaw = amountInput.text.toString().trim().replace(',', '.')
        val amount = runCatching { BigDecimal(amountRaw) }.getOrNull()
        val reference = referenceInput.text.toString().trim().uppercase(Locale.ROOT)
        val sender = senderInput.text.toString().trim().ifBlank { null }

        if (amount == null || amount <= BigDecimal.ZERO || amount > BigDecimal("100000")) {
            toast("أدخل مبلغًا صحيحًا")
            return
        }
        if (!reference.matches(Regex("[A-Z0-9]{6,30}"))) {
            toast("مرجع العملية يجب أن يكون من 6 إلى 30 حرفًا أو رقمًا")
            return
        }
        if (sender != null && !sender.matches(Regex("01[0125][0-9]{8}"))) {
            toast("رقم المرسل غير صحيح")
            return
        }

        val occurredAt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.format(Date())
        val event = TransferEvent(
            externalId = "manual-${UUID.randomUUID()}",
            reference = reference,
            senderPhone = sender,
            amount = amount.toPlainString(),
            occurredAt = occurredAt
        )
        if (TransferDatabase(this).insert(event)) {
            amountInput.setText("")
            referenceInput.setText("")
            senderInput.setText("")
            SyncScheduler.enqueue(this)
            toast("حُفظ التحويل وسيُرسل عند توفر الإنترنت")
            refreshUi()
        } else {
            toast("التحويل موجود بالفعل")
        }
    }

    private fun refreshUi() {
        val paired = !SecureTokenStore(this).get().isNullOrBlank()
        val permission = checkSelfPermission(Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED
        val automatic = prefs.getBoolean("auto_capture", false) && permission && paired

        statusText.text = when {
            !paired -> "الهاتف غير مربوط بعد"
            automatic -> "الهاتف مربوط · الالتقاط التلقائي مفعّل"
            !permission -> "الهاتف مربوط · يحتاج صلاحية استقبال SMS"
            else -> "الهاتف مربوط · الالتقاط التلقائي متوقف"
        }
        pairStatus.text = if (paired) "تم ربط هذا الهاتف بحساب SH7NA Pay." else "أنشئ رمز ربط من لوحة الإدارة ثم الصقه هنا."
        val views = content.getChildAt(2) as? LinearLayout
        val pairViews = views?.tag as? PairViews
        pairViews?.pairButton?.visibility = if (paired) View.GONE else View.VISIBLE
        pairViews?.unpairButton?.visibility = if (paired) View.VISIBLE else View.GONE
        tokenInput.visibility = if (paired) View.GONE else View.VISIBLE

        captureSwitch.isEnabled = paired
        setCaptureSwitch(automatic)

        val db = TransferDatabase(this)
        val pending = db.pendingCount()
        val total = db.totalCount()
        val lastSync = prefs.getLong("last_sync_at", 0L)
        val lastSyncText = if (lastSync > 0) {
            SimpleDateFormat("dd/MM/yyyy HH:mm", Locale.getDefault()).format(Date(lastSync))
        } else "لم تتم المزامنة بعد"
        queueText.text = "غير متزامن: $pending    ·    إجمالي محفوظ محليًا: $total\nآخر مزامنة ناجحة: $lastSyncText"

        recentBox.removeAllViews()
        val items = db.recent(6)
        if (items.isEmpty()) {
            recentBox.addView(text("لا توجد تحويلات محفوظة حتى الآن.", 12f, MUTED).apply {
                setPadding(0, dp(12), 0, 0)
            })
        } else {
            items.forEach { item ->
                val line = text(
                    "${item.amount} ج.م  ·  ${item.reference ?: "بدون مرجع"}  ·  ${if (item.uploaded) "تم الإرسال" else "بانتظار المزامنة"}",
                    12f,
                    if (item.uploaded) LIME else MUTED
                )
                line.setPadding(0, dp(10), 0, dp(8))
                recentBox.addView(line)
            }
        }
    }

    private fun setCaptureSwitch(checked: Boolean) {
        suppressSwitchCallback = true
        captureSwitch.isChecked = checked
        suppressSwitchCallback = false
    }

    private fun card(): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.VERTICAL
        setPadding(dp(16), dp(16), dp(16), dp(16))
        background = rounded(CARD, 18)
        val params = LinearLayout.LayoutParams(-1, -2)
        params.bottomMargin = dp(14)
        layoutParams = params
    }

    private fun sectionTitle(value: String): TextView =
        text(value, 16f, LIME, true).apply { setPadding(0, 0, 0, dp(12)) }

    private fun text(value: String, size: Float, color: Int, bold: Boolean = false): TextView =
        TextView(this).apply {
            text = value
            textSize = size
            setTextColor(color)
            if (bold) setTypeface(typeface, Typeface.BOLD)
            textDirection = View.TEXT_DIRECTION_FIRST_STRONG
            setLineSpacing(dp(2).toFloat(), 1f)
        }

    private fun edit(hintText: String, type: Int): EditText = EditText(this).apply {
        hint = hintText
        inputType = type
        textSize = 14f
        setTextColor(WHITE)
        setHintTextColor(MUTED)
        setPadding(dp(12), dp(10), dp(12), dp(10))
        background = rounded(INPUT, 12)
        val params = LinearLayout.LayoutParams(-1, -2)
        params.bottomMargin = dp(10)
        layoutParams = params
    }

    private fun button(label: String, primary: Boolean): Button = Button(this).apply {
        text = label
        textSize = 14f
        isAllCaps = false
        setTextColor(if (primary) BG else WHITE)
        background = rounded(if (primary) LIME else INPUT, 12)
        val params = LinearLayout.LayoutParams(-1, -2)
        params.topMargin = dp(8)
        layoutParams = params
    }

    private fun rounded(color: Int, radius: Int) = GradientDrawable().apply {
        setColor(color)
        cornerRadius = dp(radius).toFloat()
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    private fun toast(value: String) = Toast.makeText(this, value, Toast.LENGTH_SHORT).show()

    private data class PairViews(val pairButton: Button, val unpairButton: Button)

    companion object {
        private const val REQUEST_SMS = 710
        private const val BG = Color.rgb(5, 9, 6)
        private const val CARD = Color.rgb(13, 22, 16)
        private const val INPUT = Color.rgb(24, 34, 27)
        private const val LIME = Color.rgb(199, 255, 53)
        private const val MUTED = Color.rgb(161, 176, 164)
        private const val WHITE = Color.WHITE
    }
}
