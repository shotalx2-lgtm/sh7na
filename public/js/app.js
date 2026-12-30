'use strict';
/* متجر SH7NA – واجهة العميل */
const S={cat:null,me:null,nl:null,seen:0,pid:'',playerName:'',pkg:null,key:null,pendingPassword:null,prefs:Object.assign({th:'dark',snd:true,nt:false,ids:''},store.get('sh7na.prefs',{})),push:null};
const savePrefs=()=>store.set('sh7na.prefs',S.prefs);
function theme(t){S.prefs.th=t;const r=document.documentElement;t==='system'?r.removeAttribute('data-theme'):r.setAttribute('data-theme',t);savePrefs()}
const app=()=>$('#app');
const storeName=()=>esc(S.cat?.settings?.store?.name||'شحنة');
const logo=()=>esc(S.cat?.settings?.store?.logo_url||'/assets/logo.png');

/* رسومات الباقات الأصلية */
const UCT='/assets/uc.webp',UCP='/assets/uc-stack.webp';
const ICN=q=>q<=60?0:q<=325?1:q<=660?2:q<=1800?3:q<=3850?4:5;
function ucA(p,k=1){if(p.image_url)return`<div class="ua" style="height:${80*k}px"><img src="${esc(p.image_url)}" alt="" loading="lazy" style="max-height:${76*k}px;max-width:100%"></div>`;
  const T=UCT,Q=UCP,L=[[[T,50,50,2,0,1]],[[T,64,50,2,0,1]],[[T,48,34,4,-8,1],[T,48,66,2,8,2]],[[T,40,22,6,-10,1],[T,40,78,6,10,1],[T,54,50,0,0,2]],[[Q,84,50,0,0,1]],[[Q,92,50,2,0,1],[T,38,16,0,-10,2],[T,38,84,0,10,2]]][ICN(p.uc)];
  const H=Math.max(...L.map(x=>x[3]+x[1]*(x[0]===Q?.82:.87)))*k+4;
  return`<div class="ua" style="height:${H}px;position:relative;width:100%;margin-bottom:2px">${L.map(x=>`<span style="position:absolute;display:block;left:${x[2]}%;bottom:${x[3]*k}px;width:${x[1]*k}px;transform:translateX(-50%) rotate(${x[4]}deg);z-index:${x[5]}"><img src="${x[0]}" alt="" style="display:block;width:100%;height:auto"></span>`).join('')}</div>`}

const HERO=`<svg viewBox="0 0 400 250" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><defs><linearGradient id="sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#020A3A"/><stop offset=".55" stop-color="#0636E8"/><stop offset="1" stop-color="#4D86FF"/></linearGradient><radialGradient id="sn"><stop offset="0" stop-color="#CFE0FF"/><stop offset="1" stop-color="#4D86FF" stop-opacity="0"/></radialGradient></defs><rect width="400" height="250" fill="url(#sk)"/><circle cx="290" cy="185" r="75" fill="url(#sn)"/>${[[40,30],[90,60],[150,22],[210,48],[260,20],[330,52],[372,28],[60,100],[20,70]].map((p,i)=>`<circle class="tw" style="animation-delay:${i*.35}s" cx="${p[0]}" cy="${p[1]}" r="1.6" fill="#fff"/>`).join('')}<g class="cl" style="animation-duration:26s"><ellipse cx="70" cy="105" rx="42" ry="9" fill="#fff" opacity=".14"/><ellipse cx="100" cy="98" rx="28" ry="8" fill="#fff" opacity=".14"/></g><g class="cl" style="animation-duration:38s;animation-delay:-14s"><ellipse cx="280" cy="70" rx="46" ry="9" fill="#fff" opacity=".1"/></g><polygon points="0,205 60,155 110,195 170,140 240,200 300,165 360,205 400,175 400,250 0,250" fill="#0A1A8C" opacity=".85"/><polygon points="0,228 70,190 130,224 200,185 280,228 340,200 400,228 400,250 0,250" fill="#030B3D"/><g transform="translate(100 52)"><g class="dr"><path d="M-40 28C-40-14 40-14 40 28Z" fill="#fff"/><path d="M-14 28C-12-9 12-9 14 28Z" fill="#FFD817"/><path d="M-40 28C-40-4-26-10-20-9-30 2-32 14-30 28Z" fill="#0038FF"/><path d="M40 28C40-4 26-10 20-9 30 2 32 14 30 28Z" fill="#0038FF"/><path d="M-40 28 -8 78M-14 28-4 78M14 28 4 78M40 28 8 78" stroke="#ffffffcc" stroke-width="1"/><rect x="-12" y="78" width="24" height="20" rx="3" fill="#FFD817" stroke="#0A1235" stroke-width="1.5"/><path d="M-12 88h24M0 78v20" stroke="#0A1235" stroke-width="1.5"/></g></g><g transform="translate(318 100)"><circle r="30" fill="none" stroke="#8DB2FF" stroke-width="2" stroke-dasharray="10 8" class="rot"/><circle r="16" fill="none" stroke="#fff" stroke-width="1.5" opacity=".85"/><path d="M0-42v15M0 27v15M-42 0h15M27 0h15" stroke="#8DB2FF" stroke-width="2.6" stroke-linecap="round"/><circle r="3.2" fill="#8DB2FF" class="pl"/></g>${[[205,150,0],[350,196,.8],[45,182,1.5]].map(c=>`<g transform="translate(${c[0]} ${c[1]})"><g class="cn" style="animation-delay:${c[2]}s"><circle r="12" fill="#FFD817" stroke="#B8920A" stroke-width="1.5"/><text y="3.5" text-anchor="middle" font-size="9" font-weight="900" fill="#0A1235" font-family="Tajawal,sans-serif">UC</text></g></g>`).join('')}</svg>`;

/* ---------- التنقل ---------- */
const TITLES={'':'شحن شدات ببجي موبايل UC',packages:'باقات PUBG UC',package:'تفاصيل الباقة',order:'إدخال Player ID',review:'مراجعة الطلب',pay:'الدفع',result:'نتيجة الدفع',track:'متابعة الطلب',orders:'طلباتي',login:'تسجيل الدخول',signup:'إنشاء حساب',forgot:'استعادة كلمة المرور',reset:'كلمة مرور جديدة','verify-phone':'تأكيد رقم الهاتف','verify-email':'تأكيد البريد الإلكتروني','finish-signup':'إكمال إنشاء الحساب',profile:'حسابي',settings:'الإعدادات',notifications:'الإشعارات',support:'الدعم والتواصل',help:'مركز المساعدة',privacy:'سياسة الخصوصية',terms:'الشروط والأحكام'};
const PRIVATE=['order','review','pay','result','track','orders','profile','settings','notifications'];
let NAV=0,POLL=0,depth=0;
const route=()=>location.pathname.split('/').filter(Boolean);
function go(path,replace){if(path!==location.pathname){history[replace?'replaceState':'pushState']({},'',path);if(!replace)depth++}render()}
const back=fallback=>depth>0?(depth--,history.back()):go(fallback,true);
const head=(t,fb='/')=>`<div class="row" style="margin-bottom:6px"><button class="lk" data-a="back" data-x="${fb}">${I('back',18)}رجوع</button><h2>${t}</h2></div>`;
const link=(to,label,cls='btn g')=>`<a class="${cls}" href="${to}" data-link>${label}</a>`;
const tip=t=>`<div class="tip">${I('info',16,'var(--ic)')} ${t}</div>`;
const jp=k=>{const N=['الطلب','الدفع','الحالة','النجاح'];return`<div class="jp"><div class="sg">${N.map((x,i)=>`<i class="${i<=k?'on':''}"></i>`).join('')}</div><div class="lb">${N.map((x,i)=>`<span class="${i===k?'on':''}">${x}</span>`).join('')}</div></div>`};
const loading=`<div style="padding-top:90px;text-align:center"><div class="spin"></div></div>`;
const problem=m=>`<div class="ne"><div class="ci">${I('alert',44,'var(--mu)')}</div><h3>${esc(m)}</h3><button class="btn g" data-a="reload">إعادة المحاولة</button>${link('/','العودة للرئيسية','btn o')}</div>`;

async function catalog(fresh){if(!S.cat||fresh){S.cat=await api('catalog')}return S.cat}
const product=id=>S.cat.products.find(p=>String(p.id)===String(id));

function accountBar(){return ''}
const hasAccount=()=>!!(SESSION?.email||SESSION?.phone);
function accountControl(){if(['login','signup','forgot','reset','verify-phone','verify-email','finish-signup'].includes(route()[0]))return '';const signed=hasAccount();return `<div class="hero-account"><a class="hero-account-trigger" href="${signed?'/profile':'/login'}" data-link >${I('user-round',15,'currentColor')}<span>${signed?'حسابي':'تسجيل الدخول'}</span></a></div>`}

