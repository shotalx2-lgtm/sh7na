# إعداد Supabase

**تم بالفعل على مشروع `SH7NA` (https://clicrfvjximajvisktnj.supabase.co) بتاريخ 26/12/2026:** الخطوتان 1 و2 بالأسفل. الجداول القديمة الفارغة نُقلت إلى المخطط `legacy_v0` ولم تُحذف. ابدأ من الخطوة 3.

1. أنشئ مشروعًا جديدًا.
2. افتح **SQL Editor** وشغّل بالترتيب، كل ملف مرة واحدة:
   - `supabase/migrations/0001_schema.sql`
   - `supabase/migrations/0002_functions.sql`
   - `supabase/migrations/0003_seed.sql` (الباقات التسع)
   - `supabase/migrations/0004_hardening.sql`
   
   لا تشغّل `tests/supabase_stub.sql` على Supabase.
3. من **Project Settings > API** انسخ: `Project URL` و `anon key` و `service_role key` (السري للخادم فقط).
4. من **Authentication > URL Configuration**: ضع رابط موقعك في `Site URL`، وأضف في `Redirect URLs`:
   `https://YOUR-DOMAIN/` و `https://YOUR-DOMAIN/finish-signup` و `https://YOUR-DOMAIN/reset`
5. من **Authentication > Providers > Email** اترك تأكيد البريد مفعّلًا. للإنتاج اضبط **SMTP** خاصًا بك؛ بريد Supabase الافتراضي محدود جدًا.
6. اجعل الحد الأدنى لكلمة المرور 8.

## إنشاء حساب صاحب المتجر
سجّل حسابًا من الموقع ببريدك وأكّده، ثم شغّل في SQL Editor (غيّر البريد):

    insert into public.admin_users (user_id, name)
    select id, 'صاحب المتجر' from auth.users where email = 'you@example.com';

ثم ادخل `https://YOUR-DOMAIN/admin`.

## أول ضبط من لوحة الإدارة > الإعدادات
- فودافون كاش: رقم محفظتك واسم صاحبها ثم فعّلها. بدونها لا توجد وسيلة دفع.
- بيانات الدعم (اختياري). لا تظهر أي وسيلة تواصل قبل كتابتها.


### مهم لموقع شحنة المنشور
- اجعل **Site URL** هو عنوان الإنتاج فقط، وليس `localhost`. العنوان الافتراضي للمشروع حاليًا: `https://sh7na-goo26.vercel.app`.
- أضف عناوين الإنتاج التالية إلى **Redirect URLs**: `https://sh7na-goo26.vercel.app/` و `https://sh7na-goo26.vercel.app/finish-signup` و `https://sh7na-goo26.vercel.app/reset`. أضف المسارات نفسها للنطاق المخصص عند استخدامه.
- في قالب رسالة تأكيد البريد/استعادة كلمة المرور، لا تضع `localhost` يدويًا. استخدم رابط التأكيد الذي يولّده Supabase (`{{ .ConfirmationURL }}`)؛ وعند استعمال رابط إعادة توجيه مخصص تأكد أن القالب يعتمد وجهة إعادة التوجيه المسموح بها.


## تسجيل الدخول برقم الهاتف
تستخدم الواجهة رقم الهاتف المصري بصيغة E.164 مع كلمة مرور واسم شخصي. التسجيل يربط رقم الهاتف بحساب الزائر الحالي، ثم يتحقق من الرمز عبر SMS ويضبط كلمة المرور بعد تأكيد الرقم؛ هذا يحافظ على الطلبات المرتبطة بحساب الزائر.

قبل تفعيل التسجيل الحقيقي في Supabase:
1. افتح Authentication → Sign In / Providers → Phone، وفعّل Phone signups وPhone confirmations.
2. أضف مزود SMS (Twilio أو MessageBird أو Vonage أو TextLocal) واضبط بياناته السرية من لوحة Supabase فقط؛ لا تحفظها في GitHub أو الواجهة.
3. جرّب رقم اختبار ثابت من إعدادات Auth قبل إرسال رسائل فعلية، ثم اختبر رقمًا حقيقيًا بعد ضبط المزود.
4. راقب حدود إرسال SMS وتكاليف المزود وفعّل CAPTCHA/قيود الإرسال المناسبة قبل فتح التسجيل للعامة.

تظل الحسابات القديمة التي تستخدم البريد قادرة على تسجيل الدخول بالبريد وكلمة المرور. رقم الهاتف وكلمة المرور هما المسار الافتراضي للحسابات الجديدة. أرقام الهاتف قد يعاد تخصيصها لمشترك آخر؛ لذلك لا تعتبر كلمة المرور + الهاتف بديلًا كاملًا عن MFA عند الحاجة إلى أمان أعلى.
