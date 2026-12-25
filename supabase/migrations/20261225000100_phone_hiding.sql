-- Chairman, 25-Dec-2026 — phone numbers hidden in the remaining admin screens (as decided for Flats & residents in part c)
--  * Gate, Daily help, NOC, Hall, EV, Events and Meal Pass admin screens get xxxxxx1234 from the server; the full number never reaches the browser.
--  * 👁 Show with a reason (logged in Roles & access → Numbers shown): super admin + admins with edit access to that module (Gate and EV: super admin only).
--  * Excel downloads are built from what the screen has, so they show xxxxxx1234. Printed NOC / Hall / EV forms keep the full number; each print is logged.
--  * The guard app keeps full numbers (guards call residents and visitors); residents keep their own numbers.
-- How: masked copies (mobile_m) as generated columns; logins may no longer read the raw mobile columns of these tables directly;
--      admin functions that return numbers are wrapped so their answers come masked (the original runs as <name>__raw, not callable by logins).
-- NOTE for later migrations: redefine the __raw function, not the wrapper, when changing staff_admin_home, noc_admin_home, vb_admin_home,
--      evc_admin_home, noc_decide, staff_admin_save or gate_board.

-- ---------- mask every number in a JSON answer ----------
create or replace function public.acl_mask_json(j jsonb) returns jsonb language plpgsql immutable as $$
declare k text; v jsonb; o jsonb;
begin
  if j is null then return null; end if;
  if jsonb_typeof(j) = 'object' then
    o := '{}';
    for k, v in select * from jsonb_each(j) loop
      if k in ('mobile','owner_mobile','in_mobile','parent_mobile','alt_mobile') and jsonb_typeof(v) = 'string' then o := o || jsonb_build_object(k, public.acl_mask(v #>> '{}'));
      else o := o || jsonb_build_object(k, public.acl_mask_json(v)); end if;
    end loop;
    return o;
  elsif jsonb_typeof(j) = 'array' then
    return (select coalesce(jsonb_agg(public.acl_mask_json(e) order by i), '[]') from jsonb_array_elements(j) with ordinality x(e, i));
  end if;
  return j;
end $$;
revoke all on function public.acl_mask_json(jsonb) from public, anon, authenticated;

-- ---------- masked copies, and no direct reading of the raw numbers ----------
alter table public.gate_visits  add column if not exists mobile_m text generated always as (public.acl_mask(mobile)) stored;
alter table public.gate_staff   add column if not exists mobile_m text generated always as (public.acl_mask(mobile)) stored;
alter table public.gate_members add column if not exists mobile_m text generated always as (public.acl_mask(mobile)) stored;
alter table public.ev_profiles  add column if not exists mobile_m text generated always as (public.acl_mask(mobile)) stored;
alter table public.ev_people    add column if not exists mobile_m text generated always as (public.acl_mask(mobile)) stored;
alter table public.ev_people    add column if not exists parent_mobile_m text generated always as (public.acl_mask(parent_mobile)) stored;
alter table public.mp_bookings  add column if not exists mobile_m text generated always as (public.acl_mask(mobile)) stored;

do $$
declare t text; cols text;
begin
  foreach t in array array['gate_visits','gate_staff','gate_members','ev_profiles','ev_people','mp_bookings'] loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
      from information_schema.columns where table_schema = 'public' and table_name = t and column_name not in ('mobile','parent_mobile');
    execute format('revoke select on public.%I from anon, authenticated', t);
    execute format('grant select (%s) on public.%I to authenticated', cols, t);
  end loop;
end $$;

-- ---------- admin answers come masked ----------
do $$
declare f text; sig text; base text;
begin
  foreach sig in array array['staff_admin_home()','noc_admin_home()','vb_admin_home()','evc_admin_home()','noc_decide(uuid,jsonb)','staff_admin_save(jsonb)','gate_board()'] loop
    base := split_part(sig, '(', 1);
    if to_regprocedure('public.' || base || '__raw(' || split_part(sig, '(', 2)) is null then
      execute format('alter function public.%s rename to %I', sig, base || '__raw');
    end if;
    execute format('revoke all on function public.%s from public, anon, authenticated', base || '__raw(' || split_part(sig, '(', 2));
  end loop;
end $$;

create or replace function public.staff_admin_home() returns json language sql stable security definer set search_path = public as $$
  select public.acl_mask_json(public.staff_admin_home__raw()::jsonb)::json
$$;
create or replace function public.noc_admin_home() returns json language sql stable security definer set search_path = public as $$
  select public.acl_mask_json(public.noc_admin_home__raw()::jsonb)::json
$$;
create or replace function public.vb_admin_home() returns json language sql stable security definer set search_path = public as $$
  select public.acl_mask_json(public.vb_admin_home__raw()::jsonb)::json
$$;
create or replace function public.evc_admin_home() returns json language sql stable security definer set search_path = public as $$
  select public.acl_mask_json(public.evc_admin_home__raw()::jsonb)::json
$$;
create or replace function public.noc_decide(p_id uuid, p jsonb) returns json language sql security definer set search_path = public as $$
  select public.acl_mask_json(public.noc_decide__raw(p_id, p)::jsonb)::json
$$;
-- the guard app keeps full numbers; committee logins get them masked
create or replace function public.gate_board() returns json language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.guards g where g.id = auth.uid() and g.active and g.role in ('guard','both')) then public.gate_board__raw()
              else public.acl_mask_json(public.gate_board__raw()::jsonb)::json end
$$;
-- editing a person: the form sends the masked number back (or nothing) when it was not changed — keep the stored one
create or replace function public.staff_admin_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare m text; given text := trim(coalesce(p->>'mobile', ''));
begin
  if coalesce(p->>'id', '') <> '' and (given = '' or given ~ '^x+[0-9]{4}$') then
    select mobile into m from public.gate_staff where id = (p->>'id')::uuid;
    if m is not null and (given = '' or public.acl_mask(m) = given) then p := jsonb_set(p, '{mobile}', to_jsonb(m)); end if;
  end if;
  return public.acl_mask_json(public.staff_admin_save__raw(p)::jsonb)::json;
end $$;
do $$ declare f text; begin
  foreach f in array array['staff_admin_home()','noc_admin_home()','vb_admin_home()','evc_admin_home()','noc_decide(uuid,jsonb)','staff_admin_save(jsonb)','gate_board()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- 👁 Show with a reason (logged) ----------
create or replace function public.acl_reveal_phone(p_kind text, p_id text, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare b text; f text; nm text; mob text; mo text; ok boolean; me text := public.acl_user_name(auth.uid());
begin
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write why you need the number (at least 5 letters), e.g. move-in coordination.' using hint = 'acReason'; end if;
  if p_kind = 'person' then select block, flat, name, mobile into b, f, nm, mob from public.res_people where id = p_id::uuid; mo := 'residents';
  elsif p_kind = 'emergency' then select block, flat, name, mobile into b, f, nm, mob from public.res_emergency where block || '-' || flat || '-' || ord = p_id; mo := 'residents';
  elsif p_kind = 'request' then select block, flat, name, mobile into b, f, nm, mob from public.res_requests where id = p_id::uuid; mo := 'residents';
  elsif p_kind = 'staff' then select null, null, name, mobile into b, f, nm, mob from public.gate_staff where id = p_id::uuid; mo := 'staff';
  elsif p_kind = 'visit' then select block, flat, coalesce(name, company), mobile into b, f, nm, mob from public.gate_visits where id = p_id::uuid; mo := 'gate';
  elsif p_kind = 'member' then select block, flat, name, mobile into b, f, nm, mob from public.gate_members where user_id = p_id::uuid; mo := 'gate';
  elsif p_kind = 'noc_owner' then select block, flat, owner_name, owner_mobile into b, f, nm, mob from public.noc_applications where id = p_id::uuid; mo := 'noc';
  elsif p_kind = 'noc_in' then select block, flat, in_name, in_mobile into b, f, nm, mob from public.noc_applications where id = p_id::uuid; mo := 'noc';
  elsif p_kind = 'vb' then select block, flat, applicant_name, mobile into b, f, nm, mob from public.vb_bookings where id = p_id::uuid; mo := 'venue';
  elsif p_kind = 'evc' then select block, flat, applicant_name, mobile into b, f, nm, mob from public.evc_chargers where id = p_id::uuid; mo := 'evc';
  elsif p_kind = 'ev_person' then select block, flat, name, mobile into b, f, nm, mob from public.ev_people where id = p_id::uuid; mo := 'events';
  elsif p_kind = 'ev_parent' then select block, flat, name || ' (parent)', parent_mobile into b, f, nm, mob from public.ev_people where id = p_id::uuid; mo := 'events';
  elsif p_kind = 'ev_profile' then select block, flat, name, mobile into b, f, nm, mob from public.ev_profiles where user_id = p_id::uuid; mo := 'events';
  elsif p_kind = 'mp_booking' then select block, flat, name, mobile into b, f, nm, mob from public.mp_bookings where id = p_id::uuid; mo := 'mealpass';
  else raise exception 'Not allowed.' using hint = 'denied'; end if;
  if nm is null and mob is null and b is null then raise exception 'Not found – please refresh.' using hint = 'acGone'; end if;
  ok := case when mo in ('gate','evc') then public.is_super_admin()
             when mo = 'residents' then public.has_permission('residents', 'edit', b)
             when p_kind = 'ev_profile' then public.has_permission('events', 'edit', null) or public.has_permission('mealpass', 'edit', null)
             when p_kind = 'staff' then public.has_permission('staff', 'edit', null) or public.is_super_admin()
             else public.has_permission(mo, 'edit', null) end;
  if not ok then raise exception 'Only the super admin and admins who can change this module can see phone numbers.' using hint = 'denied'; end if;
  if mob is null or trim(mob) = '' then raise exception 'No mobile number is recorded.' using hint = 'acGone'; end if;
  insert into public.acl_reveals (by_name, module, kind, ref_id, unit, name, last4, reason)
  values (me, mo, p_kind, p_id, case when b is not null then public.acc_unit_key(b, f) end, nm, right(mob, 4), trim(p_reason));
  return json_build_object('mobile', mob, 'name', nm);
end $$;

-- ---------- printed NOC / Hall / EV forms keep the full number (each print is logged) ----------
create or replace function public.acl_print_contacts(p_kind text, p_id uuid) returns json language plpgsql security definer set search_path = public as $$
declare me text := public.acl_user_name(auth.uid()); r record; out json;
begin
  if p_kind = 'noc' then
    if not (public.has_permission('noc', 'edit', null) or public.has_permission('noc', 'export', null)) then raise exception 'Only admins who can change or export NOC applications can print the form with phone numbers.' using hint = 'denied'; end if;
    select * into r from public.noc_applications where id = p_id; if r.id is null then raise exception 'Not found – please refresh.' using hint = 'acGone'; end if;
    insert into public.acl_reveals (by_name, module, kind, ref_id, unit, name, last4, reason) select me, 'noc', x.k, p_id::text, public.acc_unit_key(r.block, r.flat), x.n, right(x.m, 4), 'Printed NOC form ' || coalesce(r.inward_no, '')
      from (values ('noc_owner', r.owner_name, r.owner_mobile), ('noc_in', r.in_name, r.in_mobile)) x(k, n, m) where x.m is not null;
    out := json_build_object('owner_mobile', r.owner_mobile, 'in_mobile', r.in_mobile);
  elsif p_kind = 'vb' then
    if not (public.has_permission('venue', 'edit', null) or public.has_permission('venue', 'export', null)) then raise exception 'Only admins who can change or export hall bookings can print the form with phone numbers.' using hint = 'denied'; end if;
    select * into r from public.vb_bookings where id = p_id; if r.id is null then raise exception 'Not found – please refresh.' using hint = 'acGone'; end if;
    if r.mobile is not null then insert into public.acl_reveals (by_name, module, kind, ref_id, unit, name, last4, reason) values (me, 'venue', 'vb', p_id::text, public.acc_unit_key(r.block, r.flat), r.applicant_name, right(r.mobile, 4), 'Printed hall form ' || coalesce(r.inward_no, '')); end if;
    out := json_build_object('mobile', r.mobile);
  elsif p_kind = 'evc' then
    if not public.is_super_admin() then raise exception 'Only the super admin can print the EV form with phone numbers.' using hint = 'denied'; end if;
    select * into r from public.evc_chargers where id = p_id; if r.id is null then raise exception 'Not found – please refresh.' using hint = 'acGone'; end if;
    if r.mobile is not null then insert into public.acl_reveals (by_name, module, kind, ref_id, unit, name, last4, reason) values (me, 'evc', 'evc', p_id::text, public.acc_unit_key(r.block, r.flat), r.applicant_name, right(r.mobile, 4), 'Printed EV form ' || coalesce(r.inward_no, '')); end if;
    out := json_build_object('mobile', r.mobile);
  else raise exception 'Not allowed.' using hint = 'denied'; end if;
  return out;
end $$;

-- ---------- Gate → Daily help: "same mobile twice" without sending the numbers ----------
create or replace function public.gate_staff_dups() returns json language sql stable security definer set search_path = public as $$
  select case when not public.can_view('gate') and not public.is_super_admin() then '[]'::json else
    (select coalesce(json_agg(ids), '[]') from (select json_agg(id) ids from public.gate_staff where mobile is not null
       group by right(regexp_replace(mobile, '\D', '', 'g'), 10) having count(*) > 1) z) end
$$;

do $$ declare f text; begin
  foreach f in array array['acl_reveal_phone(text,text,text)','acl_print_contacts(text,uuid)','gate_staff_dups()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- ---------- residents save their own profile through the server (the raw mobile column is no longer readable directly) ----------
create or replace function public.ev_profile_save(p_name text, p_mobile text, p_block text, p_flat text) returns json language plpgsql security definer set search_path = public as $$
declare m text := regexp_replace(regexp_replace(coalesce(p_mobile, ''), '[\s-]', '', 'g'), '^\+?91(?=\d{10}$)', '');
begin
  if auth.uid() is null then raise exception 'Please log in again.' using hint = 'login'; end if;
  if length(trim(coalesce(p_name, ''))) < 2 then raise exception 'Please enter your full name.' using hint = 'pn'; end if;
  if m !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter your 10-digit mobile number.' using hint = 'pm'; end if;
  if coalesce(trim(p_block), '') = '' or coalesce(trim(p_flat), '') = '' then raise exception 'Please choose your flat.' using hint = 'pf'; end if;
  insert into public.ev_profiles (user_id, name, mobile, block, flat, updated_at) values (auth.uid(), trim(p_name), m, upper(trim(p_block)), trim(p_flat), now())
  on conflict (user_id) do update set name = excluded.name, mobile = excluded.mobile, block = excluded.block, flat = excluded.flat, updated_at = now();
  return json_build_object('ok', true);
end $$;
revoke all on function public.ev_profile_save(text, text, text, text) from public, anon;
grant execute on function public.ev_profile_save(text, text, text, text) to authenticated;
