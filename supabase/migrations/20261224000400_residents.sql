-- Chairman, 24-Dec-2026 — Phase 1 part a: Flats & residents
--  * One master: society_flats (416 flats + 45 shops, SHOP-1 … SHOP-45) with type and status.
--  * People per unit (owners with one primary, tenants, family): one record that every module links to.
--  * Tenancy with agreement and police verification, 30-day reminder, history kept after move-out.
--  * Vehicles, up to 3 emergency contacts per unit, audit log.
--  * Merge: logins (profiles), dues links, gate members, hall / EV / NOC / Meal Pass applicants become people on their unit;
--    owners named in the maintenance statement are added as "not yet joined" and linked when they sign up.
--    Two logins on one flat with the same mobile are kept as two people (Chairman's decision).
--  * Module switch "residents"; committee screens need the "residents" module (view or edit).

-- ---------- switch ----------
alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents'));
insert into public.app_modules (key, enabled) values ('residents', false) on conflict (key) do nothing;   -- deployed switched off; the super admin turns it on

-- ---------- units: 43 shops, type and status ----------
insert into public.society_flats (block, flat, bhk) select 'SHOP', g::text, 'SHOP' from generate_series(1, 45) g on conflict do nothing;
alter table public.society_flats add column if not exists status text not null default 'owner';
alter table public.society_flats drop constraint if exists society_flats_status_chk;
alter table public.society_flats add constraint society_flats_status_chk check (status in ('owner','rented','vacant','renovation'));
alter table public.society_flats add column if not exists note text;
alter table public.society_flats add column if not exists updated_at timestamptz;
alter table public.society_flats add column if not exists updated_by_name text;
create or replace function public.res_type(p_bhk text) returns text language sql immutable as $$
  select case when p_bhk like '2%' then '2 BHK' when p_bhk like '3%' then '3 BHK' when p_bhk = 'SHOP' then 'Shop' else coalesce(p_bhk, '') end
$$;

-- ---------- people ----------
create table if not exists public.res_people (
  id uuid primary key default gen_random_uuid(),
  block text not null, flat text not null,
  user_id uuid references auth.users(id) on delete set null,
  name text not null check (length(trim(name)) >= 2),
  role text check (role in ('owner','tenant','family')),          -- null = to be confirmed by the committee (merged login with no role known)
  relation text,                                                     -- e.g. Self, Spouse, Son, Father, Co-owner, Tenant
  mobile text, email text, photo_path text, dob date,
  is_primary boolean not null default false,
  move_in date, move_out date,
  status text not null default 'active' check (status in ('active','not_joined','left')),
  source text not null default 'manual',
  dir_opt_in boolean not null default false, show_phone boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), updated_by_name text
);
alter table public.res_people enable row level security;
create index if not exists res_people_unit on public.res_people (block, flat);
create unique index if not exists res_people_user_unit on public.res_people (user_id, block, flat) where user_id is not null and status <> 'left';
create unique index if not exists res_people_primary on public.res_people (block, flat) where is_primary and status <> 'left';

create table if not exists public.res_tenancies (
  id uuid primary key default gen_random_uuid(),
  block text not null, flat text not null,
  tenants uuid[] not null default '{}',                              -- res_people ids
  start_on date not null, end_on date not null, check (end_on > start_on),
  agreement_path text, police_path text, rent numeric(10,2),
  status text not null default 'active' check (status in ('active','ended')),
  ended_on date, end_note text, reminded_at timestamptz,
  created_at timestamptz not null default now(), created_by_name text
);
alter table public.res_tenancies enable row level security;
create index if not exists res_tenancies_unit on public.res_tenancies (block, flat, start_on desc);

create table if not exists public.res_vehicles (
  id uuid primary key default gen_random_uuid(),
  block text not null, flat text not null, person_id uuid references public.res_people(id) on delete set null,
  type text not null check (type in ('car','bike','scooter','cycle','ev_car','ev_bike','other')),
  number text not null check (number ~ '^[A-Z0-9]{4,12}$'),
  sticker text, rfid text, slot text, active boolean not null default true,
  created_at timestamptz not null default now(), updated_by_name text
);
alter table public.res_vehicles enable row level security;
create unique index if not exists res_vehicles_no on public.res_vehicles (number) where active;

create table if not exists public.res_emergency (
  block text not null, flat text not null, ord int not null check (ord between 1 and 3),
  name text not null, relation text not null, mobile text not null,
  updated_at timestamptz not null default now(), updated_by_name text,
  primary key (block, flat, ord)
);
alter table public.res_emergency enable row level security;

create table if not exists public.res_log (
  id bigint generated always as identity primary key,
  block text, flat text, person_id uuid,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text, action text not null, note text
);
alter table public.res_log enable row level security;
create index if not exists res_log_unit on public.res_log (block, flat, at desc);

create table if not exists public.res_merge_issues (
  id bigint generated always as identity primary key,
  source text not null, ref text, user_id uuid, block text, flat text, name text, issue text not null,
  resolved boolean not null default false, created_at timestamptz not null default now()
);
alter table public.res_merge_issues enable row level security;

