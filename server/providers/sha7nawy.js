'use strict';
/*
 * Sha7nawy Payment Provider — نقطة الربط الوحيدة مع بوابة https://gate.sha7nawy.com/
 *
 * الحالة: غير مربوطة. وثائق الـ API الرسمية غير متاحة علنًا، لذلك لم يُكتب أي رابط أو طلب أو طريقة توقيع.
 * للربط: نفّذ createPayment و parseWebhook حسب الوثائق، ثم اجعل IMPLEMENTED = true واختبر في بيئة الاختبار.
 * التفاصيل في docs/SHA7NAWY.md
 */
const IMPLEMENTED = false;

const env = () => ({
  baseUrl: process.env.SHA7NAWY_BASE_URL || '',
  apiKey: process.env.SHA7NAWY_API_KEY || '',
  secret: process.env.SHA7NAWY_WEBHOOK_SECRET || '',
});

module.exports = {
  name: 'sha7nawy',
  status() {
    const e = env();
    return { implemented: IMPLEMENTED, configured: Boolean(e.baseUrl && e.apiKey && e.secret) };
  },
  isReady() { const s = this.status(); return s.implemented && s.configured; },

  /*
   * المدخلات (من قاعدة البيانات، لا من المتصفح):
   *   { orderNo, paymentId, amount, currency, returnUrl, webhookUrl }
   * المطلوب إرجاعه: { transactionRef, paymentUrl }  — paymentUrl هو رابط الدفع الحقيقي من البوابة (https).
   */
  async createPayment(_order) { throw new Error('GATEWAY_NOT_CONNECTED'); },

  /*
   * المدخلات: rawBody (Buffer كما وصل تمامًا) و headers.
   * المطلوب: التحقق من التوقيع بالطريقة الرسمية ثم إرجاع
   *   { signatureValid, eventId, orderNo, transactionRef, amount, currency, status: 'paid'|'failed'|'cancelled'|'pending', payload }
   * لا تُرجع signatureValid = true إلا بعد تحقق فعلي.
   */
  parseWebhook(_rawBody, _headers) { throw new Error('GATEWAY_NOT_CONNECTED'); },
};