async function render(){
  const n=++NAV;clearTimeout(POLL);const [page='',arg]=route();
  document.querySelectorAll('.sheet').forEach(e=>e.remove());
  document.documentElement.classList.remove('dn');
  document.title=(TITLES[page]||'الصفحة غير موجودة')+' | SH7NA – '+(S.cat?.settings?.store?.name||'شحنة');
  nav(page);
  if(PRIVATE.includes(page)&&!SESSION){
    try{await ensureGuestSession()}catch(e){return paint(n,head('تعذر تهيئة الحساب')+problem(e instanceof ApiError?e.message:'تعذر بدء جلسة الزائر.'))}
    if(n!==NAV)return;
  }
  const view=VIEWS[page];
  if(!view)return paint(n,head('الصفحة غير موجودة')+`<div class="ne"><h3>الرابط غير صحيح</h3>${link('/','العودة للرئيسية')}</div>`);
  document.documentElement.classList.add('sh7na-refreshing');
  try{if(!['privacy','terms'].includes(page))await catalog(false);paint(n,accountBar()+await view(arg,n))}
  catch(e){if(e.code==='UNAUTHORIZED'){sessionStorage.setItem('sh7na.next',location.pathname);go('/login',true)}else paint(n,head(TITLES[page]||'')+problem(e instanceof ApiError?e.message:'تعذر تحميل الصفحة.'))}
  finally{if(n===NAV)document.documentElement.classList.remove('sh7na-refreshing')}
}
function paint(n,html){if(n!==NAV||html===null)return;const y=scrollY,key=location.pathname,same=paint.k===key;paint.k=key;app().classList.toggle('na',same);app().innerHTML=html;scrollTo(0,same?y:0)}

const TB=[['/','home','الرئيسية'],['/orders','list','طلباتي'],['/profile','user','حسابي']];
function nav(page){const el=$('#nv'),i=page===''||page==='packages'?0:page==='orders'?1:page==='profile'?2:-1;
  if(i<0){el.className='';return}
  if(!el.firstChild)el.innerHTML=`<nav class="nb" aria-label="التنقل"><i class="ind"></i>${TB.map(t=>`<a href="${t[0]}" data-link><span class="ic">${I(t[1],24)}</span><em>${t[2]}</em></a>`).join('')}</nav>`;
  el.className='show';el.querySelectorAll('a').forEach((a,j)=>a.classList.toggle('on',j===i));el.querySelector('.ind').style.transform=`translateX(${-i*100}%)`}