-- ---------- helpers ----------
create or replace function public.res_mob(p text) returns text language sql immutable as $$
  select nullif(right(regexp_replace(coalesce(p, ''), '\D', '', 'g'), 10), '')
$$;
-- two names are the same person when first and last words match ("Biren H Shah" = "Biren Shah"), or one contains the other
create or replace function public.res_same_name(a text, b text) returns boolean language sql immutable as $$
  with x as (select regexp_split_to_array(lower(trim(regexp_replace(coalesce(a, ''), '[^A-Za-z ]', ' ', 'g'))), '\s+') p,
                    regexp_split_to_array(lower(trim(regexp_replace(coalesce(b, ''), '[^A-Za-z ]', ' ', 'g'))), '\s+') q)
  select coalesce(p[1] <> '' and q[1] <> '' and ((p[1] = q[1] and p[array_length(p, 1)] = q[array_length(q, 1)])
              or array_to_string(p, ' ') like '%' || array_to_string(q, ' ') || '%' or array_to_string(q, ' ') like '%' || array_to_string(p, ' ') || '%'), false) from x
$$;
create or replace function public.res_unit_ok(p_block text, p_flat text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.society_flats where block = upper(trim(p_block)) and flat = trim(p_flat))
$$;
revoke all on function public.res_unit_ok(text, text) from public, anon, authenticated;
create or replace function public.res_split(p_unit text) returns text[] language sql immutable as $$
  select array[upper(split_part(p_unit, '-', 1)), split_part(p_unit, '-', 2)]
$$;

-- one login on one unit becomes (or joins) a person: links a "not yet joined" statement owner of the same name
create or replace function public.res_attach(p_user uuid, p_block text, p_flat text, p_name text, p_mobile text, p_role text, p_source text) returns uuid
language plpgsql security definer set search_path = public as $$
declare b text := upper(trim(p_block)); f text := trim(p_flat); pid uuid;
begin
  if p_user is null or not public.res_unit_ok(b, f) then return null; end if;
  select id into pid from public.res_people where user_id = p_user and block = b and flat = f and status <> 'left';
  if pid is null then
    select id into pid from public.res_people where block = b and flat = f and user_id is null and status = 'not_joined' and public.res_same_name(name, p_name) order by is_primary desc, created_at limit 1;
    if pid is not null then
      update public.res_people set user_id = p_user, status = 'active', mobile = coalesce(public.res_mob(p_mobile), mobile), source = source || '+' || p_source, updated_at = now() where id = pid;
      insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, pid, 'system', 'joined', 'login linked to the owner named in the statement');
    else
      insert into public.res_people (block, flat, user_id, name, role, relation, mobile, status, source)
      values (b, f, p_user, case when length(trim(coalesce(p_name, ''))) >= 2 then trim(p_name) else 'Member' end, p_role, case p_role when 'owner' then 'Owner' when 'tenant' then 'Tenant' end, public.res_mob(p_mobile), 'active', p_source)
      returning id into pid;
      insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, pid, 'system', 'added', 'from ' || p_source);
    end if;
  end if;
  if p_role is not null then update public.res_people set role = p_role, relation = coalesce(relation, case p_role when 'owner' then 'Owner' when 'tenant' then 'Tenant' end) where id = pid and role is null; end if;
  return pid;
end $$;
revoke all on function public.res_attach(uuid, text, text, text, text, text, text) from public, anon, authenticated;

-- primary owner: the earliest owner when none is marked
create or replace function public.res_fix_primary(p_block text, p_flat text) returns void language sql security definer set search_path = public as $$
  update public.res_people set is_primary = true where id = (
    select id from public.res_people where block = p_block and flat = p_flat and role = 'owner' and status <> 'left' order by (status = 'active') desc, created_at limit 1)
  and not exists (select 1 from public.res_people where block = p_block and flat = p_flat and is_primary and status <> 'left')
$$;
revoke all on function public.res_fix_primary(text, text) from public, anon, authenticated;

