/* يخزّن ملفات الواجهة فقط. لا يُخزَّن أي رد من /api أو من Supabase، ولا تعمل أي عملية بدون إنترنت. */
const V='sh7na-web-1';
const A=['/','/style.css','/extra.css','/js/core.js','/js/app.js','/manifest.webmanifest','/assets/logo.png','/assets/uc.webp','/assets/uc-stack.webp','/assets/vodafone.jpg','/icons/icon-192.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(A)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/admin'))return;
  // الشبكة أولًا حتى تصل التحديثات، والنسخة المخزنة عند انقطاع الاتصال فقط
  e.respondWith(fetch(e.request).then(r=>{if(r.ok&&A.includes(u.pathname)){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r})
    .catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match('/'):Response.error()))))});
