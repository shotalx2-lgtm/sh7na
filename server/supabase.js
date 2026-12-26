'use strict';
const url = () => (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const anonKey = () => process.env.SUPABASE_ANON_KEY || '';
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const configured = () => Boolean(url() && anonKey() && serviceKey());

// المفتاح السري يبقى على الخادم فقط
async function call(path, { method = 'POST', body, token, headers = {} } = {}) {
  const res = await fetch(url() + path, {
    method,
    headers: { apikey: serviceKey(), Authorization: 'Bearer ' + (token || serviceKey()), ...(body && !headers['Content-Type'] ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: body === undefined ? undefined : Buffer.isBuffer(body) ? body : JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

async function rpc(fn, p) {
  const r = await call('/rest/v1/rpc/' + fn, { body: { p } });
  if (r.ok) return r.data;
  const msg = String((r.data && r.data.message) || '');
  const err = new Error(/^[A-Z_]+$/.test(msg) ? msg : 'DB_ERROR');
  if (err.message === 'DB_ERROR') console.error('rpc failed', fn, r.status, r.data && r.data.code, msg);
  throw err;
}

async function getUser(token) {
  const r = await call('/auth/v1/user', { method: 'GET', token });
  return r.ok && r.data && r.data.id ? r.data : null;
}

module.exports = { url, anonKey, configured, call, rpc, getUser };