-- ---------- the merge (safe to run again; adds what is missing, never deletes) ----------
create or replace function public.res_merge_run() returns json language plpgsql security definer set search_path = public as $$
declare r record; n_stmt int := 0; n_link int := 0; before int := (select count(*) from public.res_people);
begin
  delete from public.res_merge_issues where not resolved;
  -- 1. owners named in the latest maintenance statement (not yet joined)
  for r in select upper(trim(x.block)) b, ltrim(regexp_replace(x.flat, '^[A-Za-z]+[- ]?', ''), '0') f, (array_agg(x.name order by u.month desc, u.created_at desc))[1] nm
             from public.acc_maint_rows x join public.acc_maint_uploads u on u.id = x.upload_id and not u.replaced
            where length(trim(coalesce(x.name, ''))) >= 2 group by 1, 2 loop
    if not public.res_unit_ok(r.b, r.f) then
      insert into public.res_merge_issues (source, block, flat, name, issue) values ('statement', r.b, r.f, r.nm, 'flat not in the society list');
    elsif r.nm ~* '^(vacant|unsold|builder|na|n/a|-+|shop[- ]?[0-9]+)$' then null;   -- placeholders such as "SHOP-12" are not owner names
    elsif not exists (select 1 from public.res_people p where p.block = r.b and p.flat = r.f and public.res_same_name(p.name, r.nm) and p.status <> 'left') then
      insert into public.res_people (block, flat, name, role, relation, status, source) values (r.b, r.f, trim(r.nm), 'owner', 'Owner', 'not_joined', 'statement'); n_stmt := n_stmt + 1;
    end if;
  end loop;
  -- 2. logins and every module link
  for r in select * from (
      select 'profile' s, user_id, block, flat, name, mobile, null::text role from public.ev_profiles
      union all select 'dues link', a.user_id, a.block, a.flat, (select name from public.ev_profiles p where p.user_id = a.user_id), (select mobile from public.ev_profiles p where p.user_id = a.user_id), 'owner' from public.acc_unit_users a
      union all select 'gate', user_id, block, flat, name, mobile, case when role in ('owner','tenant','family') then role end from public.gate_members where status = 'approved'
      union all select 'hall', user_id, block, flat, applicant_name, mobile, case when occupant in ('owner','tenant') then occupant end from public.vb_bookings where user_id is not null
      union all select 'ev', user_id, block, flat, applicant_name, mobile, case when occupant in ('owner','tenant') then occupant end from public.evc_chargers where user_id is not null
      union all select 'noc', user_id, block, flat, owner_name, owner_mobile, 'owner' from public.noc_applications where user_id is not null
      union all select 'meal pass', user_id, block, flat, name, mobile, null from public.mp_bookings where user_id is not null) z loop
    if not public.res_unit_ok(r.block, r.flat) then
      insert into public.res_merge_issues (source, user_id, block, flat, name, issue) values (r.s, r.user_id, r.block, r.flat, r.name, 'flat not in the society list');
    else
      perform public.res_attach(r.user_id, r.block, r.flat, coalesce(r.name, (select name from public.ev_profiles p where p.user_id = r.user_id)), r.mobile, r.role, r.s); n_link := n_link + 1;
    end if;
  end loop;
  for r in select distinct block, flat from public.res_people loop perform public.res_fix_primary(r.block, r.flat); end loop;
  -- 3. things the committee should look at
  insert into public.res_merge_issues (source, user_id, block, flat, name, issue)
  select 'people', user_id, block, flat, name, 'role not known – confirm owner / tenant / family' from public.res_people where role is null and status = 'active';
  insert into public.res_merge_issues (source, block, flat, name, issue)
  select 'people', block, flat, string_agg(name, ' / '), 'same mobile on two people of this flat (kept both)' from public.res_people
   where status <> 'left' and mobile is not null group by block, flat, mobile having count(*) > 1;
  return json_build_object('people_before', before, 'people_after', (select count(*) from public.res_people), 'statement_owners_added', n_stmt, 'links_checked', n_link,
                           'issues', (select count(*) from public.res_merge_issues where not resolved));
end $$;
revoke all on function public.res_merge_run() from public, anon, authenticated;

-- keep the record in step with sign-ups and gate approvals
create or replace function public.res_profile_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.res_attach(new.user_id, new.block, new.flat, new.name, new.mobile, null, 'profile');
  perform public.res_fix_primary(upper(trim(new.block)), trim(new.flat));
  return new;
exception when others then return new;   -- never block a sign-up
end $$;
revoke all on function public.res_profile_trg() from public, anon, authenticated;
drop trigger if exists res_profile on public.ev_profiles;
create trigger res_profile after insert or update of block, flat, name, mobile on public.ev_profiles for each row execute function public.res_profile_trg();
create or replace function public.res_gate_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'approved' then perform public.res_attach(new.user_id, new.block, new.flat, new.name, new.mobile, case when new.role in ('owner','tenant','family') then new.role end, 'gate'); end if;
  return new;
exception when others then return new;
end $$;
revoke all on function public.res_gate_trg() from public, anon, authenticated;
drop trigger if exists res_gate on public.gate_members;
create trigger res_gate after insert or update of status, role on public.gate_members for each row execute function public.res_gate_trg();
create or replace function public.res_dues_trg() returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.res_attach(new.user_id, new.block, new.flat, (select name from public.ev_profiles where user_id = new.user_id), (select mobile from public.ev_profiles where user_id = new.user_id), 'owner', 'dues link');
  perform public.res_fix_primary(upper(trim(new.block)), trim(new.flat));
  return new;
exception when others then return new;
end $$;
revoke all on function public.res_dues_trg() from public, anon, authenticated;
drop trigger if exists res_dues on public.acc_unit_users;
create trigger res_dues after insert on public.acc_unit_users for each row execute function public.res_dues_trg();

-- where a person appears in other modules
create or replace function public.res_links(p public.res_people) returns jsonb language sql stable security definer set search_path = public as $$
  select case when p.user_id is null then '{}'::jsonb else jsonb_strip_nulls(jsonb_build_object(
    'login', true,
    'dues', nullif((select count(*) from public.acc_unit_users a where a.user_id = p.user_id and public.acc_unit_key(a.block, a.flat) = public.acc_unit_key(p.block, p.flat)), 0),
    'gate', (select m.role || ' · ' || m.status from public.gate_members m where m.user_id = p.user_id),
    'hall', nullif((select count(*) from public.vb_bookings v where v.user_id = p.user_id), 0),
    'ev', nullif((select count(*) from public.evc_chargers e where e.user_id = p.user_id), 0),
    'noc', nullif((select count(*) from public.noc_applications n where n.user_id = p.user_id), 0),
    'meal', nullif((select count(*) from public.mp_bookings m where m.user_id = p.user_id), 0),
    'events', nullif((select count(*) from public.ev_regs r where r.user_id = p.user_id), 0),
    'notices', nullif((select count(*) from public.notice_recipients r where r.user_id = p.user_id), 0))) end
