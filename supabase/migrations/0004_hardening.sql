-- تثبيت search_path للدوال المساعدة
alter function public.touch_updated_at() set search_path = public;
alter function public.forbid_change() set search_path = public;
alter function public.set_actor(text, uuid, text, text) set search_path = public;
alter function public.status_code(public.orders) set search_path = public;
