-- Chairman, 25-Dec-2026 — fix: approved members of a flat see (and can pay / cancel) the flat's event entries and meal passes,
-- not only the ones they booked themselves. E.g. E-903 has 5 event bookings; a family member who joined later now sees them in "My entries".
-- "Approved" = an active resident record with a role (owner / tenant / family) on the same flat. Everyone else sees only their own, as before.

create or replace function public.flat_mates() returns setof uuid language sql stable security definer set search_path = public as $$
  select auth.uid() where auth.uid() is not null
  union
  select b.user_id from public.res_people a join public.res_people b on b.block = a.block and b.flat = a.flat
   where a.user_id = auth.uid() and a.status = 'active' and a.role is not null
     and b.status = 'active' and b.role is not null and b.user_id is not null
$$;
revoke all on function public.flat_mates() from public, anon;
grant execute on function public.flat_mates() to authenticated;

do $$
declare f record; src text; out text;
  rules text[][] := array[
    -- function, old text, new text
    array['ev_my',        'from public.ev_regs r where r.user_id = auth.uid()', 'from public.ev_regs r where r.user_id in (select public.flat_mates())'],
    array['ev_my',        'json_build_object(''id'', r.id, ', 'json_build_object(''id'', r.id, ''mine'', r.user_id = auth.uid(), ''by_name'', (select x.name from public.ev_profiles x where x.user_id = r.user_id), '],
    array['mp_my',        'from public.mp_bookings b where b.user_id = auth.uid()', 'from public.mp_bookings b where b.user_id in (select public.flat_mates())'],
    array['mp_my',        'json_build_object(''id'', b.id, ', 'json_build_object(''id'', b.id, ''mine'', b.user_id = auth.uid(), ''by_name'', (select x.name from public.ev_profiles x where x.user_id = b.user_id), '],
    array['ev_cancel',    '(user_id = auth.uid() or public.has_module(''events''))', '(user_id in (select public.flat_mates()) or public.has_module(''events''))'],
    array['ev_edit',      '(user_id = auth.uid() or public.has_module(''events''))', '(user_id in (select public.flat_mates()) or public.has_module(''events''))'],
    array['ev_save_perf', 'user_id = auth.uid() and status <> ''cancelled''', 'user_id in (select public.flat_mates()) and status <> ''cancelled'''],
    array['ev_pay_submit','r.user_id = auth.uid() and r.status = ''confirmed''', 'r.user_id in (select public.flat_mates()) and r.status = ''confirmed'''],
    array['mp_pay_submit','and user_id = auth.uid() and status = ''pending''', 'and user_id in (select public.flat_mates()) and status = ''pending'''],
    array['mp_cancel',    'b.user_id is distinct from auth.uid()', 'b.user_id not in (select public.flat_mates())'],
    array['mp_cancel',    'if b.user_id = auth.uid() and not', 'if b.user_id in (select public.flat_mates()) and not']];
  i int;
begin
  for i in 1 .. array_length(rules, 1) loop
    select p.oid, pg_get_functiondef(p.oid) d into f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = rules[i][1];
    if f.oid is null then raise exception 'flat share fix: function % not found', rules[i][1]; end if;
    if position(rules[i][3] in f.d) > 0 then continue; end if;   -- already applied
    if position(rules[i][2] in f.d) = 0 then raise exception 'flat share fix: expected text not found in %: %', rules[i][1], rules[i][2]; end if;
    execute replace(f.d, rules[i][2], rules[i][3]);
  end loop;
end $$;