$$;
revoke all on function public.res_links(public.res_people) from public, anon, authenticated;

-- ---------- committee: lists and the flat profile ----------
create or replace function public.res_admin_flats() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('module_on', public.mod_on('residents'),
    'units', (select coalesce(json_agg(json_build_object('unit', public.acc_unit_key(s.block, s.flat), 'block', s.block, 'flat', s.flat, 'type', public.res_type(s.bhk), 'status', s.status,
        'owner', (select p.name from public.res_people p where p.block = s.block and p.flat = s.flat and p.is_primary and p.status <> 'left'),
        'owners', (select count(*) from public.res_people p where p.block = s.block and p.flat = s.flat and p.role = 'owner' and p.status <> 'left'),
        'tenants', (select count(*) from public.res_people p where p.block = s.block and p.flat = s.flat and p.role = 'tenant' and p.status <> 'left'),
        'family', (select count(*) from public.res_people p where p.block = s.block and p.flat = s.flat and p.role = 'family' and p.status <> 'left'),
        'joined', (select count(*) from public.res_people p where p.block = s.block and p.flat = s.flat and p.status = 'active'),
        'to_confirm', (select count(*) from public.res_people p where p.block = s.block and p.flat = s.flat and p.role is null and p.status = 'active'),
        'tenancy_end', (select max(t.end_on) from public.res_tenancies t where t.block = s.block and t.flat = s.flat and t.status = 'active'),
        'vehicles', (select count(*) from public.res_vehicles v where v.block = s.block and v.flat = s.flat and v.active))
      order by case when s.block = 'SHOP' then 'ZZ' else s.block end, s.flat::int), '[]') from public.society_flats s),
    'issues', (select count(*) from public.res_merge_issues where not resolved));
end $$;

create or replace function public.res_admin_flat(p_unit text) returns json language plpgsql stable security definer set search_path = public as $$
declare b text := (public.res_split(p_unit))[1]; f text := (public.res_split(p_unit))[2]; s public.society_flats;
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into s from public.society_flats where block = b and flat = f;
  if s.block is null then raise exception 'Flat % is not in the society list.', p_unit using hint = 'rsUnit'; end if;
  return json_build_object('unit', public.acc_unit_key(b, f), 'block', b, 'flat', f, 'type', public.res_type(s.bhk), 'status', s.status, 'note', s.note, 'updated_by_name', s.updated_by_name, 'updated_at', s.updated_at,
    'people', (select coalesce(json_agg(to_jsonb(p) || jsonb_build_object('links', public.res_links(p)) order by (p.status = 'left'), p.is_primary desc, p.role nulls first, p.created_at), '[]') from public.res_people p where p.block = b and p.flat = f),
    'tenancies', (select coalesce(json_agg(to_jsonb(t) || jsonb_build_object('tenant_names', (select string_agg(p.name, ', ') from public.res_people p where p.id = any(t.tenants))) order by t.start_on desc), '[]') from public.res_tenancies t where t.block = b and t.flat = f),
    'vehicles', (select coalesce(json_agg(to_jsonb(v) || jsonb_build_object('person', (select name from public.res_people p where p.id = v.person_id)) order by v.active desc, v.created_at), '[]') from public.res_vehicles v where v.block = b and v.flat = f),
    'emergency', (select coalesce(json_agg(to_jsonb(e) order by e.ord), '[]') from public.res_emergency e where e.block = b and e.flat = f),
    'dues', public.notice_dues(b, f),
    'daily_help', (select coalesce(json_agg(json_build_object('name', g.name, 'kind', g.kind)), '[]') from public.gate_staff_flats x join public.gate_staff g on g.id = x.staff_id where public.acc_unit_key(x.block, x.flat) = public.acc_unit_key(b, f)),
    'issues', (select coalesce(json_agg(json_build_object('id', i.id, 'source', i.source, 'name', i.name, 'issue', i.issue)), '[]') from public.res_merge_issues i where i.block = b and i.flat = f and not i.resolved),
    'log', (select coalesce(json_agg(json_build_object('at', l.at, 'by_name', l.by_name, 'action', l.action, 'note', l.note) order by l.at desc), '[]') from (select * from public.res_log l where l.block = b and l.flat = f order by at desc limit 60) l));
end $$;

