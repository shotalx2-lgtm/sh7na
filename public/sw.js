/* SH7NA service worker: cache static assets and receive Web Push while the site is closed. */
const V='sh7na-web-4';
const A=['/','/style.css','/extra.css','/js/core.js','/js/app.js','/manifest.webmanifest','/assets/logo.png','/assets/uc.webp','/assets/uc-stack.webp','/assets/vodafone.jpg','/icons/icon-192.png','/icons/icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(A)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));

self.addEventListener('push',event=>{
  event.waitUntil((async()=>{
    let data={};
    try{data=event.data?event.data.json():{}}catch{data={body:event.data?.text()||''}}
    const openWindows=await clients.matchAll({type:'window',includeUncontrolled:true});
    if(openWindows.some(client=>client.visibilityState==='visible'))return;
    if(data.type==='created'&&(!Number.isFinite(Number(data.sent_at))||Date.now()-Number(data.sent_at)>120000))return;
    const title=String(data.title||'شحنة SH7NA').slice(0,100);
    const body=String(data.body||'لديك تحديث جديد في طلبك.').slice(0,300);
    const rawUrl=String(data.url||'/notifications');
    const url=rawUrl.startsWith('/')&&!rawUrl.startsWith('//')?rawUrl:'/notifications';
    await self.registration.showNotification(title,{
      body,icon:'/icons/icon-192.png',badge:'/icons/icon-192.png',
      lang:'ar',dir:'rtl',tag:String(data.tag||'sh7na-'+Date.now()).slice(0,100),
      data:{url}
    });
  })());
});

self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const raw=String(event.notification.data?.url||'/notifications');
  const target=new URL(raw.startsWith('/')&&!raw.startsWith('//')?raw:'/notifications',self.location.origin).href;
  event.waitUntil((async()=>{
    const windows=await clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows){
      if(new URL(client.url).origin===self.location.origin){
        if('navigate' in client)await client.navigate(target);
        return client.focus();
      }
    }
    return clients.openWindow(target);
  })());
});

self.addEventListener('fetch',e=>{const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname.startsWith('/admin'))return;
  // Network first so application code and pages update; cached assets are used only offline.
  e.respondWith(fetch(e.request).then(r=>{if(r.ok&&A.includes(u.pathname)){const c=r.clone();caches.open(V).then(x=>x.put(e.request,c))}return r})
    .catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match('/'):Response.error()))))});
