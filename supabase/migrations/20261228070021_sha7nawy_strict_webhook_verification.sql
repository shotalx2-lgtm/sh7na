-- Strict Sha7nawy v2 webhook authentication and payment reconciliation.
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

  if (coalesce(p->>'order_id','') <> '' and p->>'order_id' is distinct from pm.gateway_order_id)
     or amount_value <> pm.amount
     or upper(coalesce(p->>'currency','')) <> upper(pm.currency)
     or p->>'provider_method' is distinct from pm.provider_method
     or p->>'wallet_number' is distinct from pm.sender_phone then
    insert into payment_events(order_id, payment_id, type, data)
      values (o.id, pm.id, 'gateway_info_mismatch', jsonb_build_object('reference', pm.transaction_ref));
    return jsonb_build_object('result','mismatch');
  end if;

  if pm.status = 'paid' or o.payment_status = 'paid' then return jsonb_build_object('result','already_paid'); end if;

  if st in ('completed','paid') then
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

create or replace function public.api_gateway_event(p jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  prov text := coalesce(p->>'provider','sha7nawy');
  ev text := p->>'event_id';
  event_name text := coalesce(p->>'event_name','');
  res text;
  o orders;
  pm payments;
  st text := lower(coalesce(p->>'status',''));
  amount_value numeric;
  ref text := coalesce(p->>'transaction_ref','');
  valid boolean := coalesce((p->>'signature_valid')::boolean, false);
begin
  if not valid then
    insert into webhook_events(provider, event_id, signature_valid, result, payload)
      values (prov, nullif(ev,''), false, 'invalid_signature', coalesce(p->'payload','{}'));
    return '{"result":"invalid_signature"}';
  end if;

  if coalesce(ev,'') = '' then
    insert into webhook_events(provider, signature_valid, result, payload)
      values (prov, false, 'missing_event_id', coalesce(p->'payload','{}'));
    return '{"result":"missing_event_id"}';
  end if;

  if prov <> 'sha7nawy' or event_name not in ('transaction.completed','transaction.rejected') then
    insert into webhook_events(provider, event_id, signature_valid, result, payload)
      values (prov, ev, false, 'invalid_event', coalesce(p->'payload','{}'));
    return '{"result":"invalid_event"}';
  end if;

  if coalesce(p->>'amount','') !~ '^[0-9]+(\.[0-9]{1,2})?$' then
    insert into webhook_events(provider, event_id, signature_valid, result, payload)
      values (prov, ev, false, 'invalid_amount', coalesce(p->'payload','{}'));
    return '{"result":"invalid_amount"}';
  end if;
  amount_value := (p->>'amount')::numeric;

  if coalesce(ref,'') !~ '^[A-Za-z0-9_-]{4,160}$'
     or coalesce(p->>'wallet_number','') !~ '^01[0125][0-9]{8}$'
     or p->>'provider_method' not in ('vf_cash','or_cash','et_cash')
     or upper(coalesce(p->>'currency','')) <> 'EGP'
     or (event_name = 'transaction.completed' and st not in ('completed','paid'))
     or (event_name = 'transaction.rejected' and st not in ('rejected','failed')) then
    insert into webhook_events(provider, event_id, signature_valid, result, payload)
      values (prov, ev, false, 'invalid_event_data', coalesce(p->'payload','{}'));
    return '{"result":"invalid_event_data"}';
  end if;

  perform pg_advisory_xact_lock(hashtext(prov || ':' || ev));
  if exists (select 1 from webhook_events
      where provider = prov and event_id = ev and signature_valid and result <> 'duplicate') then
    insert into webhook_events(provider, event_id, signature_valid, result, payload)
      values (prov, ev, true, 'duplicate', coalesce(p->'payload','{}'));
    return '{"result":"duplicate"}';
  end if;

  -- Resolve by the signed reference, not by an unsigned order number in the body.
  select * into pm from payments where method = 'sha7nawy' and transaction_ref = ref
    order by created_at desc limit 1 for update;
  if not found then
    res := 'unknown_transaction';
  else
    select * into o from orders where id = pm.order_id for update;
    if not found then
      res := 'unknown_order';
    elsif amount_value <> pm.amount
       or upper(coalesce(p->>'currency','')) <> upper(pm.currency)
       or p->>'provider_method' is distinct from pm.provider_method
       or p->>'wallet_number' is distinct from pm.sender_phone
       or (coalesce(p->>'order_id','') <> '' and p->>'order_id' is distinct from pm.gateway_order_id) then
      res := 'mismatch';
      insert into payment_events(order_id, payment_id, type, data)
        values (o.id, pm.id, 'gateway_webhook_mismatch', jsonb_build_object('reference', ref, 'event_id', ev));
    elsif event_name = 'transaction.completed' then
      if pm.status = 'paid' or o.payment_status = 'paid' then
        res := 'already_paid';
      elsif pm.status <> 'pending' or o.order_state <> 'active' or o.payment_status <> 'pending' then
        res := 'needs_review';
        perform set_actor('gateway', null, null, 'وصل إشعار دفع موثوق لطلب يحتاج مراجعة يدوية');
        update payments set status = 'under_review',
          provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''),160),'') where id = pm.id;
        update orders set order_state = 'review', payment_status = 'under_review' where id = o.id;
        insert into payment_events(order_id, payment_id, type, data)
          values (o.id, pm.id, 'gateway_webhook_needs_review', jsonb_build_object('reference', ref, 'event_id', ev));
      else
        res := 'accepted';
        perform set_actor('gateway', null, null, null);
        update payments set status = 'paid', paid_at = now(),
          provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''),160),'') where id = pm.id;
        update orders set payment_status = 'paid', paid_at = now() where id = o.id;
        insert into payment_events(order_id, payment_id, type, data)
          values (o.id, pm.id, 'gateway_webhook_confirmed',
            jsonb_build_object('reference', ref, 'event_id', ev, 'amount', pm.amount, 'currency', pm.currency));
      end if;
    else
      if pm.status <> 'pending' then
        res := case when pm.status = 'paid' then 'already_paid' else 'ignored' end;
      else
        res := 'accepted';
        perform set_actor('gateway', null, null, 'رفضت بوابة الدفع العملية');
        update payments set status = 'failed', failure_reason = st,
          provider_transaction_id = nullif(left(coalesce(p->>'provider_transaction_id',''),160),'') where id = pm.id;
        update orders set payment_status = 'failed' where id = o.id and payment_status = 'pending';
        insert into payment_events(order_id, payment_id, type, data)
          values (o.id, pm.id, 'gateway_webhook_rejected',
            jsonb_build_object('reference', ref, 'event_id', ev, 'status', st));
      end if;
    end if;
  end if;

  insert into webhook_events(provider, event_id, signature_valid, result, order_no, payload)
    values (prov, ev, true, res, case when o.id is not null then o.order_no else null end, coalesce(p->'payload','{}'));
  return jsonb_build_object('result', res);
end $$;

revoke execute on function public.api_gateway_check_claim(jsonb) from public, anon, authenticated;
revoke execute on function public.api_gateway_reconcile(jsonb) from public, anon, authenticated;
revoke execute on function public.api_gateway_event(jsonb) from public, anon, authenticated;
grant execute on function public.api_gateway_check_claim(jsonb) to service_role;
grant execute on function public.api_gateway_reconcile(jsonb) to service_role;
grant execute on function public.api_gateway_event(jsonb) to service_role;