create or replace function public.res_admin_unit_save(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare b text := (public.res_split(p->>'unit'))[1]; f text := (public.res_split(p->>'unit'))[2]; old text;
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit flats.' using hint = 'denied'; end if;
  if coalesce(p->>'status', '') not in ('owner','rented','vacant','renovation') then raise exception 'Choose owner-occupied, rented, vacant or under renovation.' using hint = 'rsStatus'; end if;
  select status into old from public.society_flats where block = b and flat = f;
  if old is null then raise exception 'Flat % is not in the society list.', p->>'unit' using hint = 'rsUnit'; end if;
  update public.society_flats set status = p->>'status', note = nullif(trim(p->>'note'), ''), updated_at = now(), updated_by_name = public.evc_my_name() where block = b and flat = f;
  insert into public.res_log (block, flat, by_name, action, note) values (b, f, public.evc_my_name(), 'flat status', coalesce(old, '') || ' → ' || (p->>'status'));
end $$;

create or replace function public.res_admin_person_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare b text := (public.res_split(p->>'unit'))[1]; f text := (public.res_split(p->>'unit'))[2]; r public.res_people; m text := public.res_mob(p->>'mobile'); me text := public.evc_my_name();
        isnew boolean := nullif(p->>'id', '') is null; e text := nullif(lower(trim(p->>'email')), ''); d date := nullif(p->>'dob', '')::date; mi date := nullif(p->>'move_in', '')::date;
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit residents.' using hint = 'denied'; end if;
  if not public.res_unit_ok(b, f) then raise exception 'Flat % is not in the society list.', p->>'unit' using hint = 'rsUnit'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then raise exception 'Please enter the full name (at least 2 letters).' using hint = 'rsName'; end if;
  if coalesce(p->>'role', '') not in ('owner','tenant','family') then raise exception 'Please choose owner, tenant or family member.' using hint = 'rsRole'; end if;
  if length(trim(coalesce(p->>'relation', ''))) < 2 then raise exception 'Please choose the relation (e.g. Self, Spouse, Son, Co-owner).' using hint = 'rsRelation'; end if;
  if m is null or m !~ '^[6-9][0-9]{9}$' then
    if not (coalesce(p->>'status', '') = 'not_joined' and m is null) then raise exception 'Please enter a 10-digit mobile number starting with 6, 7, 8 or 9.' using hint = 'rsMobile'; end if;
  end if;
  if e is not null and e !~ '^[^@\s]+@[^@\s]+\.[a-z]{2,}$' then raise exception 'Please check the email address (e.g. name@gmail.com).' using hint = 'rsEmail'; end if;
  if d is not null and (d > current_date or d < current_date - interval '120 years') then raise exception 'Please check the date of birth.' using hint = 'rsDob'; end if;
  if mi is not null and mi > current_date + 90 then raise exception 'Move-in date is too far ahead (more than 90 days).' using hint = 'rsMoveIn'; end if;
  if isnew then
    insert into public.res_people (block, flat, name, role, relation, mobile, email, photo_path, dob, move_in, status, source, updated_by_name)
    values (b, f, trim(p->>'name'), p->>'role', trim(p->>'relation'), m, e, nullif(p->>'photo_path', ''), d, mi, case when coalesce(p->>'status', '') = 'not_joined' then 'not_joined' else 'not_joined' end, 'manual', me)
    returning * into r;
    insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, r.id, me, 'person added', r.name || ' (' || r.role || ')');
  else
    select * into r from public.res_people where id = (p->>'id')::uuid and block = b and flat = f for update;
    if r.id is null then raise exception 'This person was not found on %.', p->>'unit' using hint = 'rsGone'; end if;
    update public.res_people set name = trim(p->>'name'), role = p->>'role', relation = trim(p->>'relation'), mobile = coalesce(m, mobile), email = e, photo_path = coalesce(nullif(p->>'photo_path', ''), photo_path),
           dob = d, move_in = mi, updated_at = now(), updated_by_name = me where id = r.id returning * into r;
    insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, r.id, me, 'person edited', r.name);
  end if;
  if coalesce((p->>'is_primary')::boolean, false) then
    if r.role <> 'owner' then raise exception 'Only an owner can be the primary contact.' using hint = 'rsPrimary'; end if;
    update public.res_people set is_primary = false where block = b and flat = f and id <> r.id and is_primary;
    update public.res_people set is_primary = true where id = r.id;
    insert into public.res_log (block, flat, person_id, by_name, action, note) values (b, f, r.id, me, 'primary owner', r.name);
  end if;
  perform public.res_fix_primary(b, f);
  update public.res_merge_issues set resolved = true where block = b and flat = f and not resolved and issue like 'role not known%' and user_id = r.user_id;
  return json_build_object('id', r.id);
end $$;

-- a person leaves the flat (record kept; tenant history stays)
create or replace function public.res_admin_person_leave(p_id uuid, p_on date, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare r public.res_people; me text := public.evc_my_name();
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit residents.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters), e.g. tenant moved out.' using hint = 'rsReason'; end if;
  if p_on is null then raise exception 'Please choose the move-out date.' using hint = 'rsMoveOut'; end if;
  update public.res_people set status = 'left', move_out = p_on, is_primary = false, updated_at = now(), updated_by_name = me where id = p_id and status <> 'left' returning * into r;
  if r.id is null then raise exception 'This person has already left.' using hint = 'rsGone'; end if;
  perform public.res_fix_primary(r.block, r.flat);
  insert into public.res_log (block, flat, person_id, by_name, action, note) values (r.block, r.flat, r.id, me, 'moved out', to_char(p_on, 'DD-Mon-YYYY') || ' – ' || trim(p_reason));
