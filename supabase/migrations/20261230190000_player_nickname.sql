-- Store the player's in-game PUBG nickname and round payment amount for Sha7nawy.
alter table public.orders add column if not exists player_name text;
do $block$ begin
  if not exists (select 1 from pg_constraint where conname='orders_player_name_length' and conrelid='public.orders'::regclass) then
    alter table public.orders add constraint orders_player_name_length
      check (player_name is null or length(trim(player_name)) between 2 and 40) not valid;
  end if;
end $block$;

create or replace function public.order_json(o public.orders, full_view boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', o.id, 'order_no', o.order_no, 'product_name', o.product_name, 'uc', o.uc, 'price', o.price,
    'currency', o.currency, 'player_id', o.player_id, 'player_name', o.player_name, 'server', o.server, 'payment_method', o.payment_method,
    'payment_status', o.payment_status, 'shipping_status', o.shipping_status, 'order_state', o.order_state,
    'status', status_code(o), 'customer_note', o.customer_note, 'created_at', o.created_at, 'paid_at', o.paid_at,
    'shipped_at', o.shipped_at,
    'payments', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'method', p.method, 'status', p.status, 'amount', p.amount,
        'currency', p.currency, 'transaction_ref', p.transaction_ref, 'sender_phone', p.sender_phone,
        'failure_reason', p.failure_reason, 'created_at', p.created_at, 'paid_at', p.paid_at) order by p.created_at)
      from payments p where p.order_id = o.id), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('field', h.field, 'old', h.old_value, 'new', h.new_value,
        'at', h.created_at, 'note', h.note,
        'actor', case when full_view then coalesce(h.actor_name, h.actor_type) else h.actor_type end) order by h.id)
      from order_status_history h where h.order_id = o.id), '[]'))
  || case when full_view then jsonb_build_object('customer_id', o.customer_id, 'shipped_by_name', o.shipped_by_name,
       'customer_email', (select email from auth.users u where u.id = o.customer_id),
       'events', coalesce((select jsonb_agg(jsonb_build_object('type', e.type, 'data', e.data, 'at', e.created_at) order by e.id)
          from payment_events e where e.order_id = o.id), '[]')) else '{}'::jsonb end $$;

create or replace function public.api_create_order(p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
declare uid uuid := (p->>'user')::uuid; pr products; o orders; key uuid; player_name_value text := trim(coalesce(p->>'player_name',''));
begin
  if uid is null or coalesce(p->>'idempotency_key','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or coalesce(p->>'product_id','') !~ '^[0-9]{1,12}$' then raise exception 'BAD_INPUT'; end if;
  key := (p->>'idempotency_key')::uuid;
  perform pg_advisory_xact_lock(hashtext(uid::text));
  select * into o from orders where customer_id = uid and idempotency_key = key;
  if found then return order_json(o, false); end if;
  if coalesce((setting('site')->>'accept_orders')::boolean, true) is false then raise exception 'ORDERS_CLOSED'; end if;
  if coalesce(p->>'player_id','') !~ '^[0-9]{8,12}$' then raise exception 'BAD_PLAYER_ID'; end if;
  if length(player_name_value) not between 2 and 40 then raise exception 'BAD_PLAYER_NAME'; end if;
  select * into pr from products where id = (p->>'product_id')::bigint and active;
  if not found then raise exception 'PRODUCT_UNAVAILABLE'; end if;
  if (select count(*) from orders where customer_id = uid and payment_status in ('pending','failed') and order_state = 'active') >= 5 then
    raise exception 'TOO_MANY_PENDING'; end if;
  perform set_actor('customer', uid, null, null);
  insert into orders(customer_id, idempotency_key, product_id, product_name, uc, price, currency, player_id, player_name)
    values (uid, key, pr.id, pr.name, pr.uc, pr.price, pr.currency, p->>'player_id', player_name_value) returning * into o;
  return order_json(o, false);
end $$;
