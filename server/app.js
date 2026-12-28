'use strict';
const sb = require('./supabase');
const sha7nawy = require('./providers/sha7nawy');

const ERRORS = {
  NOT_CONFIGURED: [503, 'المتجر غير مربوط بقاعدة البيانات بعد.'],
  UNAUTHORIZED: [401, 'سجّل الدخول أولًا.'],
  NOT_ADMIN: [403, 'هذه الصفحة لصاحب المتجر فقط.'],
  NOT_FOUND: [404, 'العنصر غير موجود.'],
  BAD_INPUT: [400, 'البيانات المدخلة غير صحيحة.'],
  BAD_PLAYER_ID: [400, 'الـ Player ID يتكون من 8 إلى 12 رقمًا.'],
  BAD_PHONE: [400, 'رقم المحفظة يجب أن يكون رقمًا مصريًا صحيحًا من 11 رقمًا.'],
  BAD_REF: [400, 'مرجع التحويل من 6 إلى 30 حرفًا أو رقمًا بدون مسافات.'],
  BAD_MESSAGE: [400, 'اكتب وصف المشكلة (5 أحرف على الأقل).'],
  AMOUNT_MISMATCH: [400, 'المبلغ لا يطابق سعر الطلب.'],
  REF_USED: [409, 'مرجع التحويل مستخدم في طلب آخر.'],
  PRODUCT_UNAVAILABLE: [409, 'هذه الباقة غير متاحة حاليًا.'],
  ORDERS_CLOSED: [409, 'استقبال الطلبات متوقف مؤقتًا.'],
  TOO_MANY_PENDING: [429, 'لديك طلبات كثيرة غير مدفوعة. أكملها أو ألغها أولًا.'],
  TOO_MANY: [429, 'محاولات كثيرة. حاول لاحقًا.'],
  METHOD_UNAVAILABLE: [409, 'طريقة الدفع هذه غير متاحة حاليًا.'],
  NOT_ALLOWED: [409, 'هذا الإجراء غير متاح لحالة الطلب الحالية.'],
  NOT_PAID: [409, 'لا يمكن تأكيد الشحن قبل تأكيد الدفع.'],
  ALREADY_SHIPPED: [409, 'تم تأكيد شحن هذا الطلب من قبل.'],
  OPEN_ORDERS: [409, 'لديك طلب مدفوع أو قيد المراجعة لم يكتمل. لا يمكن حذف الحساب الآن.'],
  GATEWAY_NOT_CONNECTED: [503, 'بوابة الدفع غير مربوطة بعد.'],
  GATEWAY_AMOUNT_LIMIT: [400, 'البوابة تقبل مبالغ صحيحة من 5 إلى 10000 جنيه فقط.'],
  GATEWAY_CURRENCY_UNSUPPORTED: [400, 'بوابة الدفع تقبل الجنيه المصري فقط لهذا المتجر.'],
  GATEWAY_ATTEMPT_EXISTS: [409, 'توجد عملية دفع قائمة لهذا الطلب ببيانات محفظة مختلفة. تابع العملية الحالية أولًا.'],
  GATEWAY_TEST_REQUIRED: [403, 'الدفع الحقيقي متوقف حتى اكتمال الاختبار وموافقة إدارة المتجر.'],
  GATEWAY_CONFIG_ERROR: [503, 'إعدادات البوابة غير مكتملة. تواصل مع إدارة المتجر.'],
  GATEWAY_ERROR: [502, 'تعذر الاتصال ببوابة الدفع. حاول لاحقًا.'],
  TOO_LARGE: [413, 'الملف أكبر من المسموح.'],
  DB_ERROR: [500, 'حدث خطأ. حاول مرة أخرى.'],
};
const fail = code => { throw new Error(code); };

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(body));
}

async function readRaw(req, limit) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) fail('TOO_LARGE');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}

