-- SH7NA: secure Web Push subscriptions and server-only VAPID configuration.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create table private.web_push_config (
  singleton boolean primary key default true check (singleton),
  public_key text not null,
  private_key text not null,
  subject text not null,
  updated_at timestamptz not null default now()
);
revoke all on private.web_push_config from public, anon, authenticated, service_role;

create table private.web_push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  p256dh text not null,
  auth_secret text not null,
  expiration_time bigint,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (length(endpoint) between 20 and 2048),
  check (endpoint ~ '^https://'),
  check (length(p256dh) between 20 and 256),
  check (length(auth_secret) between 10 and 256)
);
create index web_push_user_idx on private.web_push_subscriptions(user_id);
revoke all on private.web_push_subscriptions from public, anon, authenticated, service_role;

create or replace function public.api_push_config(p jsonb)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(
    (select pg_catalog.jsonb_build_object('public_key', c.public_key, 'subject', c.subject)
       from private.web_push_config c where c.singleton),
    pg_catalog.jsonb_build_object('enabled', false)
  )
$$;

create or replace function public.api_push_server_config(p jsonb)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(
    (select pg_catalog.jsonb_build_object('public_key', c.public_key, 'private_key', c.private_key, 'subject', c.subject)
       from private.web_push_config c where c.singleton),
    pg_catalog.jsonb_build_object('enabled', false)
  )
$$;

create or replace function public.api_push_subscribe(p jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  uid uuid := (p->>'user')::uuid;
  endpoint_value text := trim(coalesce(p->>'endpoint',''));
  public_key_value text := trim(coalesce(p->>'p256dh',''));
  auth_value text := trim(coalesce(p->>'auth',''));
  expiry bigint := nullif(p->>'expiration_time','')::bigint;
  ua text := left(coalesce(p->>'user_agent',''), 300);
begin
  if uid is null or length(endpoint_value) not between 20 and 2048 or endpoint_value !~ '^https://'
     or length(public_key_value) not between 20 and 256 or length(auth_value) not between 10 and 256 then
    raise exception 'BAD_INPUT';
  end if;
  if not exists(select 1 from auth.users where id=uid) then raise exception 'NOT_FOUND'; end if;
  if not exists(select 1 from private.web_push_subscriptions where endpoint=endpoint_value) and
     (select count(*) from private.web_push_subscriptions where user_id=uid) >= 10 then
    raise exception 'TOO_MANY';
  end if;
  insert into private.web_push_subscriptions(endpoint,user_id,p256dh,auth_secret,expiration_time,user_agent)
    values(endpoint_value,uid,public_key_value,auth_value,expiry,ua)
    on conflict(endpoint) do update set
      p256dh=excluded.p256dh, auth_secret=excluded.auth_secret,
      expiration_time=excluded.expiration_time,user_agent=excluded.user_agent,updated_at=now()
    where private.web_push_subscriptions.user_id=excluded.user_id;
  if not exists(select 1 from private.web_push_subscriptions where endpoint=endpoint_value and user_id=uid) then
    raise exception 'NOT_ALLOWED';
  end if;
  return pg_catalog.jsonb_build_object('ok',true);
end $$;

create or replace function public.api_push_unsubscribe(p jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
begin
  delete from private.web_push_subscriptions
    where user_id=(p->>'user')::uuid and endpoint=p->>'endpoint';
  return pg_catalog.jsonb_build_object('ok',true);
end $$;

create or replace function public.api_push_remove_endpoint(p jsonb)
returns jsonb language sql security definer set search_path = pg_catalog as $$
  with removed as (
    delete from private.web_push_subscriptions where endpoint=p->>'endpoint' returning endpoint
  )
  select pg_catalog.jsonb_build_object('ok',true,'removed',(select count(*) from removed))
$$;

create or replace function public.api_push_subscriptions_for_users(p jsonb)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_secret
  )), '[]'::jsonb)
  from private.web_push_subscriptions s
  where s.user_id = any(array(select jsonb_array_elements_text(coalesce(p->'user_ids','[]'::jsonb))::uuid))
$$;

create or replace function public.api_push_subscriptions_for_payment(p jsonb)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_secret
  )), '[]'::jsonb)
  from private.web_push_subscriptions s
  join public.payments pm on pm.transaction_ref=p->>'reference'
  join public.orders o on o.id=pm.order_id and o.customer_id=s.user_id
  where pm.method='sha7nawy'
$$;

create or replace function public.api_push_broadcast_subscriptions(p jsonb)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_secret
  )), '[]'::jsonb)
  from private.web_push_subscriptions s
  where exists(select 1 from public.orders o where o.customer_id=s.user_id)
$$;

create or replace function public.api_push_delivery_enabled(p jsonb)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((setting('notifications')->>coalesce(p->>'kind',''))::boolean,true)
$$;

revoke execute on function public.api_push_config(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_server_config(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_subscribe(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_unsubscribe(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_remove_endpoint(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_subscriptions_for_users(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_subscriptions_for_payment(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_broadcast_subscriptions(jsonb) from public, anon, authenticated;
revoke execute on function public.api_push_delivery_enabled(jsonb) from public, anon, authenticated;
grant execute on function public.api_push_config(jsonb) to service_role;
grant execute on function public.api_push_server_config(jsonb) to service_role;
grant execute on function public.api_push_subscribe(jsonb) to service_role;
grant execute on function public.api_push_unsubscribe(jsonb) to service_role;
grant execute on function public.api_push_remove_endpoint(jsonb) to service_role;
grant execute on function public.api_push_subscriptions_for_users(jsonb) to service_role;
grant execute on function public.api_push_subscriptions_for_payment(jsonb) to service_role;
grant execute on function public.api_push_broadcast_subscriptions(jsonb) to service_role;
grant execute on function public.api_push_delivery_enabled(jsonb) to service_role;
