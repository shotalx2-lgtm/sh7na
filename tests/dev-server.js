'use strict';
// خادم محلي للتجربة والاختبار: يقدّم dist/ و /api، ويحاكي Supabase فوق PostgreSQL المحلية. ليس للإنتاج.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const PORT = Number(process.env.PORT || 4173), BASE = `http://localhost:${PORT}`;
Object.assign(process.env, { SUPABASE_URL: BASE + '/sb', SUPABASE_ANON_KEY: 'local-anon', SUPABASE_SERVICE_ROLE_KEY: 'local-service', SITE_URL: BASE });
const { createHandler } = require('../server/app');

const sql = (query, vars = {}) => new Promise((resolve, reject) => {
  const args = ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'postgres', '-qtA', '-v', 'ON_ERROR_STOP=1'];
  for (const [k, v] of Object.entries(vars)) args.push('-v', `${k}=${v}`);
  const c = spawn('psql', args); let out = '', err = '';
  c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
  c.on('close', code => code ? reject(new Error(err)) : resolve(out.trim()));
  c.stdin.end(query);
});

// بوابة وهمية للاختبار فقط (TEST_PROVIDER=1) لفحص معالجة الإشعارات. ليست واجهة Sha7nawy.
const testSecret = 'test-only-secret';
const testPayments = new Map();
const testProvider = {
  name: 'sha7nawy', status: () => ({ implemented: true, configured: true, liveEnabled: true }), isReady: () => true, isLiveEnabled: () => true,
  async createPayment(o) {
    const transactionRef = 'TEST-' + o.paymentId;
    testPayments.set(transactionRef, {
      reference: transactionRef, order_id: o.orderId, amount: o.amount, currency: o.currency,
      method: o.method, number: o.number, status: 'pending', transaction_id: 'TX-' + o.paymentId,
    });
    return { transactionRef, message: 'تعليمات دفع تجريبية للاختبارات فقط.' };
  },
  async getPaymentInfo(reference) {
    const payment = testPayments.get(reference);
    if (!payment) throw new Error('TEST_PAYMENT_NOT_FOUND');
    return { ...payment };
  },
  parseWebhook(raw, headers) {
    const mac = crypto.createHmac('sha256', testSecret).update(raw).digest('hex');
    if (headers['x-test-signature'] !== mac) return { signatureValid: false };
    const b = JSON.parse(raw), d = b.data || {};
    return {
      signatureValid: true,
      eventId: headers['x-sha7nawy-delivery'],
      eventName: b.event || headers['x-sha7nawy-event'],
      reference: d.reference || '',
      orderId: d.order_id || '',
      amount: String(d.amount ?? ''),
      currency: d.currency || '',
      method: d.method || '',
      number: d.number || '',
      status: d.status || '',
      providerTransactionId: d.transaction_id || '',
      payload: d,
    };
  },
};
const testPushSent = [];
const testPushClient = {
  setVapidDetails() {},
  async sendNotification(subscription, payload) { testPushSent.push({ endpoint: subscription.endpoint, payload: JSON.parse(payload) }); return {}; },
};
const api = createHandler(process.env.TEST_PROVIDER === '1' ? { provider: testProvider, pushClient: testPushClient } : {});

const tokens = new Map();
const json = (res, s, b) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
const body = async req => { const a = []; for await (const c of req) a.push(c); return Buffer.concat(a).toString(); };
const session = u => { const t = crypto.randomUUID(); tokens.set(t, u); return { access_token: t, refresh_token: t, expires_in: 3600, user: u }; };

