'use strict';
/* لوحة إدارة SH7NA — الصلاحيات تُفرض على الخادم وقاعدة البيانات، لا هنا */
const app=()=>$('#app');
const TABS=[['','الإحصائيات'],['orders','الطلبات'],['products','الباقات'],['payments','المدفوعات'],['sh7na-pay','SH7NA Pay'],['tickets','الدعم'],['notifications','الإشعارات'],['settings','الإعدادات'],['log','سجل الإدارة']];
const F={q:'',status:''};
const AR={created:'إنشاء الطلب',payment_status:'حالة الدفع',shipping_status:'حالة الشحن',order_state:'حالة الطلب',active:'نشط',customer:'العميل',gateway:'بوابة الدفع',system:'النظام',
  confirm_payment:'تأكيد دفع',reject_payment:'رفض دفع',start_preparing:'بدء التجهيز',confirm_shipment:'تأكيد الشحن',review:'تعليم للمراجعة',reject:'رفض طلب',cancel:'إلغاء طلب',reactivate:'إعادة تنشيط',mark_refunded:'تسجيل استرداد',save_product:'حفظ باقة',save_setting:'حفظ إعدادات',reply_ticket:'رد دعم',send_notification:'إرسال إشعار'};
const val=(f,v)=>!v?'-':f==='payment_status'?PAY[v]||v:f==='shipping_status'?SHIP[v]||v:f==='order_state'?({review:'قيد المراجعة',rejected:'مرفوض',cancelled:'ملغي'})[v]||AR[v]||v:(STATUS[v]||[])[0]||v;let N=0,CUR=null,PRODUCTS=[];
const shell=(tab,body)=>`<header class="ah"><div class="row"><img src="/assets/logo.png" alt="" width="40" height="40"><h2>إدارة SH7NA</h2></div><div class="row"><a class="pill" href="/">المتجر</a><button class="pill d" data-a="logout">${I('out',14)} خروج</button></div></header><nav class="tabs">${TABS.map(t=>`<a href="#${t[0]}" class="${t[0]===tab?'on':''}">${t[1]}</a>`).join('')}</nav>${body}`;
const table=(h,r)=>r.length?`<div class="tw2"><table><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead><tbody>${r.join('')}</tbody></table></div>`:`<div class="cd" style="text-align:center">لا توجد بيانات بعد.</div>`;
const td=a=>a.map(x=>`<td>${x}</td>`).join('');

function loginView(msg){app().innerHTML=`<div class="alog"><img class="al" src="/assets/logo.png" alt="SH7NA"><h1 style="text-align:center">لوحة الإدارة</h1>${msg?`<div class="warn">${esc(msg)}</div>`:''}<form data-f="login"><input name="email" type="email" placeholder="البريد الإلكتروني" required autocomplete="username" aria-label="البريد الإلكتروني"><input name="password" type="password" placeholder="كلمة المرور" required autocomplete="current-password" aria-label="كلمة المرور"><button class="btn g">دخول</button></form><a class="btn o" href="/" style="text-align:center;text-decoration:none">العودة للمتجر</a></div>`}

