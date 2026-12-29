-- Signup hardening: atomic rate limits for phone-account creation.
create table if not exists public.auth_signup_attempts (
  id bigint generated always as identity primary key,
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  phone_hash text not null check (phone_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists auth_signup_attempts_ip_time_idx on public.auth_signup_attempts(ip_hash, created_at desc);
create index if not exists auth_signup_attempts_phone_time_idx on public.auth_signup_attempts(phone_hash, created_at desc);
alter table public.auth_signup_attempts enable row level security;
revoke all on public.auth_signup_attempts from public, anon, authenticated;
grant all on public.auth_signup_attempts to service_role;

create or replace function public.api_auth_signup_allowed(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ip_hash text := p->>'ip_hash';
  v_phone_hash text := p->>'phone_hash';
  ip_attempts integer;
  phone_attempts integer;
begin
  if coalesce(v_ip_hash, '') !~ '^[0-9a-f]{64}$'
     or coalesce(v_phone_hash, '') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('allowed', false);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('signup-ip:' || v_ip_hash, 0));
  perform pg_advisory_xact_lock(hashtextextended('signup-phone:' || v_phone_hash, 0));

  select count(*) into ip_attempts
  from public.auth_signup_attempts
  where auth_signup_attempts.ip_hash = v_ip_hash
    and created_at > now() - interval '15 minutes';

  select count(*) into phone_attempts
  from public.auth_signup_attempts
  where auth_signup_attempts.phone_hash = v_phone_hash
    and created_at > now() - interval '1 hour';

  if ip_attempts >= 5 or phone_attempts >= 3 then
    return jsonb_build_object('allowed', false);
  end if;

  insert into public.auth_signup_attempts(ip_hash, phone_hash)
  values (v_ip_hash, v_phone_hash);

  delete from public.auth_signup_attempts
  where created_at < now() - interval '24 hours';

  return jsonb_build_object('allowed', true);
end;
$$;

revoke execute on function public.api_auth_signup_allowed(jsonb) from public, anon, authenticated;
grant execute on function public.api_auth_signup_allowed(jsonb) to service_role;
