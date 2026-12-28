-- Sha7nawy direct-wallet payment metadata and server-side reconciliation.
alter table public.payments
  add column if not exists provider_method text check (provider_method in ('vf_cash','or_cash','et_cash')),
  add column if not exists gateway_order_id text,
  add column if not exists provider_message text,
  add column if not exists provider_transaction_id text,
  add column if not exists last_checked_at timestamptz;

create unique index if not exists payments_gateway_order_id_uniq
  on public.payments (gateway_order_id) where gateway_order_id is not null;

create or replace function public.api_gateway_start(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o orders := own_order(p);
  pm payments;
  wallet_method text := coalesce(p->>'wallet_method','');
  wallet_number text := coalesce(p->>'wallet_number','');
  charge_amount numeric(10,2);
begin
  if coalesce((setting('gateway')->>'enabled')::boolean, false) is false then raise exception 'METHOD_UNAVAILABLE'; end if;
  if o.order_state <> 'active' or o.payment_status not in ('pending','failed') then raise exception 'NOT_ALLOWED'; end if;
  if wallet_method not in ('vf_cash','or_cash','et_cash') then raise exception 'BAD_INPUT'; end if;
  if wallet_number !~ '^01[0125][0-9]{8}$' then raise exception 'BAD_PHONE'; end if;
  if upper(o.currency) <> 'EGP' then raise exception 'GATEWAY_CURRENCY_UNSUPPORTED'; end if;

  charge_amount := round(o.price, 0);
  if charge_amount < 5 or charge_amount > 10000 then raise exception 'GATEWAY_AMOUNT_LIMIT'; end if;

  select * into pm from payments
    where order_id = o.id and method = 'sha7nawy' and status = 'pending'
    order by created_at desc limit 1 for update;

  if found then
    if pm.provider_method is distinct from wallet_method or pm.sender_phone is distinct from wallet_number then
      raise exception 'GATEWAY_ATTEMPT_EXISTS';
    end if;
    if pm.gateway_order_id is null then
      update payments set gateway_order_id = 'ORD-' || o.order_no || '-' || replace(pm.id::text, '-', '')
        where id = pm.id returning * into pm;
    end if;
  else
    insert into payments(order_id, method, sender_phone, amount, currency, status, provider_method)
      values (o.id, 'sha7nawy', wallet_number, charge_amount, o.currency, 'pending', wallet_method)
      returning * into pm;
    update payments set gateway_order_id = 'ORD-' || o.order_no || '-' || replace(pm.id::text, '-', '')
      where id = pm.id returning * into pm;
    insert into payment_events(order_id, payment_id, type, data)
      values (o.id, pm.id, 'gateway_started',
        jsonb_build_object('method', wallet_method, 'wallet_number', wallet_number, 'charge_amount', charge_amount));
  end if;

  update orders set payment_method = 'sha7nawy' where id = o.id;
  return jsonb_build_object('payment_id', pm.id, 'order_no', o.order_no, 'amount', pm.amount,
    'currency', pm.currency, 'wallet_method', pm.provider_method, 'wallet_number', pm.sender_phone,
    'gateway_order_id', pm.gateway_order_id, 'transaction_ref', pm.transaction_ref,
    'provider_message', coalesce(pm.provider_message, ''));
end $$;

create or replace function public.api_gateway_attach(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  pm payments;
  ref text := trim(coalesce(p->>'transaction_ref',''));
  is_new boolean;
begin
  if ref !~ '^[A-Za-z0-9_-]{4,160}$' then raise exception 'GATEWAY_BAD_RESPONSE'; end if;
  select * into pm from payments where id = (p->>'payment_id')::uuid for update;
  if not found or pm.method <> 'sha7nawy' or pm.status <> 'pending' then raise exception 'NOT_FOUND'; end if;
  if pm.transaction_ref is not null and pm.transaction_ref <> ref then raise exception 'GATEWAY_ATTEMPT_EXISTS'; end if;
  is_new := pm.transaction_ref is null;
  update payments set transaction_ref = ref,
      provider_message = nullif(left(coalesce(p->>'provider_message',''), 1000), ''),
      provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''), 160), '')
    where id = pm.id returning * into pm;
  if is_new then
    insert into payment_events(order_id, payment_id, type, data)
      values (pm.order_id, pm.id, 'gateway_created',
        jsonb_build_object('reference', ref, 'method', pm.provider_method, 'amount', pm.amount));
  end if;
  return jsonb_build_object('ok', true, 'transaction_ref', pm.transaction_ref);
end $$;