const VIEWS={
'':async()=>{const s=await api('admin/stats');return`<div class="stats">${[['إجمالي الطلبات',s.total],['طلبات آخر 24 ساعة',s.new],['طلبات مدفوعة',s.paid],['بانتظار المراجعة',s.to_review,'review'],['بانتظار الشحن',s.shipping],['طلبات مكتملة',s.completed],['ملغاة ومرفوضة',s.cancelled],['رسائل دعم مفتوحة',s.open_tickets],['إجمالي المبيعات المدفوعة',E(s.sales)],['إجمالي المسترد',E(s.refunded)]].map(x=>`<div class="cd"><p>${x[0]}</p><b>${x[1]}</b></div>`).join('')}</div>`},
orders:async()=>{const l=await api(`admin/orders?q=${encodeURIComponent(F.q)}&status=${F.status}`);
  return`<form data-f="search" class="row filt"><input name="q" value="${esc(F.q)}" placeholder="رقم الطلب أو Player ID" aria-label="بحث"><select name="status" aria-label="الحالة"><option value="">كل الحالات</option>${Object.entries(STATUS).map(([k,v])=>`<option value="${k}" ${F.status===k?'selected':''}>${v[0]}</option>`).join('')}</select><button class="btn g">بحث</button></form>`+
  table(['رقم الطلب','التاريخ','الباقة','Player ID','المبلغ','الدفع','الشحن','الحالة',''],l.map(o=>`<tr>${td([`<b dir="ltr">${o.order_no}</b>`,D(o.created_at),`${o.uc} UC`,esc(o.player_id),E(o.price),PAY[o.payment_status],SHIP[o.shipping_status],badge(o.status),`<button class="pill" data-a="open" data-x="${o.order_no}">التفاصيل</button>`])}</tr>`))},
order:async no=>{const o=CUR=await api('admin/order?order_no='+encodeURIComponent(no));
  const b=(a,l,c='btn o')=>`<button class="${c}" data-a="act" data-x="${a}">${l}</button>`,open=['active','review'].includes(o.order_state);
  let acts='';
  if(o.payment_status==='under_review'&&o.payment_method==='vodafone_cash'&&open)acts+=b('confirm_payment','تأكيد وصول المبلغ','btn g')+b('reject_payment','رفض الدفع','btn o danger');
  if(o.payment_status==='paid'&&o.shipping_status==='not_started'&&o.order_state==='active')acts+=b('start_preparing','بدء تجهيز الشحن');
  if(o.payment_status==='paid'&&o.shipping_status!=='shipped'&&open)acts+=b('confirm_shipment','تم الشحن بنجاح','btn g');
  if(o.shipping_status!=='shipped'){if(o.order_state==='active')acts+=b('review','تعليم للمراجعة');if(open)acts+=b('reject','رفض الطلب','btn o danger')+b('cancel','إلغاء الطلب','btn o danger');if(o.order_state!=='active')acts+=b('reactivate','إعادة تنشيط الطلب')}
  if(o.payment_status==='paid'&&['cancelled','rejected'].includes(o.order_state))acts+=b('mark_refunded','تسجيل استرداد المبلغ');
  return`<a class="lk" href="#orders">${I('back',18)}كل الطلبات</a><div class="row sp"><h2 dir="ltr">${o.order_no}</h2>${badge(o.status)}</div><div class="cols"><div><div class="cd">${rows([['العميل',esc(o.customer_email||'حساب محذوف')],['الباقة',esc(o.product_name)],['كمية UC',o.uc],['Player ID',`${esc(o.player_id)} <button class="pill" data-a="copy" data-x="${esc(o.player_id)}">${I('copy',14)}</button>`],['اسم حساب PUBG',esc(o.player_name||'-')],['المبلغ',E(o.price)],['العملة',o.currency],['طريقة الدفع',METHOD[o.payment_method]||'-'],['حالة الدفع',PAY[o.payment_status]],['حالة الشحن',SHIP[o.shipping_status]],['تاريخ الطلب',D(o.created_at)],['وقت الدفع',D(o.paid_at)],['وقت الشحن',D(o.shipped_at)],['نفّذ الشحن',esc(o.shipped_by_name||'-')],o.customer_note&&['ملاحظة للعميل',esc(o.customer_note)]])}</div><div class="acts">${acts}</div></div><div><h3 class="sh">المدفوعات</h3>${table(['الطريقة','المرجع','من رقم','المبلغ','الحالة'],o.payments.map(p=>`<tr>${td([(p.provider_method?({vf_cash:'فودافون كاش',or_cash:'أورنج كاش',et_cash:'اتصالات كاش'})[p.provider_method]:METHOD[p.method])||METHOD[p.method]||p.method,esc(p.transaction_ref||'-'),esc(p.sender_phone||'-'),E(p.amount),PAY[p.status]||p.status])}</tr>`))}<h3 class="sh">سجل التغييرات</h3>${table(['الوقت','الحقل','من','إلى','بواسطة','ملاحظة'],o.history.map(h=>`<tr>${td([D(h.at),AR[h.field]||h.field,val(h.field,h.old),val(h.field,h.new),esc(AR[h.actor]||h.actor),esc(h.note||'')])}</tr>`))}</div></div>`},
products:async()=>{PRODUCTS=await api('admin/products');return`<button class="btn g narrow" data-a="product" data-x="">${I('plus',18)} إضافة باقة</button>`+table(['الترتيب','الاسم','UC','السعر','الحالة',''],PRODUCTS.map(p=>`<tr>${td([p.sort,esc(p.name),p.uc,E(p.price),p.active?'<b style="color:#22C55E">ظاهرة</b>':'<b style="color:#FF5C5C">مخفية</b>',`<button class="pill" data-a="product" data-x="${p.id}">تعديل</button> <button class="pill" data-a="visible" data-x="${p.id}">${p.active?'إخفاء':'تفعيل'}</button>`])}</tr>`))+`<div class="tip">تعديل السعر لا يغيّر الطلبات السابقة، فكل طلب يحتفظ بسعره وقت إنشائه.</div>`},
payments:async()=>{const d=await api('admin/payments');return`<h3 class="sh">المدفوعات</h3>`+table(['رقم العملية','رقم الطلب','الطريقة','المبلغ','العملة','الحالة','وقت الإنشاء','وقت الدفع','سبب الفشل'],d.payments.map(p=>`<tr>${td([esc(p.transaction_ref||p.id.slice(0,8)),`<button class="pill" data-a="open" data-x="${p.order_no}">${p.order_no}</button>`,(p.provider_method?({vf_cash:'فودافون كاش',or_cash:'أورنج كاش',et_cash:'اتصالات كاش'})[p.provider_method]:METHOD[p.method])||METHOD[p.method]||p.method,Number(p.amount).toFixed(2),p.currency,PAY[p.status]||p.status,D(p.created_at),D(p.paid_at),esc(p.failure_reason||'')])}</tr>`))+`<h3 class="sh">إشعارات البوابة (Webhooks)</h3>`+table(['الوقت','المعرّف','التوقيع','النتيجة','الطلب','البيانات'],d.webhooks.map(w=>`<tr>${td([D(w.created_at),esc(w.event_id||'-'),w.signature_valid?'صحيح':'غير صحيح',w.result,esc(w.order_no||'-'),`<details><summary>عرض</summary><pre dir="ltr">${esc(JSON.stringify(w.payload,null,1))}</pre></details>`])}</tr>`))},
'sh7na-pay':async()=>{
  const d=await api('admin/sh7na-pay'),s=d.summary||{},w=d.wallet||{};
  const deviceRows=(d.devices||[]).map(x=>`<tr>${td([
    esc(x.device_name),D(x.created_at),D(x.last_seen_at),D(x.last_sync_at),
    x.revoked_at?'<span class="stb">ملغي</span>':(x.last_seen_at&&Date.now()-new Date(x.last_seen_at).getTime()<5*60*1000?'<b style="color:#22C55E">متصل مؤخرًا</b>':'<b>غير متصل</b>'),
    x.revoked_at?'-':`<button class="pill danger" data-a="revoke-device" data-x="${x.id}">إلغاء الربط</button>`
  ])}</tr>`);
  const eventLabel={unmatched:'غير مطابق',matched_review:'مطابق ويحتاج مراجعة',ambiguous:'مطابقة غير مؤكدة',duplicate:'مكرر'};
  const eventRows=(d.events||[]).map(x=>`<tr>${td([
    D(x.occurred_at),E(x.amount),esc(x.transaction_ref||'-'),esc(x.sender_phone||'-'),
    esc(x.order_no||'-'),eventLabel[x.match_status]||x.match_status
  ])}</tr>`);
  const paymentRows=(d.payments||[]).map(x=>`<tr>${td([
    D(x.created_at),`<button class="pill" data-a="open" data-x="${x.order_no}">${x.order_no}</button>`,
    esc(x.player_id),E(x.amount),esc(x.transaction_ref||'-'),PAY[x.status]||x.status
  ])}</tr>`);
  return `<div class="stats">
    <div class="cd"><p>مدفوعات مؤكدة</p><b>${s.confirmed||0}</b></div>
    <div class="cd"><p>تحويلات قيد المراجعة</p><b>${s.pending||0}</b></div>
    <div class="cd"><p>إشعارات غير مطابقة</p><b>${s.unmatched_events||0}</b></div>
    <div class="cd"><p>مطابقات تحتاج مراجعة</p><b>${s.matched_review||0}</b></div>
  </div>
  <div class="cols" style="margin-top:14px">
    <div class="cd">
      <h3 class="sh">إعداد محفظة فودافون كاش</h3>
      <form data-f="setting" data-x="vodafone">
        <label class="fl2">رقم المحفظة<input name="wallet" inputmode="numeric" maxlength="11" class="ltr" value="${esc(w.wallet||'')}" required></label>
        <label class="fl2">اسم صاحب المحفظة<input name="owner" maxlength="60" value="${esc(w.owner||'')}"></label>
        <label class="row" style="margin-top:12px"><input type="checkbox" name="enabled" style="width:auto;margin:0" ${w.enabled?'checked':''}> تفعيل فودافون كاش في المتجر</label>
        <button class="btn g">حفظ إعدادات المحفظة</button>
      </form>
    </div>
    <div class="cd">
      <h3 class="sh">ربط هاتف المحفظة</h3>
      <p>بعد تجهيز وتثبيت تطبيق SH7NA Pay على هاتف المحفظة، سيرسل بيانات التحويل عند توفر الإنترنت. آخر مزامنة: <b>${D(d.last_sync_at)}</b></p>
      <p class="tip">البيانات القادمة من الهاتف لا تؤكد الدفع تلقائيًا. ستظل كل عملية بحاجة إلى مراجعة وصول المبلغ الفعلي للمحفظة.</p>
      <button class="btn g" data-a="create-device">إنشاء رمز ربط للهاتف</button>
    </div>
  </div>
  <h3 class="sh">الأجهزة المرتبطة</h3>
  ${table(['اسم الجهاز','تاريخ الربط','آخر ظهور','آخر مزامنة','الحالة',''],deviceRows)}
  <h3 class="sh">إشعارات التحويل المستلمة من الهاتف</h3>
  ${table(['وقت التحويل','المبلغ','مرجع العملية','رقم المرسل','الطلب المحتمل','الحالة'],eventRows)}
  <h3 class="sh">مدفوعات فودافون كاش في شحنة</h3>
  ${table(['تاريخ التسجيل','رقم الطلب','Player ID','المبلغ','مرجع العميل','حالة الدفع'],paymentRows)}`;
},
tickets:async()=>{const l=await api('admin/tickets');return l.length?l.map(t=>`<div class="cd"><div class="row sp"><b>${t.order_no?`<button class="pill" data-a="open" data-x="${t.order_no}">${t.order_no}</button>`:'استفسار عام'}</b><span>${esc(t.email||'')} · ${D(t.created_at)}</span></div><p style="margin-top:8px">${esc(t.message)}</p>${t.reply?`<div class="tip">${esc(t.reply)}</div>`:`<form data-f="reply" data-x="${t.id}"><textarea name="reply" rows="2" required maxlength="2000" aria-label="الرد"></textarea><button class="btn o narrow">إرسال الرد</button></form>`}</div>`).join(''):'<div class="cd" style="text-align:center">لا توجد رسائل.</div>'},
notifications:async()=>{const d=await api('admin/notifications'),campaigns=d.campaigns||[];
  return`<div class="cd"><h3 class="sh">إرسال إشعار للعملاء</h3><p style="font-size:13px;color:var(--mu);margin-bottom:12px">سيظهر الإشعار داخل مركز الإشعارات لدى كل عميل لديه طلب سابق.</p><form data-f="notification"><label class="fl2">عنوان الإشعار<input name="title" maxlength="80" required placeholder="مثال: عرض جديد من شحنة"></label><label class="fl2">نص الإشعار<textarea name="body" rows="4" maxlength="500" required placeholder="اكتب الرسالة التي ستظهر للعملاء"></textarea></label><input type="hidden" name="request_key" value="${uuid()}"><div class="tip">عدد حسابات العملاء المستهدفة حاليًا: <b>${d.customer_count||0}</b></div><button class="btn g">إرسال الإشعار للجميع</button></form></div><h3 class="sh">سجل الإشعارات المرسلة</h3>`+
  table(['التاريخ','العنوان','الرسالة','عدد المستلمين'],campaigns.map(c=>`<tr>${td([D(c.created_at),esc(c.title),esc(c.body),c.recipient_count])}</tr>`))},
settings:async()=>{const d=await api('admin/settings'),s=d.settings,g=d.gateway;
  const inp=(n,l,v,x='')=>`<label class="fl2">${l}<input name="${n}" value="${esc(v||'')}" ${x}></label>`,chk=(n,l,v,disabled=false)=>`<label class="row" style="margin-top:12px"><input type="checkbox" name="${n}" style="width:auto;margin:0" ${v?'checked':''} ${disabled?'disabled':''}> ${l}</label>`;
  const box=(k,t,body)=>`<form class="cd" data-f="setting" data-x="${k}"><h3>${t}</h3>${body}<button class="btn g">حفظ</button></form>`;
  return`<div class="cols"><div>${box('store','المتجر والشعار',inp('name','اسم المتجر',s.store.name,'required maxlength="40"')+inp('logo_url','رابط الشعار (اتركه فارغًا للشعار الأصلي)',s.store.logo_url,'class="ltr"')+`<label class="fl2">أو ارفع صورة<input type="file" accept="image/png,image/jpeg,image/webp" data-up="logo_url"></label>`)}${box('support','بيانات الدعم',inp('phone','هاتف',s.support.phone,'class="ltr"')+inp('whatsapp','واتساب (بكود الدولة)',s.support.whatsapp,'class="ltr"')+inp('email','بريد',s.support.email,'type="email" class="ltr"'))}${box('site','الموقع',chk('accept_orders','استقبال طلبات جديدة',s.site.accept_orders)+inp('announcement','إعلان أعلى الصفحة الرئيسية (اتركه فارغًا لإخفائه)',s.site.announcement,'maxlength="200"'))}</div><div>${box('vodafone','فودافون كاش (تحويل يدوي)',chk('enabled','مفعّل',s.vodafone.enabled)+inp('wallet','رقم المحفظة',s.vodafone.wallet,'inputmode="numeric" maxlength="11" class="ltr"')+inp('owner','اسم صاحب المحفظة',s.vodafone.owner,'maxlength="60"'))}${box('gateway','Sha7nawy Gate',`<div class="warn">${g.configured?(g.liveEnabled?'مفاتيح البوابة موجودة، والدفع الحقيقي مسموح بعد تفعيل المتجر.':'مفاتيح البوابة موجودة، لكن الدفع الحقيقي مقفول حتى اكتمال الاختبار.'): 'متغيرات مفاتيح البوابة غير مكتملة.'}</div>${!g.webhookImplemented?'<p class="tip">تم تفعيل التحقق الصارم من Webhook عبر HMAC-SHA256، مع فحص الطابع الزمني ومنع إعادة التسليم ومطابقة بيانات العملية المحفوظة.</p>':''}${chk('enabled','تفعيل البوابة',s.gateway.enabled,!g.liveEnabled)}<p style="font-size:13px;margin-top:10px">المفاتيح تبقى في متغيرات البيئة على الخادم. لا يمكن فتح الدفع الحقيقي قبل اختبار التكامل وتفعيل صلاحية الإصدار.</p>${d.webhookUrl?`<p dir="ltr" style="font-size:12px;word-break:break-all">${esc(d.webhookUrl)}</p>`:''}`)}${box('notifications','إشعارات العملاء داخل الموقع',[['created','إنشاء الطلب'],['paid','تأكيد الدفع'],['preparing','بدء التجهيز'],['shipped','إتمام الشحن'],['cancelled','الإلغاء'],['problem','وجود مشكلة']].map(x=>chk(x[0],x[1],s.notifications[x[0]])).join('')+'<p style="font-size:13px;margin-top:10px">لا توجد خدمة بريد أو رسائل SMS مربوطة.</p>')}</div></div>`},
log:async()=>table(['الوقت','المسؤول','العملية','العنصر','تفاصيل'],(await api('admin/log')).map(l=>`<tr>${td([D(l.created_at),esc(l.admin_name),AR[l.action]||l.action,esc(l.target||''),`<details><summary>عرض</summary><pre dir="ltr">${esc(JSON.stringify(l.data,null,1))}</pre></details>`])}</tr>`))};