end $$;

create or replace function public.res_admin_tenancy_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare b text := (public.res_split(p->>'unit'))[1]; f text := (public.res_split(p->>'unit'))[2]; t public.res_tenancies; s date := nullif(p->>'start_on', '')::date; e date := nullif(p->>'end_on', '')::date;
        ten uuid[] := array(select x::uuid from jsonb_array_elements_text(coalesce(p->'tenants', '[]')) x); me text := public.evc_my_name();
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit tenancies.' using hint = 'denied'; end if;
  if not public.res_unit_ok(b, f) then raise exception 'Flat % is not in the society list.', p->>'unit' using hint = 'rsUnit'; end if;
  if s is null then raise exception 'Please choose the agreement start date.' using hint = 'rsStart'; end if;
  if e is null then raise exception 'Please choose the agreement end date.' using hint = 'rsEnd'; end if;
  if e <= s then raise exception 'The end date must be after the start date.' using hint = 'rsEnd'; end if;
  if e > s + interval '5 years' then raise exception 'An agreement longer than 5 years – please check the end date.' using hint = 'rsEnd'; end if;
  if coalesce(array_length(ten, 1), 0) = 0 then raise exception 'Please choose at least one tenant (add the tenant as a person first).' using hint = 'rsTenants'; end if;
  if exists (select 1 from unnest(ten) x where not exists (select 1 from public.res_people p where p.id = x and p.block = b and p.flat = f and p.role = 'tenant')) then
    raise exception 'Every tenant must be a person of this flat with the role Tenant.' using hint = 'rsTenants'; end if;
  if nullif(p->>'agreement_path', '') is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'residents' and o.name = p->>'agreement_path') then raise exception 'The agreement did not upload – please attach it again.' using hint = 'rsFile'; end if;
  if nullif(p->>'police_path', '') is not null and not exists (select 1 from storage.objects o where o.bucket_id = 'residents' and o.name = p->>'police_path') then raise exception 'The police verification did not upload – please attach it again.' using hint = 'rsFile'; end if;
  if nullif(p->>'id', '') is null then
    if exists (select 1 from public.res_tenancies x where x.block = b and x.flat = f and x.status = 'active' and daterange(x.start_on, x.end_on, '[]') && daterange(s, e, '[]')) then
      raise exception 'This flat already has an active agreement for these dates. End it first, or edit it.' using hint = 'rsOverlap'; end if;
    insert into public.res_tenancies (block, flat, tenants, start_on, end_on, agreement_path, police_path, rent, created_by_name)
    values (b, f, ten, s, e, nullif(p->>'agreement_path', ''), nullif(p->>'police_path', ''), nullif(p->>'rent', '')::numeric, me) returning * into t;
    update public.society_flats set status = 'rented', updated_at = now(), updated_by_name = me where block = b and flat = f and status = 'owner';
    insert into public.res_log (block, flat, by_name, action, note) values (b, f, me, 'tenancy added', to_char(s, 'DD-Mon-YYYY') || ' to ' || to_char(e, 'DD-Mon-YYYY'));
  else
    update public.res_tenancies set tenants = ten, start_on = s, end_on = e, agreement_path = coalesce(nullif(p->>'agreement_path', ''), agreement_path), police_path = coalesce(nullif(p->>'police_path', ''), police_path),
           rent = nullif(p->>'rent', '')::numeric, reminded_at = case when end_on <> e then null else reminded_at end
     where id = (p->>'id')::uuid and block = b and flat = f returning * into t;
    if t.id is null then raise exception 'Agreement not found.' using hint = 'rsGone'; end if;
    insert into public.res_log (block, flat, by_name, action, note) values (b, f, me, 'tenancy edited', to_char(s, 'DD-Mon-YYYY') || ' to ' || to_char(e, 'DD-Mon-YYYY'));
  end if;
  return json_build_object('id', t.id);
end $$;

create or replace function public.res_admin_tenancy_end(p_id uuid, p_on date, p_note text, p_tenants_left boolean) returns void language plpgsql security definer set search_path = public as $$
declare t public.res_tenancies; me text := public.evc_my_name();
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit tenancies.' using hint = 'denied'; end if;
  if p_on is null then raise exception 'Please choose the date the tenancy ended.' using hint = 'rsMoveOut'; end if;
  if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters).' using hint = 'rsReason'; end if;
  update public.res_tenancies set status = 'ended', ended_on = p_on, end_note = trim(p_note) where id = p_id and status = 'active' returning * into t;
  if t.id is null then raise exception 'This agreement has already ended.' using hint = 'rsGone'; end if;
  if p_tenants_left then
    update public.res_people set status = 'left', move_out = p_on, updated_at = now(), updated_by_name = me where id = any(t.tenants) and status <> 'left';
    if not exists (select 1 from public.res_tenancies x where x.block = t.block and x.flat = t.flat and x.status = 'active') then
      update public.society_flats set status = 'owner', updated_at = now(), updated_by_name = me where block = t.block and flat = t.flat and status = 'rented';
    end if;
  end if;
  insert into public.res_log (block, flat, by_name, action, note) values (t.block, t.flat, me, 'tenancy ended', to_char(p_on, 'DD-Mon-YYYY') || ' – ' || trim(p_note));