async function supabase(req, res, u) {
  const p = u.pathname.slice(3), bearer = (req.headers.authorization || '').slice(7);
  if (p.startsWith('/rest/v1/rpc/')) {
    if (bearer !== 'local-service') return json(res, 401, {});
    const fn = p.split('/').pop(); if (!/^[a-z0-9_]+$/.test(fn)) return json(res, 404, {});
    try { const out = await sql(`set role service_role;\nselect public.${fn}(:'p'::jsonb);`, { p: JSON.stringify(JSON.parse(await body(req)).p) }); return json(res, 200, out ? JSON.parse(out) : null); }
    catch (e) { const m = /ERROR:\s+([^\n]+)/.exec(e.message); return json(res, 400, { message: m ? m[1] : 'error' }); }
  }
  const raw = await body(req), b = raw ? JSON.parse(raw) : {};
  if (p === '/auth/v1/signup') {
    try {
      const id = await sql(`insert into auth.users(email,password,raw_user_meta_data) values (:'e',:'w',:'m') returning id;`, { e: b.email, w: b.password, m: JSON.stringify(b.data || {}) });
      return json(res, 200, session({ id, email: b.email, user_metadata: b.data || {} }));
    } catch { return json(res, 400, { msg: 'User already registered' }); }
  }
  if (p === '/auth/v1/admin/users' && bearer === 'local-service') {
    try {
      const id = await sql(`insert into auth.users(phone,password,phone_confirmed_at,raw_user_meta_data) values (:'p',:'w',now(),:'m') returning id;`, {
        p: b.phone, w: b.password, m: JSON.stringify(b.user_metadata || {}),
      });
      return json(res, 201, { id, phone: b.phone, phone_confirmed_at: new Date().toISOString(), user_metadata: b.user_metadata || {} });
    } catch { return json(res, 422, { code: 'phone_exists' }); }
  }
  if (p === '/auth/v1/token') {
    if (u.searchParams.get('grant_type') === 'refresh_token') return tokens.has(b.refresh_token) ? json(res, 200, session(tokens.get(b.refresh_token))) : json(res, 400, {});
    const row = await sql(`select json_build_object('id',id,'email',email,'phone',phone,'phone_confirmed_at',phone_confirmed_at,'user_metadata',raw_user_meta_data) from auth.users where ((:'e' <> '' and email=:'e') or (:'p' <> '' and phone=:'p')) and password=:'w';`, { e: b.email || '', p: b.phone || '', w: b.password });
    return row ? json(res, 200, session(JSON.parse(row))) : json(res, 400, { error_description: 'Invalid login credentials' });
  }
  if (p === '/auth/v1/user') { const user = tokens.get(bearer); return user ? json(res, 200, user) : json(res, 401, {}); }
  if (p === '/auth/v1/logout') { tokens.delete(bearer); return json(res, 200, {}); }
  if (p === '/auth/v1/recover' || p === '/auth/v1/otp') return json(res, 200, {});
  if (p === '/auth/v1/verify') {
    if (String(b.token || '') !== '123456') return json(res, 400, { msg: 'Token has expired or is invalid' });
    return json(res, 200, session({ id: crypto.randomUUID(), phone: b.phone, phone_confirmed_at: new Date().toISOString(), user_metadata: {} }));
  }
  if (p.startsWith('/auth/v1/admin/users/') && bearer === 'local-service') { await sql(`delete from auth.users where id=:'i';`, { i: p.split('/').pop() }); return json(res, 200, {}); }
  json(res, 404, {});
}

const vercel = require('../vercel.json');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain', '.xml': 'application/xml' };
const dist = path.join(__dirname, '..', 'dist');
http.createServer(async (req, res) => {
  try {
    const u = new URL(req.url, BASE);
    if (process.env.TEST_PROVIDER === '1' && u.pathname === '/__test/push-sent') {
      if(req.method==='POST'){testPushSent.length=0;return json(res,200,{ok:true})}
      return json(res,200,{deliveries:testPushSent});
    }
    if (process.env.TEST_PROVIDER === '1' && u.pathname === '/__test/gateway-info' && req.method === 'POST') {
      const input = JSON.parse(await body(req) || '{}');
      const payment = testPayments.get(String(input.reference || ''));
      if (!payment) return json(res, 404, { error: 'TEST_PAYMENT_NOT_FOUND' });
      for (const key of ['status', 'amount', 'currency', 'method', 'number', 'order_id']) {
        if (Object.prototype.hasOwnProperty.call(input, key)) payment[key] = input[key];
      }
      return json(res, 200, { ok: true });
    }
    if (u.pathname.startsWith('/sb/')) return await supabase(req, res, u);
    if (u.pathname.startsWith('/api/')) return await api(req, res);
    let f = u.pathname === '/' ? '/index.html' : u.pathname;
    if (/^\/(package|order|review|pay|result|track|orders|profile|settings|notifications|login|signup|forgot|reset)(\/[^/]+)?$/.test(f)) f = '/app.html';
    let file = path.join(dist, path.normalize(f)), status = 200;
    if (!fs.existsSync(file) && fs.existsSync(file + '.html')) file += '.html';
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { file = path.join(dist, '404.html'); status = 404; }
    const h = { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' };
    for (const x of vercel.headers[0].headers) if (x.key === 'Content-Security-Policy') h[x.key] = x.value;
    res.writeHead(status, h); fs.createReadStream(file).pipe(res);
  } catch (e) { console.error(e.message); json(res, 500, {}); }
}).listen(PORT, () => console.log(BASE));
module.exports = { testSecret };
