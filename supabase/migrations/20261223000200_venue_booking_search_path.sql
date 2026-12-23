-- fixed search_path on the small booking helpers (Supabase security advisor)
alter function public.vb_today() set search_path = public;
alter function public.vb_clash(text, text) set search_path = public;
alter function public.vb_same(text, text, text, text) set search_path = public;
alter function public.vb_price(public.vb_config, text, text) set search_path = public;
