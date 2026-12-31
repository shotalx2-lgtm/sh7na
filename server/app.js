'use strict';
const sb = require('./supabase');
const sha7nawy = require('./providers/sha7nawy');
const webPush = require('web-push');
const crypto = require('node:crypto');

const ERRORS = {
  NOT_CONFIGURED: [503, 'المتجر غير مربوط بقاعدة البيانات بعد.'],
  UNAUTHORIZED: [401, 'سجّل الدخول أولًا.'],
  NOT_ADMIN: [403, 'هذه الصفحة لصاحب المتجر فقط.'],
  NOT_FOUND: [404, 'العنصر غير موجود.'],
  BAD_INPUT: [400, 'البيانات المدخلة غير صحيحة.'],
  BAD_PLAYER_ID: [400, 'الـ Player ID يتكون من 8 إلى 12 رقمًا.'],
  BAD_PLAYER_NAME: [400, 'اسم حساب PUBG مطلوب، ويجب أن يكون من حرفين إلى 40 حرفًا.'],
  BAD_PHONE: [400, 'رقم المحفظة يجب أن يكون رقمًا مصريًا صحيحًا من 11 رقمًا.'],
  BAD_REF: [400, 'مرجع التحويل من 6 إلى 30 حرفًا أو رقمًا بدون مسافات.'],
  BAD_MESSAGE: [400, 'اكتب وصف المشكلة (5 أحرف على الأقل).'],
  AMOUNT_MISMATCH: [400, 'المبلغ لا يطابق سعر الطلب.'],
  REF_USED: [409, 'مرجع التحويل مستخدم في طلب آخر.'],
  PRODUCT_UNAVAILABLE: [409, 'هذه الباقة غير متاحة حاليًا.'],
  ORDERS_CLOSED: [409, 'استقبال الطلبات متوقف مؤقتًا.'],
  TOO_MANY_PENDING: [429, 'لديك طلبات كثيرة غير مدفوعة. أكملها أو ألغها أولًا.'],
  TOO_MANY: [429, 'محاولات كثيرة. حاول لاحقًا.'],
  PHONE_EXISTS: [409, 'هذا الرقم مرتبط بحساب بالفعل. جرّب تسجيل الدخول أو استعادة كلمة المرور.'],
  WEAK_PASSWORD: [400, 'كلمة المرور يجب أن تكون 10 أحرف على الأقل.'],
  AUTH_CREATE_FAILED: [502, 'تعذر إنشاء الحساب الآن. حاول لاحقًا.'],
  PHONE_LOGIN_DISABLED: [503, 'تم إنشاء الحساب، لكن تسجيل الدخول برقم الهاتف متوقف في إعدادات المصادقة. لا تعِد إنشاء الحساب؛ فعّل Phone في مزوّدي تسجيل الدخول ثم سجّل دخولك بنفس الرقم وكلمة المرور.'],
  AUTH_RATE_LIMITED: [429, 'محاولات كثيرة. انتظر قليلًا ثم حاول مرة أخرى.'],
  INVALID_LOGIN: [401, 'رقم الهاتف أو البريد أو كلمة المرور غير صحيحة.'],
  AUTH_RECOVERY_UNAVAILABLE: [503, 'خدمة استعادة الحساب غير متاحة الآن. حاول لاحقًا.'],
  INVALID_RECOVERY_CODE: [400, 'رمز الاستعادة غير صحيح أو انتهت صلاحيته. حاول مرة أخرى.'],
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
  GATEWAY_VALIDATION_ERROR: [422, 'بوابة الدفع رفضت بيانات العملية. راجع المبلغ ورقم المحفظة وطريقة الدفع، ثم حاول مرة أخرى.'],
  TOO_LARGE: [413, 'الملف أكبر من المسموح.'],
  DEVICE_UNAUTHORIZED: [401, 'رمز ربط الهاتف غير صحيح أو تم إلغاؤه.'],
  DEVICE_BAD_INPUT: [400, 'بيانات المزامنة غير صحيحة.'],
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
function normalizeAuthPhone(value) {
  const raw = String(value || '').trim().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632));
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0020')) digits = digits.slice(2);
  const phone = digits.startsWith('20') ? '+' + digits
    : digits.startsWith('0') && digits.length === 11 ? '+20' + digits.slice(1)
    : digits.length === 10 && digits.startsWith('1') ? '+20' + digits : '';
  if (!/^\+201[0125]\d{8}$/.test(phone)) fail('BAD_INPUT');
  return phone;
}
function authIp(req) {
  const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return String(req.headers['x-real-ip'] || forwarded || req.socket?.remoteAddress || 'unknown').slice(0, 128);
}
async function authGuard(req, action, identity) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!secret) fail('NOT_CONFIGURED');
  const hash = value => crypto.createHmac('sha256', secret).update(value).digest('hex');
  const result = await sb.rpc('api_auth_guard', {
    action,
    ip_hash: hash('ip:' + authIp(req)),
    identity_hash: hash(action + ':' + identity),
  });
  return Boolean(result && result.allowed === true);
}
let vapidReady = false;
async function ensureWebPushConfigured(pushClient = webPush) {
  if (vapidReady) return true;
  const cfg = await sb.rpc('api_push_server_config', {});
  if (!cfg || !cfg.public_key || !cfg.private_key || !cfg.subject) return false;
  pushClient.setVapidDetails(cfg.subject, cfg.public_key, cfg.private_key);
  vapidReady = true;
  return true;
}

