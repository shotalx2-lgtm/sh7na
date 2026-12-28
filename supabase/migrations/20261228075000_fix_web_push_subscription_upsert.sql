create or replace function public.api_push_subscribe(p jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  uid uuid := (p->>'user')::uuid;
  endpoint_value text := trim(coalesce(p->>'endpoint',''));
  public_key_value text := trim(coalesce(p->>'p256dh',''));
  auth_value text := trim(coalesce(p->>'auth',''));
  expiry bigint := nullif(p->>'expiration_time','')::bigint;
  ua text := left(coalesce(p->>'user_agent',''), 300);
  owner_id uuid;
begin
  if uid is null or length(endpoint_value) not between 20 and 2048 or endpoint_value !~ '^https://'
     or length(public_key_value) not between 20 and 256 or length(auth_value) not between 10 and 256 then
    raise exception 'BAD_INPUT';
  end if;
  if not exists(select 1 from auth.users where id=uid) then raise exception 'NOT_FOUND'; end if;

  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(endpoint_value));
  select s.user_id into owner_id from private.web_push_subscriptions s where s.endpoint=endpoint_value;
  if found and owner_id is distinct from uid then raise exception 'NOT_ALLOWED'; end if;
  if not found and
     (select count(*) from private.web_push_subscriptions s where s.user_id=uid) >= 10 then
    raise exception 'TOO_MANY';
  end if;

  insert into private.web_push_subscriptions(endpoint,user_id,p256dh,auth_secret,expiration_time,user_agent)
    values(endpoint_value,uid,public_key_value,auth_value,expiry,ua)
    on conflict(endpoint) do update set
      p256dh=excluded.p256dh, auth_secret=excluded.auth_secret,
      expiration_time=excluded.expiration_time,user_agent=excluded.user_agent,updated_at=now();

  return pg_catalog.jsonb_build_object('ok',true);
end $$;

revoke execute on function public.api_push_subscribe(jsonb) from public, anon, authenticated;
grant execute on function public.api_push_subscribe(jsonb) to service_role;
