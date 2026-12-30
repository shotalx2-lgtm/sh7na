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

function parseWebhookTimestamp(value) {
  const raw = String(value || '').trim();
  if (!raw) return NaN;
  if (/^\d{10}$/.test(raw)) return Number(raw) * 1000;
  if (/^\d{13}$/.test(raw)) return Number(raw);
  const parsed = Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : NaN;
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
        Accept: 'application/json; charset=utf-8',
        'Content-Type': 'application/json; charset=utf-8',
        'X-App-Name': 'SH7NA',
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
    const rawErrors = envelope && envelope.errors;
    const validationKeys = rawErrors && typeof rawErrors === 'object'
      ? Object.keys(rawErrors).slice(0, 12).map(k => String(k).slice(0, 60))
      : [];
    const error = new Error(code === 'SH-4010' ? 'GATEWAY_VALIDATION_ERROR' : 'GATEWAY_API_ERROR');
    error.code = code;
    error.httpStatus = response.status;
    error.validationKeys = validationKeys;
    error.providerMessage = String(envelope && envelope.message || '').slice(0, 160);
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
      webhookImplemented: true,
      verificationMode: 'strict-v2-composite-hmac-sha256',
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

    const customerEmail = String(order.customerEmail || '').trim();
    const payload = {
      order_id: String(order.orderId),
      number,
      amount,
      method,
      customer_name: String(order.customerName || 'SH7NA Customer').trim().slice(0, 100) || 'SH7NA Customer',
      description: String(order.description || 'SH7NA PUBG UC order').slice(0, 250),
      webhook_url: String(order.webhookUrl),
      metadata: {
        order_no: String(order.orderNo || ''),
        payment_id: String(order.paymentId || ''),
      },
    };
    // Sha7nawy v2 documents customer_email as optional; omit it when the buyer has no valid email.
    if (/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(customerEmail)) {
      payload.customer_email = customerEmail.slice(0, 254);
    }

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

  // Sha7nawy Gate WooCommerce v2.0 defines:
  // reference|number|(float)amount|method|status, HMAC-SHA256, hexadecimal digest.
  // Delivery ID and timestamp headers are additionally required for replay control.
  parseWebhook(rawBody, headers = {}) {
    const get = name => String(headers[String(name).toLowerCase()] || '').trim();
    const signature = get('x-sha7nawy-signature-256').toLowerCase();
    const deliveryId = get('x-sha7nawy-delivery');
    const timestampText = get('x-sha7nawy-timestamp');
    const eventHeader = get('x-sha7nawy-event');

    let body;
    try { body = JSON.parse(Buffer.from(rawBody).toString('utf8')); } catch {
      return { signatureValid: false, eventId: deliveryId || null, payload: {} };
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { signatureValid: false, eventId: deliveryId || null, payload: {} };
    }
    const data = body.data && typeof body.data === 'object' && !Array.isArray(body.data)
      ? body.data : body;
    const eventName = String(body.event || eventHeader || '');
    const reference = String(data.reference || data.ref_code || '');
    const number = String(data.number || '');
    const method = String(data.method || '');
    const statusRaw = String(data.status || '');
    const status = statusRaw.toLowerCase();
    const amountValue = Number(data.amount);
    const timestamp = parseWebhookTimestamp(timestampText);
    const now = Date.now();
    const timestampValid = Number.isFinite(timestamp) && Math.abs(now - timestamp) <= 5 * 60 * 1000;
    const eventValid = (eventName === 'transaction.completed' && ['completed', 'paid'].includes(status))
      || (eventName === 'transaction.rejected' && ['rejected', 'failed'].includes(status));
    const requiredFieldsValid = Boolean(
      /^[A-Za-z0-9_-]{4,160}$/.test(reference) &&
      PHONE_RE.test(number) &&
      ALLOWED_METHODS.has(method) &&
      Number.isFinite(amountValue) && amountValue >= 5 && amountValue <= 10000 &&
      ['completed', 'paid', 'rejected', 'failed'].includes(status) &&
      /^[A-Za-z0-9._:-]{6,200}$/.test(deliveryId)
    );

    let signatureValid = false;
    if (requiredFieldsValid && timestampValid && eventValid && /^[a-f0-9]{64}$/.test(signature)) {
      // PHP's (float) string conversion used by the vendor's canonical builder
      // corresponds to Number#toString for the gateway's supported EGP range.
      const amount = String(amountValue);
      const canonical = [reference, number, amount, method, statusRaw].join('|');
      const expected = require('node:crypto')
        .createHmac('sha256', env().secretKey)
        .update(canonical, 'utf8')
        .digest();
      const supplied = Buffer.from(signature, 'hex');
      signatureValid = supplied.length === expected.length
        && require('node:crypto').timingSafeEqual(expected, supplied);
    }

    return {
      signatureValid,
      eventId: deliveryId || null,
      eventName,
      reference,
      orderId: String(data.order_id || ''),
      amount: Number.isFinite(amountValue) ? String(amountValue) : '',
      currency: String(data.currency || ''),
      method,
      number,
      status,
      providerTransactionId: String(data.transaction_id || data.provider_transaction_id || ''),
      payload: data,
      timestamp,
    };
  },
};