async function sendPushSubscriptions(subscriptions, payload, pushClient = webPush) {
  if (!Array.isArray(subscriptions) || !subscriptions.length) return 0;
  try {
    if (!await ensureWebPushConfigured(pushClient)) return 0;
  } catch (error) {
    console.warn('Web Push is not configured', error && error.message);
    return 0;
  }
  let sent = 0;
  for (let i = 0; i < subscriptions.length; i += 20) {
    const batch = subscriptions.slice(i, i + 20);
    await Promise.all(batch.map(async item => {
      try {
        await pushClient.sendNotification({
          endpoint: item.endpoint,
          keys: { p256dh: item.p256dh, auth: item.auth },
        }, (()=>{const {ttl: _ttl=86400, ...message}=payload;return JSON.stringify(message)})(), { TTL: Number(payload.ttl)||86400, urgency: 'high' });
        sent++;
      } catch (error) {
        if (error && [404, 410].includes(error.statusCode)) {
          await sb.rpc('api_push_remove_endpoint', { endpoint: item.endpoint }).catch(() => {});
        } else {
          console.warn('Web Push delivery failed', error && (error.statusCode || error.message));
        }
      }
    }));
  }
  return sent;
}

async function pushUsers(userIds, kind, payload, pushClient = webPush) {
  const ids = [...new Set((userIds || []).filter(Boolean))];
  if (!ids.length) return 0;
  try {
    if (await sb.rpc('api_push_delivery_enabled', { kind }) !== true) return 0;
    const subscriptions = await sb.rpc('api_push_subscriptions_for_users', { user_ids: ids });
    return sendPushSubscriptions(subscriptions, payload, pushClient);
  } catch (error) {
    console.warn('Could not resolve Web Push subscribers', error && error.message);
    return 0;
  }
}

async function pushPaymentReference(reference, kind, payload, pushClient = webPush) {
  if (!reference) return 0;
  try {
    if (await sb.rpc('api_push_delivery_enabled', { kind }) !== true) return 0;
    const subscriptions = await sb.rpc('api_push_subscriptions_for_payment', { reference });
    return sendPushSubscriptions(subscriptions, payload, pushClient);
  } catch (error) {
    console.warn('Could not resolve payment Web Push subscribers', error && error.message);
    return 0;
  }
}

