-- SH7NA: إدارة حملات الإشعارات داخل لوحة الإدارة
create table public.notification_campaigns (
  id bigint generated always as identity primary key,
  request_key uuid not null unique,
  title text not null check (length(title) between 1 and 80),
  body text not null check (length(body) between 1 and 500),
  recipient_count integer not null default 0 check (recipient_count >= 0),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now()
);

alter table public.notification_campaigns enable row level security;
revoke all on public.notification_campaigns from anon, authenticated, service_role;
create trigger notification_campaigns_append_only
  before update or delete on public.notification_campaigns
  for each row execute function public.forbid_change();
create trigger notification_campaigns_no_truncate
  before truncate on public.notification_campaigns
  for each statement execute function public.forbid_change();

create function public.admin_notifications(p jsonb)
returns jsonb language plpgsql stable security definer set search_path = pg_catalog as $$
begin
  perform public.require_admin(p);
  return pg_catalog.jsonb_build_object(
    'customer_count', (select count(distinct customer_id) from public.orders where customer_id is not null),
    'campaigns', (select coalesce(pg_catalog.jsonb_agg(pg_catalog.to_jsonb(x) order by x.id desc), '[]'::jsonb)
      from (select id, title, body, recipient_count, created_at
        from public.notification_campaigns order by id desc limit 50) x)
  );
end $$;

create function public.admin_send_notification(p jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  who text := public.require_admin(p);
  request_id pg_catalog.uuid;
  title_text text := trim(coalesce(p->>'title',''));
  body_text text := trim(coalesce(p->>'body',''));
  recipient_total integer := 0;
  c public.notification_campaigns;
begin
  if coalesce(p->>'request_key','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or length(title_text) not between 1 and 80 or length(body_text) not between 1 and 500 then
    raise exception 'BAD_INPUT';
  end if;
  request_id := (p->>'request_key')::uuid;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext(request_id::text));
  select * into c from public.notification_campaigns where request_key = request_id;
  if found then
    return jsonb_build_object('ok', true, 'duplicate', true, 'recipient_count', c.recipient_count, 'campaign_id', c.id);
  end if;

  insert into public.notifications(user_id, type, title, body)
    select distinct o.customer_id, 'announcement', title_text, body_text
    from public.orders o where o.customer_id is not null;
  get diagnostics recipient_total = row_count;

  if recipient_total = 0 then raise exception 'NO_RECIPIENTS'; end if;

  insert into public.notification_campaigns(request_key, title, body, recipient_count, created_by)
    values (request_id, title_text, body_text, recipient_total, (p->>'admin')::uuid)
    returning * into c;

  perform public.admin_audit(p, 'send_notification', c.id::text,
    jsonb_build_object('title', title_text, 'recipient_count', recipient_total));
  return jsonb_build_object('ok', true, 'duplicate', false, 'recipient_count', recipient_total, 'campaign_id', c.id);
end $$;

revoke execute on function public.admin_notifications(jsonb) from public, anon, authenticated;
revoke execute on function public.admin_send_notification(jsonb) from public, anon, authenticated;
grant execute on function public.admin_notifications(jsonb) to service_role;
grant execute on function public.admin_send_notification(jsonb) to service_role;
