'use strict';
// يبني مجلد dist: ينسخ public ويولّد صفحة لكل رابط مهم بعنوان ووصف خاص، مع robots.txt و sitemap.xml
const fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), dist = path.join(root, 'dist');
const site = (process.env.SITE_URL || '').replace(/\/+$/, '');
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(root, 'public'), dist, { recursive: true });
const shell = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const pages = {
  '': ['SH7NA – شحنة | شحن شدات ببجي موبايل UC', 'SH7NA – شحنة: اشحن شدات ببجي موبايل UC بالـ ID، وتابع حالة طلبك خطوة بخطوة.'],
  packages: ['باقات PUBG UC | SH7NA – شحنة', 'كل باقات شدات ببجي موبايل UC وأسعارها بالجنيه المصري.'],
  carry1st: ['معاينة Carry1st | SH7NA – شحنة', 'معاينة تجريبية لطريقة عرض الشراء عبر Carry1st داخل متجر شحنة.'],
  support: ['الدعم والتواصل | SH7NA – شحنة', 'أرسل مشكلتك برقم الطلب وتابع رد دعم SH7NA.'],
  help: ['مركز المساعدة | SH7NA – شحنة', 'إجابات عن Player ID والدفع ومدة الشحن.'],
  privacy: ['سياسة الخصوصية | SH7NA – شحنة', 'ما البيانات التي يجمعها متجر SH7NA وكيف يستخدمها.'],
  terms: ['الشروط والأحكام | SH7NA – شحنة', 'شروط استخدام متجر SH7NA لشحن UC.'],
};
for (const [p, [title, desc]] of Object.entries(pages)) {
  let h = shell.replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
    .replace(/(name="description" content=")[^"]*/, `$1${desc}`)
    .replace(/(property="og:title" content=")[^"]*/, `$1${title}`)
    .replace(/(property="og:description" content=")[^"]*/, `$1${desc}`);
  if (site) h = h.replace('content="/icons/icon-512.png"', `content="${site}/icons/icon-512.png"`)
    .replace('</head>', `<link rel="canonical" href="${site}/${p}"><meta property="og:url" content="${site}/${p}"></head>`);
  fs.writeFileSync(path.join(dist, (p || 'index') + '.html'), h);
}
// الصفحات الداخلية الخاصة لا تُفهرس
fs.writeFileSync(path.join(dist, 'app.html'), shell.replace('</head>', '<meta name="robots" content="noindex"></head>'));
fs.writeFileSync(path.join(dist, 'robots.txt'), `User-agent: *\nDisallow: /admin\nDisallow: /api/\n${site ? `Sitemap: ${site}/sitemap.xml\n` : ''}`);
if (site) fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${Object.keys(pages).map(p => `<url><loc>${site}/${p}</loc></url>`).join('')}</urlset>\n`);
fs.copyFileSync(path.join(dist, 'app.html'), path.join(dist, '404.html'));
console.log('built dist/');
