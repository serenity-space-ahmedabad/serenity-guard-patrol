-- Function booking: the committee (Function booking change access) or the super admin can apply on behalf of a flat, 26-Dec-2026.
-- Same checks as a resident's application (place free, first come first served, dates, guests, sound, payment, holds from notices),
-- for any unit of the society, even one with no login. The applicant's name is typed by the committee; the flat's phone is taken from Flats & residents.

-- the unit the committee is applying for, inside one request only (empty for everyone else)
create or replace function public.vb_behalf() returns text language sql stable security definer set search_path = public as $$
  select case when public.has_module('venue') then nullif(current_setting('vb.behalf', true), '') end
$$;
revoke all on function public.vb_behalf() from public, anon, authenticated;

do $m$
declare d text; o text;
begin
  select pg_get_functiondef('public.vb_submit_core'::regproc) into d; o := d;
  d := replace(d, 'if not public.vb_pilot() then raise exception',
                  'if not (public.vb_pilot() or public.vb_behalf() is not null) then raise exception');
  d := replace(d, 'unit not in (select k from public.vb_units() k)',
                  'unit not in (select k from public.vb_units() k union all select public.vb_behalf() where public.vb_behalf() is not null)');
  d := replace(d, '(select name from public.ev_profiles where user_id = auth.uid()), (select mobile from public.ev_profiles where user_id = auth.uid()),',
                  'coalesce(case when public.vb_behalf() is not null then nullif(trim(p->>''applicant_name''), '''') end, (select name from public.ev_profiles where user_id = auth.uid())), '
                  || 'case when public.vb_behalf() is not null then (select x.mobile from public.res_people x where public.acc_unit_key(x.block, x.flat) = unit and x.status = ''active'' and x.mobile is not null order by x.is_primary desc, (x.role = ''owner'') desc limit 1) else (select mobile from public.ev_profiles where user_id = auth.uid()) end,');
  if d = o or position('vb_behalf() is not null) then raise' in d) = 0 or position('applicant_name''), '''') end' in d) = 0 then
    raise exception 'vb_submit_core did not match the expected text';
  end if;
  execute d;
end $m$;

-- names of the people of a flat (for the committee's form; no phone numbers)
create or replace function public.vb_admin_flat(p_unit text) returns json language plpgsql stable security definer set search_path = public as $$
declare u text := public.acc_unit_key(split_part(coalesce(p_unit, ''), '-', 1), split_part(coalesce(p_unit, ''), '-', 2));
begin
  if not public.has_module('venue') then raise exception 'Only the committee can apply for a flat.' using hint = 'denied'; end if;
  if u is null or not exists (select 1 from public.society_flats f where public.acc_unit_key(f.block, f.flat) = u) then
    return json_build_object('ok', false, 'unit', u); end if;
  return json_build_object('ok', true, 'unit', u,
    'people', (select coalesce(json_agg(json_build_object('name', x.name, 'role', x.role) order by x.is_primary desc, (x.role = 'owner') desc, x.name), '[]')
                 from public.res_people x where public.acc_unit_key(x.block, x.flat) = u and x.status = 'active' and x.role in ('owner','tenant')),
    'open', (select count(*) from public.vb_bookings b where public.acc_unit_key(b.block, b.flat) = u and b.status in ('submitted','changes','approved') and b.on_date >= public.vb_today()));
end $$;
revoke all on function public.vb_admin_flat(text) from public, anon; grant execute on function public.vb_admin_flat(text) to authenticated;

-- apply on behalf of a flat
create or replace function public.vb_admin_submit(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text; r json; bid uuid;
begin
  if not public.has_module('venue') then raise exception 'Only the committee can apply for a flat.' using hint = 'denied'; end if;
  u := public.acc_unit_key(p->>'block', p->>'flat');
  if u is null or not exists (select 1 from public.society_flats f where public.acc_unit_key(f.block, f.flat) = u) then
    raise exception 'Please write a flat or shop of the society, e.g. E-903.' using hint = 'vbUnit'; end if;
  if length(trim(coalesce(p->>'applicant_name', ''))) < 3 then
    raise exception 'Please write the name of the member who is booking.' using hint = 'vbName'; end if;
  if nullif(p->>'id', '') is not null then raise exception 'The committee can only make new applications here.' using hint = 'denied'; end if;
  perform set_config('vb.behalf', u, true);
  perform public.facility_check(split_part(u, '-', 1), split_part(u, '-', 2), 'hall');
  r := public.vb_submit_core(p || jsonb_build_object('block', split_part(u, '-', 1), 'flat', split_part(u, '-', 2)));
  perform set_config('vb.behalf', '', true);
  bid := (r->>'id')::uuid;
  update public.vb_log set note = 'Applied by the committee on behalf of the flat (' || trim(p->>'applicant_name') || ')'
   where booking_id = bid and action = 'submitted' and note is null;
  return r;
end $$;
revoke all on function public.vb_admin_submit(jsonb) from public, anon; grant execute on function public.vb_admin_submit(jsonb) to authenticated;
