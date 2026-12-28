create or replace function public.api_push_broadcast_subscriptions(p jsonb)
returns jsonb language sql stable security definer set search_path = pg_catalog as $$
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
    'endpoint',s.endpoint,'p256dh',s.p256dh,'auth',s.auth_secret
  )), '[]'::jsonb)
  from private.web_push_subscriptions s
$$;

revoke execute on function public.api_push_broadcast_subscriptions(jsonb) from public, anon, authenticated;
grant execute on function public.api_push_broadcast_subscriptions(jsonb) to service_role;
