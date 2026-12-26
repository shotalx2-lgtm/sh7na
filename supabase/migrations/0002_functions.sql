-- كل منطق المتجر هنا. تُستدعى هذه الدوال من الخادم فقط (service_role).
-- كل دالة تأخذ وسيطًا واحدًا p jsonb.

create function public.is_admin(uid uuid) returns text language sql stable security definer set search_path = public as
$$ select name from admin_users where user_id = uid $$;

create function public.require_admin(p jsonb) returns text language plpgsql stable security definer set search_path = public as $$
declare n text;
begin
  n := is_admin((p->>'admin')::uuid);
  if n is null then raise exception 'NOT_ADMIN'; end if;
  return n;
end $$;

create function public.setting(k text) returns jsonb language sql stable security definer set search_path = public as
$$ select value from store_settings where key = k $$;

create function public.status_code(o public.orders) returns text language sql immutable as $$
  select case
    when o.order_state = 'cancelled' then 'cancelled'
    when o.order_state = 'rejected' then 'rejected'
    when o.order_state = 'review' then 'review'
    when o.shipping_status = 'shipped' then 'shipped'
    when o.shipping_status = 'preparing' then 'preparing'
    when o.payment_status = 'paid' then 'paid'
    when o.payment_status = 'under_review' then 'review'
    else 'awaiting_payment' end $$;

create function public.add_notification(o public.orders, kind text, title text, body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if o.customer_id is null then return; end if;
  if coalesce((setting('notifications')->>kind)::boolean, true) is false then return; end if;
  insert into notifications(user_id, order_id, type, title, body) values (o.customer_id, o.id, kind, title, body);
end $$;

-- سجل التغييرات والإشعارات يُكتبان تلقائيًا مع أي تعديل على الطلب
create function public.log_order_change() returns trigger language plpgsql security definer set search_path = public as $$
declare
  a_type text := coalesce(nullif(current_setting('sh7na.actor_type', true), ''), 'system');
  a_id uuid := nullif(current_setting('sh7na.actor_id', true), '')::uuid;
  a_name text := nullif(current_setting('sh7na.actor_name', true), '');
  a_note text := nullif(current_setting('sh7na.note', true), '');
begin
  if tg_op = 'INSERT' then
    insert into order_status_history(order_id, field, new_value, actor_type, actor_id, actor_name)
      values (new.id, 'created', status_code(new), a_type, a_id, a_name);
    perform add_notification(new, 'created', 'تم إنشاء طلبك ' || new.order_no, 'طلبك في انتظار الدفع.');
    return new;
  end if;
  if new.payment_status is distinct from old.payment_status then
    insert into order_status_history(order_id, field, old_value, new_value, actor_type, actor_id, actor_name, note)
      values (new.id, 'payment_status', old.payment_status, new.payment_status, a_type, a_id, a_name, a_note);
    if new.payment_status = 'paid' then
      perform add_notification(new, 'paid', 'تم تأكيد الدفع', 'تأكدنا من دفع الطلب ' || new.order_no || '. الشحن لم يتم بعد.');
    elsif new.payment_status = 'failed' then
      perform add_notification(new, 'problem', 'تعذر تأكيد الدفع', 'راجع الطلب ' || new.order_no || coalesce(': ' || a_note, '.'));
    end if;
  end if;
  if new.shipping_status is distinct from old.shipping_status then
    insert into order_status_history(order_id, field, old_value, new_value, actor_type, actor_id, actor_name, note)
      values (new.id, 'shipping_status', old.shipping_status, new.shipping_status, a_type, a_id, a_name, a_note);
    if new.shipping_status = 'preparing' then
      perform add_notification(new, 'preparing', 'جارٍ تجهيز الشحن', 'بدأنا تجهيز شحن الطلب ' || new.order_no || '.');
    elsif new.shipping_status = 'shipped' then
      perform add_notification(new, 'shipped', 'تم الشحن بنجاح', 'اكتمل طلبك ' || new.order_no || ': ' || new.uc || ' UC.');
    end if;
  end if;
  if new.order_state is distinct from old.order_state then
    insert into order_status_history(order_id, field, old_value, new_value, actor_type, actor_id, actor_name, note)
      values (new.id, 'order_state', old.order_state, new.order_state, a_type, a_id, a_name, a_note);
    if new.order_state = 'cancelled' then
      perform add_notification(new, 'cancelled', 'تم إلغاء الطلب', 'أُلغي الطلب ' || new.order_no || coalesce(': ' || a_note, '.'));
    elsif new.order_state in ('review','rejected') then
      perform add_notification(new, 'problem', 'توجد مشكلة في طلبك', 'الطلب ' || new.order_no || coalesce(': ' || a_note, '. تواصل مع الدعم.'));
    end if;
  end if;
  return new;
end $$;
create trigger order_log after insert or update on public.orders for each row execute function public.log_order_change();

create function public.set_actor(a_type text, a_id uuid, a_name text, a_note text) returns void language sql as $$
  select set_config('sh7na.actor_type', coalesce(a_type,''), true), set_config('sh7na.actor_id', coalesce(a_id::text,''), true),
         set_config('sh7na.actor_name', coalesce(a_name,''), true), set_config('sh7na.note', coalesce(a_note,''), true);
$$;

create function public.order_json(o public.orders, full_view boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'order_no', o.order_no, 'product_name', o.product_name, 'uc', o.uc, 'price', o.price,
    'currency', o.currency, 'player_id', o.player_id, 'server', o.server, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'shipping_status', o.shipping_status, 'order_state', o.order_state,
    'status', status_code(o), 'customer_note', o.customer_note, 'created_at', o.created_at, 'paid_at', o.paid_at,
    'shipped_at', o.shipped_at,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'status', p.status, 'amount', p.amount,
        'currency', p.currency, 'transaction_ref', p.transaction_ref, 'sender_phone', p.sender_phone,
        'failure_reason', p.failure_reason, 'created_at', p.created_at, 'paid_at', p.paid_at) order by p.created_at)
      from payments p where p.order_id = o.id), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('field', h.field, 'old', h.old_value, 'new', h.new_value,
        'at', h.created_at, 'note', h.note,
        'actor', case when full_view then coalesce(h.actor_name, h.actor_type) else h.actor_type end) order by h.id)
      from order_status_history h where h.order_id = o.id), '[]'))
  || case when full_view then jsonb_build_object('customer_id', o.customer_id, 'shipped_by_name', o.shipped_by_name,
       'customer_email', (select email from auth.users u where u.id = o.customer_id),
       'events', coalesce((select jsonb_agg(jsonb_build_object('type', e.type, 'data', e.data, 'at', e.created_at) order by e.id)
          from payment_events e where e.order_id = o.id), '[]')) else '{}'::jsonb end $$;

