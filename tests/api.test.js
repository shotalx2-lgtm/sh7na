'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), crypto = require('node:crypto'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const BASE = process.env.BASE || 'http://localhost:4173';
const q = s => execFileSync('psql', ['-h', '/tmp', '-p', '54329', '-U', 'postgres', '-d', 'postgres', '-qtA', '-v', 'ON_ERROR_STOP=1'], { input: s, stdio: ['pipe', 'pipe', 'pipe'] }).toString().trim();

async function call(path, { token, body, headers = {}, raw } = {}) {
  const r = await fetch(BASE + path, { method: body === undefined && raw === undefined ? 'GET' : 'POST',
    headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...(body !== undefined || raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
    body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const t = await r.text(); let data; try { data = JSON.parse(t); } catch { data = t; }
  return { status: r.status, data };
}
const signup = async (email) => (await call('/sb/auth/v1/signup', { body: { email, password: 'password123', data: { name: email.split('@')[0] } } })).data;
const hook = (ev, sign = true) => {
  const raw = JSON.stringify(ev);
  const delivery = String(ev.delivery || ev.eventId || 'delivery-000001');
  const event = ev.event || (['failed','rejected'].includes(ev.data?.status) ? 'transaction.rejected' : 'transaction.completed');
  return call('/api/webhooks/sha7nawy', { raw, headers: {
    'x-test-signature': sign ? crypto.createHmac('sha256', 'test-only-secret').update(raw).digest('hex') : 'bad',
    'x-sha7nawy-delivery': delivery,
    'x-sha7nawy-event': event,
    'x-sha7nawy-timestamp': String(Math.floor(Date.now()/1000)),
  } });
};

let alice, bob, boss, products, order;
const create = (who, pid = '5123456789', p = products[0].id, key = crypto.randomUUID(), extra = {}) =>
  call('/api/orders', { token: who.access_token, body: { product_id: p, player_id: pid, player_name: 'Player Test', idempotency_key: key, ...extra } });
const act = (no, action, who = boss, note) => call('/api/admin/order', { token: who.access_token, body: { order_no: no, action, note } });
const get = async no => (await call('/api/order?order_no=' + no, { token: alice.access_token })).data;

test.before(async () => {
  [alice, bob, boss] = [await signup('alice@test.local'), await signup('bob@test.local'), await signup('boss@test.local')];
  q(`insert into admin_users(user_id,name) select id,'صاحب المتجر' from auth.users where email='boss@test.local';`);
});


test('مفاتيح المتصفح لا تملك قراءة مباشرة لجداول العملاء والمتجر', () => {
  const exposed = q(`
    select count(*) from (values
      ('public','notifications'),('public','order_status_history'),('public','orders'),
      ('public','payments'),('public','profiles'),('public','support_tickets'),
      ('public','products'),('public','store_settings'),
      ('public','sh7na_pay_devices'),('public','sh7na_pay_events')
    ) as t(schema_name, table_name)
    where has_table_privilege('anon', format('%I.%I', schema_name, table_name), 'SELECT')
       or has_table_privilege('authenticated', format('%I.%I', schema_name, table_name), 'SELECT');
  `);
  assert.equal(exposed, '0', 'browser roles must not read application tables directly');
  const policies = q(`
    select count(*) from pg_policies
    where schemaname='public'
      and tablename in ('notifications','order_status_history','orders','payments','profiles','support_tickets','products','store_settings','sh7na_pay_devices','sh7na_pay_events');
  `);
  assert.equal(policies, '0', 'browser-facing table policies are not needed by the server-mediated app');
  const adminSource = fs.readFileSync(path.join(__dirname, '../public/js/admin.js'), 'utf8');
  assert.ok(adminSource.includes("authBackend('login',{email:d.email,password:d.password})"),
    'admin panel login must use the rate-limited server endpoint');
  assert.ok(!adminSource.includes("authCall('token?grant_type=password',d)"),
    'admin panel must not bypass the protected login endpoint');
});

test('تسجيل الهاتف دون OTP مع تحديد إنشاء الحسابات', async () => {
  const created = [];
  for (let i = 0; i < 5; i++) {
    const phone = '0101234567' + i;
    const r = await call('/api/auth/register', { body: { name: 'Test User', phone, password: 'StrongPass123' } });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    created.push('+20' + phone.slice(1));
  }
  const login = await call('/sb/auth/v1/token?grant_type=password', {
    body: { phone: created[0], password: 'StrongPass123' },
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.user.phone_confirmed_at, 'new phone accounts are confirmed by the server without an OTP flow');
  const limited = await call('/api/auth/register', {
    body: { name: 'Sixth User', phone: '01012345675', password: 'StrongPass123' },
  });
  assert.equal(limited.status, 429, 'more than five signup attempts from one IP in 15 minutes are blocked');
});

test('تسجيل الدخول عبر الخادم وحدود التخمين', async () => {
  const good = await call('/api/auth/login', { body: { identifier: 'alice@test.local', password: 'password123' } });
  assert.equal(good.status, 200);
  assert.ok(good.data.access_token);
  for (let i = 0; i < 7; i++) {
    const bad = await call('/api/auth/login', { body: { identifier: 'alice@test.local', password: 'wrong-password' } });
    assert.equal(bad.status, 401);
    assert.equal(bad.data.error, 'INVALID_LOGIN');
  }
  const blocked = await call('/api/auth/login', { body: { identifier: 'alice@test.local', password: 'password123' } });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.data.error, 'AUTH_RATE_LIMITED');
});

test('استعادة الحساب لا تكشف وجود البريد أو الهاتف وتحد من الطلبات', async () => {
  for (let i = 0; i < 3; i++) {
    const r = await call('/api/auth/recover', { body: { email: 'alice@test.local' } });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { ok: true });
  }
  const limited = await call('/api/auth/recover', { body: { email: 'alice@test.local' } });
  assert.equal(limited.status, 200, 'recovery response stays uniform after the rate limit');
  assert.deepEqual(limited.data, { ok: true });
  const count = q(`select count(*) from auth_guard_attempts where action='recovery' and created_at > now()-interval '1 hour';`);
  assert.equal(count, '3');
  assert.equal((await call('/api/auth/recover', { body: { phone: '+201012345678' } })).status, 200);
  assert.equal((await call('/api/auth/recover', { body: { phone: 'bad' } })).status, 400);
  for (let i = 0; i < 6; i++) {
    const invalidCode = await call('/api/auth/verify', { body: { phone: '+201012345678', token: '000000' } });
    assert.equal(invalidCode.status, 400);
    assert.equal(invalidCode.data.error, 'INVALID_RECOVERY_CODE');
  }
  const throttledCode = await call('/api/auth/verify', { body: { phone: '+201012345678', token: '123456' } });
  assert.equal(throttledCode.status, 429);
  assert.equal(throttledCode.data.error, 'AUTH_RATE_LIMITED');
});

test('1-3 الصفحة الرئيسية والباقات والأسعار كما في الأصل', async () => {
  assert.equal((await call('/')).status, 200);
  products = (await call('/api/catalog')).data.products;
  assert.deepEqual(products.map(p => [p.uc, p.price]), [[30,25.49],[60,50.99],[325,250],[660,509.99],[1800,1274.99],[3850,2549.99],[8100,5099.99]]);
});

test('8-9 تسجيل الدخول وحماية الإدارة', async () => {
  assert.equal((await call('/sb/auth/v1/token?grant_type=password', { body: { email: 'alice@test.local', password: 'password123' } })).status, 200);
  assert.equal((await call('/api/orders')).status, 401);
  for (const p of ['stats', 'orders', 'products', 'payments', 'settings', 'tickets', 'notifications', 'log']) {
    assert.equal((await call('/api/admin/' + p)).status, 401, p);
    assert.equal((await call('/api/admin/' + p, { token: alice.access_token })).status, 403, p);
  }
  assert.equal((await call('/api/admin/products', { token: alice.access_token, body: { id: products[0].id, name: 'x', uc: 30, price: 1 } })).status, 403);
  assert.equal((await call('/api/admin/upload', { token: alice.access_token, body: { data: Buffer.from('89504e470d0a1a0a', 'hex').toString('base64') } })).status, 403);
});

test('4-7 إنشاء الطلب وحفظ Player ID ومنع تعديل السعر', async () => {
  const key = crypto.randomUUID();
  const r = await create(alice, '5123456789', products[2].id, key, { price: 1, uc: 999999, payment_status: 'paid' });
  assert.equal(r.status, 200); order = r.data;
  assert.equal(order.price, 250); assert.equal(order.uc, 325); assert.equal(order.payment_status, 'pending');
  assert.equal(order.player_id, '5123456789'); assert.equal(order.player_name, 'Player Test'); assert.equal(order.status, 'awaiting_payment'); assert.match(order.order_no, /^SH7NA-\d+$/);
  const again = await create(alice, '5123456789', products[2].id, key);
  assert.equal(again.data.order_no, order.order_no, 'الضغط المكرر لا ينشئ طلبًا ثانيًا');
  assert.equal((await create(alice, '12ab')).data.error, 'BAD_PLAYER_ID');
});

test('14 عزل بيانات العملاء وRLS', async () => {
  assert.equal((await call('/api/order?order_no=' + order.order_no, { token: bob.access_token })).status, 404);
  assert.deepEqual((await call('/api/orders', { token: bob.access_token })).data, []);
  assert.equal((await call('/api/orders/cancel', { token: bob.access_token, body: { order_no: order.order_no } })).status, 404);
  const as = (uid, statement) => q(`set role authenticated; set request.jwt.claim.sub='${uid}'; ${statement}`);
  assert.throws(() => as(bob.user.id, 'select count(*) from orders;'), /permission denied/);
  assert.throws(() => as(alice.user.id, 'select count(*) from orders;'), /permission denied/);
  const rls = q(`select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname in
      ('notifications','order_status_history','orders','payments','profiles','support_tickets','products','store_settings')
      and c.relrowsecurity;`);
  assert.equal(rls, '8', 'RLS stays enabled even after direct browser grants are removed');
  for (const statement of [`update orders set price=1;`, `update orders set payment_status='paid';`, `update orders set shipping_status='shipped';`,
    `insert into admin_users values ('${bob.user.id}','x');`, `update products set price=1;`, `select admin_stats('{}');`,
    `select api_create_order('{}');`, `select api_gateway_event('{}');`])
    assert.throws(() => as(alice.user.id, statement), /permission denied/, statement);
});

test('20 لا يمكن تأكيد الشحن قبل الدفع', async () => {
  assert.equal((await act(order.order_no, 'confirm_shipment')).data.error, 'NOT_PAID');
  assert.throws(() => q(`update orders set shipping_status='shipped' where order_no='${order.order_no}';`), /check constraint/);
});

test('15 التحويل اليدوي: بيانات خاطئة، ثم رفض، ثم تأكيد', async () => {
  const pay = extra => call('/api/pay/vodafone', { token: alice.access_token, body: { order_no: order.order_no, sender_phone: '01012345678', amount: '250.00', ref: 'ABC123456', ...extra } });
  assert.equal((await pay()).data.error, 'METHOD_UNAVAILABLE', 'قبل ضبط المحفظة');
  assert.equal((await call('/api/admin/settings', { token: boss.access_token, body: { key: 'vodafone', value: { enabled: true, wallet: '123', owner: '' } } })).data.error, 'BAD_PHONE');
  assert.equal((await call('/api/admin/settings', { token: boss.access_token, body: { key: 'vodafone', value: { enabled: true, wallet: '01000000000', owner: 'اختبار' } } })).status, 200);
  assert.equal((await pay({ amount: '1' })).data.error, 'AMOUNT_MISMATCH');
  assert.equal((await pay({ sender_phone: '123' })).data.error, 'BAD_PHONE');
  let o = (await pay()).data;
  assert.equal(o.payment_status, 'under_review'); assert.equal(o.status, 'review');
  assert.equal((await act(order.order_no, 'confirm_shipment')).data.error, 'NOT_PAID');
  assert.equal((await act(order.order_no, 'reject_payment', boss, 'لم يصل')).data.payment_status, 'failed');
  o = (await pay()).data; assert.equal(o.payment_status, 'under_review');
  o = (await act(order.order_no, 'confirm_payment')).data;
  assert.equal(o.payment_status, 'paid'); assert.equal(o.shipping_status, 'not_started', 'الدفع ليس شحنًا'); assert.equal(o.status, 'paid');
  const second = (await create(bob)).data;
  const r = await call('/api/pay/vodafone', { token: bob.access_token, body: { order_no: second.order_no, sender_phone: '01012345678', amount: '25.49', ref: 'abc123456' } });
  assert.equal(r.data.error, 'REF_USED');
});

test('10-13 عرض الطلب للإدارة وتأكيد الشحن مرة واحدة وحفظ السجل', async () => {
  for (const s of [order.order_no, '5123456789'])
    assert.ok((await call('/api/admin/orders?q=' + s, { token: boss.access_token })).data.some(o => o.order_no === order.order_no));
  assert.equal((await act(order.order_no, 'confirm_shipment', alice)).status, 403);
  await act(order.order_no, 'start_preparing');
  const both = await Promise.all([act(order.order_no, 'confirm_shipment'), act(order.order_no, 'confirm_shipment')]);
  assert.deepEqual(both.map(r => r.status).sort(), [200, 409], 'ضغطتان متزامنتان: واحدة فقط');
  const o = (await call('/api/admin/order?order_no=' + order.order_no, { token: boss.access_token })).data;
  assert.equal(o.shipping_status, 'shipped'); assert.equal(o.payment_status, 'paid'); assert.equal(o.shipped_by_name, 'صاحب المتجر'); assert.ok(o.shipped_at);
  assert.equal(o.history.filter(h => h.field === 'shipping_status' && h.new === 'shipped').length, 1);
  assert.throws(() => q('delete from order_status_history;'), /APPEND_ONLY/);
  assert.throws(() => q('update admin_audit_log set action=\'x\';'), /APPEND_ONLY/);
  const n = (await call('/api/notifications', { token: alice.access_token })).data.map(x => x.type);
  assert.equal(n.filter(x => x === 'shipped').length, 1);
  for (const t of ['created', 'paid', 'preparing']) assert.ok(n.includes(t), t);
  assert.equal((await act(order.order_no, 'cancel', boss, 'x')).status, 409);
});

test('تعديل سعر الباقة لا يغيّر الطلبات القديمة، والإخفاء يمنع الطلب', async () => {
  const save = p => call('/api/admin/products', { token: boss.access_token, body: p });
  await save({ ...products[2], price: 300, active: true });
  assert.equal((await get(order.order_no)).price, 250);
  await save({ ...products[2], price: 250, active: false });
  assert.equal((await create(alice, '5123456789', products[2].id)).data.error, 'PRODUCT_UNAVAILABLE');
  await save({ ...products[2], price: 250, active: true });
  assert.equal((await save({ ...products[2], price: -5 })).status, 400);
});

test('16-17 إشعارات البوابة: توقيع غير صحيح، بيانات غير مطابقة، صحيح، مكرر', async () => {
  await call('/api/admin/settings', { token: boss.access_token, body: { key: 'gateway', value: { enabled: true } } });
  const o = (await create(alice)).data;
  assert.equal((await call('/api/pay/gateway', { token: alice.access_token, body: {
    order_no: o.order_no, wallet_method: 'vf_cash', wallet_number: '01012345678',
  } })).status, 200);
  const saved = JSON.parse(q(`select json_build_object('reference',transaction_ref,'gateway_order_id',gateway_order_id) from payments p join orders o on o.id=p.order_id where o.order_no='${o.order_no}';`));
  const ev = { event: 'transaction.completed', eventId: 'delivery-event-0001', data: {
    reference: saved.reference, order_id: saved.gateway_order_id, number: '01012345678',
    amount: '25.00', currency: 'EGP', method: 'vf_cash', status: 'completed',
    transaction_id: 'provider-tx-1',
  } };
  assert.equal((await get(o.order_no)).payment_status, 'pending', 'العودة من البوابة ليست دفعًا');
  assert.equal((await hook(ev, false)).status, 401);
  assert.equal((await hook({ ...ev, eventId: 'delivery-event-0002', data: { ...ev.data, amount: '1' } })).data.result, 'mismatch');
  assert.equal((await hook({ ...ev, eventId: 'delivery-event-0003', data: { ...ev.data, currency: 'USD' } })).data.result, 'invalid_event_data');
  assert.equal((await hook({ ...ev, eventId: 'delivery-event-0004', data: { ...ev.data, number: '01112345678' } })).data.result, 'mismatch');
  assert.equal((await hook({ ...ev, eventId: 'delivery-event-0005', data: { ...ev.data, reference: 'UNKNOWN-123456' } })).data.result, 'unknown_transaction');
  assert.equal((await get(o.order_no)).payment_status, 'pending');
  assert.equal((await hook(ev)).data.result, 'accepted');
  assert.equal((await hook(ev)).data.result, 'duplicate');
  const after = await get(o.order_no);
  assert.equal(after.payment_status, 'paid'); assert.equal(after.shipping_status, 'not_started');
  assert.equal(after.history.filter(h => h.field === 'payment_status' && h.new === 'paid').length, 1);
});

test('استعلام معلومات العملية هو الذي يؤكد الدفع بعد مطابقة جميع البيانات', async () => {
  const o = (await create(alice)).data;
  const started = await call('/api/pay/gateway', { token: alice.access_token, body: {
    order_no: o.order_no, wallet_method: 'vf_cash', wallet_number: '01012345678',
  } });
  assert.equal(started.status, 200);
  const payment = q(`select json_build_object('reference',transaction_ref,'order_id',gateway_order_id) from payments p join orders o on o.id=p.order_id where o.order_no='${o.order_no}';`);
  const saved = JSON.parse(payment);
  const updateInfo = patch => call('/__test/gateway-info', { body: { reference: saved.reference, ...patch } });

  await updateInfo({ status: 'completed', amount: 1 });
  let current = await get(o.order_no);
  assert.equal(current.payment_status, 'pending', 'a mismatched provider amount cannot confirm payment');

  q(`update payments set last_checked_at=now()-interval '20 seconds' where transaction_ref='${saved.reference}';`);
  await updateInfo({ amount: 25, currency: 'EGP', method: 'vf_cash', number: '01012345678', order_id: saved.order_id });
  current = await get(o.order_no);
  assert.equal(current.payment_status, 'paid', 'matching server-side payment info confirms payment');
  assert.equal(current.shipping_status, 'not_started', 'confirmed payment does not auto-ship UC');
});

test('إعادة المحاولة تستخدم نفس مرجع البوابة وتمنع تبديل المحفظة', async () => {
  const o = (await create(alice)).data;
  const payload = { order_no: o.order_no, wallet_method: 'or_cash', wallet_number: '01112345678' };
  const first = await call('/api/pay/gateway', { token: alice.access_token, body: payload });
  const second = await call('/api/pay/gateway', { token: alice.access_token, body: payload });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  assert.equal(first.data.reference, second.data.reference);
  const changed = await call('/api/pay/gateway', { token: alice.access_token, body: {
    ...payload, wallet_number: '01212345678',
  } });
  assert.equal(changed.status, 409);
  assert.equal(changed.data.error, 'GATEWAY_ATTEMPT_EXISTS');
});

test('فشل الدفع عبر Webhook موثوق ووصول دفع لطلب ملغي', async () => {
  const start = async () => {
    const order = (await create(alice)).data;
    await call('/api/pay/gateway', { token: alice.access_token, body: {
      order_no: order.order_no, wallet_method: 'vf_cash', wallet_number: '01012345678',
    } });
    return {
      order,
      saved: JSON.parse(q(`select json_build_object('reference',transaction_ref,'gateway_order_id',gateway_order_id) from payments p join orders o on o.id=p.order_id where o.order_no='${order.order_no}';`)),
    };
  };
  const a = await start();
  await hook({ event: 'transaction.rejected', eventId: 'delivery-failed-001', data: {
    reference: a.saved.reference, order_id: a.saved.gateway_order_id, number: '01012345678',
    amount: '25.00', currency: 'EGP', method: 'vf_cash', status: 'rejected',
  } });
  assert.equal((await get(a.order.order_no)).payment_status, 'failed');

  const b = await start();
  await call('/api/orders/cancel', { token: alice.access_token, body: { order_no: b.order.order_no } });
  const late = await hook({ event: 'transaction.completed', eventId: 'delivery-paid-late-001', data: {
    reference: b.saved.reference, order_id: b.saved.gateway_order_id, number: '01012345678',
    amount: '25.00', currency: 'EGP', method: 'vf_cash', status: 'completed',
  } });
  assert.equal(late.data.result, 'needs_review');
  const after = await get(b.order.order_no);
  assert.notEqual(after.payment_status, 'paid'); assert.equal(after.status, 'review');
});

test('الدعم والإحصائيات وحذف الحساب', async () => {
  assert.equal((await call('/api/tickets', { token: bob.access_token, body: { order_no: order.order_no, message: 'طلب غيري' } })).status, 404);
  assert.equal((await call('/api/tickets', { token: alice.access_token, body: { order_no: order.order_no, message: 'سؤال عن الطلب' } })).status, 200);
  const s = (await call('/api/admin/stats', { token: boss.access_token })).data;
  assert.equal(s.completed, 1); assert.equal(s.sales, 300.98);
  assert.equal((await call('/api/account/delete', { token: alice.access_token, body: {} })).data.error, 'OPEN_ORDERS');
  assert.equal((await call('/api/account/delete', { token: bob.access_token, body: {} })).status, 200);
});


test('إدارة الإشعارات: صلاحيات المدير، الإرسال، السجل، ومنع التكرار', async () => {
  assert.equal((await call('/api/admin/notifications')).status, 401);
  assert.equal((await call('/api/admin/notifications', { token: alice.access_token })).status, 403);
  assert.equal((await call('/api/admin/notifications', { token: boss.access_token })).status, 200);

  const request_key = crypto.randomUUID();
  const payload = { title: 'تنبيه اختبار شحنة', body: 'هذا إشعار تجريبي داخل مركز الإشعارات.', request_key };
  const sent = await call('/api/admin/notifications', { token: boss.access_token, body: payload });
  assert.equal(sent.status, 200);
  assert.ok(sent.data.recipient_count >= 1);
  assert.equal(sent.data.duplicate, false);

  const inbox = (await call('/api/notifications', { token: alice.access_token })).data;
  assert.ok(inbox.some(n => n.type === 'announcement' && n.title === payload.title && n.body === payload.body));

  const retry = await call('/api/admin/notifications', { token: boss.access_token, body: payload });
  assert.equal(retry.status, 200);
  assert.equal(retry.data.duplicate, true);
  assert.equal(retry.data.recipient_count, sent.data.recipient_count);

  const listing = await call('/api/admin/notifications', { token: boss.access_token });
  assert.ok(listing.data.campaigns.some(c => c.title === payload.title && c.recipient_count === sent.data.recipient_count));
  assert.equal((await call('/api/admin/notifications', { token: boss.access_token, body: { ...payload, title: '' } })).data.error, 'BAD_INPUT');
});


test('إشعارات Push تعمل من اشتراك الجهاز وتُرسل لحسابات العملاء فقط', async () => {
  const config = await call('/api/push/config');
  assert.equal(config.status, 200);
  assert.equal(config.data.enabled, true);
  assert.equal(config.data.publicKey, 'test-vapid-public');

  const subscribe = (who, endpoint) => call('/api/push/subscribe', { token: who.access_token, body: {
    subscription: { endpoint, expirationTime: null, keys: { p256dh: 'test-public-key-material-123456789', auth: 'test-auth-secret-1234' } },
  } });
  const charlie = await signup('charlie@test.local');
  const aEndpoint = 'https://push.example.test/subscription/alice-0001';
  const bEndpoint = 'https://push.example.test/subscription/boss-0001';
  const cEndpoint = 'https://push.example.test/subscription/charlie-no-order';
  assert.equal((await subscribe(alice, aEndpoint)).status, 200);
  await create(boss, '5123456789');
  assert.equal((await subscribe(boss, bEndpoint)).status, 200);
  assert.equal((await subscribe(charlie, cEndpoint)).status, 200, 'a subscribed customer can receive announcements before their first order');
  assert.equal((await subscribe(alice, 'bad-endpoint')).status, 400);
  assert.equal((await subscribe(alice, aEndpoint)).status, 200, 'same account may refresh its device subscription');
  assert.equal((await subscribe(boss, aEndpoint)).status, 409, 'a different account cannot take an existing device endpoint');

  await call('/__test/push-sent', { body: {} });
  const request_key = crypto.randomUUID();
  const sent = await call('/api/admin/notifications', { token: boss.access_token, body: {
    title: 'إشعار Push تجريبي', body: 'اختبار وصول الإشعار خارج الموقع.', request_key,
  }});
  assert.equal(sent.status, 200);
  const delivered = (await call('/__test/push-sent')).data.deliveries;
  assert.equal(delivered.length, 3);
  assert.deepEqual(new Set(delivered.map(x => x.endpoint)), new Set([aEndpoint,bEndpoint,cEndpoint]));
  assert.ok(delivered.every(x => x.payload.title === 'إشعار Push تجريبي' && x.payload.url === '/notifications'));

  assert.equal((await call('/api/push/unsubscribe', { token: alice.access_token, body: { endpoint: aEndpoint } })).status, 200);
  await call('/__test/push-sent', { body: {} });
  const second = await call('/api/admin/notifications', { token: boss.access_token, body: {
    title: 'بعد إلغاء جهاز', body: 'يصل إلى الجهاز المشترك فقط.', request_key: crypto.randomUUID(),
  }});
  assert.equal(second.status, 200);
  const remaining = (await call('/__test/push-sent')).data.deliveries;
  assert.equal(remaining.length, 2);
  assert.deepEqual(new Set(remaining.map(x => x.endpoint)), new Set([bEndpoint,cEndpoint]));
});


test('SH7NA Pay: device enrollment, idempotent inbox sync, admin access and revocation', async () => {
  assert.equal((await call('/api/admin/sh7na-pay')).status, 401);
  assert.equal((await call('/api/admin/sh7na-pay', { token: alice.access_token })).status, 403);

  const registered = await call('/api/admin/sh7na-pay/device', {
    token: boss.access_token, body: { device_name: 'هاتف اختبار شحنة' },
  });
  assert.equal(registered.status, 200);
  assert.ok(registered.data.device.id);
  assert.ok(registered.data.token);
  assert.equal(registered.data.token.length >= 40, true);

  const event = {
    external_id: 'sh7na-pay-test-event-001',
    reference: 'TEST123456',
    sender_phone: '01012345678',
    amount: '12.50',
    occurred_at: new Date().toISOString(),
  };
  const sync = await call('/api/payment-device/sync', {
    token: registered.data.token, body: { events: [event] },
  });
  assert.equal(sync.status, 200);
  assert.equal(sync.data.accepted, 1);
  assert.equal(sync.data.verified, false);

  const replay = await call('/api/payment-device/sync', {
    token: registered.data.token, body: { events: [event] },
  });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.duplicates, 1);

  const dashboard = await call('/api/admin/sh7na-pay', { token: boss.access_token });
  assert.equal(dashboard.status, 200);
  assert.ok(dashboard.data.devices.some(d => d.id === registered.data.device.id));
  assert.ok(dashboard.data.events.some(e => e.external_event_id === event.external_id && e.match_status === 'unmatched'));

  const revoked = await call('/api/admin/sh7na-pay/revoke', {
    token: boss.access_token, body: { device_id: registered.data.device.id },
  });
  assert.equal(revoked.status, 200);
  const afterRevoke = await call('/api/payment-device/sync', {
    token: registered.data.token, body: { events: [event] },
  });
  assert.equal(afterRevoke.status, 401);
});