async function render(){const n=++N;document.querySelectorAll('.sheet').forEach(e=>e.remove());
  if(!SESSION)return loginView();
  const [tab='',arg]=location.hash.slice(1).split('/');
  try{const h=await (VIEWS[tab]||VIEWS[''])(decodeURIComponent(arg||''));if(n===N)app().innerHTML=shell(tab==='order'?'orders':tab,h)}
  catch(e){if(n!==N)return;if(e.code==='UNAUTHORIZED')loginView('انتهت الجلسة. سجّل الدخول.');else if(e.code==='NOT_ADMIN'){setSession(null);loginView('هذا الحساب ليس لديه صلاحية الإدارة.')}else app().innerHTML=shell(tab,`<div class="cd">${esc(e.message)}<button class="btn o" data-a="reload">إعادة المحاولة</button></div>`)}}

async function shipDialog(o){const ok=await ask('هل أنت متأكد من إتمام الشحن؟','يرجى التأكد أنك أرسلت UC إلى حساب العميل بالفعل قبل تأكيد الطلب.','نعم، تم الشحن',`<div class="cd">${rows([['رقم الطلب',o.order_no],['Player ID',esc(o.player_id)],['كمية UC',o.uc],['اسم الباقة',esc(o.product_name)],['حالة الدفع',PAY[o.payment_status]]])}</div>`);return ok!==null}
const LABEL={confirm_payment:'تأكيد وصول المبلغ',reject_payment:'رفض الدفع',start_preparing:'بدء تجهيز الشحن',review:'تعليم الطلب للمراجعة',reject:'رفض الطلب',cancel:'إلغاء الطلب',reactivate:'إعادة تنشيط الطلب',mark_refunded:'تسجيل استرداد المبلغ'};
async function orderAction(a){const o=CUR;let note='';
  if(a==='confirm_shipment'){if(!await shipDialog(o))return}
  else{const need=['review','reject','cancel','reject_payment'].includes(a);
    const msg={confirm_payment:'تأكد من وصول المبلغ إلى المحفظة نفسها، لا من رسالة العميل فقط.',mark_refunded:'سجّل هذا بعد أن ترد المبلغ فعلًا خارج الموقع.'}[a]||'';
    const r=await ask(LABEL[a]+'؟',msg,'تأكيد',need?'<textarea rows="2" maxlength="300" placeholder="السبب (يظهر للعميل)" aria-label="السبب"></textarea>':'');
    if(r===null)return;if(need){if(!r)return toast('اكتب السبب','');note=r}}
  await api('admin/order',{order_no:o.order_no,action:a,note});toast('تم الحفظ',o.order_no,true);render()}