/* ---------- الرئيسية والباقات ---------- */
const grid=()=>S.cat.products.length?`<div class="grid">${S.cat.products.map((p,i)=>`<a class="pk" href="/package/${p.id}" data-link style="animation-delay:${i*50}ms">${ucA(p)}<b>${p.uc}</b><span style="color:var(--mu);font-size:13px">UC</span><div class="pr">${E(p.price)}</div></a>`).join('')}</div>`:tip('لا توجد باقات متاحة حاليًا.');
const payLine=()=>{const m=S.cat.methods;return m.vodafone_cash&&m.sha7nawy?'فودافون كاش أو Sha7nawy Gate':m.sha7nawy?'Sha7nawy Gate':m.vodafone_cash?'فودافون كاش':'الدفع غير متاح حاليًا'};
const footer=()=>`<footer class="ftr">${link('/support','الدعم والتواصل','lk')}${link('/help','المساعدة','lk')}${link('/privacy','سياسة الخصوصية','lk')}${link('/terms','الشروط والأحكام','lk')}<p>SH7NA – ${storeName()}</p></footer>`;
const VIEWS={
'':async()=>{const u=(S.nl||[]).filter(x=>!x.read).length,a=S.cat.settings.site?.announcement;
  return`<div class="hz"><div class="hs">${HERO}</div><div class="hf"></div><div class="ht row sp"><div class="row"><img class="hlogo" src="${logo()}" alt="SH7NA"><div><p class="hero-greeting">${SESSION?'مرحبًا':'SH7NA'}</p><h2 class="hero-user-name">${SESSION?esc(S.me?.name||''):storeName()}</h2></div></div><div class="hero-head-actions"><a class="bell" href="/notifications" data-link aria-label="الإشعارات">${I('bell',22,'#fff')}${u?`<i class="dot">${u}</i>`:''}</a>${accountControl()}</div></div><div class="hb"><span class="chip">${I('check',14,'var(--oa)')} شحن بالـ ID</span><h1>ببجي موبايل</h1><p>اشحن UC · ${payLine()}</p></div></div><div class="developer-marquee" role="note" aria-label="مطور الموقع"><span class="developer-marquee-track"><span><img class="developer-mark" decoding="async" loading="eager" alt="شحنة ببجي" src="data:image/webp;base64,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" alt="" loading="lazy">✦ مطور الموقع <b>يــــــــــو ســــــــــف مـــــــــفــــــلـــــح</b></span><span aria-hidden="true"><img class="developer-mark" src="data:image/webp;base64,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" alt="">✦ مطور الموقع <b>يــــــــــو ســــــــــف مـــــــــفــــــلـــــح</b></span></span></div><div class="hero-payment-orbs" aria-label="وسائل الدفع المتاحة"><span class="hero-pay-orb vf"><img src="https://media.elbalad.news/2024/10/large/956/3/532.jpeg" alt="Vodafone Cash"></span><span class="hero-pay-orb or"><img src="https://media.egyin.com/ArticleUpload/2025/8/27/d348ecefc59798c34d2b_1816_120113.jpg" alt="Orange Cash"></span><span class="hero-pay-orb et"><img src="https://fastly.mwm-storage.mwmcdn.com/raw_files/ece7909b-4bd0-4bc8-a70a-3a1a1322ce29" alt="e& money"></span></div>
  ${a?`<div class="warn">${I('bell',16,'#FFB020')} ${esc(a)}</div>`:''}${tip('لا نطلب كلمة مرور حسابك أبدًا، الشحن بالـ ID فقط.')}<h3 class="sh">اختر باقة UC</h3>${grid()}
  ${footer()}`},
packages:async()=>head('باقات PUBG UC')+grid()+footer(),
package:async id=>{const p=product(id);if(!p)return head('تفاصيل الباقة')+problem('هذه الباقة غير متاحة.');
  return head('تفاصيل الباقة','/')+jp(0)+`<div class="cd package-art" style="text-align:center;padding:22px 16px">${ucA(p,1.4)}<div style="font:900 46px Tajawal;margin-top:12px;line-height:1.1">${p.uc}</div><div style="color:var(--mu);font-weight:800">UC · ببجي موبايل</div><p style="margin-top:14px">السعر النهائي</p><div class="yp" style="font-size:30px">${E(p.price)}</div></div><div class="cd">${rows([['الباقة',esc(p.name)],['طريقة الدفع',payLine()],['حالة التنفيذ','بعد تأكيد الدفع']])}</div>${link('/order/'+p.id,'متابعة الشراء')}`},
order:async id=>{const p=product(id);if(!p)return head('إدخال Player ID')+problem('هذه الباقة غير متاحة.');
  if(S.pkg!==p.id){S.pkg=p.id;S.key=uuid()}const v=S.pid||S.prefs.ids;S.pid=v;
  return head('بيانات الحساب','/package/'+p.id)+jp(0)+`<div class="cd row">${I('pubg',26,'var(--ic)')}<div><b>${p.uc} UC</b><p>${E(p.price)}</p></div></div><form data-f="pid"><label class="fl2" for="pid">Player ID</label><input id="pid" name="pid" class="big" value="${esc(v)}" placeholder="5123456789" inputmode="numeric" autocomplete="off" minlength="8" maxlength="12" pattern="[0-9]{8,12}" required data-digits><label class="fl2" for="player_name" style="margin-top:14px">اسم حساب PUBG داخل اللعبة</label><input id="player_name" name="player_name" class="big" value="${esc(S.playerName||'')}" placeholder="اكتب اسمك داخل ببجي" autocomplete="off" minlength="2" maxlength="40" required><label class="row" style="margin-top:12px"><input type="checkbox" name="save" style="width:auto;margin:0" checked> احفظ الـ ID للمرة القادمة</label><div class="warn">${I('alert',16,'#FFB020')} تأكد من الـ Player ID. الشحن المُرسل لحساب خاطئ لا يمكن نقله.</div>${tip('<b>أين أجد ID اللاعب؟</b><br>افتح اللعبة، اضغط على صورتك الشخصية، ثم انسخ رقم ID الظاهر تحت اسمك.')}<button class="btn g">متابعة للمراجعة</button></form>`},
review:async()=>{const p=product(S.pkg);if(!p||!S.pid||!S.playerName){go('/',true);return null}
  return head('مراجعة الطلب','/order/'+p.id)+jp(0)+`<div class="cd">${rows([['اللعبة','ببجي موبايل'],['الباقة',esc(p.name)],['كمية UC',p.uc+' UC'],['Player ID',esc(S.pid)],['اسم حساب PUBG',esc(S.playerName)],['السعر النهائي',`<span class="yp">${E(p.price)}</span>`]])}</div><form data-f="create"><label class="row" style="margin-top:12px"><input type="checkbox" style="width:auto;margin:0" required> أؤكد أن الـ ID صحيح ولا يمكن استرداد شحن أُرسل لحساب خاطئ</label><button class="btn g">تأكيد الطلب والانتقال للدفع</button></form>${link('/order/'+p.id,'تعديل البيانات','btn o')}`},
pay:async no=>{const o=await api('order?order_no='+encodeURIComponent(no));
  if(!['pending','failed'].includes(o.payment_status)||o.order_state!=='active'){go('/result/'+o.order_no,true);return null}
  const m=S.cat.methods;
  const charge=Math.round(Number(o.price));
  let h=head('الدفع','/orders')+jp(1)+`<div class="cd">${rows([['رقم الطلب',o.order_no],['الباقة',o.uc+' UC'],['سعر الباقة',`<span class="yp">${E(o.price)}</span>`],['المبلغ المطلوب عبر البوابة',`<span class="yp">${E(charge)}</span>`]])}</div>`;
  h+=`<div class="tip">بوابة Sha7nawy تقبل مبالغ صحيحة بالجنيه فقط. يتم تقريب السعر لأقرب جنيه، ويظهر مبلغ التحويل هنا قبل إنشاء العملية.</div>`;
  if(o.payment_status==='failed')h+=`<div class="warn">${I('alert',16,'#FFB020')} لم يتم تأكيد محاولة الدفع السابقة. راجع البيانات وأعد المحاولة.</div>`;
  if(m.sha7nawy){
    if(!Number.isSafeInteger(charge)||charge<5||charge>10000)h+=`<div class="warn">${I('alert',16,'#FFB020')} هذه الباقة خارج حد بوابة الدفع (من 5 إلى 10000 جنيه). اختر باقة أخرى أو تواصل مع الدعم.</div>`;
    else h+=`<h3 class="sh">اختر المحفظة التي ستدفع منها</h3><form data-f="gateway" data-x="${o.order_no}">
      <label class="fl2" for="wm">نوع المحفظة</label>
      <div class="pay-methods" role="radiogroup" aria-label="اختر شبكة المحفظة">
        <label class="pay-option vf"><input type="radio" name="wallet_method" value="vf_cash" required><span class="pay-mark vf-mark" aria-hidden="true"><img src="https://media.elbalad.news/2024/10/large/956/3/532.jpeg" alt="Vodafone Cash" loading="lazy"></span><span class="pay-copy"><b>فودافون كاش</b></span><i class="pay-check"></i></label>
        <label class="pay-option or"><input type="radio" name="wallet_method" value="or_cash" required><span class="pay-mark or-mark" aria-hidden="true"><img src="https://media.egyin.com/ArticleUpload/2025/8/27/d348ecefc59798c34d2b_1816_120113.jpg" alt="Orange Cash" loading="lazy"></span><span class="pay-copy"><b>أورنج كاش</b></span><i class="pay-check"></i></label>
        <label class="pay-option et"><input type="radio" name="wallet_method" value="et_cash" required><span class="pay-mark et-mark" aria-hidden="true"><img src="https://fastly.mwm-storage.mwmcdn.com/raw_files/ece7909b-4bd0-4bc8-a70a-3a1a1322ce29" alt="e& money" loading="lazy"></span><span class="pay-copy"><b>اتصالات كاش</b></span><i class="pay-check"></i></label>
      </div>
      <label class="fl2" for="wn">رقم المحفظة (11 رقمًا)</label>
      <input id="wn" name="wallet_number" type="tel" inputmode="numeric" maxlength="11" pattern="01[0125][0-9]{8}" placeholder="01xxxxxxxxx" autocomplete="tel" required data-digits class="ltr">
      <div class="warn">${I('shield',16,'#FFB020')} أدخل رقم المحفظة التي ستدفع منها. لا تدخل الرقم السري أو رمز OTP هنا مطلقًا.</div>
      <button class="btn g">${I('card',18)} إنشاء عملية الدفع</button>
    </form>`;
  }
  if(!m.sha7nawy)h+=`<div class="warn">${I('alert',16,'#FFB020')} الدفع غير متاح حاليًا. طلبك محفوظ ويمكنك الدفع لاحقًا من «طلباتي».</div>`;
  return h+link('/orders','إكمال لاحقًا','btn o')+`<button class="btn o danger" data-a="cancel" data-x="${o.order_no}">إلغاء الطلب</button>`},
/* صفحة النتيجة/المتابعة: تعرض ما في قاعدة البيانات فقط، ولا تعتبر العودة من البوابة دليلًا على الدفع */
result:async(no,n)=>{let o;try{o=await api('order?order_no='+encodeURIComponent(no));saveDeviceOrder(o)}catch(e){const cached=cachedDeviceOrder(no);if(cached)return archivedOrderView(cached);throw e}if(n!==NAV)return null;
  if(!['shipped','cancelled','rejected'].includes(o.status))scheduleOrderPoll(no,n,orderFingerprint(o));
  if(o.status==='shipped')return success(o);
  const T={awaiting_payment:[o.payment_status==='failed'?'لم يتم تأكيد الدفع':'في انتظار الدفع',o.payment_status==='failed'?'يمكنك إعادة المحاولة من الزر بالأسفل.':o.payment_method==='sha7nawy'?'ننتظر إشعار التأكيد من البوابة. العودة من صفحة الدفع لا تعني أن الدفع تم.':'لم يصلنا دفع لهذا الطلب بعد.'],
    review:['قيد المراجعة','نتحقق من طلبك. لا تحوّل المبلغ مرة أخرى.'],paid:['تم تأكيد الدفع','طلبك في قائمة الشحن. لم يتم الشحن بعد.'],preparing:['جارٍ تجهيز الشحن','نجهّز شحن UC إلى حسابك.'],cancelled:['تم إلغاء الطلب',''],rejected:['الطلب مرفوض','تواصل مع الدعم برقم الطلب.']}[o.status];
  const col=STATUS[o.status][1],bad=['cancelled','rejected'].includes(o.status);
  const gatewayPayment=(o.payments||[]).filter(p=>p.method==='sha7nawy').slice(-1)[0];
  const gatewayInfo=gatewayPayment?`<div class="cd"><h3 class="sh">تفاصيل الدفع عبر Sha7nawy Gate</h3>${rows([
    ['حالة العملية',gatewayPayment.status==='paid'?'تم تأكيد الدفع':gatewayPayment.status==='failed'?'لم تكتمل العملية':'في انتظار التأكيد'],
    ['رقم مرجع الدفع',gatewayPayment.transaction_ref||'قيد الإنشاء'],
    ['المحفظة',({vf_cash:'فودافون كاش',or_cash:'أورنج كاش',et_cash:'اتصالات كاش'})[gatewayPayment.provider_method]||'محفظة إلكترونية'],
    ['رقم المحفظة',gatewayPayment.sender_phone||'—'],
    ['مبلغ التحويل',E(gatewayPayment.amount)],
  ])}${gatewayPayment.provider_message?`<div class="tip">${esc(gatewayPayment.provider_message)}</div>`:gatewayPayment.status==='pending'?'<div class="tip">افتح تطبيق المحفظة واتبع تعليمات بوابة الدفع لإكمال العملية. لا تشارك الرقم السري أو OTP مع أي شخص.</div>':''}</div>`:'';
  return head('حالة الطلب','/orders')+jp(o.payment_status==='paid'?2:1)+`<div class="cd" style="text-align:center;padding:22px 16px">${bad?`<div class="fx" style="--fc:${col}"><i>${I('x',40,'#fff')}</i></div>`:`<div class="fx ${o.status==='awaiting_payment'?'fx-wait':''}" style="--fc:${col}"><i>${I(o.status==='paid'?'check':'clock',40,'#fff')}</i></div>`}<h2 style="margin-top:16px">${T[0]}</h2><p>${esc(o.customer_note||T[1])}</p>${o.status==='awaiting_payment'||o.status==='review'?'<p style="font-size:12px;color:var(--mu);margin-top:9px">يتم التحقق من الحالة تلقائيًا دون تحديث الصفحة.</p>':''}</div>${details(o)}${gatewayInfo}
  ${o.order_state==='active'&&['pending','failed'].includes(o.payment_status)?link('/pay/'+o.order_no,'الانتقال للدفع')+`<button class="btn o danger order-cancel" style="margin-top:10px" data-a="cancel" data-x="${o.order_no}">إلغاء الطلب</button>`:''}${link('/support?order='+o.order_no,'التواصل مع الدعم','btn o')}${link('/','العودة إلى المتجر','btn o')}`},
track:async()=>head('متابعة الطلب')+`<form data-f="track"><label class="fl2" for="on">رقم الطلب</label><input id="on" name="order_no" class="ltr" placeholder="SH7NA-100001" required><button class="btn g">عرض الحالة</button></form>${link('/orders','كل طلباتي','btn o')}`,
orders:async()=>{const remote=await api('orders');const l=mergeDeviceOrders(remote);return head('طلباتي')+(l.length?l.map(o=>`<div class="cd"><a class="row sp" href="/result/${o.order_no}" data-link style="color:inherit;text-decoration:none"><div><h3>${esc(o.product_name)}</h3><p><span class="yp">${E(o.price)}</span></p><p style="font-size:12px">${o.order_no} · ${D(o.created_at)}</p></div>${badge(o.status)}</a>${o.order_state==='active'&&['pending','failed'].includes(o.payment_status)?`<button class="btn o danger order-cancel" style="margin-top:12px;width:100%" data-a="cancel" data-x="${o.order_no}">إلغاء الطلب</button>`:''}</div>`).join(''):`<div class="cd" style="text-align:center">${I('list',36,'var(--mu)')}<p style="margin-top:8px">لا توجد طلبات بعد. اشحن لعبتك الأولى!</p>${link('/','عرض الباقات')}</div>`)+link('/track','متابعة طلب برقمه','btn o')},
notifications:async()=>{const all=await api('notifications');const L=all.filter(x=>['paid','shipped','cancelled','problem','support','announcement'].includes(x.type));S.nl=L;if(L.some(x=>!x.read))api('notifications/read',{}).catch(()=>{});
  const K={paid:['ok','check'],shipped:['ok','check'],cancelled:['err','x'],problem:['err','alert'],support:['info','help'],announcement:['info','bell']};
  return `<section class="notifications-page">${head('الإشعارات')}<div class="notifications-intro"><b>التنبيهات المهمة فقط</b><span>الدفع والشحن والمشكلات التي تحتاج انتباهك</span></div>`+(L.length?L.map(x=>{const k=K[x.type]||['info','bell'];return`<${x.order_no?`a href="/result/${x.order_no}" data-link`:'div'} class="nc k-${k[0]} ${x.read?'rd':''}"><div class="ni">${I(k[1],22,'var(--c)')}</div><div class="nb2"><h4>${esc(x.title)}</h4><p class="b">${esc(x.body)}</p><div class="nf"><span>${D(x.created_at)}</span></div></div></${x.order_no?'a':'div'}>`}).join(''):`<div class="ne"><div class="ci">${I('bell',44,'var(--mu)')}</div><h3>لا توجد إشعارات مهمة الآن</h3><p>سنخبرك عند تأكيد الدفع أو اكتمال الشحن أو وجود مشكلة.</p></div>`)+`</section>`},

/* ---------- الحساب ---------- */
login:async()=>hasAccount()?(go('/profile',true),null):legacyAuth('أهلاً بعودتك','سجّل الدخول برقم هاتفك وكلمة المرور',`<form class="legacy-auth-form" data-f="login"><label class="legacy-auth-label" for="identity">رقم الهاتف</label><input id="identity" name="identifier" type="text" inputmode="tel" placeholder="01xxxxxxxxx" aria-label="رقم الهاتف" autocomplete="username" required><label class="legacy-auth-label" for="pw">كلمة المرور</label><input id="pw" name="password" type="password" placeholder="كلمة المرور" autocomplete="current-password" required><div class="legacy-auth-note">تقدر تدخل بالبريد الإلكتروني القديم للحسابات المسجلة سابقًا.</div><div class="legacy-auth-forgot">${link('/forgot','نسيت كلمة المرور؟','lk')}</div><button class="btn g legacy-auth-submit">تسجيل الدخول</button></form><div class="legacy-auth-separator"><span>أو</span></div>${link('/signup','إنشاء حساب جديد','btn o legacy-auth-create')}${link('/','العودة للمتجر','lk legacy-auth-back')}`),
signup:async()=>hasAccount()?(go('/profile',true),null):legacyAuth('أنشئ حسابك','رقم هاتفك هو وسيلة الدخول الأساسية',`<form class="legacy-auth-form" data-f="signup"><label class="legacy-auth-label" for="nm">الاسم الشخصي</label><input id="nm" name="name" maxlength="60" placeholder="اكتب اسمك الشخصي" autocomplete="name" required><label class="legacy-auth-label" for="phone">رقم الهاتف المصري</label><input id="phone" name="phone" type="tel" inputmode="tel" maxlength="16" placeholder="01xxxxxxxxx" autocomplete="tel" required><label class="legacy-auth-label" for="pw">كلمة المرور</label><input id="pw" name="password" type="password" minlength="10" placeholder="10 أحرف على الأقل" autocomplete="new-password" required><label class="legacy-auth-label" for="pw2">تأكيد كلمة المرور</label><input id="pw2" name="confirm_password" type="password" minlength="10" placeholder="أعد كتابة كلمة المرور" autocomplete="new-password" required><div class="legacy-auth-note">أنشئ حسابك مباشرة برقم الهاتف وكلمة المرور، دون رسائل تحقق. استخدم رقمًا تملكه حتى تتمكن من استعادة حسابك لاحقًا.</div><button class="btn g legacy-auth-submit">إنشاء الحساب</button></form><div class="legacy-auth-account"><span>لديك حساب بالفعل؟</span>${link('/login','تسجيل الدخول','lk')}</div>${link('/','العودة للمتجر','lk legacy-auth-back')}`),
'verify-phone':async()=>{const phone=sessionStorage.getItem('sh7na.pendingPhone')||'';if(!phone){go('/signup',true);return null}const passFields=S.pendingPassword?'':'<label class="legacy-auth-label" for="pw">كلمة المرور</label><input id="pw" name="password" type="password" minlength="8" placeholder="8 أحرف على الأقل" autocomplete="new-password" required><label class="legacy-auth-label" for="pw2">تأكيد كلمة المرور</label><input id="pw2" name="confirm_password" type="password" minlength="8" placeholder="أعد كتابة كلمة المرور" autocomplete="new-password" required>';return legacyAuth('تأكيد رقم الهاتف','أدخل رمز التحقق المرسل إلى '+phone,`<form class="legacy-auth-form" data-f="verify-phone"><label class="legacy-auth-label" for="otp">رمز التأكيد</label><input id="otp" name="token" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="000000" autocomplete="one-time-code" required>${passFields}<button class="btn g legacy-auth-submit">تأكيد الرقم وإنشاء الحساب</button></form><button class="btn o legacy-auth-create" type="button" data-a="phone-resend">إعادة إرسال الرمز</button><div class="legacy-auth-note legacy-auth-note-muted">لو أعدت تحميل الصفحة، اكتب كلمة المرور هنا مرة أخرى لإكمال التسجيل.</div>${link('/signup','تغيير رقم الهاتف','lk legacy-auth-back')}`)},
'verify-email':async()=>legacyAuth('تأكيد البريد الإلكتروني','خطوة قديمة للحسابات السابقة',`<div class="legacy-auth-note legacy-auth-note-center">لو عندك حساب قديم بالبريد، افتح رسالة التأكيد من صندوق الوارد. التسجيل الجديد أصبح برقم الهاتف.</div>${link('/login','العودة لتسجيل الدخول','btn o legacy-auth-create')}`),
'finish-signup':async()=>SESSION?.email?legacyAuth('اختر كلمة المرور','أكمل حسابك القديم',`<form class="legacy-auth-form" data-f="finish-signup"><label class="legacy-auth-label" for="pw">كلمة المرور</label><input id="pw" name="password" type="password" minlength="8" placeholder="8 أحرف على الأقل" autocomplete="new-password" required><label class="legacy-auth-label" for="pw2">تأكيد كلمة المرور</label><input id="pw2" name="confirm_password" type="password" minlength="8" placeholder="أعد كتابة كلمة المرور" autocomplete="new-password" required><button class="btn g legacy-auth-submit">حفظ كلمة المرور</button></form>`):(go('/login',true),null),
forgot:async()=>legacyAuth('استعادة كلمة المرور','اكتب رقم هاتفك لإرسال رمز تغيير كلمة المرور',`<form class="legacy-auth-form" data-f="forgot"><label class="legacy-auth-label" for="recovery-identity">رقم الهاتف</label><input id="recovery-identity" name="identifier" type="text" inputmode="tel" placeholder="01xxxxxxxxx" autocomplete="username" required><div class="legacy-auth-note">يمكنك كتابة البريد الإلكتروني للحسابات القديمة، لكن استعادة البريد تعتمد على خدمة البريد.</div><button class="btn g legacy-auth-submit">إرسال رمز التحقق</button></form><div class="legacy-auth-account"><span>تذكرت كلمة المرور؟</span>${link('/login','تسجيل الدخول','lk')}</div>${link('/','العودة للمتجر','lk legacy-auth-back')}`),
reset:async()=>{const phone=sessionStorage.getItem('sh7na.recoveryPhone')||'';if(phone)return legacyAuth('تغيير كلمة المرور','أدخل رمز SMS ثم كلمة المرور الجديدة',`<form class="legacy-auth-form" data-f="reset"><label class="legacy-auth-label" for="otp">رمز التحقق المرسل إلى ${esc(phone)}</label><input id="otp" name="token" type="text" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" placeholder="000000" autocomplete="one-time-code" required><label class="legacy-auth-label" for="pw">كلمة المرور الجديدة</label><input id="pw" name="password" type="password" minlength="8" placeholder="8 أحرف على الأقل" autocomplete="new-password" required><label class="legacy-auth-label" for="pw2">تأكيد كلمة المرور</label><input id="pw2" name="confirm_password" type="password" minlength="8" placeholder="أعد كتابة كلمة المرور" autocomplete="new-password" required><button class="btn g legacy-auth-submit">تأكيد الرمز وتغيير كلمة المرور</button></form>`);return hasAccount()?legacyAuth('كلمة مرور جديدة','اختر كلمة مرور جديدة لا تقل عن 8 أحرف',`<form class="legacy-auth-form" data-f="reset"><label class="legacy-auth-label" for="pw">كلمة المرور الجديدة</label><input id="pw" name="password" type="password" minlength="8" placeholder="8 أحرف على الأقل" autocomplete="new-password" required><button class="btn g legacy-auth-submit">حفظ كلمة المرور</button></form>`):(go('/forgot',true),null)},
profile:async()=>{S.me=await api('me');return head('حسابي')+`<div class="cd row"><div class="logo" style="width:54px;height:54px;background:var(--s2)">${I('user',26)}</div><div><h3>${esc(S.me.name)}</h3><p>${hasAccount()?`حساب مسجل · ${esc(SESSION.phone||SESSION.email)}`:'حساب زائر · يمكنك إنشاء حساب لحفظ طلباتك'}</p></div></div><div class="cd" style="padding:4px 16px">${mr('list','طلباتي','/orders')}${mr('gear','الإعدادات','/settings')}${mr('help','الدعم والتواصل','/support')}${mr('info','مركز المساعدة','/help')}${mr('shield','سياسة الخصوصية','/privacy')}${mr('doc','الشروط والأحكام','/terms')}${S.me.is_admin?`<a class="mr" href="/admin">${I('lock',22,'var(--ic)')}<span style="flex:1">لوحة الإدارة</span>${I('fwd',18)}</a>`:''}</div><h3 class="sh">المظهر</h3><div class="row" style="margin-top:10px">${[['light','sun','عادي'],['dark','moon','داكن'],['system','phone','الجهاز']].map(t=>`<button class="opt themeb ${S.prefs.th===t[0]?'on':''}" data-a="theme" data-x="${t[0]}">${I(t[1],18)} ${t[2]}</button>`).join('')}</div><button class="btn o danger" data-a="logout">${I('out',18)} تسجيل الخروج</button>`},
settings:async()=>{S.me=S.me||await api('me');
  let pushPanel='';
  if('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window){
    try{
      const cfg=await api('push/config');
      const registration=await navigator.serviceWorker.ready;
      const subscription=await registration.pushManager.getSubscription();
      S.push={supported:true,configured:!!cfg.enabled,subscribed:!!subscription,permission:Notification.permission};
      if(subscription&&cfg.enabled)await api('push/subscribe',{subscription:subscription.toJSON()});
      pushPanel=cfg.enabled
        ?`<div class="cd"><div class="row sp"><div><h3>إشعارات حتى عند إغلاق الموقع</h3><p style="font-size:13px;color:var(--mu);margin-top:5px">استقبل تحديثات الطلبات والإعلانات على هاتفك حتى لو أغلقت المتصفح.</p></div>${I('bell',26,'var(--ic)')}</div>${subscription
          ?`<div class="row sp"><span class="stb" style="color:#22C55E;background:#22C55E22">مفعّلة على هذا الجهاز</span><button class="btn o" data-a="push-toggle" data-x="off">إيقاف</button></div>`
          :`<button class="btn g" data-a="push-toggle" data-x="on">تفعيل إشعارات الهاتف</button>${Notification.permission==='denied'?'<p class="tip">الإذن مرفوض من المتصفح. افتح إعدادات الموقع في Chrome واسمح بالإشعارات ثم ارجع هنا.</p>':''}`}</div>`
        :tip('خدمة إشعارات الهاتف غير مهيأة حاليًا.');
    }catch(e){S.push={supported:true,configured:false,subscribed:false,permission:Notification.permission};pushPanel=tip('تعذر تجهيز إشعارات الهاتف. حدّث الصفحة وحاول مرة أخرى.')}
  }else{S.push={supported:false};pushPanel=tip('هذا المتصفح لا يدعم إشعارات Push. على iPhone يجب تثبيت الموقع على الشاشة الرئيسية أولًا.')}
  const sw=(k,l,ic)=>`<button class="mr mrb" data-a="toggle" data-x="${k}" role="switch" aria-checked="${S.prefs[k]}">${I(ic,22,'var(--ic)')}<span style="flex:1">${l}</span><span class="sw ${S.prefs[k]?'on':''}"></span></button>`;
  return head('الإعدادات','/profile')+pushPanel+`<h3 class="sh">الملف الشخصي</h3><form data-f="profile"><label class="fl2" for="nm">الاسم</label><input id="nm" name="name" value="${esc(S.me.name)}" maxlength="60" required><button class="btn o">حفظ الاسم</button></form><h3 class="sh">التفضيلات</h3><div class="cd" style="padding:4px 16px">${sw('snd','المؤثرات الصوتية','vol')}${'Notification' in window?sw('nt','إشعارات المتصفح أثناء فتح الموقع','bell'):''}</div><button class="btn o install-app" data-a="install">${I('phone',18)} تثبيت الموقع</button><p class="tip install-help">على Android: افتح قائمة المتصفح واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». وعلى iPhone: من زر المشاركة في Safari اختر «إضافة إلى الشاشة الرئيسية».</p><h3 class="sh">المنطقة</h3><div class="cd">${rows([['الدولة','مصر'],['العملة','جنيه مصري (EGP)']])}</div><div class="tip">احتفظ بنفس المتصفح حتى تظل قادرًا على متابعة طلباتك.</div>`},

/* ---------- الدعم ---------- */
support:async()=>{const s=S.cat.settings.support||{},q=new URLSearchParams(location.search).get('order')||'';
  const contacts=[s.phone&&`<a class="mr" href="tel:${esc(s.phone)}">${I('phone',22,'var(--ic)')}<span style="flex:1">${esc(s.phone)}</span></a>`,s.whatsapp&&`<a class="mr" href="https://wa.me/${esc(String(s.whatsapp).replace(/\D/g,''))}" target="_blank" rel="noopener">${I('help',22,'var(--ic)')}<span style="flex:1">واتساب</span></a>`,s.email&&`<a class="mr" href="mailto:${esc(s.email)}">${I('doc',22,'var(--ic)')}<span style="flex:1">${esc(s.email)}</span></a>`].filter(Boolean).join('');
  let form='',list='';
  {const [orders,tickets]=await Promise.all([api('orders'),api('tickets')]);
    form=`<form data-f="ticket"><label class="fl2" for="to">رقم الطلب (اختياري)</label><select id="to" name="order_no"><option value="">بدون طلب محدد</option>${orders.map(o=>`<option value="${o.order_no}" ${o.order_no===q?'selected':''}>${o.order_no} · ${o.uc} UC · ${STATUS[o.status][0]}</option>`).join('')}</select><label class="fl2" for="msg">وصف المشكلة</label><textarea id="msg" name="message" rows="4" minlength="5" maxlength="2000" required></textarea><button class="btn g">إرسال</button></form>`;
    list=tickets.length?`<h3 class="sh">رسائلك</h3>${tickets.map(t=>`<div class="cd"><div class="row sp"><b>${t.order_no||'استفسار عام'}</b>${t.order_status?badge(t.order_status):''}</div><p style="margin-top:8px">${esc(t.message)}</p>${t.reply?`<div class="tip"><b>رد الدعم:</b> ${esc(t.reply)}</div>`:'<p style="font-size:12px;margin-top:8px">بانتظار الرد</p>'}</div>`).join('')}`:''}
  return head('الدعم والتواصل')+(contacts?`<div class="cd" style="padding:4px 16px">${contacts}</div>`:'')+form+list+link('/help','الأسئلة الشائعة','btn o')},
help:async()=>{const F=[['أين أجد الـ ID؟','تجده في الملف الشخصي داخل ببجي موبايل. انسخه والصقه بدل كتابته.'],['أرسلت الشحن إلى ID خاطئ','الشحن المُسلَّم لا يمكن نقله لحساب آخر. راجع الـ ID دائمًا قبل التأكيد.'],['متى يصل الـ UC؟','يبدأ تنفيذ طلبك بعد تأكيد الدفع. تابع الحالة من «طلباتي».'],['الدفع تم لكن الـ UC لم تصل','راجع حالة الطلب في «طلباتي»، وإن كانت «تم الشحن بنجاح» أعد فتح اللعبة. ولأي مشكلة أرسل رقم الطلب للدعم.'],['هل تطلبون كلمة مرور حسابي؟','لا، أبدًا. الشحن بالـ ID فقط، وأي جهة تطلب كلمة مرورك احتيال.']];return head('مركز المساعدة')+F.map(f=>`<details><summary>${f[0]}</summary><p>${f[1]}</p></details>`).join('')+link('/support','تواصل مع الدعم')},
privacy:async()=>head('سياسة الخصوصية')+await legal('privacy'),
terms:async()=>head('الشروط والأحكام')+await legal('terms')};