end $$;

create or replace function public.res_admin_vehicle_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare b text := (public.res_split(p->>'unit'))[1]; f text := (public.res_split(p->>'unit'))[2]; v public.res_vehicles; n text := upper(regexp_replace(coalesce(p->>'number', ''), '[^A-Za-z0-9]', '', 'g')); me text := public.evc_my_name(); o text;
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit vehicles.' using hint = 'denied'; end if;
  if not public.res_unit_ok(b, f) then raise exception 'Flat % is not in the society list.', p->>'unit' using hint = 'rsUnit'; end if;
  if coalesce(p->>'type', '') not in ('car','bike','scooter','cycle','ev_car','ev_bike','other') then raise exception 'Please choose the vehicle type.' using hint = 'rsVType'; end if;
  if p->>'type' = 'cycle' and n = '' then n := 'CYCLE' || substr(md5(random()::text), 1, 5); end if;
  if n !~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{4}$' and n !~ '^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$' and n !~ '^CYCLE' then
    raise exception 'Please enter the number like GJ01AB1234 (or 22BH1234AB for a BH number).' using hint = 'rsVNo'; end if;
  select public.acc_unit_key(x.block, x.flat) into o from public.res_vehicles x where x.number = n and x.active and x.id is distinct from nullif(p->>'id', '')::uuid;
  if o is not null then raise exception 'Vehicle % is already registered to %.', n, o using hint = 'rsVDup'; end if;
  if nullif(p->>'person_id', '') is not null and not exists (select 1 from public.res_people x where x.id = (p->>'person_id')::uuid and x.block = b and x.flat = f) then raise exception 'Choose a person of this flat.' using hint = 'rsGone'; end if;
  if nullif(p->>'id', '') is null then
    insert into public.res_vehicles (block, flat, person_id, type, number, sticker, rfid, slot, updated_by_name)
    values (b, f, nullif(p->>'person_id', '')::uuid, p->>'type', n, nullif(trim(p->>'sticker'), ''), nullif(trim(p->>'rfid'), ''), nullif(trim(p->>'slot'), ''), me) returning * into v;
    insert into public.res_log (block, flat, by_name, action, note) values (b, f, me, 'vehicle added', n);
  else
    update public.res_vehicles set person_id = nullif(p->>'person_id', '')::uuid, type = p->>'type', number = n, sticker = nullif(trim(p->>'sticker'), ''), rfid = nullif(trim(p->>'rfid'), ''), slot = nullif(trim(p->>'slot'), ''), updated_by_name = me
     where id = (p->>'id')::uuid and block = b and flat = f returning * into v;
    if v.id is null then raise exception 'Vehicle not found.' using hint = 'rsGone'; end if;
    insert into public.res_log (block, flat, by_name, action, note) values (b, f, me, 'vehicle edited', n);
  end if;
  return json_build_object('id', v.id, 'number', v.number);
end $$;

create or replace function public.res_admin_vehicle_remove(p_id uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare v public.res_vehicles;
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit vehicles.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Please write why it is removed (e.g. sold).' using hint = 'rsReason'; end if;
  update public.res_vehicles set active = false where id = p_id and active returning * into v;
  if v.id is null then raise exception 'Vehicle not found.' using hint = 'rsGone'; end if;
  insert into public.res_log (block, flat, by_name, action, note) values (v.block, v.flat, public.evc_my_name(), 'vehicle removed', v.number || ' – ' || trim(p_reason));
end $$;

create or replace function public.res_admin_emergency_save(p_unit text, p_list jsonb) returns void language plpgsql security definer set search_path = public as $$
declare b text := (public.res_split(p_unit))[1]; f text := (public.res_split(p_unit))[2]; x jsonb; i int := 0;
begin
  if not public.has_module('residents') then raise exception 'Only the committee can edit emergency contacts.' using hint = 'denied'; end if;
  if not public.res_unit_ok(b, f) then raise exception 'Flat % is not in the society list.', p_unit using hint = 'rsUnit'; end if;
  if jsonb_typeof(p_list) <> 'array' or jsonb_array_length(p_list) > 3 then raise exception 'Up to 3 emergency contacts.' using hint = 'rsEmerg'; end if;
  for x in select * from jsonb_array_elements(p_list) loop
    i := i + 1;
    if length(trim(coalesce(x->>'name', ''))) < 2 then raise exception 'Contact %: please enter the name.', i using hint = 'rsEmerg'; end if;
    if length(trim(coalesce(x->>'relation', ''))) < 2 then raise exception 'Contact %: please enter the relation.', i using hint = 'rsEmerg'; end if;
    if coalesce(public.res_mob(x->>'mobile'), '') !~ '^[6-9][0-9]{9}$' then raise exception 'Contact %: please enter a 10-digit mobile number.', i using hint = 'rsEmerg'; end if;
  end loop;
  delete from public.res_emergency where block = b and flat = f;
  insert into public.res_emergency (block, flat, ord, name, relation, mobile, updated_by_name)
  select b, f, t.o::int, trim(t.c->>'name'), trim(t.c->>'relation'), public.res_mob(t.c->>'mobile'), public.evc_my_name() from jsonb_array_elements(p_list) with ordinality t(c, o);
  insert into public.res_log (block, flat, by_name, action, note) values (b, f, public.evc_my_name(), 'emergency contacts', i || ' saved');
end $$;

create or replace function public.res_admin_tenancies() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(to_jsonb(t) || jsonb_build_object('unit', public.acc_unit_key(t.block, t.flat), 'tenant_names', (select string_agg(p.name, ', ') from public.res_people p where p.id = any(t.tenants)),
            'owner', (select p.name from public.res_people p where p.block = t.block and p.flat = t.flat and p.is_primary and p.status <> 'left'), 'days_left', t.end_on - (now() at time zone 'Asia/Kolkata')::date)
            order by t.status, t.end_on), '[]') from public.res_tenancies t);