function productForm(p){const d=sheet(`<h2>${p?'تعديل الباقة':'باقة جديدة'}</h2><form data-f="product" data-x="${p?p.id:''}"><label class="fl2">الاسم<input name="name" value="${esc(p?.name||'')}" required maxlength="60"></label><label class="fl2">كمية UC<input name="uc" type="number" min="1" value="${p?.uc||''}" required></label><label class="fl2">السعر (ج.م)<input name="price" type="number" min="0.01" step="0.01" value="${p?.price||''}" required></label><label class="fl2">الترتيب<input name="sort" type="number" min="0" value="${p?p.sort:(Math.max(0,...PRODUCTS.map(x=>x.sort))+10)}"></label><label class="fl2">رابط الصورة (فارغ = الرسم الأصلي)<input name="image_url" class="ltr" value="${esc(p?.image_url||'')}"></label><label class="fl2">أو ارفع صورة<input type="file" accept="image/png,image/jpeg,image/webp" data-up="image_url"></label><label class="row" style="margin-top:12px"><input type="checkbox" name="active" style="width:auto;margin:0" ${!p||p.active?'checked':''}> ظاهرة للعملاء</label><button class="btn g">حفظ</button></form><button class="btn o" data-close>إلغاء</button>`);return d}

const busy=async(btn,fn)=>{if(btn?.disabled)return;if(btn)btn.disabled=true;try{await fn()}catch(e){toast('تعذر التنفيذ',e.message)}finally{if(btn)btn.disabled=false}};
const ACT={reload:()=>render(),copy:x=>copy(x),open:x=>location.hash='order/'+x,act:x=>orderAction(x),
  logout:async()=>{const t=await token();setSession(null);if(t)authCall('logout',undefined,'POST',t).catch(()=>{});loginView()},
  'create-device':async()=>{const ok=await ask('إنشاء رمز ربط للهاتف؟','سيظهر الرمز مرة واحدة فقط. احتفظ به داخل تطبيق الهاتف ولا ترسله لأي شخص.','إنشاء الرمز');if(ok===null)return;const r=await api('admin/sh7na-pay/device',{device_name:'هاتف محفظة شحنة'});sheet(`<h2>رمز ربط SH7NA Pay</h2><p class="tip">انسخ الرمز الآن؛ لن يظهر مرة أخرى. لا تشاركه مع أحد.</p><input class="ltr" readonly value="${esc(r.token)}"><button class="btn g" data-a="copy" data-x="${esc(r.token)}">نسخ الرمز</button><button class="btn o" data-close>إغلاق</button>`);toast('تم إنشاء رمز الربط','اربط الهاتف بالرمز الآن.',true)},
  'revoke-device':async x=>{const ok=await ask('إلغاء ربط الهاتف؟','سيتوقف هذا الجهاز عن إرسال أي بيانات جديدة.','إلغاء الربط');if(ok===null)return;await api('admin/sh7na-pay/revoke',{device_id:x});toast('تم إلغاء الربط','',true);render()},
  product:x=>productForm(PRODUCTS.find(p=>String(p.id)===x)),
  visible:async x=>{const p=PRODUCTS.find(q=>String(q.id)===x);await api('admin/products',{...p,active:!p.active});render()}};