async function pushOrderChange(before, after, pushClient = webPush) {
  if (!before || !after || !before.customer_id || before.order_no !== after.order_no) return 0;
  const no = after.order_no;
  const url = '/result/' + encodeURIComponent(no);
  let kind = '', title = '', message = '';
  if (before.payment_status !== after.payment_status && after.payment_status === 'paid') {
    kind = 'paid'; title = 'تم تأكيد الدفع';
    message = 'تم تأكيد دفع طلبك ' + no + '. طلبك الآن في قائمة الشحن.';
  } else if (before.payment_status !== after.payment_status && after.payment_status === 'failed') {
    kind = 'problem'; title = 'تعذر تأكيد الدفع';
    message = 'لم تكتمل عملية الدفع للطلب ' + no + '. افتح طلبك لمعرفة التفاصيل.';
  } else if (before.shipping_status !== after.shipping_status && after.shipping_status === 'shipped') {
    kind = 'shipped'; title = 'تم شحن UC بنجاح';
    message = 'اكتمل شحن ' + after.uc + ' UC إلى حسابك. رقم الطلب ' + no + '.';
  } else if (before.order_state !== after.order_state && after.order_state === 'cancelled') {
    kind = 'cancelled'; title = 'تم إلغاء الطلب';
    message = 'تم إلغاء الطلب ' + no + '.';
  } else if (before.order_state !== after.order_state && ['review', 'rejected'].includes(after.order_state)) {
    kind = 'problem'; title = after.order_state === 'review' ? 'طلبك قيد المراجعة' : 'توجد مشكلة في طلبك';
    message = 'افتح الطلب ' + no + ' لمراجعة التفاصيل أو التواصل مع الدعم.';
  }
  if (!kind) return 0;
  return pushUsers([after.customer_id], kind, {
    title, body: message, url, tag: 'order-' + no + '-' + kind, type: kind,
  }, pushClient);
}