async function legal(n){const r=await fetch('/pages/'+n+'.html');if(!r.ok)throw new ApiError('NOT_FOUND','تعذر تحميل الصفحة.');return r.text()}
const mr=(ic,l,to)=>`<a class="mr" href="${to}" data-link>${I(ic,22,'var(--ic)')}<span style="flex:1">${l}</span>${I('fwd',18)}</a>`;
const auth=(t,sub,body)=>head(t)+`<section class="sh-auth"><div class="sh-auth-glow"></div><div class="sh-auth-brand"><img class="al" src="${logo()}" alt="SH7NA"><span>شحنة <b>SH7NA</b></span></div><p class="sh-auth-sub">${sub}</p><div class="sh-auth-panel">${body}</div><p class="sh-auth-foot">تجربة شحن أسهل وأسرع مع شحنة</p></section>`;
const legacyAuth=(t,sub,body)=>`<section class="legacy-auth"><img class="al" src="${logo()}" alt="SH7NA"><h1>${t}</h1><p class="legacy-auth-sub">${sub}</p>${body}</section>`;

/* أرشيف الطلبات المحلي: يحتفظ بنسخة على هذا المتصفح عبر تبديل الحسابات وتسجيل الخروج. */
const DEVICE_ORDERS_KEY='sh7na.device-orders.v1';
function deviceOrders(){return store.get(DEVICE_ORDERS_KEY,[]).filter(x=>x&&x.order_no)}
function saveDeviceOrder(o){if(!o||!o.order_no)return;const all=deviceOrders().filter(x=>x.order_no!==o.order_no);all.unshift(o);store.set(DEVICE_ORDERS_KEY,all.slice(0,100))}
function cachedDeviceOrder(no){return deviceOrders().find(x=>x.order_no===no)||null}
async function archiveAccountOrders(){try{const list=await api('orders');for(const item of list){try{saveDeviceOrder(await api('order?order_no='+encodeURIComponent(item.order_no)))}catch(e){saveDeviceOrder(item)}}}catch(e){}}
function mergeDeviceOrders(remote){const all=new Map(deviceOrders().map(o=>[o.order_no,o]));for(const o of remote||[]){saveDeviceOrder(o);all.set(o.order_no,{...all.get(o.order_no),...o})}return [...all.values()].sort((a,b)=>new Date(b.created_at||0)-new Date(a.created_at||0))}
function archivedOrderView(o){return head('تفاصيل الطلب')+tip('هذه نسخة محفوظة على هذا الجهاز. سجّل الدخول بالحساب الأصلي لتحديث الحالة مباشرة.')+details(o)+link('/orders','العودة إلى طلباتي','btn o')+link('/track','متابعة طلب برقم الطلب','btn o')}
function orderFingerprint(o){return JSON.stringify([o.status,o.payment_status,o.shipping_status,o.order_state,o.customer_note,(o.payments||[]).map(p=>[p.id,p.status,p.transaction_ref,p.provider_method,p.sender_phone,p.amount]),(o.history||[]).map(h=>[h.field,h.new,h.at])])}
function scheduleOrderPoll(no,n,baseline){POLL=setTimeout(async()=>{if(n!==NAV||!location.pathname.startsWith('/result/'))return;if(document.visibilityState==='hidden'){scheduleOrderPoll(no,n,baseline);return}try{const latest=await api('order?order_no='+encodeURIComponent(no));if(orderFingerprint(latest)!==baseline){render();return}}catch(e){}scheduleOrderPoll(no,n,baseline)},8000)}
const details=o=>`<div class="cd">${rows([['رقم الطلب',o.order_no],['الباقة',o.uc+' UC'],['Player ID',esc(o.player_id)],...(o.player_name?[['اسم حساب PUBG',esc(o.player_name)]]:[]),['المبلغ',`<span class="yp">${E(o.price)}</span>`],o.payment_method&&['طريقة الدفع',METHOD[o.payment_method]],['حالة الدفع',PAY[o.payment_status]],['حالة الشحن',SHIP[o.shipping_status]],['تاريخ الطلب',D(o.created_at)]])}</div><div class="cd"><h3 style="font-size:14px">سجل الطلب</h3><div class="tl">${(o.history||[]).map(h=>`<div class="on"><i>${I('check',13,'var(--oa)')}</i><span>${h.field==='created'?'تم إنشاء الطلب':h.field==='payment_status'?'الدفع: '+PAY[h.new]:h.field==='shipping_status'?'الشحن: '+SHIP[h.new]:'الطلب: '+({active:'نشط',review:'قيد المراجعة',rejected:'مرفوض',cancelled:'ملغي'})[h.new]}<small>${D(h.at)}</small></span></div>`).join('')}</div></div>`;

