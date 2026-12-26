-- SH7NA: الجداول والقيود والفهارس وسياسات RLS
create table public.products (
  id bigint generated always as identity primary key,
  name text not null check (length(name) between 1 and 60),
  uc integer not null check (uc > 0),
  price numeric(10,2) not null check (price > 0),
  currency text not null default 'EGP',
  image_url text,
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.store_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);

create sequence public.order_no_seq start 100001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_no text not null unique default ('SH7NA-' || nextval('public.order_no_seq')),
  customer_id uuid references auth.users(id) on delete set null,
  idempotency_key uuid not null,
  product_id bigint not null references public.products(id),
  -- نسخة من بيانات الباقة وقت الطلب: تعديل الأسعار لاحقًا لا يغيّر الطلبات القديمة
  product_name text not null,
  uc integer not null,
  price numeric(10,2) not null,
  currency text not null,
  player_id text not null check (player_id ~ '^[0-9]{8,12}$'),
  server text,
  payment_method text check (payment_method in ('vodafone_cash','sha7nawy')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending','under_review','paid','failed','refunded')),
  shipping_status text not null default 'not_started'
    check (shipping_status in ('not_started','preparing','shipped')),
  order_state text not null default 'active'
    check (order_state in ('active','review','rejected','cancelled')),
  customer_note text,
  paid_at timestamptz,
  shipped_at timestamptz,
  shipped_by uuid,
  shipped_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (customer_id, idempotency_key),
  -- لا شحن بدون دفع مؤكد
  check (shipping_status = 'not_started' or payment_status in ('paid','refunded'))
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_player_idx on public.orders (player_id);
create index orders_status_idx on public.orders (payment_status, shipping_status, order_state);
create index orders_created_idx on public.orders (created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id),
  method text not null check (method in ('vodafone_cash','sha7nawy')),
  transaction_ref text,
  sender_phone text,
  amount numeric(10,2) not null,
  currency text not null,
  status text not null check (status in ('pending','under_review','paid','failed','refunded')),
  failure_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index payments_order_idx on public.payments (order_id);
-- لا يُستخدم مرجع تحويل واحد لأكثر من دفعة قائمة
create unique index payments_ref_uniq on public.payments (method, lower(transaction_ref))
  where transaction_ref is not null and status <> 'failed';
-- دفعة قائمة واحدة فقط لكل طلب
create unique index payments_one_open on public.payments (order_id)
  where status in ('pending','under_review','paid');

create table public.payment_events (
  id bigint generated always as identity primary key,
  order_id uuid references public.orders(id),
  payment_id uuid references public.payments(id),
  type text not null,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index payment_events_order_idx on public.payment_events (order_id);

create table public.webhook_events (
  id bigint generated always as identity primary key,
  provider text not null,
  event_id text,
  signature_valid boolean not null,
  result text not null,
  order_no text,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
-- منع معالجة الإشعار نفسه مرتين
create unique index webhook_once on public.webhook_events (provider, event_id)
  where signature_valid and result <> 'duplicate';

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id),
  field text not null,
  old_value text,
  new_value text,
  actor_type text not null,
  actor_id uuid,
  actor_name text,
  note text,
  created_at timestamptz not null default now()
);
create index history_order_idx on public.order_status_history (order_id, id);

create table public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  admin_name text not null,
  action text not null,
  target text,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id),
  type text not null,
  title text not null,
  body text not null,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, id desc);

create table public.support_tickets (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  order_no text,
  message text not null check (length(message) between 5 and 2000),
  reply text,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['products','profiles','store_settings','orders','payments','support_tickets'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- السجلات لا تُعدَّل ولا تُحذف
create function public.forbid_change() returns trigger language plpgsql as $$
begin raise exception 'APPEND_ONLY'; end $$;
do $$ declare t text; begin
  foreach t in array array['order_status_history','payment_events','webhook_events','admin_audit_log'] loop
    execute format('create trigger append_only before update or delete on public.%I for each row execute function public.forbid_change()', t);
    execute format('create trigger no_truncate before truncate on public.%I for each statement execute function public.forbid_change()', t);
  end loop;
end $$;

-- RLS: المتصفح لا يكتب في أي جدول. القراءة المباشرة محصورة في بيانات صاحبها فقط.
do $$ declare t text; begin
  foreach t in array array['products','profiles','admin_users','store_settings','orders','payments','payment_events',
    'webhook_events','order_status_history','admin_audit_log','notifications','support_tickets'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
revoke all on sequence public.order_no_seq from anon, authenticated;

grant select on public.products to anon, authenticated;
create policy products_read on public.products for select using (active);
grant select on public.store_settings to anon, authenticated;
create policy settings_read on public.store_settings for select using (is_public);
grant select on public.profiles, public.orders, public.payments, public.order_status_history,
  public.notifications, public.support_tickets to authenticated;
create policy own_profile on public.profiles for select to authenticated using (id = auth.uid());
create policy own_orders on public.orders for select to authenticated using (customer_id = auth.uid());
create policy own_payments on public.payments for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy own_history on public.order_status_history for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy own_notifications on public.notifications for select to authenticated using (user_id = auth.uid());
create policy own_tickets on public.support_tickets for select to authenticated using (user_id = auth.uid());
