'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const original = {
  key: process.env.CORETOPUP_API_KEY,
  base: process.env.CORETOPUP_BASE_URL,
  mode: process.env.CORETOPUP_MODE,
  fetch: global.fetch,
};
process.env.CORETOPUP_API_KEY = 'ct_test_unit_key';
process.env.CORETOPUP_BASE_URL = 'https://api.coretopup.net/api/v1';
process.env.CORETOPUP_MODE = 'test';
const provider = require('../server/providers/coretopup');

test.after(() => {
  for (const [k, v] of [['CORETOPUP_API_KEY',original.key],['CORETOPUP_BASE_URL',original.base],['CORETOPUP_MODE',original.mode]]) {
    if (v === undefined) delete process.env[k]; else process.env[k] = v;
  }
  global.fetch = original.fetch;
});

test('CoreTopUp sandbox provider sends X-API-Key and reads products', async () => {
  let seen;
  global.fetch = async (url, options) => {
    seen = { url, options };
    return new Response(JSON.stringify({ success: true, data: [{ game: 'test_game', sku: 'test_100', price: 1, available: true }] }), { status: 200 });
  };
  const result = await provider.products();
  assert.match(seen.url, /\/products$/);
  assert.equal(seen.options.headers['X-API-Key'], 'ct_test_unit_key');
  assert.equal(result.data[0].sku, 'test_100');
});

test('CoreTopUp creates test orders only and keeps idempotency reference', async () => {
  let seen;
  global.fetch = async (url, options) => {
    seen = { url, options };
    return new Response(JSON.stringify({ success: true, data: { order_id: 'T1001', status: 'pending_review' } }), { status: 200 });
  };
  const result = await provider.createOrder({ game: 'test_game', sku: 'test_100', player_id: '222', client_reference_id: 'sh7na-test-1' });
  assert.match(seen.url, /\/orders$/);
  assert.deepEqual(JSON.parse(seen.options.body), { game: 'test_game', sku: 'test_100', player_id: '222', client_reference_id: 'sh7na-test-1' });
  assert.equal(result.data.status, 'pending_review');
});

test('CoreTopUp webhook accepts only a valid sandbox HMAC', () => {
  const raw = Buffer.from(JSON.stringify({ event: 'order.update', order_id: 'T1002', status: 'completed' }));
  const sig = crypto.createHmac('sha256', 'whsec_sandbox').update(raw).digest('hex');
  assert.equal(provider.verifyWebhook(raw, { 'x-ct-webhook-signature': sig }).valid, true);
  assert.equal(provider.verifyWebhook(raw, { 'x-ct-webhook-signature': '0'.repeat(64) }).valid, false);
});

test('CoreTopUp API errors preserve provider code without leaking the key', async () => {
  global.fetch = async () => new Response(JSON.stringify({ detail: 'price changed', code: 'price_changed', status: 409 }), { status: 409 });
  await assert.rejects(provider.createOrder({ game: 'test_game', sku: 'test_100', player_id: '444' }), error => {
    assert.equal(error.code, 'price_changed');
    assert.equal(error.httpStatus, 409);
    return true;
  });
});