/* لا تظهر هذه الشاشة إلا بعد أن يؤكد المسؤول الشحن */
function success(o){document.documentElement.classList.add('dn');const seen=store.get('sh7na.done',[]);
  if(!seen.includes(o.order_no)){store.set('sh7na.done',[o.order_no,...seen].slice(0,50));playSnd();confetti()}
  return`<div class="dn2"><div class="dh"><img class="dhi" src="/assets/success-hero.jpg" alt="تم الشحن"><div class="dtop"><img src="${logo()}" alt=""><span>${storeName()}</span></div><div class="dtx"><div class="dck">${I('check',34,'#1A1300')}</div><b class="dti">تم شحن UC بنجاح</b><p class="dsb">اكتمل شحن طلبك إلى حسابك في ببجي موبايل</p></div></div><div class="dbd"><div class="dam"><span class="dq">${o.uc}</span><span class="du">UC</span><img src="${o.uc>=1800?UCP:UCT}" alt="" style="width:${o.uc>=1800?54:46}px"></div><p class="dal">قيمة الشحن</p>${details(o)}<a class="btn g" href="/" data-link>العودة إلى المتجر</a><a class="btn o2" href="/orders" data-link style="text-align:center">طلباتي</a></div></div>`}
function confetti(){for(let i=0;i<40;i++){const d=document.createElement('div');d.className='cf';d.style.cssText=`left:${Math.random()*100}%;background:${['#5B8CFF','#FFFFFF','#FFD817'][i%3]};animation-delay:${Math.random()*.6}s`;document.body.appendChild(d);setTimeout(()=>d.remove(),3000)}}
function playSnd(){if(!S.prefs.snd)return;new Audio('/assets/success.wav').play().catch(()=>{})}