create or replace function public.api_gateway_check_claim(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders := own_order(p); pm payments; do_check boolean := false;
begin
  if o.payment_method <> 'sha7nawy' or o.payment_status <> 'pending' then return jsonb_build_object('should_check', false); end if;
  select * into pm from payments where order_id = o.id and method = 'sha7nawy'
    order by created_at desc limit 1 for update;
  if not found or pm.status <> 'pending' or pm.transaction_ref is null then return jsonb_build_object('should_check', false); end if;
  do_check := pm.last_checked_at is null or pm.last_checked_at < now() - interval '15 seconds';
  if do_check then update payments set last_checked_at = now() where id = pm.id; end if;
  return jsonb_build_object('should_check', do_check, 'payment_id', pm.id,
    'transaction_ref', pm.transaction_ref, 'gateway_order_id', pm.gateway_order_id);
end $$;

create or replace function public.api_gateway_reconcile(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  o orders := own_order(p);
  pm payments;
  st text := lower(coalesce(p->>'status',''));
  amount_value numeric;
begin
  if coalesce(p->>'amount','') !~ '^[0-9]+(\.[0-9]{1,2})?$' then return jsonb_build_object('result','mismatch'); end if;
  amount_value := (p->>'amount')::numeric;
  select * into pm from payments where order_id = o.id and method = 'sha7nawy'
    and transaction_ref = p->>'reference' order by created_at desc limit 1 for update;
  if not found then return jsonb_build_object('result','unknown_transaction'); end if;

  if p->>'order_id' is distinct from pm.gateway_order_id
     or amount_value <> pm.amount
     or upper(coalesce(p->>'currency','')) <> upper(pm.currency)
     or p->>'provider_method' is distinct from pm.provider_method
     or p->>'wallet_number' is distinct from pm.sender_phone then
    insert into payment_events(order_id, payment_id, type, data)
      values (o.id, pm.id, 'gateway_info_mismatch', jsonb_build_object('reference', pm.transaction_ref));
    return jsonb_build_object('result','mismatch');
  end if;

  if pm.status = 'paid' or o.payment_status = 'paid' then return jsonb_build_object('result','already_paid'); end if;
  if st = 'completed' then
    if pm.status <> 'pending' or o.order_state <> 'active' or o.payment_status not in ('pending','failed') then
      perform set_actor('gateway', null, null, 'عملية دفع مؤكدة لطلب يحتاج مراجعة يدوية');
      update payments set status = 'under_review',
        provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''),160),'') where id = pm.id;
      update orders set order_state = 'review', payment_status = 'under_review' where id = o.id;
      insert into payment_events(order_id, payment_id, type, data)
        values (o.id, pm.id, 'gateway_needs_review', jsonb_build_object('reference', pm.transaction_ref));
      return jsonb_build_object('result','needs_review');
    end if;
    perform set_actor('gateway', null, null, null);
    update payments set status = 'paid', paid_at = now(),
      provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''),160),'') where id = pm.id;
    update orders set payment_status = 'paid', paid_at = now() where id = o.id;
    insert into payment_events(order_id, payment_id, type, data)
      values (o.id, pm.id, 'gateway_confirmed',
        jsonb_build_object('reference', pm.transaction_ref, 'amount', pm.amount, 'currency', pm.currency));
    return jsonb_build_object('result','accepted');
  elsif st in ('rejected','failed','cancelled') then
    if pm.status = 'pending' then
      perform set_actor('gateway', null, null, 'رفضت بوابة الدفع العملية');
      update payments set status = 'failed', failure_reason = st,
        provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''),160),'') where id = pm.id;
      update orders set payment_status = 'failed' where id = o.id and payment_status = 'pending';
      insert into payment_events(order_id, payment_id, type, data)
        values (o.id, pm.id, 'gateway_rejected', jsonb_build_object('reference', pm.transaction_ref, 'status', st));
    end if;
    return jsonb_build_object('result','failed');
  end if;
  return jsonb_build_object('result','pending');
end $$;

create or replace function public.order_json(o public.orders, full_view boolean)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'order_no', o.order_no, 'product_name', o.product_name, 'uc', o.uc, 'price', o.price,
    'currency', o.currency, 'player_id', o.player_id, 'server', o.server, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'shipping_status', o.shipping_status, 'order_state', o.order_state,
    'status', status_code(o), 'customer_note', o.customer_note, 'created_at', o.created_at, 'paid_at', o.paid_at,
    'shipped_at', o.shipped_at,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'status', p.status, 'amount', p.amount,
        'currency', p.currency, 'transaction_ref', p.transaction_ref, 'sender_phone', p.sender_phone,
        'provider_method', p.provider_method, 'gateway_order_id', p.gateway_order_id,
        'provider_message', p.provider_message, 'provider_transaction_id', p.provider_transaction_id,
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

revoke execute on function public.api_gateway_check_claim(jsonb) from public, anon, authenticated;
revoke execute on function public.api_gateway_reconcile(jsonb) from public, anon, authenticated;
grant execute on function public.api_gateway_check_claim(jsonb) to service_role;
grant execute on function public.api_gateway_reconcile(jsonb) to service_role;