async function readJson(req, limit = 20000) {
  if (!String(req.headers['content-type'] || '').startsWith('application/json')) fail('BAD_INPUT');
  const raw = await readRaw(req, limit);
  try {
    const v = JSON.parse(raw.toString('utf8') || '{}');
    return v && typeof v === 'object' && !Array.isArray(v) ? v : fail('BAD_INPUT');
  } catch { return fail('BAD_INPUT'); }
}

async function auth(req) {
  const m = /^Bearer (.+)$/.exec(req.headers.authorization || '');
  const user = m && await sb.getUser(m[1]);
  return user || fail('UNAUTHORIZED');
}

const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, String(o[k]).slice(0, 2000)]));
const siteUrl = () => (process.env.SITE_URL || '').replace(/\/+$/, '');

async function handleWebhook(req, res, provider) {
  if (!provider.isReady()) fail('GATEWAY_NOT_CONNECTED');
  const raw = await readRaw(req, 100000);
  let ev;
  try { ev = provider.parseWebhook(raw, req.headers); }
  catch (error) {
    console.warn('Sha7nawy webhook parser failed', error && error.message);
    ev = { signatureValid: false };
  }
  const out = await sb.rpc('api_gateway_event', {
    provider: provider.name,
    signature_valid: ev.signatureValid === true,
    event_id: ev.eventId,
    event_name: ev.eventName,
    transaction_ref: ev.reference,
    order_id: ev.orderId,
    amount: ev.amount,
    currency: ev.currency,
    status: ev.status,
    provider_method: ev.method,
    wallet_number: ev.number,
    provider_transaction_id: ev.providerTransactionId || '',
    payload: ev.signatureValid === true ? ev.payload || {} : { rejected: true },
  });
  const status = out.result === 'invalid_signature' ? 401
    : ['missing_event_id','invalid_event','invalid_amount','invalid_event_data','mismatch'].includes(out.result) ? 400
    : out.result === 'unknown_transaction' ? 404 : 200;
  send(res, status, out);
}

async function syncGatewayStatus(uid, orderNo, order, provider) {
  if (!provider.isReady() || !order || order.payment_method !== 'sha7nawy' || order.payment_status !== 'pending') return order;
  try {
    const claim = await sb.rpc('api_gateway_check_claim', { user: uid, order_no: orderNo });
    if (!claim || claim.should_check !== true || !claim.transaction_ref) return order;

    const info = await provider.getPaymentInfo(claim.transaction_ref);
    if (!info || !info.reference || info.amount === undefined ||
        !info.currency || !info.method || !info.number || !info.status) return order;

    await sb.rpc('api_gateway_reconcile', {
      user: uid,
      order_no: orderNo,
      reference: info.reference,
      order_id: info.order_id || '',
      amount: String(info.amount),
      currency: info.currency,
      provider_method: info.method,
      wallet_number: info.number,
      status: info.status,
      provider_transaction_id: info.transaction_id || '',
    });
    return await sb.rpc('api_get_order', { user: uid, order_no: orderNo });
  } catch (error) {
    console.error('gateway status check failed', error && error.message);
    return order;
  }
}

async function uploadImage(req, admin) {
  const b = await readJson(req, 1500000);
  const buf = Buffer.from(String(b.data || ''), 'base64');
  const type = buf.subarray(0, 4).toString('hex') === '89504e47' ? ['png', 'image/png']
    : buf.subarray(0, 3).toString('hex') === 'ffd8ff' ? ['jpg', 'image/jpeg']
    : buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP' ? ['webp', 'image/webp'] : null;
  if (!type || buf.length > 1000000) fail('BAD_INPUT');
  await sb.rpc('admin_stats', { admin }); // تحقق من صلاحية المسؤول قبل الرفع
  const name = require('node:crypto').randomUUID() + '.' + type[0];
  const r = await sb.call('/storage/v1/object/store/' + name, { body: buf, headers: { 'Content-Type': type[1] } });
  if (!r.ok) fail('DB_ERROR');
  return { url: sb.url() + '/storage/v1/object/public/store/' + name };
}