/* ---------- الإشعارات ---------- */
async function pollNotifications(){if(!SESSION||document.visibilityState==='hidden'&&!S.prefs.nt)return;
  try{
    const all=await api('notifications'),ids=all.map(x=>Number(x.id)||0),max=ids.length?Math.max(...ids):0;
    const important=all.filter(x=>['paid','shipped','cancelled','problem','support','announcement'].includes(x.type));
    if(S.nl&&!document.hidden){
      const fresh=important.filter(x=>(Number(x.id)||0)>S.seen).reverse();
      for(const x of fresh){
        const msg=(x.title+' '+x.body).toLowerCase();
        const brand=msg.includes('فودافون')||msg.includes('vodafone')?'vodafone':msg.includes('اورنج')||msg.includes('orange')?'orange':msg.includes('اتصالات')||msg.includes('etisalat')||msg.includes('e&')?'etisalat':'';
        toast(x.title,x.body,x.type==='shipped'||x.type==='paid',brand);
      }
    }
    const first=!S.nl;S.nl=important;S.seen=max;if(first&&route().length===0)render()
  }catch(e){}}

/* ---------- الأحداث ---------- */
const busy=async(btn,fn)=>{if(btn?.disabled)return;if(btn)btn.disabled=true;
  try{await fn()}catch(e){const message=e instanceof ApiError?e.message:(typeof e?.message==='string'&&e.message.trim()?e.message:'حدث خطأ غير متوقع. حدّث الصفحة وحاول مرة أخرى.');console.warn('SH7NA action failed',e);toast('تعذر التنفيذ',message)}finally{if(btn)btn.disabled=false}};