end $$;

create or replace function public.res_admin_vehicles() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(to_jsonb(v) || jsonb_build_object('unit', public.acc_unit_key(v.block, v.flat), 'person', (select name from public.res_people p where p.id = v.person_id)) order by v.block, v.flat), '[]') from public.res_vehicles v where v.active);
end $$;

create or replace function public.res_merge_report() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('residents') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object(
    'summary', (select json_build_object('people', count(*), 'joined', count(*) filter (where status = 'active'), 'not_joined', count(*) filter (where status = 'not_joined'), 'left', count(*) filter (where status = 'left'),
                 'units_with_people', count(distinct block || '-' || flat) filter (where status <> 'left'), 'units_total', (select count(*) from public.society_flats)) from public.res_people),
    'by_source', (select json_object_agg(src, n) from (select split_part(source, '+', 1) src, count(*) n from public.res_people group by 1) z),
    'issues', (select coalesce(json_agg(json_build_object('id', i.id, 'source', i.source, 'unit', coalesce(public.acc_unit_key(i.block, i.flat), coalesce(i.block, '') || '-' || coalesce(i.flat, '')), 'name', i.name, 'issue', i.issue) order by i.issue, i.block, i.flat), '[]')
               from public.res_merge_issues i where not i.resolved));
end $$;

create or replace function public.res_admin_issue_done(p_id bigint) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('residents') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  update public.res_merge_issues set resolved = true where id = p_id;
end $$;

-- 30 days before an agreement ends: tell the owner (in the app) and the committee members of this module
create or replace function public.res_tenancy_remind() returns int language plpgsql security definer set search_path = public as $$
declare t record; n int := 0; owners uuid[]; comm uuid[] := array(select user_id from public.admins where is_super or 'residents' = any(modules));
begin
  for t in select * from public.res_tenancies where status = 'active' and reminded_at is null and end_on between (now() at time zone 'Asia/Kolkata')::date and (now() at time zone 'Asia/Kolkata')::date + 30 loop
    owners := array(select user_id from public.res_people where block = t.block and flat = t.flat and role = 'owner' and status = 'active' and user_id is not null);
    perform public.gate_push(t.block, t.flat, owners || comm, '📄 Rent agreement ending', format('The agreement for %s-%s ends on %s. Please renew it or record the move-out.', t.block, t.flat, to_char(t.end_on, 'DD-Mon-YYYY')),
      '📄 ભાડા કરાર પૂરો થાય છે', format('%s-%s નો ભાડા કરાર %s એ પૂરો થાય છે. કૃપા કરીને રિન્યૂ કરો અથવા ખાલી કર્યાની નોંધ કરો.', t.block, t.flat, to_char(t.end_on, 'DD-Mon-YYYY')), 'tenancy-' || t.id, 'admin.html', false);
    update public.res_tenancies set reminded_at = now() where id = t.id;
    insert into public.res_log (block, flat, by_name, action, note) values (t.block, t.flat, 'system', 'agreement reminder', 'ends ' || to_char(t.end_on, 'DD-Mon-YYYY'));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.res_tenancy_remind() from public, anon, authenticated;
do $$ begin perform cron.schedule('res-tenancy-remind', '30 3 * * *', 'select public.res_tenancy_remind()'); exception when others then null; end $$;   -- 9:00 am India time

-- ---------- files: photos, agreements, police verification (private) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('residents', 'residents', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
drop policy if exists residents_insert on storage.objects;
drop policy if exists residents_read on storage.objects;
create policy residents_insert on storage.objects for insert to authenticated with check (bucket_id = 'residents' and split_part(name, '/', 1) = auth.uid()::text and public.has_module('residents'));
create policy residents_read on storage.objects for select to authenticated using (bucket_id = 'residents' and (public.can_view('residents') or split_part(name, '/', 1) = auth.uid()::text));

do $$ declare f text; begin
  foreach f in array array['res_admin_flats()','res_admin_flat(text)','res_admin_unit_save(jsonb)','res_admin_person_save(jsonb)','res_admin_person_leave(uuid,date,text)','res_admin_tenancy_save(jsonb)',
                           'res_admin_tenancy_end(uuid,date,text,boolean)','res_admin_vehicle_save(jsonb)','res_admin_vehicle_remove(uuid,text)','res_admin_emergency_save(text,jsonb)','res_admin_tenancies()',
                           'res_admin_vehicles()','res_merge_report()','res_admin_issue_done(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- run the merge now
select public.res_merge_run();
