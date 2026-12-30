'use strict';

const DEMO_MODE = location.hostname.includes('sh7na-demo');
const DEMO_CATALOG = {
  products: [
    {id:'demo-60',name:'60 UC',uc:60,price:50,image_url:null},
    {id:'demo-325',name:'325 UC',uc:325,price:250,image_url:null},
    {id:'demo-660',name:'660 UC',uc:660,price:500,image_url:null},
    {id:'demo-1800',name:'1800 UC',uc:1800,price:1250,image_url:null},
    {id:'demo-3850',name:'3850 UC',uc:3850,price:2500,image_url:null},
    {id:'demo-8100',name:'8100 UC',uc:8100,price:5000,image_url:null},
    {id:'demo-16200',name:'16200 UC',uc:16200,price:10000,image_url:null},
    {id:'demo-24300',name:'24300 UC',uc:24300,price:15000,image_url:null},
    {id:'demo-32400',name:'32400 UC',uc:32400,price:20000,image_url:null}
  ],
  methods:{vodafone_cash:true,sha7nawy:true,carry1st:false},
  settings:{
    store:{name:'شحنة',logo_url:'/assets/logo.png'},
    site:{announcement:'هذه نسخة تجريبية للمعاينة فقط. لا توجد عمليات دفع أو شحن حقيقية.'}
  }
};
/* أدوات مشتركة بين المتجر ولوحة الإدارة */
const P={home:'<path d="M3 11 12 3l9 8"/><path d="M5 10v10h14V10"/>',wallet:'<path d="M3 7a2 2 0 0 1 2-2h13v4"/><path d="M3 7v11a2 2 0 0 0 2 2h15V9H5a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r="1.2"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',card:'<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="M2.5 10h19M6 15h4"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',pin:'<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',check:'<path d="M4 12.5 9.5 18 20 6"/>',plus:'<path d="M12 5v14M5 12h14"/>',swap:'<path d="M7 4 3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>',back:'<path d="m9 5 7 7-7 7"/>',fwd:'<path d="m15 5-7 7 7 7"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/>',moon:'<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',phone:'<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',pubg:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',ff:'<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/>',tt:'<path d="M9 18V5l10-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',cod:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="M9 12l2 2 4-4"/>',rb:'<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><path d="m4 7.5 8 4.5 8-4.5M12 12v9"/>',ft:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',doc:'<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>'};
Object.assign(P,{list:'<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',bell:'<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21h4"/>',shield:'<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/>',lock:'<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',vol:'<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/>',out:'<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',coin:'<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5c-.5-1-1.5-1.5-2.5-1.5-1.5 0-2.5.8-2.5 2s1 1.7 2.5 2 2.5.8 2.5 2-1 2-2.5 2c-1 0-2-.5-2.5-1.5M12 6v2M12 16v2"/>'});
Object.assign(P,{x:'<path d="M6 6l12 12M18 6 6 18"/>',alert:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5h.01"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',upload:'<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',img:'<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 9"/>',refresh:'<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'});
const I=(n,z=22,c='currentColor')=>`<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]||''}</svg>`;
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const E=n=>DEMO_MODE?Number(n).toLocaleString('en-US',{maximumFractionDigits:2})+' ج.م (تجريبي)':Number(n).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})+' ج.م';
const D=d=>d?new Date(d).toLocaleString('ar-EG',{dateStyle:'medium',timeStyle:'short'}):'-';
const uuid=()=>crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,c=>(c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>c/4).toString(16));
const store={get(k,d){try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}},set(k,v){try{v===null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};

const STATUS={awaiting_payment:['في انتظار الدفع','#FFB020'],paid:['تم تأكيد الدفع','#4D86FF'],preparing:['جارٍ تجهيز الشحن','#4D86FF'],shipped:['تم الشحن بنجاح','#22C55E'],review:['قيد المراجعة','#FFB020'],rejected:['مرفوض','#FF5C5C'],cancelled:['ملغي','#FF5C5C']};
const PAY={pending:'لم يُدفع',under_review:'بانتظار التحقق',paid:'مؤكد',failed:'فشل',refunded:'مسترد'};
const SHIP={not_started:'لم يبدأ',preparing:'جارٍ التجهيز',shipped:'تم الشحن'};
const METHOD={vodafone_cash:'فودافون كاش',sha7nawy:'Sha7nawy Gate'};
const badge=s=>{const x=STATUS[s]||[s,'#97A2D6'];return`<span class="stb" style="color:${x[1]};background:${x[1]}22">${x[0]}</span>`};
const rows=a=>a.filter(Boolean).map(r=>`<div class="rw"><p>${r[0]}</p><b>${r[1]}</b></div>`).join('');

function readSession(){
  try {
    const saved=sessionStorage.getItem('sh7na.session');
    if(saved){const parsed=JSON.parse(saved);if(parsed&&parsed.access_token){if(!parsed.last_seen_at){parsed.last_seen_at=Date.now();try{sessionStorage.setItem('sh7na.session',JSON.stringify(parsed));}catch(e){}}return parsed;}}
  } catch(e) {}
  const legacy=store.get('sh7na.session',null);
  if(legacy&&legacy.access_token){
    legacy.last_seen_at=Date.now();
    try{sessionStorage.setItem('sh7na.session',JSON.stringify(legacy));}catch(e){}
    store.set('sh7na.session',null);
    return legacy;
  }
  return null;
}
let SESSION=readSession(),CONF=null;
async function config(){if(DEMO_MODE)return {configured:false,siteUrl:location.origin};if(!CONF){const r=await fetch('/api/config');CONF=await r.json()}return CONF}
function persistSession(){
  try{SESSION?sessionStorage.setItem('sh7na.session',JSON.stringify(SESSION)):sessionStorage.removeItem('sh7na.session');}catch(e){}
  store.set('sh7na.session',null);
}
function setSession(s){
  SESSION=s&&s.access_token?{
    access_token:s.access_token,refresh_token:s.refresh_token,
    expires_at:s.expires_at||Math.floor(Date.now()/1000)+(s.expires_in||3600),
    last_seen_at:Date.now(),
    email:(s.user&&s.user.email)||(SESSION&&SESSION.email)||'',
    phone:(s.user&&s.user.phone)||(SESSION&&SESSION.phone)||''
  }:null;
  persistSession();
}
class ApiError extends Error{constructor(code,msg){super(msg);this.code=code}}
function normalizeEgyptMobile(value){
  const raw=String(value||'').trim().replace(/[٠-٩]/g,d=>String(d.charCodeAt(0)-1632));
  let digits=raw.replace(/\D/g,'');
  if(digits.startsWith('0020'))digits=digits.slice(2);
  if(digits.startsWith('20'))digits='+'+digits;
  else if(digits.startsWith('0')&&digits.length===11)digits='+20'+digits.slice(1);
  else if(digits.length===10&&digits.startsWith('1'))digits='+20'+digits;
  if(!/^\+201[0125]\d{8}$/.test(digits))throw new ApiError('BAD_PHONE','اكتب رقم موبايل مصري صحيح يبدأ بـ 010 أو 011 أو 012 أو 015.');
  return digits;
}
async function authRedirect(path){
  const c=await config();
  const configured=String(c.siteUrl||'').trim();
  const localHost=['localhost','127.0.0.1','::1'].includes(location.hostname);
  const base=configured|| (localHost?'https://sh7na.vercel.app':location.origin);
  const target=new URL(path,base.endsWith('/')?base:base+'/');
  if(target.protocol!=='https:'&&!['localhost','127.0.0.1','::1'].includes(target.hostname))
    throw new ApiError('AUTH_REDIRECT','تعذر تجهيز رابط آمن لإكمال العملية.');
  return target.toString();
}
async function authBackend(path,body){
  if(DEMO_MODE)throw new ApiError('DEMO_ONLY','تسجيل الدخول غير متاح في النسخة التجريبية.');
  let r;
  try{r=await fetch('/api/auth/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{}),cache:'no-store'});}
  catch(e){throw new ApiError('OFFLINE','تعذر الاتصال. تأكد من الإنترنت.')}
  const d=await r.json().catch(()=>({}));
  if(!r.ok)throw new ApiError(d.error||'AUTH',d.message||'تعذر إتمام العملية. حاول مرة أخرى.');
  return d;
}
async function authCall(path,body,method='POST',token){if(DEMO_MODE)throw new ApiError('DEMO_ONLY','خدمات الحساب غير متاحة في النسخة التجريبية.');const c=await config();if(!c.configured)throw new ApiError('NOT_CONFIGURED','المتجر غير مربوط بقاعدة البيانات بعد.');
  let r;try{r=await fetch(c.supabaseUrl+'/auth/v1/'+path,{method,headers:{apikey:c.supabaseAnonKey,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body?JSON.stringify(body):undefined})}catch(e){throw new ApiError('OFFLINE','تعذر الاتصال. تأكد من الإنترنت.')}
  const d=await r.json().catch(()=>({}));
  if(!r.ok){
    const code=String(d.code||d.error_code||d.error||'').toLowerCase();
    const raw=[d.error_description,d.msg,d.message,d.error].filter(x=>typeof x==='string').join(' ').toLowerCase();
    const detail=code+' '+raw;
    const emailExists=/email_exists|user_already_exists|already registered|already been registered|email address has already/.test(detail);
    const phoneExists=/phone_exists|phone_already_exists|phone.*already/.test(detail);
    const emailRateLimited=/over_email_send_rate_limit|email rate limit|only request this after/.test(detail);
    const smsRateLimited=/over_sms_send_rate_limit|sms rate limit/.test(detail);
    const invalidCredentials=/invalid login|invalid_credentials/.test(detail);
    const unconfirmed=/not confirmed|email_not_confirmed|phone_not_confirmed/.test(detail);
    const weakPassword=/weak_password|password should|password is too short/.test(detail);
    const redirectRejected=/redirect|not allowed/.test(detail);
    const smsUnavailable=/sms_provider|sms.*not configured|sms.*not enabled|failed to send sms|sms.*disabled|phone.*not enabled|phone.*disabled|phone_provider_disabled|phone_signup_disabled|signup_disabled|missing twilio account sid|missing.*twilio.*(auth token|message service)|twilio.*not configured/.test(detail);
    const otpRejected=/otp_expired|otp_invalid|invalid_otp|otp.*expired|token.*(invalid|expired)|invalid.*token/.test(detail);
const phoneFlow=['user','verify','otp','resend'].includes(String(path).split('?')[0]);
    const retryAfter=Number(r.headers.get('retry-after')||0);
    const message=emailExists
      ?'هذا البريد مرتبط بحساب موجود بالفعل. سجّل الدخول بالحساب القديم أو استخدم استعادة كلمة المرور.'
      :phoneExists
        ?'رقم الهاتف مرتبط بحساب موجود بالفعل. سجّل الدخول بهذا الرقم بدل إنشاء حساب جديد.'
        :emailRateLimited
          ?'خدمة البريد وصلت للحد المسموح لإرسال الرسائل حاليًا؛ الرسالة لم تُرسل.'
          :smsRateLimited
            ?'تم تجاوز حد إرسال رسائل SMS مؤقتًا. انتظر تجدد الحد قبل طلب رمز جديد.'
            :smsUnavailable
              ?'إرسال SMS غير مهيأ في Supabase. يجب تفعيل مزود رسائل للهاتف قبل التسجيل.'
              :invalidCredentials
                ?'رقم الهاتف أو البريد أو كلمة المرور غير صحيحة.'
                :unconfirmed
                  ?'الحساب موجود لكن رقم الهاتف لم يتم تأكيده بعد. أكمل خطوة رمز التحقق.'
                  :otpRejected
                    ?'رمز التحقق غير صحيح أو انتهت صلاحيته. اطلب رمزًا جديدًا ثم حاول مرة أخرى.'
                    :weakPassword
                      ?'كلمة المرور ضعيفة؛ استخدم 8 أحرف على الأقل.'
                      :redirectRejected
                        ?'رابط العودة غير معتمد في إعدادات الموقع. راجع إعدادات روابط Supabase.'
                        :r.status===429
                          ?(retryAfter>0?'محاولات كثيرة. جرّب بعد '+retryAfter+' ثانية.':'تم تجاوز حد المحاولات مؤقتًا. انتظر إعادة ضبط الحد.')
                          :phoneFlow&&r.status>=500
                            ?'خدمة التحقق من الهاتف واجهت خطأ. تأكد من إعداد مزوّد SMS داخل Supabase ثم أعد المحاولة.'
                            :phoneFlow&&(r.status===400||r.status===404||r.status===422)
                              ?'تعذر ربط رقم الهاتف بالحساب. تأكد أن الرقم غير مستخدم وأن Phone Signups وPhone Confirmations ومزوّد SMS مفعّلة في Supabase.'
                              :'تعذر إتمام العملية. راجع بيانات الحساب وحاول مرة أخرى.';
    console.warn('Supabase Auth request failed',{path,status:r.status,code:code||'unknown'});
    throw new ApiError(phoneExists?'PHONE_EXISTS':emailExists?'EMAIL_EXISTS':smsRateLimited?'SMS_RATE_LIMIT':smsUnavailable?'SMS_UNAVAILABLE':'AUTH',message);
  }
  return d}
let guestSessionPromise=null;
async function ensureGuestSession(){
  if(DEMO_MODE)return null;
  if(SESSION)return SESSION;
  if(!guestSessionPromise){
    guestSessionPromise=authCall('signup',{}).then(session=>{setSession(session);return SESSION;}).finally(()=>{guestSessionPromise=null});
  }
  return guestSessionPromise;
}
let refreshing=null;
async function token(){
  if(DEMO_MODE||!SESSION)return null;
  const now=Date.now();
  if(SESSION.last_seen_at&&now-SESSION.last_seen_at>12*60*60*1000){setSession(null);return null;}
  if(SESSION.expires_at-60>now/1000)return SESSION.access_token;
  refreshing=refreshing||authCall('token?grant_type=refresh_token',{refresh_token:SESSION.refresh_token})
    .then(setSession).catch(e=>{if(e.code==='AUTH')setSession(null)}).finally(()=>refreshing=null);
  await refreshing;
  return SESSION&&SESSION.access_token;
}
let sessionActivityWrite=0;
function markSessionActivity(){
  if(!SESSION)return;
  const now=Date.now();
  if(now-sessionActivityWrite<60000)return;
  sessionActivityWrite=now;
  SESSION.last_seen_at=now;
  persistSession();
}
['pointerdown','keydown','touchstart','click'].forEach(type=>addEventListener(type,markSessionActivity,{passive:true}));
const DEMO_ORDERS_KEY='sh7na.demo.orders.v1';
function demoOrders(){return store.get(DEMO_ORDERS_KEY,[]).filter(o=>o&&o.order_no)}
function demoSaveOrder(o){const all=demoOrders().filter(x=>x.order_no!==o.order_no);all.unshift(o);store.set(DEMO_ORDERS_KEY,all.slice(0,100));return o}
function demoFindOrder(no){return demoOrders().find(o=>o.order_no===no)}
function demoUpdateOrder(no,fn){const o=demoFindOrder(no);if(!o)throw new ApiError('NOT_FOUND','رقم الطلب التجريبي غير موجود.');fn(o);return demoSaveOrder(o)}
function demoEvent(o,field,value){o.history=o.history||[];o.history.push({field,new:value,at:new Date().toISOString()})}
async function api(path,body){if(DEMO_MODE){
  const [endpoint,query='']=String(path).split('?');
  const params=new URLSearchParams(query);
  if(endpoint==='catalog')return DEMO_CATALOG;
  if(endpoint==='orders'&&body===undefined)return demoOrders();
  if(endpoint==='orders'&&body!==undefined){
    const product=DEMO_CATALOG.products.find(p=>String(p.id)===String(body.product_id));
    if(!product)throw new ApiError('BAD_PRODUCT','الباقة التجريبية غير موجودة.');
    const existing=body.idempotency_key&&demoOrders().find(o=>o.idempotency_key===body.idempotency_key);
    if(existing)return existing;
    const orderNo='DEMO-'+Date.now().toString().slice(-9)+'-'+Math.random().toString(36).slice(2,5).toUpperCase();
    const o={order_no:orderNo,idempotency_key:body.idempotency_key||'',product_id:product.id,product_name:product.name,uc:product.uc,price:product.price,player_id:String(body.player_id||''),created_at:new Date().toISOString(),status:'awaiting_payment',payment_status:'pending',shipping_status:'not_started',order_state:'active',payments:[],history:[{field:'created',new:'created',at:new Date().toISOString()}],payment_method:null,customer_note:'طلب تجريبي — لم يتم خصم أي أموال.'};
    return demoSaveOrder(o);
  }
  if(endpoint==='order'&&body===undefined){const o=demoFindOrder(params.get('order_no'));if(!o)throw new ApiError('NOT_FOUND','الطلب التجريبي غير موجود.');return o}
  if(endpoint==='pay/gateway'&&body){
    return demoUpdateOrder(body.order_no,o=>{
      if(o.payment_status==='paid')return;
      const method=String(body.wallet_method||'');
      if(!['vf_cash','or_cash','et_cash','instapay'].includes(method))throw new ApiError('BAD_METHOD','اختر وسيلة دفع تجريبية.');
      o.payment_method='sha7nawy';
      o.payment_status='pending';
      o.status='awaiting_payment';
      o.payments=o.payments||[];
      o.payments.push({id:'DEMO-PAY-'+Date.now(),method:'sha7nawy',status:'pending',transaction_ref:'DEMO-'+Math.random().toString(36).slice(2,10).toUpperCase(),provider_method:method,sender_phone:String(body.wallet_number||''),amount:o.price,created_at:new Date().toISOString(),provider_message:'هذه عملية محاكاة فقط؛ لا يوجد طلب حقيقي لدى بوابة الدفع.'});
      demoEvent(o,'payment_status','pending');
    });
  }
  if(endpoint==='demo/payment-confirm'&&body){
    return demoUpdateOrder(body.order_no,o=>{
      if(!o.payments?.length)throw new ApiError('NO_PAYMENT','أنشئ عملية الدفع أولًا.');
      o.payment_status='paid';o.status='paid';o.customer_note='تم تأكيد الدفع في المحاكاة فقط — لم يتم استلام أموال حقيقية.';
      const p=o.payments[o.payments.length-1];p.status='paid';p.provider_message='نجحت محاكاة تأكيد الدفع. هذا ليس إثبات دفع حقيقي.';
      demoEvent(o,'payment_status','paid');demoEvent(o,'status','paid');
    });
  }
  if(endpoint==='demo/payment-fail'&&body){
    return demoUpdateOrder(body.order_no,o=>{
      o.payment_status='failed';o.status='awaiting_payment';
      const p=o.payments?.[o.payments.length-1];if(p){p.status='failed';p.provider_message='محاكاة فشل الدفع؛ لم يتم خصم أي مبلغ.'}
      demoEvent(o,'payment_status','failed');
    });
  }
  if(endpoint==='demo/shipping'&&body){
    return demoUpdateOrder(body.order_no,o=>{
      if(o.payment_status!=='paid')throw new ApiError('PAYMENT_REQUIRED','أكد الدفع التجريبي أولًا.');
      if(body.status==='preparing'){o.status='preparing';o.shipping_status='preparing';demoEvent(o,'shipping_status','preparing')}
      else if(body.status==='shipped'){o.status='shipped';o.shipping_status='shipped';o.customer_note='اكتملت محاكاة الشحن — لم يتم إرسال UC إلى اللعبة.';demoEvent(o,'shipping_status','shipped')}
      else throw new ApiError('BAD_STATUS','حالة الشحن غير معروفة.');
    });
  }
  if(endpoint==='orders/cancel'&&body)return demoUpdateOrder(body.order_no,o=>{if(o.payment_status==='paid')throw new ApiError('CANNOT_CANCEL','لا يمكن إلغاء طلب بعد تأكيد الدفع في هذه المحاكاة.');o.status='cancelled';o.order_state='cancelled';demoEvent(o,'status','cancelled')});
  if(endpoint==='me')return {name:'زائر تجريبي',is_admin:false};
  if(endpoint==='notifications'||endpoint==='tickets'&&body===undefined)return [];
  if(endpoint==='tickets'&&body)return {ok:true};
  if(endpoint==='profile'&&body)return {ok:true};
  if(endpoint==='notifications/read'||endpoint==='push/config')return {enabled:false};
  if(endpoint==='push/subscribe'||endpoint==='push/unsubscribe')return {ok:true};
  throw new ApiError('DEMO_ONLY','هذه الوظيفة غير متاحة في النسخة التجريبية.');
}const t=await token();let r;
  try{r=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(t?{Authorization:'Bearer '+t}:{}),...(body===undefined?{}:{'Content-Type':'application/json'})},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'})}
  catch(e){throw new ApiError('OFFLINE','لا يوجد اتصال بالإنترنت. لم يتم تنفيذ العملية.')}
  const d=await r.json().catch(()=>({error:'DB_ERROR',message:'حدث خطأ. حاول مرة أخرى.'}));
  if(!r.ok){if(d.error==='UNAUTHORIZED')setSession(null);throw new ApiError(d.error,d.message)}
  return d}

let toastQueue=[],toastActive=false;
function toast(title,body,ok,brand){
  toastQueue.push({title,body,ok,brand});
  showNextToast();
}
function showNextToast(){
  if(toastActive||!toastQueue.length)return;
  toastActive=true;
  const item=toastQueue.shift(),box=$('#ts'),d=document.createElement('div');
  d.className='toast island-toast'+(item.ok?' ok':'');
  d.setAttribute('role','status');
  d.innerHTML=`<span class="island-indicator" aria-hidden="true"></span><div class="tt"><b>${esc(item.title)}</b>${item.body?`<p>${esc(item.body)}</p>`:''}</div>`;
  box.appendChild(d);
  let closed=false,dragging=false,startX=0,startY=0,dragX=0,dragY=0;
  const close=(x=0,y=-1)=>{
    if(closed)return;
    closed=true;
    d.style.transition='transform .32s cubic-bezier(.2,.8,.2,1),opacity .32s ease';
    d.style.transform=`translate3d(${x}px,${y<0?-120:0}px,0) rotate(${x/22}deg)`;
    d.style.opacity='0';
    setTimeout(()=>{
      d.remove();
      toastActive=false;
      showNextToast();
    },260);
  };
  d.addEventListener('pointerdown',e=>{dragging=true;startX=e.clientX;startY=e.clientY;dragX=0;dragY=0;d.style.transition='none';d.setPointerCapture?.(e.pointerId)});
  d.addEventListener('pointermove',e=>{
    if(!dragging)return;
    dragX=e.clientX-startX;dragY=e.clientY-startY;
    if((Math.abs(dragX)>Math.abs(dragY)&&Math.abs(dragX)>4)||Math.abs(dragY)>4){
      d.style.transform=`translate3d(${dragX}px,${dragY}px,0) rotate(${dragX/24}deg)`;
      d.style.opacity=String(Math.max(.35,1-Math.max(Math.abs(dragX),Math.abs(dragY))/260));
    }
  });
  const finishSwipe=()=>{
    if(Math.abs(dragX)>24||dragY< -22)close(Math.sign(dragX||1)*520,dragY< -22?-520:0);
    else{d.style.transition='transform .28s cubic-bezier(.2,.8,.2,1),opacity .28s ease';d.style.transform='';d.style.opacity='';}
    dragging=false;startX=startY=dragX=dragY=0;
  };
  d.addEventListener('pointerup',finishSwipe);
  d.addEventListener('pointercancel',finishSwipe);
  setTimeout(()=>close(0,-1),3600);
}
function sheet(html){const d=document.createElement('div');d.className='sheet';d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');d.innerHTML=`<div>${html}</div>`;d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.remove()});document.body.appendChild(d);return d}
function ask(title,text,yes,extra='',yesClass='btn g'){return new Promise(res=>{const d=sheet(`<div class="confirm-sheet ${yesClass.includes('gold')?'cancel-sheet':''}"><div class="confirm-grip"></div><div class="confirm-heading"><span class="confirm-symbol">${yesClass.includes('gold')?'!':'?'}</span><h2>${title}</h2></div><p>${text}</p>${extra}<button class="${yesClass}" data-yes>${yes}</button><button class="btn o" data-close>رجوع بدون إلغاء</button></div>`);d.addEventListener('click',e=>{if(e.target.closest('[data-yes]')){const v=$('textarea,input',d);res(v?v.value.trim():true);d.remove()}else if(e.target===d||e.target.closest('[data-close]'))res(null)})})}
function copy(v){const done=()=>toast('تم النسخ',v,true);const fb=()=>{const a=document.createElement('textarea');a.value=v;document.body.appendChild(a);a.select();try{document.execCommand('copy');done()}catch(e){}a.remove()};navigator.clipboard?navigator.clipboard.writeText(v).then(done,fb):fb()}