function createHandler({ provider = sha7nawy } = {}) {
  return async function handler(req, res) {
    try {
      const u = new URL(req.url, 'http://x');
      const path = (u.searchParams.get('p') || u.pathname.replace(/^\/api\/?/, '')).replace(/\/+$/, '');
      const route = req.method + ' ' + path;

      if (route === 'GET config') {
        return send(res, 200, sb.configured()
          ? { configured: true, supabaseUrl: sb.url(), supabaseAnonKey: sb.anonKey() }
          : { configured: false });
      }
      if (!sb.configured()) fail('NOT_CONFIGURED');
      if (route === 'POST webhooks/sha7nawy') return await handleWebhook(req, res, provider);

      if (route === 'GET catalog') {
        const c = await sb.rpc('api_catalog', {});
        c.methods = {
          vodafone_cash: Boolean(c.settings.vodafone && c.settings.vodafone.enabled && c.settings.vodafone.wallet),
          sha7nawy: Boolean(c.settings.gateway && c.settings.gateway.enabled && provider.isLiveEnabled && provider.isLiveEnabled()),
        };
        return send(res, 200, c);
      }

      const user = await auth(req);
      const uid = user.id;
      const body = req.method === 'POST' && path !== 'admin/upload' ? await readJson(req) : {};

      // ===== العميل: معرّف المستخدم من الرمز الموثّق فقط =====
      const orderNo = body.order_no || u.searchParams.get('order_no') || '';
      const customer = {
        'GET me': () => sb.rpc('api_me', { user: uid, name: (user.user_metadata || {}).name || String(user.email || '').split('@')[0] }),
        'POST profile': () => sb.rpc('api_update_profile', { user: uid, ...pick(body, ['name']) }),
        'GET orders': () => sb.rpc('api_my_orders', { user: uid }),
        'GET order': async () => {
          const order = await sb.rpc('api_get_order', { user: uid, order_no: orderNo });
          return syncGatewayStatus(uid, orderNo, order, provider);
        },
        'POST orders': () => sb.rpc('api_create_order', { user: uid, ...pick(body, ['product_id', 'player_id', 'idempotency_key']) }),
        'POST orders/cancel': () => sb.rpc('api_cancel_order', { user: uid, order_no: orderNo }),
        'POST pay/vodafone': () => sb.rpc('api_submit_vodafone', { user: uid, ...pick(body, ['order_no', 'sender_phone', 'amount', 'ref']) }),
        'POST pay/gateway': async () => {
          if (!provider.isLiveEnabled || !provider.isLiveEnabled()) fail('GATEWAY_TEST_REQUIRED');
          if (!siteUrl()) fail('GATEWAY_NOT_CONNECTED');
          const walletMethod = String(body.wallet_method || '');
          const walletNumber = String(body.wallet_number || '').replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).replace(/\D/g, '');
          if (!['vf_cash', 'or_cash', 'et_cash'].includes(walletMethod)) fail('BAD_INPUT');
          if (!/^01[0125]\d{8}$/.test(walletNumber)) fail('BAD_PHONE');

          const s = await sb.rpc('api_gateway_start', {
            user: uid, order_no: orderNo, wallet_method: walletMethod, wallet_number: walletNumber,
          });
          if (s.transaction_ref) {
            return { reference: s.transaction_ref, amount: s.amount, currency: s.currency,
              wallet_method: s.wallet_method, wallet_number: s.wallet_number, message: s.provider_message || '' };
          }

          let made;
          try {
            made = await provider.createPayment({
              orderId: s.gateway_order_id, orderNo: s.order_no, paymentId: s.payment_id,
              amount: Number(s.amount), currency: s.currency, method: s.wallet_method,
              number: s.wallet_number, customerName: (user.user_metadata || {}).name || 'SH7NA Customer',
              customerEmail: user.email || '', description: 'SH7NA PUBG UC order ' + s.order_no,
              webhookUrl: siteUrl() + '/api/webhooks/sha7nawy',
            });
          } catch (e) {
            console.error('gateway create failed', e.code || e.message);
            if (e.message === 'GATEWAY_AMOUNT_LIMIT') fail('GATEWAY_AMOUNT_LIMIT');
            if (e.message === 'GATEWAY_CONFIG_ERROR') fail('GATEWAY_CONFIG_ERROR');
            fail('GATEWAY_ERROR');
          }
          if (!made || !made.transactionRef) fail('GATEWAY_ERROR');
          await sb.rpc('api_gateway_attach', {
            payment_id: s.payment_id,
            transaction_ref: made.transactionRef,
            provider_message: made.message || '',
            provider_transaction_id: made.providerTransactionId || '',
          });
          return { reference: made.transactionRef, amount: s.amount, currency: s.currency,
            wallet_method: s.wallet_method, wallet_number: s.wallet_number, message: made.message || '' };
        },
        'GET notifications': () => sb.rpc('api_notifications', { user: uid }),
        'POST notifications/read': () => sb.rpc('api_notifications_read', { user: uid }),
        'GET tickets': () => sb.rpc('api_my_tickets', { user: uid }),
        'POST tickets': () => sb.rpc('api_create_ticket', { user: uid, ...pick(body, ['order_no', 'message']) }),
        'POST account/delete': async () => {
          await sb.rpc('api_prepare_delete_account', { user: uid });
          const r = await sb.call('/auth/v1/admin/users/' + uid, { method: 'DELETE' });
          if (!r.ok) fail('DB_ERROR');
          return { ok: true };
        },
      };
      if (customer[route]) return send(res, 200, await customer[route]());

      // ===== الإدارة: قاعدة البيانات تتحقق من الصلاحية في كل دالة =====
      const q = k => u.searchParams.get(k) || '';
      const admin = {
        'GET admin/stats': () => sb.rpc('admin_stats', { admin: uid }),
        'GET admin/orders': () => sb.rpc('admin_orders', { admin: uid, q: q('q'), status: q('status') }),
        'GET admin/order': () => sb.rpc('admin_order', { admin: uid, order_no: q('order_no') }),
        'POST admin/order': () => sb.rpc('admin_order_action', { admin: uid, ...pick(body, ['order_no', 'action', 'note']) }),
        'GET admin/products': () => sb.rpc('admin_products', { admin: uid }),
        'POST admin/products': () => sb.rpc('admin_save_product', { admin: uid, product: body }),
        'GET admin/payments': () => sb.rpc('admin_payments', { admin: uid }),
        'GET admin/settings': async () => ({ settings: await sb.rpc('admin_settings', { admin: uid }), gateway: provider.status(),
          webhookUrl: siteUrl() ? siteUrl() + '/api/webhooks/sha7nawy' : '' }),
        'POST admin/settings': async () => {
          if (String(body.key) === 'gateway' && body.value && body.value.enabled === true &&
              (!provider.isLiveEnabled || !provider.isLiveEnabled())) fail('GATEWAY_TEST_REQUIRED');
          return sb.rpc('admin_save_setting', { admin: uid, key: String(body.key), value: body.value });
        },
        'GET admin/notifications': () => sb.rpc('admin_notifications', { admin: uid }),
        'POST admin/notifications': () => sb.rpc('admin_send_notification', { admin: uid, ...pick(body, ['title', 'body', 'request_key']) }),
        'GET admin/tickets': () => sb.rpc('admin_tickets', { admin: uid }),
        'POST admin/tickets': () => sb.rpc('admin_reply_ticket', { admin: uid, ...pick(body, ['id', 'reply']) }),
        'GET admin/log': () => sb.rpc('admin_log', { admin: uid }),
        'POST admin/upload': () => uploadImage(req, uid),
      };
      if (admin[route]) return send(res, 200, await admin[route]());
      fail('NOT_FOUND');
    } catch (e) {
      const known = ERRORS[e.message];
      if (!known) console.error(e);
      const [status, message] = known || ERRORS.DB_ERROR;
      send(res, status, { error: known ? e.message : 'DB_ERROR', message });
    }
  };
}

module.exports = { createHandler };
