'use strict';

const crypto = require('node:crypto');

const baseUrl = () => String(process.env.CORETOPUP_BASE_URL || 'https://api.coretopup.net/api/v1').replace(/\/+$/, '');
const apiKey = () => String(process.env.CORETOPUP_API_KEY || '');
const isTest = () => process.env.CORETOPUP_MODE === 'test';

function ready() {
  let u;
  try { u = new URL(baseUrl()); } catch { return false; }
  return u.protocol === 'https:' && Boolean(apiKey());
}

async function request(path, { method = 'GET', body } = {}) {
  if (!ready()) throw new Error('CORETOPUP_NOT_CONFIGURED');
  let response;
  try {
    response = await fetch(baseUrl() + path, {
      method,
      headers: {
        'X-API-Key': apiKey(),
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    throw new Error(error && error.name === 'TimeoutError' ? 'CORETOPUP_TIMEOUT' : 'CORETOPUP_NETWORK_ERROR');
  }
  const raw = await response.text();
  let json;
  try { json = raw ? JSON.parse(raw) : {}; } catch { throw new Error('CORETOPUP_BAD_RESPONSE'); }
  if (!response.ok) {
    const error = new Error('CORETOPUP_API_ERROR');
    error.httpStatus = response.status;
    error.code = String(json.code || json.error_code || 'provider_error');
    error.detail = String(json.detail || json.message || '');
    throw error;
  }
  return json;
}

let productCache = null;\nlet productCacheUntil = 0;\n\nfunction verifyWebhook(rawBody, headers = {}) {
  if (!isTest()) return { valid: false, reason: 'test_mode_only' };
  const signature = String(headers['x-ct-webhook-signature'] || headers['X-CT-Webhook-Signature'] || '').trim().toLowerCase();
  const legacy = String(headers['x-ct-signature'] || headers['X-CT-Signature'] || '').trim().toLowerCase();
  const body = Buffer.from(rawBody || '');
  const candidates = [];
  if (signature) candidates.push(crypto.createHmac('sha256', 'whsec_sandbox').update(body).digest());
  if (legacy) candidates.push(crypto.createHmac('sha256', apiKey()).update(body).digest());
  const supplied = signature || legacy;
  if (!/^[a-f0-9]{64}$/.test(supplied)) return { valid: false, reason: 'missing_signature' };
  const expected = signature
    ? crypto.createHmac('sha256', 'whsec_sandbox').update(body).digest()
    : crypto.createHmac('sha256', apiKey()).update(body).digest();
  const actual = Buffer.from(supplied, 'hex');
  return { valid: actual.length === expected.length && crypto.timingSafeEqual(actual, expected) };
}

module.exports = {
  isTest,
  ready,
  status() {
    return {
      configured: ready(),
      mode: isTest() ? 'test' : 'live',
      baseUrl: baseUrl(),
      webhookVerification: 'HMAC-SHA256',
      realTopupsAllowed: false,
    };
  },
  products(game) {
    return request(game ? '/products/' + encodeURIComponent(String(game)) : '/products');
  },
  balance() { return request('/account/balance'); },
  validate(game, playerId, extra = {}) {
    return request('/validate', { method: 'POST', body: { game, player_id: String(playerId), ...extra } });
  },
  createOrder(order) {
    if (!isTest()) throw new Error('CORETOPUP_TEST_ONLY');
    return request('/orders', { method: 'POST', body: order });
  },
  getOrder(id) { return request('/orders/' + encodeURIComponent(String(id))); },
  pendingOrders() { return request('/orders?status=pending_review'); },
  setWebhook(url) {
    if (!isTest()) throw new Error('CORETOPUP_TEST_ONLY');
    return request('/account/webhook', { method: 'POST', body: { url } });
  },
  verifyWebhook,
};
