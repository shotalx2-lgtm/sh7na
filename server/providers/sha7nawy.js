'use strict';

const ALLOWED_METHODS = new Set(['vf_cash', 'or_cash', 'et_cash']);
const PHONE_RE = /^01[0125]\d{8}$/;
const REFERENCE_RE = /^[A-Za-z0-9_-]{4,160}$/;

function env() {
  return {
    baseUrl: String(process.env.SHA7NAWY_BASE_URL || 'https://gate.sha7nawy.com/api/v2').replace(/\/+$/, ''),
    publicKey: process.env.SHA7NAWY_PUBLIC_KEY || '',
    secretKey: process.env.SHA7NAWY_SECRET_KEY || '',
  };
}

function normalizeInfo(data, envelope) {
  const d = data && typeof data === 'object' ? data : {};
  return {
    reference: String(d.reference || d.reference_code || ''),
    order_id: String(d.order_id || ''),
    amount: d.amount,
    currency: String(d.currency || ''),
    method: String(d.method || ''),
    number: String(d.number || ''),
    status: String(d.status || '').toLowerCase(),
    transaction_id: String(d.transaction_id || d.provider_transaction_id || d.id || ''),
    message: String(d.message || d.instructions || (envelope && envelope.message) || ''),
    raw: d,
  };
}

async function request(path, { method = 'GET', body, key } = {}) {
  const e = env();
  let base;
  try { base = new URL(e.baseUrl); } catch { throw new Error('GATEWAY_CONFIG_ERROR'); }
  if (base.protocol !== 'https:' || !e.publicKey || !e.secretKey || !key) throw new Error('GATEWAY_CONFIG_ERROR');

  let response;
  try {
    response = await fetch(e.baseUrl + path, {
      method,
      headers: {
        Authorization: key,
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    const name = error && error.name;
    throw new Error(name === 'TimeoutError' || name === 'AbortError' ? 'GATEWAY_TIMEOUT' : 'GATEWAY_NETWORK_ERROR');
  }

  const text = await response.text();
  let envelope;
  try { envelope = text ? JSON.parse(text) : null; } catch { throw new Error('GATEWAY_BAD_RESPONSE'); }
  const data = envelope && envelope.data && typeof envelope.data === 'object' ? envelope.data : null;
  const hasErrors = Array.isArray(envelope && envelope.errors)
    ? envelope.errors.length > 0
    : Boolean(envelope && envelope.errors);
  const accepted = response.ok && data && envelope.success !== false && !hasErrors;
  if (!accepted) {
    const code = String(envelope && envelope.code || '');
    const error = new Error('GATEWAY_API_ERROR');
    error.code = code;
    error.httpStatus = response.status;
    throw error;
  }
  return { envelope, data };
}

module.exports = {
  name: 'sha7nawy',

  status() {
    const e = env();
    let validBase = false;
    try { validBase = new URL(e.baseUrl).protocol === 'https:'; } catch {}
    return {
      implemented: true,
      configured: Boolean(validBase && e.publicKey && e.secretKey),
      liveEnabled: process.env.SHA7NAWY_ENABLE_LIVE === 'true',
      webhookImplemented: false,
      verificationMode: 'server-side-payment-info',
    };
  },

  isReady() { return this.status().configured; },
  isLiveEnabled() { const s = this.status(); return s.configured && s.liveEnabled; },

  async createPayment(order) {
    const e = env();
    const amount = Number(order && order.amount);
    const method = String(order && order.method || '');
    const number = String(order && order.number || '');
    if (!Number.isSafeInteger(amount) || amount < 5 || amount > 10000) throw new Error('GATEWAY_AMOUNT_LIMIT');
    if (!ALLOWED_METHODS.has(method)) throw new Error('GATEWAY_METHOD_INVALID');
    if (!PHONE_RE.test(number)) throw new Error('BAD_PHONE');
    if (!order.orderId || !order.webhookUrl) throw new Error('GATEWAY_BAD_INPUT');

    const payload = {
      order_id: String(order.orderId),
      number,
      amount,
      method,
      customer_name: String(order.customerName || 'SH7NA Customer').slice(0, 100),
      customer_email: String(order.customerEmail || '').slice(0, 254),
      customer_phone: number,
      description: String(order.description || 'SH7NA PUBG UC order').slice(0, 250),
      webhook_url: String(order.webhookUrl),
      metadata: {
        order_no: String(order.orderNo || ''),
        payment_id: String(order.paymentId || ''),
      },
    };

    const { envelope, data } = await request('/payment/create', {
      method: 'POST', body: payload, key: e.publicKey,
    });
    const transactionRef = String(data.reference || data.reference_code || '');
    if (!REFERENCE_RE.test(transactionRef)) throw new Error('GATEWAY_BAD_RESPONSE');

    return {
      transactionRef,
      providerTransactionId: String(data.transaction_id || data.id || ''),
      message: String(data.instructions || data.instruction || data.message || envelope.message || ''),
      rawStatus: String(data.status || 'pending').toLowerCase(),
    };
  },

  async getPaymentInfo(reference) {
    const e = env();
    const ref = String(reference || '');
    if (!REFERENCE_RE.test(ref)) throw new Error('GATEWAY_BAD_INPUT');
    const { envelope, data } = await request('/payment/info/' + encodeURIComponent(ref), {
      method: 'GET', key: e.secretKey,
    });
    return normalizeInfo(data, envelope);
  },

  // Webhook HMAC canonical bytes are not sufficiently specified by the supplied
  // integration package. Never accept a webhook until the provider confirms them.
  parseWebhook() {
    return { signatureValid: false, eventId: null, status: 'pending', payload: {} };
  },
};
