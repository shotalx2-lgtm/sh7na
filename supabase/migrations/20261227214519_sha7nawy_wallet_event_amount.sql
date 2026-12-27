create or replace function public.api_gateway_event(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  prov text := coalesce(p->>'provider','sha7nawy');
  ev text := p->>'event_id';
  res text;
  o orders;
  pm payments;
  st text := p->>'status';
  valid boolean := coalesce((p->>'signature_valid')::boolean, false);
begin
  if not valid then
    insert into webhook_events(provider, event_id, signature_valid, result, payload)
      values (prov, ev, false, 'invalid_signature', coalesce(p->'payload','{}'));
    return '{"result":"invalid_signature"}';
  end if;
  if coalesce(ev,'') = '' then
    insert into webhook_events(provider, signature_valid, result, payload)
      values (prov, false, 'missing_event_id', coalesce(p->'payload','{}'));
    return '{"result":"missing_event_id"}';
  end if;
  perform pg_advisory_xact_lock(hashtext(prov || ':' || ev));
  if exists (select 1 from webhook_events where provider = prov and event_id = ev and signature_valid and result <> 'duplicate') then
    insert into webhook_events(provider, event_id, signature_valid, result, order_no, payload)
      values (prov, ev, true, 'duplicate', p->>'order_no', coalesce(p->'payload','{}'));
    return '{"result":"duplicate"}';
  end if;
  select * into o from orders where order_no = p->>'order_no' for update;
  if not found then res := 'unknown_order';
  else
    select * into pm from payments where order_id = o.id and method = 'sha7nawy' and transaction_ref = p->>'transaction_ref';
    if not found then res := 'unknown_transaction';
    elsif coalesce(p->>'amount','') !~ '^[0-9]+(\.[0-9]{1,2})?$'
       or (p->>'amount')::numeric <> pm.amount
       or (coalesce(p->>'order_id','') <> '' and p->>'order_id' is distinct from pm.gateway_order_id)
       or (coalesce(p->>'method','') <> '' and p->>'method' is distinct from pm.provider_method)
       or (coalesce(p->>'number','') <> '' and p->>'number' is distinct from pm.sender_phone) then
      res := 'amount_mismatch';
    elsif upper(coalesce(p->>'currency','')) <> upper(pm.currency) then res := 'currency_mismatch';
    elsif st in ('paid','completed') then
      if o.payment_status = 'paid' then res := 'already_paid';
      elsif pm.status <> 'pending' or o.order_state <> 'active' or o.payment_status not in ('pending','failed') then
        res := 'needs_review';
        perform set_actor('gateway', null, null, 'وصل إشعار دفع لطلب يحتاج مراجعة يدوية');
        update payments set status = 'under_review' where id = pm.id;
        update orders set order_state = 'review', payment_status = 'under_review' where id = o.id;
      else
        res := 'accepted';
        perform set_actor('gateway', null, null, null);
        update payments set status = 'paid', paid_at = now() where id = pm.id;
        update orders set payment_status = 'paid', paid_at = now() where id = o.id;
      end if;
    elsif st in ('failed','cancelled','rejected') then
      if pm.status <> 'pending' then res := 'ignored';
      else
        res := 'accepted';
        perform set_actor('gateway', null, null, case st when 'failed' then 'فشلت عملية الدفع' else 'أُلغيت أو رُفضت عملية الدفع' end);
        update payments set status = 'failed', failure_reason = st where id = pm.id;
        update orders set payment_status = 'failed' where id = o.id and payment_status = 'pending';
      end if;
    else res := 'ignored';
    end if;
  end if;
  insert into webhook_events(provider, event_id, signature_valid, result, order_no, payload)
    values (prov, ev, true, res, p->>'order_no', coalesce(p->'payload','{}'));
  if o.id is not null then
    insert into payment_events(order_id, payment_id, type, data)
      values (o.id, pm.id, 'webhook_' || res, jsonb_build_object('event_id', ev, 'status', st, 'amount', p->>'amount'));
  end if;
  return jsonb_build_object('result', res);
end $$;

create or replace function public.admin_payments(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  perform require_admin(p);
  return jsonb_build_object(
    'payments', (select coalesce(jsonb_agg(x), '[]') from (
      select pm.id, o.order_no, pm.method, pm.provider_method, pm.gateway_order_id,
        pm.transaction_ref, pm.sender_phone, pm.amount, pm.currency, pm.status,
        pm.failure_reason, pm.provider_message, pm.provider_transaction_id, pm.paid_at, pm.created_at
      from payments pm join orders o on o.id = pm.order_id order by pm.created_at desc limit 200
    ) x),
    'webhooks', (select coalesce(jsonb_agg(x), '[]') from (
      select provider, event_id, signature_valid, result, order_no, payload, created_at
      from webhook_events order by id desc limit 100
    ) x)
  );
end $$;