async function handleWebhook(req, res, provider, pushClient = webPush) {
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
  let pushCase = null;
  if (ev.eventName === 'transaction.completed') {
    if (out.result === 'accepted') pushCase = ['paid', 'تم تأكيد الدفع', 'تم تأكيد الدفع لعملية مرتبطة بطلبك. افتح طلباتك لمتابعة الشحن.'];
    else if (out.result === 'needs_review') pushCase = ['problem', 'طلبك قيد المراجعة', 'وصل تأكيد الدفع، والطلب يحتاج إلى مراجعة من الإدارة.'];
  } else if (ev.eventName === 'transaction.rejected' && out.result === 'accepted') {
    pushCase = ['problem', 'لم تكتمل عملية الدفع', 'أبلغتنا بوابة الدفع أن العملية لم تكتمل. راجع طلبك.'];
  }
  if (pushCase && ev.signatureValid === true) {
    await pushPaymentReference(ev.reference, pushCase[0], {
      title: pushCase[1], body: pushCase[2], url: '/orders',
      tag: 'payment-' + String(ev.reference).slice(0, 40), type: pushCase[0],
    }, pushClient);
  }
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

function createHandler({ provider = sha7nawy, pushClient = webPush } = {}) {
  return async function handler(req, res) {
    try {
      const u = new URL(req.url, 'http://x');
      const path = (u.searchParams.get('p') || u.pathname.replace(/^\/api\/?/, '')).replace(/\/+$/, '');
      const route = req.method + ' ' + path;

      if (route === 'GET config') {
        return send(res, 200, sb.configured()
          ? { configured: true, supabaseUrl: sb.url(), supabaseAnonKey: sb.anonKey(), siteUrl: siteUrl() || 'https://sh7na.vercel.app' }
          : { configured: false, siteUrl: siteUrl() || 'https://sh7na.vercel.app' });
      }
      if (!sb.configured()) fail('NOT_CONFIGURED');
      if (route === 'POST webhooks/sha7nawy') return await handleWebhook(req, res, provider, pushClient);

      if (route === 'POST auth/register') {
        const b = await readJson(req, 8000);
        const name = String(b.name || '').trim();
        const rawPhone = String(b.phone || '').trim().replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632));
        let digits = rawPhone.replace(/\D/g, '');
        if (digits.startsWith('0020')) digits = digits.slice(2);
        const phone = digits.startsWith('20') ? '+' + digits
          : digits.startsWith('0') && digits.length === 11 ? '+20' + digits.slice(1)
          : digits.length === 10 && digits.startsWith('1') ? '+20' + digits : '';
        const password = String(b.password || '');
        if (name.length < 2 || name.length > 60 || !/^\+201[0125]\d{8}$/.test(phone)) fail('BAD_INPUT');
        if (password.length < 10 || password.length > 128) fail('WEAK_PASSWORD');
        const secret = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
        if (!secret) fail('NOT_CONFIGURED');
        const ip = String(req.headers['x-real-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket?.remoteAddress || 'unknown').trim().slice(0, 128);
        const digest = value => crypto.createHmac('sha256', secret).update(value).digest('hex');
        const allowed = await sb.rpc('api_auth_signup_allowed', {
          ip_hash: digest('ip:' + ip),
          phone_hash: digest('phone:' + phone),
        });
        if (!allowed || allowed.allowed !== true) fail('TOO_MANY');
        const created = await sb.call('/auth/v1/admin/users', {
          body: { phone, password, phone_confirm: true, user_metadata: { name } },
        });
        if (!created.ok) {
          const detail = String(created.data?.code || created.data?.msg || created.data?.message || created.data?.error || '').toLowerCase();
          if (/phone_exists|user_already_exists|already registered/.test(detail)) fail('PHONE_EXISTS');
          if (/weak_password|password.*(short|weak)/.test(detail)) fail('WEAK_PASSWORD');
          console.warn('Phone account creation rejected', created.status, created.data?.code || created.data?.error_code || 'unknown');
          fail('AUTH_CREATE_FAILED');
        }
        return send(res, 201, { ok: true });
      }

      if (route === 'POST auth/login') {
        const b = await readJson(req, 8000);
        const identifier = String(b.identifier || b.email || b.phone || '').trim();
        const password = String(b.password || '');
        if (!identifier || !password || password.length > 128) fail('BAD_INPUT');
        const credentials = identifier.includes('@')
          ? { identity: 'email:' + identifier.toLowerCase(), payload: { email: identifier.toLowerCase(), password } }
          : (() => { const phone = normalizeAuthPhone(identifier); return { identity: 'phone:' + phone, payload: { phone, password } }; })();
        if (!await authGuard(req, 'login', credentials.identity)) fail('AUTH_RATE_LIMITED');
        const result = await sb.call('/auth/v1/token?grant_type=password', {
          body: credentials.payload,
          token: sb.anonKey(),
          headers: { apikey: sb.anonKey(), 'Content-Type': 'application/json' },
        });
        if (!result.ok) {
          const providerCode = String(result.data?.code || result.data?.error_code || result.data?.error || '').toLowerCase();
          if (result.status === 422 && providerCode === 'phone_provider_disabled') fail('PHONE_LOGIN_DISABLED');
          if ([400, 401, 404].includes(result.status)) fail('INVALID_LOGIN');
          if (result.status === 429) fail('AUTH_RATE_LIMITED');
          console.warn('Auth login provider failure', result.status, result.data?.code || result.data?.error_code || 'unknown');
          fail('AUTH_RECOVERY_UNAVAILABLE');
        }
        return send(res, 200, result.data);
      }

      if (route === 'POST auth/verify') {
        const b = await readJson(req, 8000);
        const phone = normalizeAuthPhone(b.phone);
        const code = String(b.token || '').trim();
        if (!/^\d{4,8}$/.test(code)) fail('BAD_INPUT');
        if (!await authGuard(req, 'verify', 'phone:' + phone)) fail('AUTH_RATE_LIMITED');
        const result = await sb.call('/auth/v1/verify', {
          body: { type: 'sms', phone, token: code },
          token: sb.anonKey(),
          headers: { apikey: sb.anonKey(), 'Content-Type': 'application/json' },
        });
        if (!result.ok) {
          if ([400, 401, 404].includes(result.status)) fail('INVALID_RECOVERY_CODE');
          if (result.status === 429) fail('AUTH_RATE_LIMITED');
          console.warn('Auth verification provider failure', result.status, result.data?.code || result.data?.error_code || 'unknown');
          fail('AUTH_RECOVERY_UNAVAILABLE');
        }
        return send(res, 200, result.data);
      }

      if (route === 'POST auth/recover') {
        const b = await readJson(req, 8000);
        const email = String(b.email || '').trim().toLowerCase();
        const rawPhone = String(b.phone || '').trim();
        let channel, identity, providerPath, payload;
        if (email) {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail('BAD_INPUT');
          channel = 'email'; identity = 'email:' + email;
          const redirect = new URL('/reset', siteUrl() || 'https://sh7na.vercel.app').toString();
          providerPath = '/auth/v1/recover?redirect_to=' + encodeURIComponent(redirect);
          payload = { email };
        } else if (rawPhone) {
          const phone = normalizeAuthPhone(rawPhone);
          channel = 'phone'; identity = 'phone:' + phone;
          providerPath = '/auth/v1/otp';
          payload = { phone, create_user: false };
        } else fail('BAD_INPUT');

        const allowed = await authGuard(req, 'recovery', identity);
        if (!allowed) return send(res, 200, { ok: true });
        let result;
        try {
          result = await sb.call(providerPath, {
            body: payload,
            token: sb.anonKey(),
            headers: { apikey: sb.anonKey(), 'Content-Type': 'application/json' },
          });
        } catch (error) {
          console.warn('Auth recovery provider unavailable', channel);
          fail('AUTH_RECOVERY_UNAVAILABLE');
        }
        if (result.status >= 500) {
          console.warn('Auth recovery provider failure', channel, result.status);
          fail('AUTH_RECOVERY_UNAVAILABLE');
        }
        return send(res, 200, { ok: true });
      }

      if (route === 'GET push/config') {
        const cfg = await sb.rpc('api_push_config', {});
        return send(res, 200, { enabled: Boolean(cfg && cfg.public_key), publicKey: cfg && cfg.public_key || '' });
      }

      if (route === 'GET catalog') {
        const c = await sb.rpc('api_catalog', {});
        c.methods = {
          vodafone_cash: Boolean(c.settings.vodafone && c.settings.vodafone.enabled && c.settings.vodafone.wallet),
          sha7nawy: Boolean(c.settings.gateway && c.settings.gateway.enabled && provider.isLiveEnabled && provider.isLiveEnabled()),
        };
        return send(res, 200, c);
      }

      if (route === 'POST payment-device/sync') {
        const bearer = /^Bearer (.+)$/.exec(req.headers.authorization || '');
        if (!bearer) fail('DEVICE_UNAUTHORIZED');
        const deviceBody = await readJson(req, 50000);
        const tokenHash = crypto.createHash('sha256').update(bearer[1]).digest('hex');
        return send(res, 200, await sb.rpc('api_payment_device_sync', {
          token_hash: tokenHash,
          events: Array.isArray(deviceBody.events) ? deviceBody.events : null,
        }));
      }

      const user = await auth(req);
      const uid = user.id;
      const body = req.method === 'POST' && path !== 'admin/upload' ? await readJson(req) : {};

      // ===== العميل: معرّف المستخدم من الرمز الموثّق فقط =====
      const orderNo = body.order_no || u.searchParams.get('order_no') || '';
      const customer = {
        'GET me': () => sb.rpc('api_me', { user: uid, name: (user.user_metadata || {}).name || String(user.email || '').split('@')[0] }),
        'POST push/subscribe': async () => {
          const sub = body.subscription || {};
          if (!sub.endpoint || !sub.keys || !sub.keys.p256dh || !sub.keys.auth) fail('BAD_INPUT');
          return sb.rpc('api_push_subscribe', {
            user: uid, endpoint: String(sub.endpoint),
            p256dh: String(sub.keys.p256dh), auth: String(sub.keys.auth),
            expiration_time: sub.expirationTime ? String(sub.expirationTime) : '',
            user_agent: String(req.headers['user-agent'] || '').slice(0, 300),
          });
        },
        'POST push/unsubscribe': () => sb.rpc('api_push_unsubscribe', {
          user: uid, endpoint: String(body.endpoint || ''),
        }),
        'POST profile': () => sb.rpc('api_update_profile', { user: uid, ...pick(body, ['name']) }),
        'GET orders': () => sb.rpc('api_my_orders', { user: uid }),
        'GET order': async () => {
          const order = await sb.rpc('api_get_order', { user: uid, order_no: orderNo });
          const latest = await syncGatewayStatus(uid, orderNo, order, provider);
          await pushOrderChange({ ...order, customer_id: uid }, { ...latest, customer_id: uid }, pushClient);
          return latest;
        },
        'POST orders': async () => {
          const order = await sb.rpc('api_create_order', { user: uid, ...pick(body, ['product_id', 'player_id', 'player_name', 'idempotency_key']) });
          await pushUsers([uid], 'created', {
            title: 'تم استلام طلبك', body: 'تم إنشاء الطلب ' + order.order_no + ' وهو الآن في انتظار الدفع.',
            url: '/result/' + encodeURIComponent(order.order_no), tag: 'order-' + order.order_no + '-created', type: 'created', sent_at: Date.now(), ttl: 90,
          }, pushClient);
          return order;
        },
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
            console.error('gateway create failed', e.code || e.message, { httpStatus: e.httpStatus || null, validationKeys: e.validationKeys || [], providerMessage: e.providerMessage || '' });
            if (e.message === 'GATEWAY_AMOUNT_LIMIT') fail('GATEWAY_AMOUNT_LIMIT');
            if (e.message === 'GATEWAY_CONFIG_ERROR') fail('GATEWAY_CONFIG_ERROR');
            if (e.message === 'GATEWAY_VALIDATION_ERROR') fail('GATEWAY_VALIDATION_ERROR');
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
        'POST admin/order': async () => {
          const before = await sb.rpc('admin_order', { admin: uid, order_no: body.order_no });
          const after = await sb.rpc('admin_order_action', { admin: uid, ...pick(body, ['order_no', 'action', 'note']) });
          await pushOrderChange(before, after, pushClient);
          return after;
        },
        'GET admin/products': () => sb.rpc('admin_products', { admin: uid }),
        'POST admin/products': () => sb.rpc('admin_save_product', { admin: uid, product: body }),
        'GET admin/sh7na-pay': () => sb.rpc('admin_sh7na_pay', { admin: uid }),
        'POST admin/sh7na-pay/device': async () => {
          const deviceName = String(body.device_name || 'هاتف محفظة شحنة').trim().slice(0, 80);
          const token = crypto.randomBytes(32).toString('base64url');
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
          const device = await sb.rpc('admin_register_payment_device', {
            admin: uid, device_name: deviceName, token_hash: tokenHash,
          });
          return { device, token };
        },
        'POST admin/sh7na-pay/revoke': () => sb.rpc('admin_revoke_payment_device', {
          admin: uid, device_id: String(body.device_id || ''),
        }),
        'GET admin/payments': () => sb.rpc('admin_payments', { admin: uid }),
        'GET admin/settings': async () => ({ settings: await sb.rpc('admin_settings', { admin: uid }), gateway: provider.status(),
          webhookUrl: siteUrl() ? siteUrl() + '/api/webhooks/sha7nawy' : '' }),
        'POST admin/settings': async () => {
          if (String(body.key) === 'gateway' && body.value && body.value.enabled === true &&
              (!provider.isLiveEnabled || !provider.isLiveEnabled())) fail('GATEWAY_TEST_REQUIRED');
          return sb.rpc('admin_save_setting', { admin: uid, key: String(body.key), value: body.value });
        },
        'GET admin/notifications': () => sb.rpc('admin_notifications', { admin: uid }),
        'POST admin/notifications': async () => {
          const result = await sb.rpc('admin_send_notification', { admin: uid, ...pick(body, ['title', 'body', 'request_key']) });
          if (result && result.ok && !result.duplicate) {
            const subscriptions = await sb.rpc('api_push_broadcast_subscriptions', {});
            await sendPushSubscriptions(subscriptions, {
              title: String(body.title || '').slice(0, 80),
              body: String(body.body || '').slice(0, 300),
              url: '/notifications', tag: 'announcement-' + result.campaign_id, type: 'announcement',
            }, pushClient);
          }
          return result;
        },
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