const installNudge=document.createElement('button');installNudge.type='button';installNudge.className='sh7na-install-nudge';installNudge.hidden=true;installNudge.innerHTML='<span aria-hidden="true">'+I('phone',18,'#171100')+'</span><span>تثبيت الموقع</span>';document.body.append(installNudge);let installNudgeTimer=0,installEvt=null;installNudge.addEventListener('click',()=>busy(installNudge,()=>ACT.install()));addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;document.documentElement.classList.add('can-install');installNudge.hidden=false;installNudge.classList.add('show');clearTimeout(installNudgeTimer);installNudgeTimer=setTimeout(()=>{installNudge.hidden=true;installNudge.classList.remove('show')},10000)});addEventListener('appinstalled',()=>{installEvt=null;clearTimeout(installNudgeTimer);installNudge.hidden=true;installNudge.classList.remove('show');document.documentElement.classList.remove('can-install');toast('تم تثبيت الموقع','يمكنك فتح شحنة الآن من شاشة التطبيقات.',true)});
async function afterLogin(){S.me=await api('me');await archiveAccountOrders();S.nl=null;S.seen=0;pollNotifications();const n=sessionStorage.getItem('sh7na.next');sessionStorage.removeItem('sh7na.next');go(n&&n.startsWith('/')&&!n.startsWith('//')?n:'/',true);toast('مرحباً، '+(S.me.name||'بك'),'سعداء بعودتك إلى شحنة.',true)}
const ACT={
  back:x=>back(x),reload:()=>{S.cat=null;render()},theme:x=>{theme(x);render()},copy:x=>copy(x),
  'push-toggle':async mode=>{
    if(mode==='on'){
      if(!('serviceWorker' in navigator)||!('PushManager' in window)||!('Notification' in window))
        return toast('غير مدعوم','هذا المتصفح لا يدعم إشعارات الهاتف.');
      const permissionRequest=Notification.permission==='granted'?Promise.resolve('granted'):Notification.requestPermission();
      const cfg=await api('push/config');
      if(!cfg.enabled||!cfg.publicKey)throw new ApiError('PUSH_UNAVAILABLE','خدمة إشعارات الهاتف غير مهيأة.');
      const permission=await permissionRequest;
      if(permission!=='granted')return toast('لم يتم السماح بالإشعارات','اسمح بالإشعارات من إعدادات المتصفح ثم حاول مجددًا.');
      const registration=await navigator.serviceWorker.ready;
      let subscription=await registration.pushManager.getSubscription();
      if(!subscription)subscription=await registration.pushManager.subscribe({
        userVisibleOnly:true,
        applicationServerKey:(()=>{const b=cfg.publicKey.replace(/-/g,'+').replace(/_/g,'/');const raw=atob(b+'='.repeat((4-b.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0))})()
      });
      await api('push/subscribe',{subscription:subscription.toJSON()});
      toast('تم تفعيل الإشعارات','ستصلك التحديثات حتى عند إغلاق الموقع.',true);
      render();
    }else{
      const registration=await navigator.serviceWorker.ready;
      const subscription=await registration.pushManager.getSubscription();
      if(subscription){
        await api('push/unsubscribe',{endpoint:subscription.endpoint});
        await subscription.unsubscribe();
      }
      toast('تم إيقاف الإشعارات','لن تصلك إشعارات هذا الموقع على هذا الجهاز.',true);
      render();
    }
  },
  toggle:async k=>{if(k==='nt'&&!S.prefs.nt&&Notification.permission!=='granted'){if(await Notification.requestPermission()!=='granted')return toast('الإشعارات محظورة','فعّلها من إعدادات المتصفح.')}S.prefs[k]=!S.prefs[k];savePrefs();render()},
  install:async()=>{installNudge.hidden=true;installNudge.classList.remove('show');clearTimeout(installNudgeTimer);if(!installEvt)return toast('تثبيت الموقع','افتح قائمة المتصفح ⋮ ثم اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». على iPhone استخدم «مشاركة» ثم «إضافة إلى الشاشة الرئيسية».');const prompt=installEvt;installEvt=null;await prompt.prompt();const choice=await prompt.userChoice;if(choice?.outcome==='accepted')toast('تم طلب التثبيت','سيظهر شحنة ضمن تطبيقاتك بعد اكتمال الإضافة.',true)},
  logout:async()=>{const access=await token();void archiveAccountOrders();setSession(null);S.me=null;S.nl=null;S.seen=0;sessionStorage.removeItem('sh7na.pendingEmail');sessionStorage.removeItem('sh7na.pendingPhone');sessionStorage.removeItem('sh7na.recoveryPhone');S.pendingPassword=null;go('/',true);toast('تم تسجيل الخروج','طلباتك السابقة محفوظة على هذا الجهاز.',true);if(access)authCall('logout',{},'POST',access).catch(()=>{})},

  cancel:async no=>{if(!await ask('تأكيد إلغاء الطلب','هل أنت متأكد أنك تريد إلغاء هذا الطلب؟','نعم، ألغِ الطلب','<div class="cancel-warning"><b>تنبيه مهم</b><span>إذا كنت قد حوّلت المبلغ بالفعل، لا تُلغِ الطلب قبل التواصل مع الدعم.</span></div>', 'btn gold'))return;await api('orders/cancel',{order_no:no});toast('تم إلغاء الطلب','تم تحديث حالة الطلب بنجاح.',true);S.nl=null;render()},
  'resend-otp':async()=>{if(!S.otpEmail)return;await authCall('resend',{type:'signup',email:S.otpEmail});toast('تم','أعدنا إرسال رمز التحقق.',true)},
  'phone-resend':async()=>{const phone=sessionStorage.getItem('sh7na.pendingPhone');if(!phone)throw new ApiError('BAD_INPUT','ابدأ التسجيل من جديد.');await authCall('resend',{type:'phone_change',phone},'POST',await token());toast('تم إرسال الرمز','راجع رسائل SMS على هاتفك.',true)}};
async function completePhoneSignup(password){
  if(!SESSION)throw new ApiError('UNAUTHORIZED','انتهت جلسة التسجيل. ابدأ من جديد.');
  await authCall('user',{password},'PUT',await token());
  const refreshed=await authCall('token?grant_type=refresh_token',{refresh_token:SESSION.refresh_token});
  setSession(refreshed);
  sessionStorage.removeItem('sh7na.pendingPhone');
  S.pendingPassword=null;
  await afterLogin();
  toast('أهلًا بك في شحنة','تم تفعيل حسابك برقم الهاتف.',true);
}
const FORM={
  pid:async d=>{S.pid=d.pid;S.playerName=String(d.player_name||'').trim();if(S.playerName.length<2||S.playerName.length>40)throw new ApiError('BAD_INPUT','اكتب اسم حساب PUBG من 2 إلى 40 حرفًا.');if(d.save){S.prefs.ids=d.pid;savePrefs()}go('/review')},
  create:async()=>{await ensureGuestSession();const o=await api('orders',{product_id:S.pkg,player_id:S.pid,player_name:S.playerName,idempotency_key:S.key});saveDeviceOrder(o);try{saveDeviceOrder(await api('order?order_no='+encodeURIComponent(o.order_no)))}catch(e){}S.pkg=S.key=null;go('/pay/'+o.order_no,true)},
  vodafone:async(d,f)=>{await api('pay/vodafone',{...d,order_no:f.dataset.x});go('/result/'+f.dataset.x,true)},
  gateway:async(d,f)=>{await api('pay/gateway',{order_no:f.dataset.x,wallet_method:d.wallet_method,wallet_number:d.wallet_number});toast('تم إنشاء عملية الدفع','انتقلنا إلى تفاصيل العملية، وحالة الدفع تُحدّث بعد تحقق البوابة.',true);go('/result/'+f.dataset.x,true)},
  track:async d=>{let n=d.order_no.trim().toUpperCase();if(/^\d+$/.test(n))n='SH7NA-'+n;go('/result/'+encodeURIComponent(n))},
  login:async d=>{
    const id=String(d.identifier||'').trim();
    if(!id)throw new ApiError('BAD_INPUT','اكتب رقم الهاتف أو البريد القديم.');
    const credentials=id.includes('@')
      ?{email:id.toLowerCase(),password:d.password}
      :{phone:normalizeEgyptMobile(id),password:d.password};
    setSession(await authBackend('login',credentials));
    await afterLogin();
  },
  signup:async d=>{
    const name=String(d.name||'').trim(),phone=normalizeEgyptMobile(d.phone);
    const password=String(d.password||''),confirm=String(d.confirm_password||'');
    if(name.length<2||name.length>60)throw new ApiError('BAD_INPUT','اكتب اسمك الشخصي بشكل صحيح.');
    if(password.length<10)throw new ApiError('WEAK_PASSWORD','كلمة المرور يجب أن تكون 10 أحرف على الأقل.');
    if(password!==confirm)throw new ApiError('BAD_INPUT','كلمتا المرور غير متطابقتين.');
    let response;
    try {
      response=await fetch('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,phone,password}),cache:'no-store'});
    } catch(e) { throw new ApiError('OFFLINE','تعذر الاتصال. حاول مرة أخرى.'); }
    const result=await response.json().catch(()=>({}));
    if(!response.ok)throw new ApiError(result.error||'AUTH_CREATE_FAILED',result.message||'تعذر إنشاء الحساب الآن.');
    setSession(await authBackend('login',{phone,password}));
    await afterLogin();
  },
  'verify-phone':async d=>{
    const phone=sessionStorage.getItem('sh7na.pendingPhone')||'';
    if(!phone)throw new ApiError('BAD_INPUT','انتهت خطوة التسجيل. ابدأ من جديد.');
    const password=S.pendingPassword||String(d.password||'');
    if(password.length<8)throw new ApiError('BAD_INPUT','كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    if(!S.pendingPassword&&password!==String(d.confirm_password||''))throw new ApiError('BAD_INPUT','كلمتا المرور غير متطابقتين.');
    const verified=await authCall('verify',{type:'phone_change',phone,token:String(d.token||'').trim()});
    if(verified.access_token)setSession(verified);
    const user=await authCall('user',undefined,'GET',await token());
    if(user.phone!==phone||!user.phone_confirmed_at)throw new ApiError('PHONE_NOT_CONFIRMED','لم يتم تأكيد رقم الهاتف. راجع الرمز وحاول مرة أخرى.');
    await completePhoneSignup(password);
  },
  forgot:async d=>{
    const id=String(d.identifier||'').trim();
    if(!id)throw new ApiError('BAD_INPUT','اكتب رقم الهاتف أو البريد.');
    if(id.includes('@')){
      const email=id.toLowerCase();
      if(!(email.indexOf('@')>0&&email.lastIndexOf('.')>email.indexOf('@')+1&&!email.endsWith('.')))throw new ApiError('BAD_INPUT','اكتب بريدًا إلكترونيًا صحيحًا.');
      await authBackend('recover',{email});
      toast('تم استلام الطلب','إذا كان البريد مسجلًا فستصلك رسالة الاستعادة.',true);
      return;
    }
    const phone=normalizeEgyptMobile(id);
    await authBackend('recover',{phone});
    sessionStorage.setItem('sh7na.recoveryPhone',phone);
    go('/reset',true);
    toast('تم استلام الطلب','إذا كان الرقم مرتبطًا بحساب، فسيصلك رمز استعادة.',true);
  },
  'finish-signup':async(d,f)=>{if(String(d.password||'').length<8)throw new ApiError('BAD_INPUT','كلمة المرور يجب أن تكون 8 أحرف على الأقل.');if(d.password!==d.confirm_password)throw new ApiError('BAD_INPUT','كلمتا المرور غير متطابقتين.');await authCall('user',{password:d.password},'PUT',await token());const refreshed=await authCall('token?grant_type=refresh_token',{refresh_token:SESSION.refresh_token});setSession(refreshed);sessionStorage.removeItem('sh7na.pendingEmail');await afterLogin();toast('أهلًا بك في شحنة','تم تفعيل حسابك بنجاح.',true)},
  reset:async(d,f)=>{
    const phone=sessionStorage.getItem('sh7na.recoveryPhone')||'';
    if(phone){
      if(String(d.password||'').length<8)throw new ApiError('BAD_INPUT','كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
      if(d.password!==d.confirm_password)throw new ApiError('BAD_INPUT','كلمتا المرور غير متطابقتين.');
      const verified=await authBackend('verify',{phone,token:String(d.token||'').trim()});
      setSession(verified);
    }
    if(!hasAccount())throw new ApiError('UNAUTHORIZED','تحقق من رمز الهاتف أولًا.');
    if(String(d.password||'').length<8)throw new ApiError('BAD_INPUT','كلمة المرور يجب أن تكون 8 أحرف على الأقل.');
    await authCall('user',{password:d.password},'PUT',await token());
    const refreshed=await authCall('token?grant_type=refresh_token',{refresh_token:SESSION.refresh_token});
    setSession(refreshed);
    f.reset();
    sessionStorage.removeItem('sh7na.recoveryPhone');
    toast('تم تغيير كلمة المرور','تم تحديث كلمة المرور بنجاح.',true);
    await afterLogin();
  },
  profile:async d=>{await api('profile',d);S.me=null;toast('تم الحفظ','',true);render()},
  ticket:async d=>{await ensureGuestSession();await api('tickets',d);toast('وصلت رسالتك','سيظهر الرد هنا وفي الإشعارات.',true);render()}
};
document.addEventListener('click',e=>{
  const trigger=e.target.closest('[data-account-toggle]');
  if(trigger){const root=trigger.closest('.hero-account'),open=root.classList.toggle('is-open');trigger.setAttribute('aria-expanded',String(open));root.querySelector('.hero-account-panel').setAttribute('aria-hidden',String(!open));return}
  if(!e.target.closest('.hero-account'))document.querySelectorAll('.hero-account.is-open').forEach(root=>{root.classList.remove('is-open');root.querySelector('[data-account-toggle]')?.setAttribute('aria-expanded','false');root.querySelector('.hero-account-panel')?.setAttribute('aria-hidden','true')});
  const a=e.target.closest('a[data-link]');
  if(a&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey){e.preventDefault();const u=new URL(a.href);history.pushState({},'',u.pathname+u.search);depth++;render();return}
  const b=e.target.closest('[data-a]');if(b&&ACT[b.dataset.a])busy(b.tagName==='BUTTON'?b:null,async()=>ACT[b.dataset.a](b.dataset.x))});
document.addEventListener('submit',e=>{const f=e.target,h=FORM[f.dataset.f];if(!h)return;e.preventDefault();
  if(!navigator.onLine)return toast('لا يوجد اتصال','لا يمكن إتمام العملية بدون إنترنت.');
  busy(e.submitter,()=>h(Object.fromEntries(new FormData(f)),f))});
document.addEventListener('change',e=>{
  if(e.target.name==='wallet_method')document.querySelectorAll('.pay-option').forEach(card=>card.classList.toggle('selected',card.contains(e.target)&&e.target.checked));
});
document.addEventListener('input',e=>{if(e.target.matches('[data-digits]'))e.target.value=e.target.value.replace(/[٠-٩]/g,c=>c.charCodeAt(0)-1632).replace(/\D/g,'')});
addEventListener('popstate',render);
const offline=()=>$('#off').hidden=navigator.onLine;addEventListener('online',()=>{offline();render()});addEventListener('offline',offline);

(async function start(){theme(S.prefs.th);offline();
  const h=new URLSearchParams(location.hash.slice(1));
  if(h.get('access_token')){setSession(Object.fromEntries(h));const callbackPath=h.get('type')==='recovery'?'/reset':(h.get('type')==='signup'||h.get('type')==='email_change')?'/finish-signup':'/';history.replaceState({},'',callbackPath);try{const u=await authCall('user',undefined,'GET',SESSION.access_token);SESSION.email=u.email_confirmed_at?u.email||'':'';SESSION.phone=u.phone_confirmed_at?u.phone||'':'';store.set('sh7na.session',SESSION)}catch(e){setSession(null)}}
  else if(SESSION){try{const u=await authCall('user',undefined,'GET',await token());SESSION.email=u.email_confirmed_at?u.email||'':'';SESSION.phone=u.phone_confirmed_at?u.phone||'':'';store.set('sh7na.session',SESSION)}catch(e){setSession(null)}}
  if(SESSION)api('me').then(m=>{S.me=m;if(!route().length)render()}).catch(()=>{});
  await render();
  const sp=$('#sp');if(sp){sp.classList.add('out');setTimeout(()=>sp.remove(),350)}
  pollNotifications();setInterval(pollNotifications,20000);
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{})})();
