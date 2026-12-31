-- SH7NA Pay: Vodafone Cash device inbox. Device events remain unverified and never auto-confirm orders.
create table public.sh7na_pay_devices (
 id uuid primary key default gen_random_uuid(),
 device_name text not null check(length(device_name) between 1 and 80),
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 created_by uuid not null, created_at timestamptz not null default now(),
 last_seen_at timestamptz, last_sync_at timestamptz, revoked_at timestamptz
);
create index sh7na_pay_devices_active_idx on public.sh7na_pay_devices(created_at desc) where revoked_at is null;
create table public.sh7na_pay_events (
 id uuid primary key default gen_random_uuid(),
 device_id uuid not null references public.sh7na_pay_devices(id),
 external_event_id text not null check(length(external_event_id) between 1 and 128),
 transaction_ref text, sender_phone text,
 amount numeric(10,2) not null check(amount > 0 and amount <= 100000),
 occurred_at timestamptz not null,
 matched_payment_id uuid references public.payments(id),
 match_status text not null default 'unmatched' check(match_status in ('unmatched','matched_review','ambiguous','duplicate')),
 created_at timestamptz not null default now(), unique(device_id,external_event_id)
);
create index sh7na_pay_events_created_idx on public.sh7na_pay_events(created_at desc);
create index sh7na_pay_events_ref_idx on public.sh7na_pay_events(lower(transaction_ref)) where transaction_ref is not null;
alter table public.sh7na_pay_devices enable row level security;
alter table public.sh7na_pay_events enable row level security;
revoke all on public.sh7na_pay_devices, public.sh7na_pay_events from public, anon, authenticated;
grant all on public.sh7na_pay_devices, public.sh7na_pay_events to service_role;

create or replace function public.admin_sh7na_pay(p jsonb) returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 perform require_admin(p);
 return jsonb_build_object(
  'wallet',coalesce(setting('vodafone'),'{}'::jsonb),
  'summary',jsonb_build_object(
   'confirmed',(select count(*) from payments where method='vodafone_cash' and status='paid'),
   'pending',(select count(*) from payments where method='vodafone_cash' and status='under_review'),
   'unmatched_events',(select count(*) from sh7na_pay_events where match_status='unmatched'),
   'matched_review',(select count(*) from sh7na_pay_events where match_status='matched_review')),
  'devices',(select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) from
   (select id,device_name,created_at,last_seen_at,last_sync_at,revoked_at from sh7na_pay_devices order by created_at desc limit 20) x),
  'events',(select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) from
   (select e.id,e.external_event_id,e.transaction_ref,e.sender_phone,e.amount,e.occurred_at,e.match_status,e.created_at,o.order_no
    from sh7na_pay_events e left join payments pm on pm.id=e.matched_payment_id
    left join orders o on o.id=pm.order_id order by e.created_at desc limit 100) x),
  'payments',(select coalesce(jsonb_agg(x order by x.created_at desc),'[]'::jsonb) from
   (select pm.id,o.order_no,o.player_id,pm.transaction_ref,pm.sender_phone,pm.amount,pm.status,pm.created_at,pm.paid_at
    from payments pm join orders o on o.id=pm.order_id where pm.method='vodafone_cash'
    order by pm.created_at desc limit 100) x),
  'last_sync_at',(select max(last_sync_at) from sh7na_pay_devices where revoked_at is null));
end $$;

create or replace function public.admin_register_payment_device(p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare d sh7na_pay_devices;
begin
 perform require_admin(p);
 if coalesce(p->>'token_hash','') !~ '^[a-f0-9]{64}$' or length(trim(coalesce(p->>'device_name',''))) not between 1 and 80 then raise exception 'BAD_INPUT'; end if;
 insert into sh7na_pay_devices(device_name,token_hash,created_by)
 values(trim(p->>'device_name'),p->>'token_hash',(p->>'admin')::uuid) returning * into d;
 perform admin_audit(p,'register_payment_device',d.id::text,jsonb_build_object('device_name',d.device_name));
 return jsonb_build_object('id',d.id,'device_name',d.device_name,'created_at',d.created_at);
end $$;

create or replace function public.admin_revoke_payment_device(p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare d sh7na_pay_devices;
begin
 perform require_admin(p);
 update sh7na_pay_devices set revoked_at=coalesce(revoked_at,now()) where id=(p->>'device_id')::uuid returning * into d;
 if not found then raise exception 'NOT_FOUND'; end if;
 perform admin_audit(p,'revoke_payment_device',d.id::text,jsonb_build_object('device_name',d.device_name));
 return jsonb_build_object('ok',true,'revoked_at',d.revoked_at);
end $$;

create or replace function public.api_payment_device_sync(p jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare d sh7na_pay_devices; ev jsonb; v_ref text; v_sender text; v_external text;
 v_amount numeric(10,2); v_at timestamptz; v_count integer; v_payment uuid;
 accepted integer:=0; duplicates integer:=0; invalid integer:=0;
begin
 if coalesce(p->>'token_hash','') !~ '^[a-f0-9]{64}$' or jsonb_typeof(p->'events') <> 'array'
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
   select count(*),min(pm.id) into v_count,v_payment from payments pm
   where pm.method='vodafone_cash' and pm.status='under_review'
    and pm.transaction_ref is not null and lower(pm.transaction_ref)=lower(v_ref) and pm.amount=v_amount;
  end if;
  insert into sh7na_pay_events(device_id,external_event_id,transaction_ref,sender_phone,amount,occurred_at,matched_payment_id,match_status)
  values(d.id,v_external,v_ref,v_sender,v_amount,v_at,
   case when v_count=1 then v_payment else null end,
   case when v_count=1 then 'matched_review' when v_count>1 then 'ambiguous' else 'unmatched' end)
  on conflict(device_id,external_event_id) do nothing;
  if found then accepted:=accepted+1; else duplicates:=duplicates+1; end if;
 end loop;
 update sh7na_pay_devices set last_seen_at=now(),last_sync_at=now() where id=d.id;
 return jsonb_build_object('ok',true,'accepted',accepted,'duplicates',duplicates,'invalid',invalid,'verified',false,
  'message','تم استلام بيانات التحويل للمراجعة فقط؛ لم يتم تأكيد أي طلب تلقائيًا.');
end $$;
revoke all on function public.admin_sh7na_pay(jsonb) from public,anon,authenticated;
revoke all on function public.admin_register_payment_device(jsonb) from public,anon,authenticated;
revoke all on function public.admin_revoke_payment_device(jsonb) from public,anon,authenticated;
revoke all on function public.api_payment_device_sync(jsonb) from public,anon,authenticated;
grant execute on function public.admin_sh7na_pay(jsonb) to service_role;
grant execute on function public.admin_register_payment_device(jsonb) to service_role;
grant execute on function public.admin_revoke_payment_device(jsonb) to service_role;
grant execute on function public.api_payment_device_sync(jsonb) to service_role;
