-- Harden direct Data API access. The website uses its server API (service_role)
-- for all table reads; browsers only call the website endpoints and Supabase Auth.
-- Keep RLS enabled as defense in depth, but remove browser table grants and policies.

drop policy if exists own_notifications on public.notifications;
drop policy if exists own_history on public.order_status_history;
drop policy if exists own_orders on public.orders;
drop policy if exists own_payments on public.payments;
drop policy if exists own_profile on public.profiles;
drop policy if exists own_tickets on public.support_tickets;
drop policy if exists products_read on public.products;
drop policy if exists settings_read on public.store_settings;

revoke all on table
  public.notifications,
  public.order_status_history,
  public.orders,
  public.payments,
  public.profiles,
  public.support_tickets,
  public.products,
  public.store_settings
from public, anon, authenticated;

-- Product and logo assets are intentionally public, but constrain uploads
-- even at the Storage bucket layer. The admin API also validates file signatures.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    update storage.buckets
       set file_size_limit = 1000000,
           allowed_mime_types = array['image/png','image/jpeg','image/webp']::text[]
     where id = 'store';
  end if;
end
$$;
