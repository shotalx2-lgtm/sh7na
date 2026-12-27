'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const ENV = ['SHA7NAWY_BASE_URL', 'SHA7NAWY_PUBLIC_KEY', 'SHA7NAWY_SECRET_KEY', 'SHA7NAWY_ENABLE_LIVE'];
const OLD = Object.fromEntries(ENV.map(k => [k, process.env[k]]));
process.env.SHA7NAWY_BASE_URL = 'https://gate.example.test/api/v2';
process.env.SHA7NAWY_PUBLIC_KEY = 'public-test-key';
process.env.SHA7NAWY_SECRET_KEY = 'secret-test-key';

const provider = require('../server/providers/sha7nawy');
const originalFetch = global.fetch;
const calls = [];
function mockResponse(status, body) {
  return { ok: status >= 200 && status < 300, status, async text() { return JSON.stringify(body); } };
}

test.after(() => {
  global.fetch = originalFetch;
  for (const k of ENV) {
    if (OLD[k] === undefined) delete process.env[k];
    else process.env[k] = OLD[k];
  }
});

test('provider is configured but live mode stays explicitly disabled', () => {
  delete process.env.SHA7NAWY_ENABLE_LIVE;
  assert.equal(provider.status().configured, true);
  assert.equal(provider.isReady(), true);
  assert.equal(provider.isLiveEnabled(), false);
  assert.equal(provider.status().webhookImplemented, false);
});

test('creates a direct wallet payment with public key and integer amount', async () => {
  calls.length = 0;
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return mockResponse(200, {
      success: true,
      message: 'تم إنشاء العملية',
      data: { reference: 'REF-123456', status: 'pending', instructions: 'افتح تطبيق المحفظة' },
    });
  };

  const result = await provider.createPayment({
    orderId: 'ORD-SH7NA-100001-uuid',
    orderNo: 'SH7NA-100001',
    paymentId: 'payment-id',
    amount: 26,
    currency: 'EGP',
    method: 'vf_cash',
    number: '01012345678',
    customerName: 'SH7NA Customer',
    customerEmail: '',
    description: 'SH7NA order',
    webhookUrl: 'https://store.example/api/webhooks/sha7nawy',
  });

  assert.equal(result.transactionRef, 'REF-123456');
  assert.equal(result.message, 'افتح تطبيق المحفظة');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://gate.example.test/api/v2/payment/create');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.Authorization, 'public-test-key');
  const payload = JSON.parse(calls[0].options.body);
  assert.equal(payload.order_id, 'ORD-SH7NA-100001-uuid');
  assert.equal(payload.amount, 26);
  assert.equal(payload.method, 'vf_cash');
  assert.equal(payload.number, '01012345678');
});

test('rejects unsupported wallet methods, bad phone numbers and invalid amounts before request', async () => {
  let count = 0;
  global.fetch = async () => { count++; return mockResponse(200, { success: true, data: { reference: 'REF-123456' } }); };
  const base = {
    orderId: 'ORD-1', amount: 26, currency: 'EGP', method: 'vf_cash',
    number: '01012345678', webhookUrl: 'https://store.example/webhook',
  };
  await assert.rejects(provider.createPayment({ ...base, method: 'vodafone_cash' }), /GATEWAY_METHOD_INVALID/);
  await assert.rejects(provider.createPayment({ ...base, number: '123' }), /BAD_PHONE/);
  await assert.rejects(provider.createPayment({ ...base, amount: 26.5 }), /GATEWAY_AMOUNT_LIMIT/);
  await assert.rejects(provider.createPayment({ ...base, amount: 10001 }), /GATEWAY_AMOUNT_LIMIT/);
  assert.equal(count, 0);
});

test('retrieves payment info with secret key and normalizes provider fields', async () => {
  calls.length = 0;
  global.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return mockResponse(200, {
      success: true,
      data: {
        reference: 'REF-123456', order_id: 'ORD-SH7NA-100001',
        amount: 26, currency: 'EGP', method: 'vf_cash',
        number: '01012345678', status: 'completed', transaction_id: 'TX-1',
      },
    });
  };
  const info = await provider.getPaymentInfo('REF-123456');
  assert.equal(calls[0].url, 'https://gate.example.test/api/v2/payment/info/REF-123456');
  assert.equal(calls[0].options.headers.Authorization, 'secret-test-key');
  assert.equal(info.reference, 'REF-123456');
  assert.equal(info.status, 'completed');
  assert.equal(info.method, 'vf_cash');
  assert.equal(info.number, '01012345678');
});

test('rejects untrusted webhook until Sha7nawy canonical HMAC is confirmed', () => {
  const parsed = provider.parseWebhook(Buffer.from('{"status":"completed"}'), {
    'x-sha7nawy-signature-256': 'not-a-signature',
  });
  assert.equal(parsed.signatureValid, false);
});