-- ===== عام =====
create function public.api_catalog(p jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'products', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'uc', uc, 'price', price,
        'currency', currency, 'image_url', image_url) order by sort, id) from products where active), '[]'),
    'settings', coalesce((select jsonb_object_agg(key, value) from store_settings where is_public), '{}')) $$;

-- ===== العميل =====
create function public.api_me(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (p->>'user')::uuid;
begin
  insert into profiles(id, name) values (uid, left(p->>'name', 60)) on conflict (id) do nothing;
  return jsonb_build_object('name', (select name from profiles where id = uid), 'is_admin', is_admin(uid) is not null);
end $$;

create function public.api_update_profile(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if length(trim(coalesce(p->>'name',''))) not between 1 and 60 then raise exception 'BAD_INPUT'; end if;
  insert into profiles(id, name) values ((p->>'user')::uuid, trim(p->>'name'))
    on conflict (id) do update set name = excluded.name;
  return '{"ok":true}';
end $$;

-- السعر يُقرأ من قاعدة البيانات فقط؛ أي سعر يرسله العميل يُتجاهل
create function public.api_create_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (p->>'user')::uuid; pr products; o orders; key uuid;
begin
  if uid is null or coalesce(p->>'idempotency_key','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or coalesce(p->>'product_id','') !~ '^[0-9]{1,12}$' then raise exception 'BAD_INPUT'; end if;
  key := (p->>'idempotency_key')::uuid;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select * into o from orders where customer_id = uid and idempotency_key = key;
  if found then return order_json(o, false); end if;
  if coalesce((setting('site')->>'accept_orders')::boolean, true) is false then raise exception 'ORDERS_CLOSED'; end if;
  if coalesce(p->>'player_id','') !~ '^[0-9]{8,12}$' then raise exception 'BAD_PLAYER_ID'; end if;
  select * into pr from products where id = (p->>'product_id')::bigint and active;
  if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;
  if (select count(*) from orders where customer_id = uid and payment_status in ('pending','failed') and order_state = 'active') >= 5 then
    raise exception 'TOO_MANY_PENDING'; end if;
  perform set_actor('customer', uid, null, null);
  insert into orders(customer_id, idempotency_key, product_id, product_name, uc, price, currency, player_id)
    values (uid, key, pr.id, pr.name, pr.uc, pr.price, pr.currency, p->>'player_id') returning * into o;
  return order_json(o, false);
end $$;

create function public.api_my_orders(p jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(order_json(o, false) order by o.created_at desc), '[]')
  from (select * from orders where customer_id = (p->>'user')::uuid order by created_at desc limit 100) o $$;

create function public.own_order(p jsonb) returns public.orders language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where order_no = p->>'order_no' and customer_id = (p->>'user')::uuid for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  return o;
end $$;

create function public.api_get_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  select * into o from orders where order_no = p->>'order_no' and customer_id = (p->>'user')::uuid;
  if not found then raise exception 'NOT_FOUND'; end if;
  return order_json(o, false);
end $$;

create function public.api_cancel_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders := own_order(p);
begin
  if o.order_state <> 'active' or o.payment_status not in ('pending','failed') then raise exception 'NOT_ALLOWED'; end if;
  perform set_actor('customer', o.customer_id, null, null);
  update payments set status = 'failed', failure_reason = 'order cancelled' where order_id = o.id and status = 'pending';
  update orders set order_state = 'cancelled' where id = o.id returning * into o;
  return order_json(o, false);
end $$;

-- العميل يرسل بيانات التحويل؛ الطلب يصبح "قيد المراجعة" وليس مدفوعًا
create function public.api_submit_vodafone(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders := own_order(p); v jsonb := setting('vodafone'); pay uuid; ref text := nullif(trim(coalesce(p->>'ref','')), '');
begin
  if coalesce((v->>'enabled')::boolean, false) is false or coalesce(v->>'wallet','') !~ '^01[0125][0-9]{8}$' then
    raise exception 'METHOD_UNAVAILABLE'; end if;
  if o.order_state <> 'active' or o.payment_status not in ('pending','failed') then raise exception 'NOT_ALLOWED'; end if;
  if coalesce(p->>'sender_phone','') !~ '^01[0125][0-9]{8}$' then raise exception 'BAD_PHONE'; end if;
  if ref is not null and ref !~ '^[A-Za-z0-9]{6,30}$' then raise exception 'BAD_REF'; end if;
  if coalesce(p->>'amount','') !~ '^[0-9]{1,8}(\.[0-9]{1,2})?$' or (p->>'amount')::numeric <> o.price then
    raise exception 'AMOUNT_MISMATCH'; end if;
  if ref is not null and exists (select 1 from payments where method = 'vodafone_cash' and lower(transaction_ref) = lower(ref) and status <> 'failed') then
    raise exception 'REF_USED'; end if;
  update payments set status = 'failed', failure_reason = 'replaced by another method' where order_id = o.id and status = 'pending';
  insert into payments(order_id, method, transaction_ref, sender_phone, amount, currency, status)
    values (o.id, 'vodafone_cash', ref, p->>'sender_phone', o.price, o.currency, 'under_review') returning id into pay;
  insert into payment_events(order_id, payment_id, type, data) values (o.id, pay, 'proof_submitted', jsonb_build_object('ref', ref));
  perform set_actor('customer', o.customer_id, null, null);
  update orders set payment_status = 'under_review', payment_method = 'vodafone_cash' where id = o.id returning * into o;
  return order_json(o, false);
end $$;

-- ===== بوابة الدفع =====
create function public.api_gateway_start(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders := own_order(p); pay uuid;
begin
  if coalesce((setting('gateway')->>'enabled')::boolean, false) is false then raise exception 'METHOD_UNAVAILABLE'; end if;
  if o.order_state <> 'active' or o.payment_status not in ('pending','failed') then raise exception 'NOT_ALLOWED'; end if;
  select id into pay from payments where order_id = o.id and method = 'sha7nawy' and status = 'pending';
  if pay is null then
    insert into payments(order_id, method, amount, currency, status) values (o.id, 'sha7nawy', o.price, o.currency, 'pending') returning id into pay;
  end if;
  return jsonb_build_object('payment_id', pay, 'order_no', o.order_no, 'amount', o.price, 'currency', o.currency);
end $$;

create function public.api_gateway_attach(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare pm payments;
begin
  update payments set transaction_ref = p->>'transaction_ref' where id = (p->>'payment_id')::uuid and status = 'pending' returning * into pm;
  if not found then raise exception 'NOT_FOUND'; end if;
  update orders set payment_method = 'sha7nawy' where id = pm.order_id;
  insert into payment_events(order_id, payment_id, type, data) values (pm.order_id, pm.id, 'gateway_created', jsonb_build_object('ref', p->>'transaction_ref'));
  return '{"ok":true}';
end $$;

-- تُستدعى بعد أن يتحقق الخادم من التوقيع. تتحقق من التكرار ورقم الطلب والمبلغ والعملة والحالة.
create function public.api_gateway_event(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare prov text := coalesce(p->>'provider','sha7nawy'); ev text := p->>'event_id'; res text; o orders; pm payments; st text := p->>'status';
  valid boolean := coalesce((p->>'signature_valid')::boolean, false);
begin
  if not valid then
    insert into webhook_events(provider, event_id, signature_valid, result, payload) values (prov, ev, false, 'invalid_signature', coalesce(p->'payload','{}'));
    return '{"result":"invalid_signature"}';
  end if;
  if coalesce(ev,'') = '' then
    insert into webhook_events(provider, signature_valid, result, payload) values (prov, false, 'missing_event_id', coalesce(p->'payload','{}'));
    return '{"result":"missing_event_id"}';
  end if;
  perform pg_advisory_xact_lock(hashtext(prov || ':' || ev));
  if exists (select 1 from webhook_events where provider = prov and event_id = ev and signature_valid and result <> 'duplicate') then
    insert into webhook_events(provider, event_id, signature_valid, result, order_no, payload) values (prov, ev, true, 'duplicate', p->>'order_no', coalesce(p->'payload','{}'));
    return '{"result":"duplicate"}';
  end if;
  select * into o from orders where order_no = p->>'order_no' for update;
  if not found then res := 'unknown_order';
  else
    select * into pm from payments where order_id = o.id and method = 'sha7nawy' and transaction_ref = p->>'transaction_ref';
    if not found then res := 'unknown_transaction';
    elsif coalesce(p->>'amount','') !~ '^[0-9]+(\.[0-9]+)?$' or (p->>'amount')::numeric <> pm.amount or pm.amount <> o.price then res := 'amount_mismatch';
    elsif upper(coalesce(p->>'currency','')) <> upper(o.currency) then res := 'currency_mismatch';
    elsif st = 'paid' then
      if o.payment_status = 'paid' then res := 'already_paid';
      elsif pm.status <> 'pending' or o.order_state <> 'active' or o.payment_status not in ('pending','failed') then
        -- وصل مبلغ لطلب ملغي أو دفعة مغلقة: يحتاج مراجعة يدوية ولا يُعتبر مدفوعًا تلقائيًا
        res := 'needs_review';
        perform set_actor('gateway', null, null, 'وصل إشعار دفع لطلب يحتاج مراجعة يدوية');
        update orders set order_state = 'review' where id = o.id;
      else
        res := 'accepted';
        perform set_actor('gateway', null, null, null);
        update payments set status = 'paid', paid_at = now() where id = pm.id;
        update orders set payment_status = 'paid', paid_at = now() where id = o.id;
      end if;
    elsif st in ('failed','cancelled') then
      if pm.status <> 'pending' then res := 'ignored';
      else
        res := 'accepted';
        perform set_actor('gateway', null, null, case st when 'failed' then 'فشلت عملية الدفع' else 'أُلغيت عملية الدفع' end);
        update payments set status = 'failed', failure_reason = st where id = pm.id;
        update orders set payment_status = 'failed' where id = o.id and payment_status = 'pending';
      end if;
    else res := 'ignored';
    end if;
  end if;
  insert into webhook_events(provider, event_id, signature_valid, result, order_no, payload) values (prov, ev, true, res, p->>'order_no', coalesce(p->'payload','{}'));
  insert into payment_events(order_id, payment_id, type, data) values (o.id, pm.id, 'webhook_' || res, jsonb_build_object('event_id', ev, 'status', st, 'amount', p->>'amount'));
  return jsonb_build_object('result', res);
end $$;

-- ===== الإشعارات والدعم والحساب =====
create function public.api_notifications(p jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.id desc), '[]') from (select n.id, n.type, n.title, n.body, n.read, n.created_at, o.order_no
    from notifications n left join orders o on o.id = n.order_id where n.user_id = (p->>'user')::uuid order by n.id desc limit 50) x $$;

create function public.api_notifications_read(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin update notifications set read = true where user_id = (p->>'user')::uuid and not read; return '{"ok":true}'; end $$;

create function public.api_create_ticket(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (p->>'user')::uuid; ono text := nullif(upper(trim(coalesce(p->>'order_no',''))), '');
begin
  if length(trim(coalesce(p->>'message',''))) not between 5 and 2000 then raise exception 'BAD_MESSAGE'; end if;
  if ono is not null and not exists (select 1 from orders where order_no = ono and customer_id = uid) then raise exception 'NOT_FOUND'; end if;
  if (select count(*) from support_tickets where user_id = uid and created_at > now() - interval '1 hour') >= 5 then raise exception 'TOO_MANY'; end if;
  insert into support_tickets(user_id, order_no, message) values (uid, ono, trim(p->>'message'));
  return '{"ok":true}';
end $$;

create function public.api_my_tickets(p jsonb) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by x.id desc), '[]') from (select t.id, t.order_no, t.message, t.reply, t.status, t.created_at,
    (select status_code(o) from orders o where o.order_no = t.order_no) as order_status
    from support_tickets t where t.user_id = (p->>'user')::uuid order by t.id desc limit 30) x $$;

create function public.api_prepare_delete_account(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (p->>'user')::uuid;
begin
  if is_admin(uid) is not null then raise exception 'NOT_ALLOWED'; end if;
  if exists (select 1 from orders where customer_id = uid and order_state in ('active','review')
      and (payment_status = 'under_review' or (payment_status = 'paid' and shipping_status <> 'shipped'))) then
    raise exception 'OPEN_ORDERS'; end if;
  return '{"ok":true}';
end $$;

-- ===== الإدارة =====
create function public.admin_audit(p jsonb, act text, target text, data jsonb) returns void language sql security definer set search_path = public as $$
  insert into admin_audit_log(admin_id, admin_name, action, target, data)
  values ((p->>'admin')::uuid, is_admin((p->>'admin')::uuid), act, target, coalesce(data,'{}')) $$;

create function public.admin_stats(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(p);
  return (select jsonb_build_object(
    'total', count(*),
    'new', count(*) filter (where created_at > now() - interval '24 hours'),
    'paid', count(*) filter (where payment_status = 'paid'),
    'to_review', count(*) filter (where payment_status = 'under_review' or order_state = 'review'),
    'shipping', count(*) filter (where payment_status = 'paid' and shipping_status <> 'shipped' and order_state = 'active'),
    'completed', count(*) filter (where shipping_status = 'shipped'),
    'cancelled', count(*) filter (where order_state in ('cancelled','rejected')),
    'sales', coalesce(sum(price) filter (where payment_status = 'paid'), 0),
    'refunded', coalesce(sum(price) filter (where payment_status = 'refunded'), 0),
    'open_tickets', (select count(*) from support_tickets where status = 'open')) from orders);
end $$;

create function public.admin_orders(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare q text := nullif(upper(trim(coalesce(p->>'q',''))), ''); st text := nullif(p->>'status',''); r jsonb;
begin
  perform require_admin(p);
  select coalesce(jsonb_agg(x.j order by x.created_at desc), '[]') into r from (
    select o.created_at, order_json(o, false) - 'history' - 'payments' as j from orders o
    where (q is null or o.order_no = q or o.order_no = 'SH7NA-' || q or o.player_id = q) and (st is null or status_code(o) = st)
    order by o.created_at desc limit 200) x;
  return r;
end $$;

create function public.admin_order(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare o orders;
begin
  perform require_admin(p);
  select * into o from orders where order_no = p->>'order_no';
  if not found then raise exception 'NOT_FOUND'; end if;
  return order_json(o, true);
end $$;

create function public.admin_order_action(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare who text := require_admin(p); o orders; act text := p->>'action'; note text := left(nullif(trim(coalesce(p->>'note','')), ''), 300);
begin
  select * into o from orders where order_no = p->>'order_no' for update;
  if not found then raise exception 'NOT_FOUND'; end if;
  perform set_actor('admin', (p->>'admin')::uuid, who, note);
  if act = 'confirm_payment' then
    -- للتحويل اليدوي فقط؛ دفعات البوابة تُؤكَّد من إشعارها الموثّق
    if o.payment_status <> 'under_review' or o.payment_method <> 'vodafone_cash' or o.order_state in ('cancelled','rejected') then raise exception 'NOT_ALLOWED'; end if;
    update payments set status = 'paid', paid_at = now() where order_id = o.id and status = 'under_review';
    update orders set payment_status = 'paid', paid_at = now(), order_state = 'active' where id = o.id;
  elsif act = 'reject_payment' then
    if o.payment_status <> 'under_review' then raise exception 'NOT_ALLOWED'; end if;
    update payments set status = 'failed', failure_reason = coalesce(note, 'لم يصل المبلغ') where order_id = o.id and status = 'under_review';
    update orders set payment_status = 'failed', order_state = 'active' where id = o.id;
  elsif act = 'start_preparing' then
    if o.payment_status <> 'paid' or o.shipping_status <> 'not_started' or o.order_state <> 'active' then raise exception 'NOT_ALLOWED'; end if;
    update orders set shipping_status = 'preparing' where id = o.id;
  elsif act = 'confirm_shipment' then
    if o.shipping_status = 'shipped' then raise exception 'ALREADY_SHIPPED'; end if;
    if o.payment_status <> 'paid' then raise exception 'NOT_PAID'; end if;
    if o.order_state not in ('active','review') then raise exception 'NOT_ALLOWED'; end if;
    update orders set shipping_status = 'shipped', order_state = 'active', shipped_at = now(),
      shipped_by = (p->>'admin')::uuid, shipped_by_name = who where id = o.id;
  elsif act in ('review','reject','cancel','reactivate') then
    if o.shipping_status = 'shipped' or (act <> 'reactivate' and note is null) then raise exception 'NOT_ALLOWED'; end if;
    if act = 'reactivate' and o.order_state = 'active' then raise exception 'NOT_ALLOWED'; end if;
    update orders set order_state = case act when 'review' then 'review' when 'reject' then 'rejected' when 'cancel' then 'cancelled' else 'active' end,
      customer_note = case when act = 'reactivate' then null else note end where id = o.id;
  elsif act = 'mark_refunded' then
    -- تسجيل استرداد تم يدويًا خارج الموقع
    if o.payment_status <> 'paid' or o.shipping_status = 'shipped' or o.order_state not in ('cancelled','rejected') then raise exception 'NOT_ALLOWED'; end if;
    update payments set status = 'refunded' where order_id = o.id and status = 'paid';
    update orders set payment_status = 'refunded' where id = o.id;
  else raise exception 'BAD_INPUT';
  end if;
  insert into payment_events(order_id, type, data) select o.id, 'admin_' || act, jsonb_build_object('by', who)
    where act in ('confirm_payment','reject_payment','mark_refunded');
  perform admin_audit(p, act, o.order_no, jsonb_build_object('note', note));
  select * into o from orders where id = o.id;
  return order_json(o, true);
end $$;

create function public.admin_products(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(p);
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.sort, x.id), '[]') from products x);
end $$;

create function public.admin_save_product(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare d jsonb := p->'product'; old products; new_row products;
begin
  perform require_admin(p);
  if length(trim(coalesce(d->>'name',''))) not between 1 and 60 or coalesce(d->>'uc','') !~ '^[1-9][0-9]{0,7}$'
     or coalesce(d->>'price','') !~ '^[0-9]{1,7}(\.[0-9]{1,2})?$' or (d->>'price')::numeric <= 0
     or coalesce(d->>'sort','0') !~ '^[0-9]{1,6}$'
     or (nullif(d->>'image_url','') is not null and d->>'image_url' !~ '^(https://|/assets/)[^"''<> ]+$') then raise exception 'BAD_INPUT'; end if;
  if nullif(d->>'id','') is null then
    insert into products(name, uc, price, image_url, sort, active) values (trim(d->>'name'), (d->>'uc')::int, (d->>'price')::numeric,
      nullif(d->>'image_url',''), coalesce((d->>'sort')::int, 0), coalesce((d->>'active')::boolean, true)) returning * into new_row;
  else
    select * into old from products where id = (d->>'id')::bigint for update;
    if not found then raise exception 'NOT_FOUND'; end if;
    update products set name = trim(d->>'name'), uc = (d->>'uc')::int, price = (d->>'price')::numeric, image_url = nullif(d->>'image_url',''),
      sort = coalesce((d->>'sort')::int, sort), active = coalesce((d->>'active')::boolean, active) where id = old.id returning * into new_row;
  end if;
  perform admin_audit(p, 'save_product', new_row.id::text, jsonb_build_object('before', to_jsonb(old), 'after', to_jsonb(new_row)));
  return to_jsonb(new_row);
end $$;

create function public.admin_payments(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(p);
  return jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(x), '[]') from (select pm.id, o.order_no, pm.method, pm.transaction_ref, pm.sender_phone,
      pm.amount, pm.currency, pm.status, pm.failure_reason, pm.paid_at, pm.created_at
      from payments pm join orders o on o.id = pm.order_id order by pm.created_at desc limit 200) x),
    'webhooks', (select coalesce(jsonb_agg(x), '[]') from (select provider, event_id, signature_valid, result, order_no, payload, created_at
      from webhook_events order by id desc limit 100) x));
end $$;

create function public.admin_settings(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin perform require_admin(p); return (select jsonb_object_agg(key, value) from store_settings); end $$;

create function public.admin_save_setting(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare k text := p->>'key'; v jsonb := p->'value'; old jsonb;
begin
  perform require_admin(p);
  select value into old from store_settings where key = k;
  if old is null or jsonb_typeof(v) <> 'object' or length(v::text) > 4000 then raise exception 'BAD_INPUT'; end if;
  if k = 'vodafone' and coalesce((v->>'enabled')::boolean, false) and coalesce(v->>'wallet','') !~ '^01[0125][0-9]{8}$' then raise exception 'BAD_PHONE'; end if;
  if k = 'store' and (length(trim(coalesce(v->>'name',''))) not between 1 and 40
     or (coalesce(v->>'logo_url','') <> '' and v->>'logo_url' !~ '^(https://|/assets/)[^"''<> ]+$')) then raise exception 'BAD_INPUT'; end if;
  update store_settings set value = v where key = k;
  perform admin_audit(p, 'save_setting', k, jsonb_build_object('before', old, 'after', v));
  return '{"ok":true}';
end $$;

create function public.admin_tickets(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(p);
  return (select coalesce(jsonb_agg(x), '[]') from (select t.*, (select email from auth.users u where u.id = t.user_id) as email
    from support_tickets t order by (status = 'open') desc, id desc limit 200) x);
end $$;

create function public.admin_reply_ticket(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare t support_tickets;
begin
  perform require_admin(p);
  if length(trim(coalesce(p->>'reply',''))) not between 1 and 2000 then raise exception 'BAD_INPUT'; end if;
  update support_tickets set reply = trim(p->>'reply'), status = 'closed' where id = (p->>'id')::bigint returning * into t;
  if not found then raise exception 'NOT_FOUND'; end if;
  if t.user_id is not null then
    insert into notifications(user_id, type, title, body) values (t.user_id, 'support', 'رد من الدعم', left(t.reply, 200));
  end if;
  perform admin_audit(p, 'reply_ticket', t.id::text, '{}');
  return '{"ok":true}';
end $$;

create function public.admin_log(p jsonb) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(p);
  return (select coalesce(jsonb_agg(x), '[]') from (select admin_name, action, target, data, created_at from admin_audit_log order by id desc limit 200) x);
end $$;

-- لا تُستدعى أي دالة من المتصفح مباشرة
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
