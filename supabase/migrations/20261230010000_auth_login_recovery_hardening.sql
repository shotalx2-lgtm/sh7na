-- Rate-limit authentication attempts and recovery requests without storing raw identifiers.
create table if not exists public.auth_guard_attempts (
  id bigint generated always as identity primary key,
  action text not null check (action in ('login','recovery','verify')),
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  identity_hash text not null check (identity_hash ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);
create index if not exists auth_guard_attempts_ip_idx on public.auth_guard_attempts(action, ip_hash, created_at desc);
create index if not exists auth_guard_attempts_identity_idx on public.auth_guard_attempts(action, identity_hash, created_at desc);
alter table public.auth_guard_attempts enable row level security;
revoke all on public.auth_guard_attempts from public, anon, authenticated;
grant all on public.auth_guard_attempts to service_role;

create or replace function public.api_auth_guard(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_action text := p->>'action';
  v_ip_hash text := p->>'ip_hash';
  v_identity_hash text := p->>'identity_hash';
  v_window interval;
  v_ip_limit integer;
  v_identity_limit integer;
  v_ip_attempts integer;
  v_identity_attempts integer;
begin
  if coalesce(v_action, '') not in ('login','recovery','verify')
     or coalesce(v_ip_hash, '') !~ '^[0-9a-f]{64}$'
     or coalesce(v_identity_hash, '') !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('allowed', false);
  end if;

  if v_action = 'login' then
    v_window := interval '15 minutes';
    v_ip_limit := 12;
    v_identity_limit := 8;
  elsif v_action = 'verify' then
    v_window := interval '15 minutes';
    v_ip_limit := 12;
    v_identity_limit := 6;
  else
    v_window := interval '1 hour';
    v_ip_limit := 8;
    v_identity_limit := 3;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('auth-guard:' || v_action || ':ip:' || v_ip_hash, 0));
  perform pg_advisory_xact_lock(hashtextextended('auth-guard:' || v_action || ':identity:' || v_identity_hash, 0));

  select count(*) into v_ip_attempts
  from public.auth_guard_attempts
  where action = v_action and ip_hash = v_ip_hash and created_at > now() - v_window;

  select count(*) into v_identity_attempts
  from public.auth_guard_attempts
  where action = v_action and identity_hash = v_identity_hash and created_at > now() - v_window;

  if v_ip_attempts >= v_ip_limit or v_identity_attempts >= v_identity_limit then
    return jsonb_build_object('allowed', false);
  end if;

  insert into public.auth_guard_attempts(action, ip_hash, identity_hash)
  values (v_action, v_ip_hash, v_identity_hash);

  delete from public.auth_guard_attempts where created_at < now() - interval '24 hours';
  return jsonb_build_object('allowed', true);
end;
$$;

revoke execute on function public.api_auth_guard(jsonb) from public, anon, authenticated;
grant execute on function public.api_auth_guard(jsonb) to service_role;
