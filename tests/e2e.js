'use strict';
// رحلة كاملة في متصفح حقيقي: عميل على الهاتف + صاحب المتجر على الكمبيوتر
const { chromium, devices } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs'), assert = require('node:assert/strict');
const BASE = 'http://localhost:4173', OUT = __dirname + '/shots';
const q = s => execFileSync('psql', ['-h','/tmp','-p','54329','-U','postgres','-d','postgres','-qtA'], { input: s }).toString().trim();
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch(), errors = [];
  const watch = p => { p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(m.text()); }); };
  const phone = await (await b.newContext({ ...devices['iPhone 13'] })).newPage(); watch(phone);
  const desk = await (await b.newContext({ viewport: { width: 1366, height: 850 } })).newPage(); watch(desk);
  const shot = async (p, n) => { await p.waitForTimeout(700); const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert.ok(w <= 1, n + ' horizontal overflow ' + w); await p.screenshot({ path: `${OUT}/${n}.png` }); };

  await phone.goto(BASE); await phone.locator('.pk').first().waitFor(); assert.equal(await phone.locator('.pk').count(), 9);
  await phone.locator('#sp').waitFor({ state: 'detached' }); await shot(phone, '01-home');
  await phone.locator('.pk').nth(3).click(); await phone.getByText('متابعة الشراء').waitFor(); await shot(phone, '02-package');
  await phone.getByText('متابعة الشراء').click();   // يتطلب حسابًا
  await phone.getByText('إنشاء حساب جديد').click();
  await phone.fill('[name=name]', 'أحمد'); await phone.fill('[name=email]', 'ui@test.local'); await phone.fill('[name=password]', 'password123');
  await phone.getByRole('button', { name: 'إنشاء الحساب' }).click();
  await phone.locator('#pid').fill('5123456789'); await shot(phone, '03-player-id');
  await phone.getByRole('button', { name: 'متابعة للمراجعة' }).click();
  await phone.locator('input[type=checkbox]').check(); await shot(phone, '04-review');
  await phone.getByRole('button', { name: 'تأكيد الطلب والانتقال للدفع' }).click();
  await phone.locator('.vcd').waitFor(); await shot(phone, '05-pay');
  const no = (await phone.url()).split('/').pop();
  await phone.fill('#ph', '01012345678'); await phone.fill('#am', '481.99'); await phone.fill('#rf', 'UIREF12345');
  await phone.getByRole('button', { name: 'إرسال بيانات الدفع' }).click();
  await phone.getByRole('heading', { name: 'قيد المراجعة' }).waitFor(); await shot(phone, '06-review-status');

  await desk.goto(BASE + '/admin');
  await desk.fill('[name=email]', 'boss@test.local'); await desk.fill('[name=password]', 'password123'); await desk.getByRole('button', { name: 'دخول' }).click();
  await desk.locator('.stats').waitFor(); await shot(desk, '07-admin-stats');
  for (const t of ['الباقات', 'المدفوعات', 'الدعم', 'الإعدادات', 'سجل الإدارة', 'الطلبات']) { await desk.locator('.tabs').getByText(t, { exact: true }).click(); await desk.waitForTimeout(350); if (t === 'الإعدادات') await shot(desk, '08-admin-settings'); }
  await desk.fill('[name=q]', '5123456789'); await desk.getByRole('button', { name: 'بحث' }).click(); await desk.waitForTimeout(400);
  await desk.locator(`[data-x="${no}"]`).click();
  await desk.getByRole('button', { name: 'تأكيد وصول المبلغ' }).waitFor();
  assert.equal(await desk.getByRole('button', { name: 'تم الشحن بنجاح' }).count(), 0, 'زر الشحن مخفي قبل الدفع');
  await desk.getByRole('button', { name: 'تأكيد وصول المبلغ' }).click(); await desk.getByRole('button', { name: 'تأكيد', exact: true }).click();
  await desk.getByRole('button', { name: 'تم الشحن بنجاح' }).waitFor();
  await phone.getByRole('heading', { name: 'تم تأكيد الدفع' }).waitFor({ timeout: 15000 });
  assert.equal(await phone.getByText('تم شحن UC بنجاح').count(), 0, 'لا نجاح شحن قبل تأكيد المسؤول'); await shot(phone, '09-paid-not-shipped');
  await desk.getByRole('button', { name: 'تم الشحن بنجاح' }).click();
  await desk.getByText('هل أنت متأكد من إتمام الشحن؟').waitFor(); await shot(desk, '10-ship-dialog');
  await desk.getByRole('button', { name: 'إلغاء', exact: true }).click(); assert.equal(q(`select shipping_status from orders where order_no='${no}'`), 'not_started');
  await desk.getByRole('button', { name: 'تم الشحن بنجاح' }).click(); await desk.getByRole('button', { name: 'نعم، تم الشحن' }).click();
  await desk.locator('.stb', { hasText: 'تم الشحن بنجاح' }).waitFor(); await shot(desk, '11-admin-shipped');
  await phone.locator('.dn2').waitFor({ timeout: 15000 }); await phone.waitForTimeout(2500); await shot(phone, '12-success');

  // كل صفحات العميل تفتح
  for (const [p, n] of [['/packages'],['/orders','13-orders'],['/profile','14-profile'],['/settings'],['/notifications','15-notifications'],['/support','16-support'],['/help'],['/privacy'],['/terms'],['/track'],['/forgot'],['/nope']]) {
    await phone.goto(BASE + p); await phone.locator('#app h2, #app .hz').first().waitFor(); await phone.waitForTimeout(300);
    assert.equal(await phone.getByText('إعادة المحاولة', { exact: true }).count(), 0, p);
    if (n) await shot(phone, n);
  }
  // كل الروابط الداخلية الظاهرة تؤدي لصفحة موجودة
  const links = new Set();
  for (const p of ['/', '/profile', '/support', '/orders']) { await phone.goto(BASE + p); await phone.waitForTimeout(500); for (const h of await phone.$$eval('a[href^="/"]', a => a.map(x => x.getAttribute('href')))) links.add(h); }
  for (const h of links) { await phone.goto(BASE + h); await phone.waitForTimeout(350); assert.ok(!/الرابط غير صحيح|العنصر غير موجود/.test(await phone.locator('body').innerText()), 'broken ' + h); }
  // زر الرجوع
  await phone.goto(BASE); await phone.locator('.pk').first().click(); await phone.getByRole('button', { name: 'رجوع' }).click(); await phone.locator('.pk').first().waitFor();
  await desk.goto(BASE); await desk.locator('.pk').first().waitFor(); await desk.locator('#sp').waitFor({ state: 'detached' }).catch(() => {}); await shot(desk, '17-desktop-home');
  // انقطاع الإنترنت
  await phone.goto(BASE); await phone.locator('.pk').first().waitFor(); await phone.evaluate(() => navigator.serviceWorker.ready);
  await phone.locator('.pk').first().click(); await phone.getByText('متابعة الشراء').click(); await phone.locator('#pid').fill('5123456789');
  await phone.getByRole('button', { name: 'متابعة للمراجعة' }).click(); await phone.locator('input[type=checkbox]').check();
  const before = q('select count(*) from orders');
  await phone.context().setOffline(true);
  await phone.getByRole('button', { name: 'تأكيد الطلب والانتقال للدفع' }).click(); await phone.getByText('لا يمكن إتمام العملية بدون إنترنت.').waitFor(); await shot(phone, '18-offline');
  assert.equal(q('select count(*) from orders'), before);
  await b.close();
  console.log('links checked:', links.size, '| errors:', errors.length ? errors : 'none');
})().catch(e => { console.error(e.message); process.exit(1); });