const FORM={
  login:async d=>{setSession(await authBackend('login',{email:d.email,password:d.password}));await render()},
  search:async d=>{F.q=d.q;F.status=d.status;await render()},
  reply:async(d,f)=>{await api('admin/tickets',{id:f.dataset.x,reply:d.reply});render()},
  product:async(d,f)=>{await api('admin/products',{...d,id:f.dataset.x,active:!!d.active});toast('تم حفظ الباقة','',true);render()},
  notification:async(d)=>{const ok=await ask('إرسال الإشعار لجميع العملاء؟','سيصل إلى كل حساب لديه طلب سابق، ولا يمكن التراجع عن الإرسال.','إرسال الآن');if(ok===null)return;const r=await api('admin/notifications',{title:d.title,body:d.body,request_key:d.request_key});toast('تم إرسال الإشعار','وصل إلى '+(r.recipient_count||0)+' عميل.',true);render()},
  setting:async(d,f)=>{const v={};f.querySelectorAll('input[name]').forEach(i=>v[i.name]=i.type==='checkbox'?i.checked:i.value.trim());await api('admin/settings',{key:f.dataset.x,value:v});toast('تم الحفظ','',true);render()}};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&ACT[b.dataset.a])busy(b,async()=>ACT[b.dataset.a](b.dataset.x))});
document.addEventListener('submit',e=>{const f=e.target,h=FORM[f.dataset.f];if(!h)return;e.preventDefault();busy(e.submitter,()=>h(Object.fromEntries(new FormData(f)),f))});
document.addEventListener('change',e=>{const i=e.target;if(!i.dataset.up||!i.files[0])return;const file=i.files[0];
  if(file.size>1000000){i.value='';return toast('الصورة كبيرة','الحد الأقصى 1 ميجابايت.')}
  const r=new FileReader();r.onload=()=>busy(i,async()=>{const out=await api('admin/upload',{data:String(r.result).split(',')[1]});$(`input[name="${i.dataset.up}"]`,i.closest('form')).value=out.url;toast('تم رفع الصورة','اضغط حفظ لتطبيقها.',true)});r.readAsDataURL(file)});
addEventListener('hashchange',render);
document.documentElement.setAttribute('data-theme',store.get('sh7na.prefs',{}).th==='light'?'light':'dark');
render();
