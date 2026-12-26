-- الباقات التسع كما هي في التطبيق الأصلي (الكمية والسعر والترتيب)
insert into public.products (name, uc, price, sort) values
 ('30 UC',30,25.99,10),('60 UC',60,49.99,20),('325 UC',325,241.99,30),('660 UC',660,481.99,40),('1800 UC',1800,1201.99,50),
 ('3850 UC',3850,2401.99,60),('8100 UC',8100,4801.99,70),('16200 UC',16200,9601.99,80),('24300 UC',24300,14401.99,90);

insert into public.store_settings (key, value, is_public) values
 ('store', '{"name":"شحنة","logo_url":""}', true),
 ('support', '{"phone":"","email":"","whatsapp":""}', true),
 ('vodafone', '{"enabled":false,"wallet":"","owner":""}', true),
 ('gateway', '{"enabled":false}', true),
 ('site', '{"accept_orders":true,"announcement":""}', true),
 ('notifications', '{"created":true,"paid":true,"preparing":true,"shipped":true,"cancelled":true,"problem":true}', false);

-- مخزن صور الباقات والشعار (في Supabase فقط)
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public) values ('store', 'store', true) on conflict (id) do nothing;
  end if;
end $$;
