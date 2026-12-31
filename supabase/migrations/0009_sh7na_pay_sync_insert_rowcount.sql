create or replace function public.api_payment_device_sync(p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare d sh7na_pay_devices; ev jsonb; v_ref text; v_sender text; v_external text;
 v_amount numeric(10,2); v_at timestamptz; v_count integer; v_payment uuid; v_rows integer;
 accepted integer:=0; duplicates integer:=0; invalid integer:=0;
begin
 if coalesce(p->>'token_hash','') !~ '^[a-f0-9]{64}$'
    or coalesce(jsonb_typeof(p->'events'),'') <> 'array'
    or jsonb_array_length(p->'events') > 50 then raise exception 'DEVICE_BAD_INPUT'; end if;
 select * into d from sh7na_pay_devices where token_hash=p->>'token_hash' and revoked_at is null for update;
 if not found then raise exception 'DEVICE_UNAUTHORIZED'; end if;
 for ev in select value from jsonb_array_elements(p->'events') loop
  v_external:=left(coalesce(ev->>'external_id',''),128);
  v_ref:=nullif(trim(coalesce(ev->>'reference','')),'');
  v_sender:=nullif(trim(coalesce(ev->>'sender_phone','')),'');
  begin
   v_amount:=(ev->>'amount')::numeric;
   v_at:=coalesce(nullif(ev->>'occurred_at','')::timestamptz,now());
  exception when others then invalid:=invalid+1; continue; end;
  if v_external='' or v_amount<=0 or v_amount>100000
   or (v_ref is not null and v_ref !~ '^[A-Za-z0-9]{6,30}$')
   or (v_sender is not null and v_sender !~ '^01[0125][0-9]{8}$') then invalid:=invalid+1; continue; end if;
  v_payment:=null; v_count:=0;
  if v_ref is not null then
   select count(*),(array_agg(pm.id))[1] into v_count,v_payment from payments pm
   where pm.method='vodafone_cash' and pm.status='under_review'
    and pm.transaction_ref is not null and lower(pm.transaction_ref)=lower(v_ref) and pm.amount=v_amount;
  end if;
  insert into sh7na_pay_events(device_id,external_event_id,transaction_ref,sender_phone,amount,occurred_at,matched_payment_id,match_status)
  values(d.id,v_external,v_ref,v_sender,v_amount,v_at,
   case when v_count=1 then v_payment else null end,
   case when v_count=1 then 'matched_review' when v_count>1 then 'ambiguous' else 'unmatched' end)
  on conflict(device_id,external_event_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows>0 then accepted:=accepted+1; else duplicates:=duplicates+1; end if;
 end loop;
 update sh7na_pay_devices set last_seen_at=now(),last_sync_at=now() where id=d.id;
 return jsonb_build_object('ok',true,'accepted',accepted,'duplicates',duplicates,'invalid',invalid,'verified',false,
  'message','تم استلام بيانات التحويل للمراجعة فقط؛ لم يتم تأكيد أي طلب تلقائيًا.');
end $$;
revoke all on function public.api_payment_device_sync(jsonb) from public,anon,authenticated;
grant execute on function public.api_payment_device_sync(jsonb) to service_role;