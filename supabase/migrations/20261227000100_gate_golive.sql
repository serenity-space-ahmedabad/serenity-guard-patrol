-- Chairman, 25-Dec-2026 — Phase 4: Gate and visitor go-live (extends the Gate and Daily help modules; their tables stay).
-- Decisions: call flat = free tap-to-call, number hidden on screen; SOS to emergency contacts = app + one-tap WhatsApp from the resident's phone;
-- pilot = E-903 + committee members; night rule = no delivery entry 00:00–06:00 without a live approval from the flat.

-- ---------- pilot: committee members join the gate pilot with their own flat ----------
create or replace function public.gate_committee() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.acl_assign a where a.user_id = auth.uid() and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
$$;
revoke all on function public.gate_committee() from public, anon, authenticated;
create or replace function public.gate_flat_open(p_block text, p_flat text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(cardinality(pilot_flats), 0) = 0 or (upper(trim(p_block)) || '-' || trim(p_flat)) = any(pilot_flats) or public.gate_committee() from public.gate_config where id = 1
$$;
do $$ declare s text; n int; begin
  s := pg_get_functiondef('public.gate_res_home()'::regprocedure); n := length(s);
  s := replace(s, 'if not public.mod_on(''gate'') or not (public.unit_pilot_ok(l)', 'if not public.mod_on(''gate'') or not (public.gate_committee() or public.unit_pilot_ok(l)');
  if length(s) = n then raise exception 'gate_res_home pilot not changed'; end if; execute s;
end $$;

-- ---------- settings ----------
alter table public.gate_config add column if not exists photo_rules jsonb not null default '{"guest":"optional","delivery":"off","cab":"off","help":"optional","group":"optional","vehicle":"optional"}';
alter table public.gate_config add column if not exists overstay_min jsonb not null default '{"delivery":30,"cab":20,"help":180,"guest":240,"group":300,"vehicle":240}';
alter table public.gate_config add column if not exists night_block boolean not null default true;
alter table public.gate_config add column if not exists night_from time not null default '00:00';
alter table public.gate_config add column if not exists night_to time not null default '06:00';
alter table public.gate_config add column if not exists parcel_remind_hours int not null default 24 check (parcel_remind_hours between 1 and 240);
alter table public.gate_config add column if not exists labour_kinds text[] not null default '{Labour,Painter,Mason,Carpenter,Plumber,Electrician,Movers,Other}';

-- ---------- visits: group / labour and vehicle entries, several flats, vehicle last 4, call, overstay alert, wrong entry, offline ----------
alter table public.gate_visits drop constraint if exists gate_visits_kind_check;
alter table public.gate_visits add constraint gate_visits_kind_check check (kind in ('guest','delivery','cab','help','staff','other','group','vehicle'));
alter table public.gate_visits drop constraint if exists gate_visits_via_check;
alter table public.gate_visits add constraint gate_visits_via_check check (via in ('app','call','pass','guard','staff','offline'));
alter table public.gate_visits add column if not exists batch uuid;
alter table public.gate_visits add column if not exists group_size int check (group_size is null or group_size between 1 and 200);
alter table public.gate_visits add column if not exists vlast4 text;
alter table public.gate_visits add column if not exists night boolean not null default false;
alter table public.gate_visits add column if not exists call_at timestamptz;
alter table public.gate_visits add column if not exists over_alert_at timestamptz;
alter table public.gate_visits add column if not exists wrong_entry jsonb;
alter table public.gate_visits add column if not exists offline_at timestamptz;
create index if not exists gate_visits_inside on public.gate_visits (status, in_at) where status = 'inside';

-- ---------- passes: frequent days / time window ----------
alter table public.gate_passes add column if not exists days int[];          -- ISO weekday 1 = Mon … 7 = Sun
alter table public.gate_passes add column if not exists time_from time;
alter table public.gate_passes add column if not exists time_to time;
alter table public.gate_passes add column if not exists surprise boolean not null default false;

-- ---------- new registers ----------
create table if not exists public.gate_seq (kind text, fy text, n int not null default 0, primary key (kind, fy));
alter table public.gate_seq enable row level security;
create table if not exists public.gate_parcels (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null,
  company text, note text, photo_path text, count int not null default 1 check (count between 1 and 50),
  otp text not null, status text not null default 'waiting' check (status in ('waiting','collected','returned')),
  guard_id uuid default auth.uid(), guard_name text, created_at timestamptz not null default now(),
  collected_by text, collected_at timestamptz, collect_guard text, reminded_at timestamptz
);
alter table public.gate_parcels enable row level security;
create index if not exists gate_parcels_unit on public.gate_parcels (block, flat, status);
create table if not exists public.gate_sos (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, user_id uuid, raised_by text,
  kind text not null check (kind in ('fire','medical','theft','lift','other')), note text, place text,
  status text not null default 'open' check (status in ('open','ack','closed')),
  ack_by text, ack_at timestamptz, closed_by text, closed_at timestamptz, close_note text, created_at timestamptz not null default now()
);
alter table public.gate_sos enable row level security;
alter table public.res_people add column if not exists child_alert boolean not null default false;
create table if not exists public.gate_child_log (
  id bigint generated always as identity primary key, person_id uuid, name text, block text, flat text, note text,
  guard_id uuid default auth.uid(), guard_name text, at timestamptz not null default now()
);
alter table public.gate_child_log enable row level security;
create table if not exists public.gate_gatepasses (
  id uuid primary key default gen_random_uuid(), no text unique, block text not null, flat text not null,
  by_user uuid default auth.uid(), by_name text, by_role text,
  carrier_kind text not null default 'resident' check (carrier_kind in ('resident','staff','mover','other')), carrier text,
  items text not null check (length(trim(items)) between 3 and 1000), photo_path text, carry_on date not null,
  status text not null default 'approved' check (status in ('owner','approved','rejected','cancelled','closed','stopped')),
  owner_by_name text, owner_at timestamptz, reason text, guard_name text, checked_at timestamptz, guard_note text, created_at timestamptz not null default now()
);
alter table public.gate_gatepasses enable row level security;
create index if not exists gate_gp_day on public.gate_gatepasses (carry_on, status);
create table if not exists public.gate_utility (
  id uuid primary key default gen_random_uuid(), kind text not null check (kind in ('tanker','garbage','supply','other')),
  vehicle text, vendor text, litres int check (litres is null or litres between 0 and 100000), qty text, note text,
  in_at timestamptz not null default now(), out_at timestamptz, guard_id uuid default auth.uid(), guard_name text
);
alter table public.gate_utility enable row level security;
create index if not exists gate_utility_day on public.gate_utility (in_at desc);

-- ---------- helpers ----------
create or replace function public.gate_err(p_msg text, p_hint text) returns void language plpgsql as $$ begin raise exception '%', p_msg using hint = p_hint; end $$;
create or replace function public.gate_is_night(p_at timestamptz default now()) returns boolean language sql stable security definer set search_path = public as $$
  select c.night_block and case when c.night_from <= c.night_to then (p_at at time zone 'Asia/Kolkata')::time >= c.night_from and (p_at at time zone 'Asia/Kolkata')::time < c.night_to
                                else (p_at at time zone 'Asia/Kolkata')::time >= c.night_from or (p_at at time zone 'Asia/Kolkata')::time < c.night_to end
    from public.gate_config c where c.id = 1
$$;
create or replace function public.gate_next_no(p_kind text) returns text language plpgsql security definer set search_path = public as $$
declare f text := public.hd_fy(); n int;
begin
  insert into public.gate_seq as s (kind, fy, n) values (p_kind, f, 1) on conflict on constraint gate_seq_pkey do update set n = s.n + 1 returning s.n into n;
  return 'SS/' || p_kind || '/' || f || '/' || lpad(n::text, 4, '0');
end $$;
create or replace function public.gate_guard_name() returns text language sql stable security definer set search_path = public as $$
  select coalesce((select name from public.guards where id = auth.uid()), public.res_my_name(), 'Guard')
$$;
create or replace function public.gate_guards_on() returns uuid[] language sql stable security definer set search_path = public as $$
  select array(select id from public.guards where active and role in ('guard','both'))
$$;
create or replace function public.gate_supers() returns uuid[] language sql stable security definer set search_path = public as $$
  select array(select distinct a.user_id from public.acl_assign a join public.acl_roles r on r.id = a.role_id where r.is_super and a.revoked_at is null)
$$;
create or replace function public.gate_unit_users(p_block text, p_flat text) returns uuid[] language sql stable security definer set search_path = public as $$
  select array(select distinct u from (select user_id u from public.gate_members where block = p_block and flat = p_flat and status = 'approved'
                                       union select user_id from public.res_people where block = p_block and flat = p_flat and status = 'active' and role is not null and user_id is not null) x where u is not null)
$$;
-- is the current login a member of this flat (gate member or approved resident)
create or replace function public.gate_my_unit(p_block text, p_flat text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gate_members where user_id = auth.uid() and status = 'approved' and block = p_block and flat = p_flat)
      or exists (select 1 from public.shell_my_units() m where m.block = p_block and m.flat = p_flat)
$$;
create or replace function public.gate_my_units() returns table (block text, flat text, role text) language sql stable security definer set search_path = public as $$
  select m.block, m.flat, m.role from public.shell_my_units() m
  union select g.block, g.flat, g.role from public.gate_members g where g.user_id = auth.uid() and g.status = 'approved'
$$;
do $$ declare f text; begin
  foreach f in array array['gate_err(text,text)','gate_is_night(timestamptz)','gate_next_no(text)','gate_guard_name()','gate_guards_on()','gate_supers()','gate_unit_users(text,text)','gate_my_unit(text,text)','gate_my_units()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;

-- ---------- guard: new entry (all types, several flats, night rule, photo per type) ----------
create or replace function public.gate_new_visit2(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare cfg public.gate_config; k text := p->>'kind'; fl text; b text; f text; v public.gate_visits; pz public.gate_passes; bt uuid := gen_random_uuid(); out jsonb := '[]';
        bad jsonb := '[]'; night boolean := public.gate_is_night(); rule text; nm text := nullif(trim(p->>'name'), ''); flats text[];
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  select * into cfg from public.gate_config where id = 1;
  if coalesce(k, '') not in ('guest','delivery','cab','help','group','vehicle','other') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose the type of visitor.')); end if;
  flats := array(select distinct upper(trim(x)) from jsonb_array_elements_text(coalesce(p->'flats', '[]')) x where trim(x) <> '');
  if cardinality(flats) = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'flats', 'm', 'Choose the block and flat.'));
  elsif cardinality(flats) > 5 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'flats', 'm', 'Up to 5 flats in one entry.'));
  else foreach fl in array flats loop
    if not public.valid_flat(split_part(fl, '-', 1), split_part(fl, '-', 2)) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'flats', 'm', format('Flat %s is not in the society.', fl))); exit; end if;
  end loop; end if;
  if k in ('guest','help','group','other') and nm is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'name', 'm', 'Enter the visitor''s name.')); end if;
  if k = 'group' and coalesce((p->>'group_size')::int, 0) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'group_size', 'm', 'How many people? (2 or more)')); end if;
  if k = 'vehicle' and coalesce(nullif(trim(p->>'vehicle'), ''), '') = '' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'vehicle', 'm', 'Enter the vehicle number.')); end if;
  if coalesce(p->>'mobile', '') <> '' and regexp_replace(p->>'mobile', '\D', '', 'g') !~ '^(91)?[6-9][0-9]{9}$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'mobile', 'm', 'Mobile must be 10 digits.')); end if;
  rule := coalesce(cfg.photo_rules->>k, 'optional');
  if rule = 'required' and coalesce(p->>'photo', '') = '' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'photo', 'm', 'Take the visitor''s photo.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  foreach fl in array flats loop
    b := split_part(fl, '-', 1); f := split_part(fl, '-', 2); pz := null;
    -- an active delivery / cab pass lets them in without asking (not at night for deliveries)
    if k in ('delivery','cab') and not (night and k = 'delivery') then
      select * into pz from public.gate_passes x where x.active and x.block = b and x.flat = f and x.kind = k and now() between x.valid_from and x.valid_to and (x.max_uses is null or x.used < x.max_uses)
         and (x.company is null or lower(x.company) = lower(coalesce(p->>'company', ''))) and (x.days is null or extract(isodow from now() at time zone 'Asia/Kolkata')::int = any(x.days))
         and (x.time_from is null or (now() at time zone 'Asia/Kolkata')::time between x.time_from and coalesce(x.time_to, '23:59')) order by x.created_at limit 1;
    end if;
    insert into public.gate_visits (kind, name, mobile, company, vehicle, purpose, photo_path, block, flat, status, via, guard_id, pass_id, private, in_at, batch, group_size, vlast4, night)
    values (k, nm, nullif(regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'), ''), nullif(trim(p->>'company'), ''), nullif(upper(trim(p->>'vehicle')), ''), nullif(trim(p->>'purpose'), ''),
            nullif(p->>'photo', ''), b, f, case when pz.id is not null then 'inside' else 'waiting' end, case when pz.id is not null then 'pass' end, auth.uid(), pz.id,
            coalesce(pz.private, false), case when pz.id is not null then now() end, bt, (p->>'group_size')::int,
            nullif(right(regexp_replace(upper(coalesce(p->>'vehicle', '')), '[^A-Z0-9]', '', 'g'), 4), ''), night and k = 'delivery')
    returning * into v;
    if pz.id is not null then
      update public.gate_passes set used = used + 1 where id = pz.id;
      if not pz.private then perform public.gate_push(b, f, public.gate_unit_users(b, f), '✅ ' || public.gate_kind_txt(k, 'en') || ' entered', coalesce(v.company, '') || ' ' || coalesce(v.name, '') || ' came in (pre-approved).',
                  '✅ ' || public.gate_kind_txt(k, 'gu') || ' આવ્યા', coalesce(v.company, '') || ' ' || coalesce(v.name, '') || ' અંદર આવ્યા (પહેલેથી મંજૂર).', 'gate-' || v.id, 'events.html?gate=home'); end if;
    else
      perform public.gate_push(b, f, public.gate_unit_users(b, f),
        '🔔 ' || case k when 'group' then 'Group / labour (' || v.group_size || ')' when 'vehicle' then 'Vehicle ' || v.vehicle else public.gate_kind_txt(k, 'en') end || ' at the gate' || case when v.night then ' (night)' else '' end,
        trim(coalesce(v.name, '') || coalesce(' (' || v.company || ')', '')) || ' wants to come to ' || b || '-' || f || '. Allow?',
        '🔔 ' || public.gate_kind_txt(k, 'gu') || ' ગેટ પર છે', trim(coalesce(v.name, '') || coalesce(' (' || v.company || ')', '')) || ' ' || b || '-' || f || ' આવવા માંગે છે. મંજૂરી આપશો?',
        'gate-' || v.id, 'events.html?gate=' || v.id, true);
    end if;
    out := out || jsonb_build_array(jsonb_build_object('id', v.id, 'unit', fl, 'status', v.status, 'night', v.night));
  end loop;
  return json_build_object('batch', bt, 'visits', out, 'night', night and k = 'delivery');
end $$;

create or replace function public.gate_call_log(p_visit uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  update public.gate_visits set call_at = coalesce(call_at, now()) where id = p_visit;
end $$;
-- numbers for tap-to-call: the screen shows only the last 4 digits
create or replace function public.gate_call_list(p_block text, p_flat text) returns json language sql stable security definer set search_path = public as $$
  select case when public.gate_is_guard() then coalesce((select json_agg(json_build_object('name', x.name, 'role', x.role, 'tel', x.mobile, 'show', 'xxxxxx' || right(x.mobile, 4)) order by x.role)
     from (select distinct on (right(regexp_replace(mobile, '\D', '', 'g'), 10)) name, role, regexp_replace(mobile, '\D', '', 'g') mobile
             from (select name, role, mobile from public.gate_members where block = upper(p_block) and flat = p_flat and status = 'approved' and mobile is not null
                   union all select name, role, mobile from public.res_people where block = upper(p_block) and flat = p_flat and status = 'active' and role is not null and mobile is not null) y
            where length(regexp_replace(mobile, '\D', '', 'g')) >= 10) x), '[]') else '[]' end
$$;

-- frequent pass days / time window and the night rule also apply to typed codes
do $$ declare s text; n int; begin
  s := pg_get_functiondef('public.gate_code_core(text,boolean,text,text,text)'::regprocedure); n := length(s);
  s := replace(s, $a$  if pz.max_uses is not null and pz.used >= pz.max_uses then perform public.ev_err('This pass is already fully used.', 'gUsed'); end if;$a$,
$a$  if pz.max_uses is not null and pz.used >= pz.max_uses then perform public.ev_err('This pass is already fully used.', 'gUsed'); end if;
  if pz.days is not null and not (extract(isodow from now() at time zone 'Asia/Kolkata')::int = any(pz.days)) then perform public.ev_err('This pass is not valid today.', 'gNotToday'); end if;
  if pz.time_from is not null and not ((now() at time zone 'Asia/Kolkata')::time between pz.time_from and coalesce(pz.time_to, '23:59')) then
    perform public.ev_err('This pass is valid only between ' || to_char(pz.time_from, 'HH12:MI AM') || ' and ' || to_char(coalesce(pz.time_to, '23:59'), 'HH12:MI AM') || '.', 'gNotNow'); end if;
  if pz.kind = 'delivery' and public.gate_is_night() then perform public.ev_err('No delivery entry at night without the flat''s live approval. Use New entry → Delivery to ask the flat.', 'gNight'); end if;$a$);
  if length(s) = n then raise exception 'gate_code not changed'; end if; execute s;
end $$;

-- ---------- residents: pre-approvals (quick, group, frequent with days/times, private, delivery once/always + surprise, cab once/frequent) ----------
create or replace function public.gate_create_pass2(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare k text := p->>'kind'; u text := upper(coalesce(p->>'unit', '')); b text; f text; bad jsonb := '[]'; vf timestamptz; vt timestamptz; x public.gate_passes; d int[]; days int;
begin
  select m.block, m.flat into b, f from public.gate_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null then perform public.gate_err('Please join your flat in the gate app first.', 'gNotMember'); end if;
  if not public.gate_flat_open(b, f) then perform public.gate_err('The Gate app is being tested with a few flats right now.', 'gPilot'); end if;
  if coalesce(k, '') not in ('guest','group','frequent','delivery','cab','help') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose who is coming.')); end if;
  if k in ('guest','group','frequent','help') and length(trim(coalesce(p->>'name', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'name', 'm', 'Write the guest''s name (or a name for the group / party).')); end if;
  if coalesce(p->>'mobile', '') <> '' and regexp_replace(p->>'mobile', '\D', '', 'g') !~ '^(91)?[6-9][0-9]{9}$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'mobile', 'm', 'Mobile must be 10 digits.')); end if;
  if k = 'group' and coalesce((p->>'max_uses')::int, 0) not between 2 and 200 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'max_uses', 'm', 'How many guests can come (2 to 200)?')); end if;
  vf := coalesce((p->>'from')::timestamptz, now());
  if vf < now() - interval '10 minutes' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'from', 'm', 'The start cannot be in the past.')); end if;
  if vf > now() + interval '60 days' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'from', 'm', 'Start within the next 60 days.')); end if;
  days := coalesce((p->>'days')::int, 0);
  if k = 'frequent' or (k in ('delivery','cab') and p->>'mode' = 'frequent') then
    if days not between 1 and 365 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'days', 'm', 'Valid for 1 to 365 days.')); end if;
    d := array(select distinct x2::int from jsonb_array_elements_text(coalesce(p->'weekdays', '[]')) x2 where x2 ~ '^[1-7]$');
    if cardinality(d) = 0 then d := null; end if;
    if (p->>'time_from') is not null and (p->>'time_to') is not null and (p->>'time_to')::time <= (p->>'time_from')::time then bad := bad || jsonb_build_array(jsonb_build_object('f', 'time_to', 'm', 'The end time must be after the start time.')); end if;
    vt := vf + make_interval(days => greatest(days, 1));
  else
    if coalesce((p->>'hours')::numeric, 0) not between 0.5 and 72 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'hours', 'm', 'Valid for half an hour to 72 hours.')); end if;
    vt := vf + make_interval(mins => (coalesce((p->>'hours')::numeric, 8) * 60)::int);
  end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  insert into public.gate_passes (code, kind, block, flat, created_by, name, mobile, company, category, note, valid_from, valid_to, max_uses, private, days, time_from, time_to, surprise)
  values (public.gate_new_code(), k, b, f, auth.uid(), nullif(trim(p->>'name'), ''), nullif(regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'), ''), nullif(trim(p->>'company'), ''),
          nullif(trim(p->>'category'), ''), nullif(trim(p->>'note'), ''), vf, vt,
          case when k = 'group' then (p->>'max_uses')::int when k = 'frequent' or p->>'mode' in ('frequent','multiple') then null else 1 end,
          coalesce((p->>'private')::boolean, false) or coalesce((p->>'surprise')::boolean, false), d,
          case when k = 'frequent' or p->>'mode' = 'frequent' then (p->>'time_from')::time end, case when k = 'frequent' or p->>'mode' = 'frequent' then (p->>'time_to')::time end,
          coalesce((p->>'surprise')::boolean, false))
  returning * into x;
  return json_build_object('id', x.id, 'code', x.code, 'kind', x.kind, 'valid_from', x.valid_from, 'valid_to', x.valid_to, 'max_uses', x.max_uses, 'private', x.private,
    'share', format(E'%s – entry pass for %s-%s\nCode: %s\nValid %s to %s%s\nShow this code (or the QR) to the guard at the gate.',
      coalesce((select society_name from public.app_config where id = 1), 'Serenity Space'), b, f, x.code,
      to_char(x.valid_from at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI AM'), to_char(x.valid_to at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI AM'),
      case when x.max_uses > 1 then E'\nFor up to ' || x.max_uses || ' guests' else '' end));
end $$;

-- ---------- parcels (leave at gate) ----------
create or replace function public.gate_parcel_new(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare b text := upper(split_part(coalesce(p->>'unit', ''), '-', 1)); f text := split_part(coalesce(p->>'unit', ''), '-', 2); x public.gate_parcels; bad jsonb := '[]';
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  if not public.valid_flat(b, f) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Choose the block and flat.')); end if;
  if coalesce(p->>'photo', '') = '' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'photo', 'm', 'Take a photo of the parcel.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  insert into public.gate_parcels (block, flat, company, note, photo_path, count, otp, guard_name)
  values (b, f, nullif(trim(p->>'company'), ''), nullif(trim(p->>'note'), ''), p->>'photo', greatest(1, least(coalesce((p->>'count')::int, 1), 50)), lpad((floor(random() * 10000))::int::text, 4, '0'), public.gate_guard_name())
  returning * into x;
  perform public.gate_push(b, f, public.gate_unit_users(b, f), '📦 Parcel at the gate', format('%s%s parcel(s) kept at the gate. Collection code: %s', coalesce(x.company || ' – ', ''), x.count, x.otp),
          '📦 ગેટ પર પાર્સલ', format('%s પાર્સલ ગેટ પર છે. કોડ: %s', x.count, x.otp), 'gate-parcel-' || x.id, 'events.html?gate=home');
  return json_build_object('id', x.id, 'unit', b || '-' || f);
end $$;
create or replace function public.gate_parcel_collect(p_id uuid, p_otp text, p_name text) returns json language plpgsql security definer set search_path = public as $$
declare x public.gate_parcels;
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  select * into x from public.gate_parcels where id = p_id for update;
  if x.id is null or x.status <> 'waiting' then perform public.gate_err('This parcel is already handed over.', 'gGone'); end if;
  if trim(coalesce(p_otp, '')) <> x.otp then perform public.gate_err('The collection code does not match. Ask the resident for the 4-digit code in their app.', 'gOtp'); end if;
  if length(trim(coalesce(p_name, ''))) < 2 then perform public.gate_err('Write who collected it.', 'gName'); end if;
  update public.gate_parcels set status = 'collected', collected_by = trim(p_name), collected_at = now(), collect_guard = public.gate_guard_name() where id = p_id;
  perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat), '📦 Parcel collected', 'Collected by ' || trim(p_name), '📦 પાર્સલ લઈ ગયા', trim(p_name) || ' લઈ ગયા', 'gate-parcel-' || x.id, 'events.html?gate=home');
  return json_build_object('ok', true);
end $$;

-- ---------- exit / overstay / wrong entry ----------
create or replace function public.gate_wrong_entry(p_visit uuid, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare v public.gate_visits;
begin
  select * into v from public.gate_visits where id = p_visit;
  if v.id is null or not public.gate_my_unit(v.block, v.flat) then perform public.gate_err('Only a member of this flat can report this entry.', 'denied'); end if;
  if length(trim(coalesce(p_note, ''))) < 5 then perform public.gate_err('Please write what was wrong (at least 5 letters), e.g. "We did not allow this visitor".', 'gReason'); end if;
  update public.gate_visits set wrong_entry = jsonb_build_object('by', public.res_my_name(), 'at', now(), 'note', trim(p_note)) where id = p_visit;
  perform public.gate_push(v.block, v.flat, public.gate_supers(), '⚠️ Wrong entry reported', format('%s-%s: %s – %s', v.block, v.flat, coalesce(v.name, v.company, v.kind), trim(p_note)),
          '⚠️ ખોટી એન્ટ્રી', trim(p_note), 'gate-wrong-' || v.id, 'admin.html');
  return json_build_object('ok', true);
end $$;

-- ---------- SOS and child exit ----------
create or replace function public.gate_sos_raise(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(coalesce(p->>'unit', '')); b text; f text; x public.gate_sos; k text := p->>'kind'; lbl text;
begin
  select m.block, m.flat into b, f from public.gate_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null then perform public.gate_err('Only members of a flat can raise an SOS.', 'denied'); end if;
  if not public.gate_flat_open(b, f) then perform public.gate_err('SOS from the app is being tested with a few flats right now. Please call the gate.', 'denied'); end if;
  if coalesce(k, '') not in ('fire','medical','theft','lift','other') then perform public.gate_err('Choose what the emergency is.', 'gKind'); end if;
  if exists (select 1 from public.gate_sos where block = b and flat = f and status <> 'closed' and created_at > now() - interval '2 minutes') then
    perform public.gate_err('An SOS from your flat was sent a moment ago. Help is on the way.', 'gSosDup'); end if;
  insert into public.gate_sos (block, flat, user_id, raised_by, kind, note, place) values (b, f, auth.uid(), public.res_my_name(), k, nullif(trim(p->>'note'), ''), nullif(trim(p->>'place'), '')) returning * into x;
  lbl := case k when 'fire' then '🔥 FIRE' when 'medical' then '🚑 MEDICAL' when 'theft' then '🚨 THEFT' when 'lift' then '🛗 LIFT STUCK' else '🆘 SOS' end;
  perform public.gate_push(b, f, public.gate_guards_on() || public.gate_supers() || array(select distinct a.user_id from public.acl_assign a where a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
          || array(select u2 from unnest(public.gate_unit_users(b, f)) u2 where u2 <> auth.uid()),
          lbl || ' – ' || b || '-' || f, coalesce(x.raised_by, '') || coalesce(' · ' || x.place, '') || coalesce(' · ' || x.note, '') || '. Go now.',
          lbl || ' – ' || b || '-' || f, coalesce(x.raised_by, '') || ' · તાત્કાલિક જાઓ.', 'gate-sos-' || x.id, 'index.html', false);
  return json_build_object('id', x.id, 'contacts', (select coalesce(json_agg(json_build_object('name', e.name, 'relation', e.relation, 'mobile', regexp_replace(coalesce(e.mobile, ''), '\D', '', 'g')) order by e.ord), '[]')
                                                     from public.res_emergency e where e.block = b and e.flat = f and e.mobile is not null),
    'text', format(E'%s from %s-%s, %s%s%s. Please call or come at once.', lbl, b, f, coalesce((select society_name from public.app_config where id = 1), 'Serenity Space'),
                   coalesce(E'\n' || nullif(trim(p->>'place'), ''), ''), coalesce(E'\n' || nullif(trim(p->>'note'), ''), '')));
end $$;
create or replace function public.gate_sos_act(p_id uuid, p_action text, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare x public.gate_sos;
begin
  select * into x from public.gate_sos where id = p_id for update;
  if x.id is null then perform public.gate_err('SOS not found.', 'gGone'); end if;
  if not (public.gate_is_guard() or public.gate_committee() or public.gate_my_unit(x.block, x.flat)) then perform public.gate_err('Not allowed.', 'denied'); end if;
  if p_action = 'ack' and x.status = 'open' then
    update public.gate_sos set status = 'ack', ack_by = public.gate_guard_name(), ack_at = now() where id = p_id returning * into x;
    perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat), '✅ Help is coming', x.ack_by || ' has seen your SOS and is on the way.', '✅ મદદ આવે છે', x.ack_by || ' આવી રહ્યા છે.', 'gate-sos-' || x.id, 'events.html?gate=home');
  elsif p_action = 'close' then
    if length(trim(coalesce(p_note, ''))) < 3 and not public.gate_my_unit(x.block, x.flat) then perform public.gate_err('Write what happened (for the incident log).', 'gReason'); end if;
    update public.gate_sos set status = 'closed', closed_by = public.gate_guard_name(), closed_at = now(), close_note = coalesce(nullif(trim(p_note), ''), 'Closed by the flat'), ack_at = coalesce(ack_at, now()) where id = p_id returning * into x;
  end if;
  return row_to_json(x);
end $$;
create or replace function public.gate_child_set(p_person uuid, p_on boolean) returns json language plpgsql security definer set search_path = public as $$
declare r public.res_people;
begin
  select * into r from public.res_people where id = p_person;
  if r.id is null or not public.gate_my_unit(r.block, r.flat) then perform public.gate_err('Only a member of this flat can do this.', 'denied'); end if;
  update public.res_people set child_alert = coalesce(p_on, false) where id = p_person;
  return json_build_object('ok', true);
end $$;
create or replace function public.gate_children(p_unit text) returns json language sql stable security definer set search_path = public as $$
  select case when public.gate_is_guard() then coalesce((select json_agg(json_build_object('id', r.id, 'name', r.name, 'unit', public.acc_unit_key(r.block, r.flat), 'relation', r.relation) order by r.block, r.flat, r.name)
     from public.res_people r where r.child_alert and r.status = 'active' and (coalesce(p_unit, '') = '' or public.acc_unit_key(r.block, r.flat) = upper(p_unit))), '[]') else '[]' end
$$;
create or replace function public.gate_child_exit(p_person uuid, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare r public.res_people;
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  select * into r from public.res_people where id = p_person and child_alert;
  if r.id is null then perform public.gate_err('This child is not on the alert list.', 'gGone'); end if;
  insert into public.gate_child_log (person_id, name, block, flat, note, guard_name) values (r.id, r.name, r.block, r.flat, nullif(trim(p_note), ''), public.gate_guard_name());
  perform public.gate_push(r.block, r.flat, public.gate_unit_users(r.block, r.flat), '🧒 ' || r.name || ' left the gate', 'Going out alone at ' || to_char(now() at time zone 'Asia/Kolkata', 'HH12:MI AM') || coalesce(' · ' || nullif(trim(p_note), ''), ''),
          '🧒 ' || r.name || ' ગેટની બહાર ગયા', to_char(now() at time zone 'Asia/Kolkata', 'HH12:MI AM') || ' વાગ્યે એકલા', 'gate-child-' || r.id, 'events.html?gate=home');
  return json_build_object('ok', true);
end $$;

-- ---------- material gatepass ----------
create or replace function public.gate_gp_request(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(coalesce(p->>'unit', '')); b text; f text; ro text; bad jsonb := '[]'; x public.gate_gatepasses; owners uuid[]; st text;
begin
  select m.block, m.flat, m.role into b, f, ro from public.gate_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null then perform public.gate_err('Only members of a flat can ask for a gatepass.', 'denied'); end if;
  if not public.gate_flat_open(b, f) then perform public.gate_err('The Gate app is being tested with a few flats right now.', 'gPilot'); end if;
  if length(trim(coalesce(p->>'items', ''))) < 3 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'items', 'm', 'List the items going out, e.g. "1 sofa, 2 cartons of books".')); end if;
  if (p->>'carry_on') is null or (p->>'carry_on')::date < (now() at time zone 'Asia/Kolkata')::date or (p->>'carry_on')::date > (now() at time zone 'Asia/Kolkata')::date + 30 then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'carry_on', 'm', 'Choose a date from today to 30 days ahead.')); end if;
  if coalesce(p->>'carrier_kind', 'resident') not in ('resident','staff','mover','other') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'carrier_kind', 'm', 'Choose who carries it.')); end if;
  if coalesce(p->>'carrier_kind', 'resident') <> 'resident' and length(trim(coalesce(p->>'carrier', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'carrier', 'm', 'Write the name of the person carrying it.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  owners := array(select user_id from public.res_people where block = b and flat = f and role = 'owner' and status = 'active' and user_id is not null and user_id <> auth.uid());
  st := case when ro = 'tenant' and cardinality(owners) > 0 then 'owner' else 'approved' end;
  insert into public.gate_gatepasses (no, block, flat, by_name, by_role, carrier_kind, carrier, items, photo_path, carry_on, status)
  values (public.gate_next_no('GP'), b, f, public.res_my_name(), ro, coalesce(p->>'carrier_kind', 'resident'), nullif(trim(p->>'carrier'), ''), trim(p->>'items'), nullif(p->>'photo', ''), (p->>'carry_on')::date, st)
  returning * into x;
  if st = 'owner' then perform public.gate_push(b, f, owners, '📤 Gatepass to approve', format('%s (tenant) asks to take out: %s', x.by_name, left(x.items, 80)), '📤 ગેટપાસ મંજૂર કરો', left(x.items, 80), 'gate-gp-' || x.id, 'events.html?gate=home'); end if;
  return json_build_object('id', x.id, 'no', x.no, 'status', x.status);
end $$;
create or replace function public.gate_gp_decide(p_id uuid, p_ok boolean, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare x public.gate_gatepasses;
begin
  select * into x from public.gate_gatepasses where id = p_id for update;
  if x.id is null then perform public.gate_err('Gatepass not found.', 'gGone'); end if;
  if not (public.has_module('gate') or exists (select 1 from public.res_people where block = x.block and flat = x.flat and role = 'owner' and status = 'active' and user_id = auth.uid())) then
    perform public.gate_err('Only an owner of this flat or the committee can decide.', 'denied'); end if;
  if x.status <> 'owner' then perform public.gate_err('This gatepass is already decided.', 'gGone'); end if;
  if not p_ok and length(trim(coalesce(p_reason, ''))) < 5 then perform public.gate_err('Write the reason (at least 5 letters).', 'gReason'); end if;
  update public.gate_gatepasses set status = case when p_ok then 'approved' else 'rejected' end, owner_by_name = public.res_my_name(), owner_at = now(), reason = nullif(trim(p_reason), '') where id = p_id returning * into x;
  perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat), case when p_ok then '✅ Gatepass approved ' else '❌ Gatepass not approved ' end || x.no, coalesce(x.reason, left(x.items, 80)), case when p_ok then '✅ ગેટપાસ મંજૂર' else '❌ ગેટપાસ નામંજૂર' end, coalesce(x.reason, ''), 'gate-gp-' || x.id, 'events.html?gate=home');
  return json_build_object('status', x.status);
end $$;
create or replace function public.gate_gp_cancel(p_id uuid) returns json language plpgsql security definer set search_path = public as $$
begin
  update public.gate_gatepasses set status = 'cancelled' where id = p_id and status in ('owner','approved') and public.gate_my_unit(block, flat);
  if not found then perform public.gate_err('This gatepass cannot be cancelled now.', 'gGone'); end if;
  return json_build_object('status', 'cancelled');
end $$;
create or replace function public.gate_gp_check(p_id uuid, p_ok boolean, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare x public.gate_gatepasses;
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  select * into x from public.gate_gatepasses where id = p_id for update;
  if x.id is null or x.status <> 'approved' then perform public.gate_err('This gatepass is not approved, or already closed.', 'gGone'); end if;
  if not p_ok and length(trim(coalesce(p_note, ''))) < 3 then perform public.gate_err('Write what did not match.', 'gReason'); end if;
  update public.gate_gatepasses set status = case when p_ok then 'closed' else 'stopped' end, guard_name = public.gate_guard_name(), checked_at = now(), guard_note = nullif(trim(p_note), '') where id = p_id returning * into x;
  perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat) || case when p_ok then '{}'::uuid[] else public.gate_supers() end,
          case when p_ok then '📤 Items went out ' else '⛔ Items stopped at the gate ' end || x.no, coalesce(x.guard_note, left(x.items, 80)), case when p_ok then '📤 સામાન બહાર ગયો' else '⛔ સામાન રોક્યો' end, coalesce(x.guard_note, ''), 'gate-gp-' || x.id, 'events.html?gate=home');
  return json_build_object('status', x.status);
end $$;

-- ---------- utility vehicles (tanker, garbage, supply) ----------
create or replace function public.gate_util(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare x public.gate_utility; bad jsonb := '[]';
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  if p->>'action' = 'out' then
    update public.gate_utility set out_at = now(), litres = coalesce((p->>'litres')::int, litres) where id = (p->>'id')::uuid and out_at is null returning * into x;
    if x.id is null then perform public.gate_err('Already marked out.', 'gGone'); end if;
    return row_to_json(x);
  end if;
  if coalesce(p->>'kind', '') not in ('tanker','garbage','supply','other') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose the vehicle type.')); end if;
  if length(trim(coalesce(p->>'vehicle', ''))) < 4 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'vehicle', 'm', 'Enter the vehicle number.')); end if;
  if p->>'kind' = 'tanker' and coalesce((p->>'litres')::int, 0) not between 500 and 100000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'litres', 'm', 'Tanker litres (500 to 1,00,000).')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  insert into public.gate_utility (kind, vehicle, vendor, litres, qty, note, guard_name) values (p->>'kind', upper(trim(p->>'vehicle')), nullif(trim(p->>'vendor'), ''), (p->>'litres')::int, nullif(trim(p->>'qty'), ''), nullif(trim(p->>'note'), ''), public.gate_guard_name())
  returning * into x;
  return row_to_json(x);
end $$;

-- ---------- offline entries synced later ----------
create or replace function public.gate_offline_sync(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb; n int := 0; b text; f text; at_ timestamptz;
begin
  if not public.gate_is_guard() then perform public.gate_err('Only the gate guard can do this.', 'denied'); end if;
  for e in select * from jsonb_array_elements(coalesce(p, '[]')) loop
    b := upper(split_part(coalesce(e->>'unit', ''), '-', 1)); f := split_part(coalesce(e->>'unit', ''), '-', 2);
    at_ := least(coalesce((e->>'at')::timestamptz, now()), now());
    continue when not public.valid_flat(b, f) or at_ < now() - interval '3 days'
              or exists (select 1 from public.gate_visits where offline_at = at_ and guard_id = auth.uid() and block = b and flat = f);
    insert into public.gate_visits (kind, name, mobile, company, vehicle, block, flat, status, via, guard_id, in_at, out_at, decided_name, decided_at, note, offline_at, group_size)
    values (case when e->>'kind' in ('guest','delivery','cab','help','group','vehicle','other') then e->>'kind' else 'other' end, nullif(trim(e->>'name'), ''), nullif(regexp_replace(coalesce(e->>'mobile', ''), '\D', '', 'g'), ''),
            nullif(trim(e->>'company'), ''), nullif(upper(trim(e->>'vehicle')), ''), b, f, case when (e->>'out_at') is not null then 'left' else 'inside' end, 'offline', auth.uid(), at_, (e->>'out_at')::timestamptz,
            coalesce(nullif(trim(e->>'approved_by'), ''), 'Guard (offline, by phone)'), at_, coalesce(nullif(trim(e->>'note'), ''), 'Entered while the gate phone was offline'), at_, (e->>'group_size')::int);
    n := n + 1;
  end loop;
  return json_build_object('saved', n);
end $$;

-- ---------- guard board extras ----------
create or replace function public.gate_board2() returns json language plpgsql stable security definer set search_path = public as $$
declare cfg public.gate_config;
begin
  if not public.gate_is_guard() and not public.can_view('gate') then perform public.gate_err('Not allowed.', 'denied'); end if;
  select * into cfg from public.gate_config where id = 1;
  return json_build_object('night', public.gate_is_night(), 'night_from', cfg.night_from, 'night_to', cfg.night_to, 'photo_rules', cfg.photo_rules, 'overstay_min', cfg.overstay_min, 'labour_kinds', cfg.labour_kinds,
    'ext', (select coalesce(json_object_agg(v.id, json_build_object('group_size', v.group_size, 'vlast4', v.vlast4, 'night', v.night, 'batch', v.batch, 'call_at', v.call_at,
              'over', v.status = 'inside' and v.kind <> 'staff' and v.in_at < now() - make_interval(mins => coalesce((cfg.overstay_min->>v.kind)::int, (cfg.overstay_hours * 60)::int)))), '{}')
             from public.gate_visits v where v.status in ('waiting','approved','denied','at_gate','inside') and v.created_at > now() - interval '3 days'),
    'sos', (select coalesce(json_agg(row_to_json(s) order by s.created_at desc), '[]') from public.gate_sos s where s.status <> 'closed' and s.created_at > now() - interval '1 day'),
    'parcels', (select coalesce(json_agg(json_build_object('id', x.id, 'unit', x.block || '-' || x.flat, 'company', x.company, 'count', x.count, 'note', x.note, 'at', x.created_at) order by x.created_at), '[]')
                from public.gate_parcels x where x.status = 'waiting'),
    'gatepasses', (select coalesce(json_agg(json_build_object('id', g.id, 'no', g.no, 'unit', g.block || '-' || g.flat, 'items', g.items, 'carrier', g.carrier, 'carrier_kind', g.carrier_kind, 'by', g.by_name, 'photo_path', g.photo_path, 'carry_on', g.carry_on) order by g.carry_on, g.created_at), '[]')
                   from public.gate_gatepasses g where g.status = 'approved' and g.carry_on between (now() at time zone 'Asia/Kolkata')::date - 1 and (now() at time zone 'Asia/Kolkata')::date + 1),
    'utility', (select coalesce(json_agg(row_to_json(u) order by u.in_at desc), '[]') from public.gate_utility u where u.out_at is null and u.in_at > now() - interval '1 day'),
    'children', (select count(*) from public.res_people where child_alert and status = 'active'));
end $$;

-- ---------- residents: extras for the Gate app ----------
create or replace function public.gate_res_extra() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mod_on('gate') then return json_build_object('on', false); end if;
  return json_build_object('on', true, 'server_now', now(),
    'parcels', (select coalesce(json_agg(json_build_object('id', x.id, 'unit', x.block || '-' || x.flat, 'company', x.company, 'count', x.count, 'note', x.note, 'photo_path', x.photo_path,
                  'otp', case when x.status = 'waiting' then x.otp end, 'status', x.status, 'at', x.created_at, 'collected_by', x.collected_by, 'collected_at', x.collected_at) order by x.status = 'waiting' desc, x.created_at desc), '[]')
                from public.gate_parcels x where exists (select 1 from public.gate_my_units() m where m.block = x.block and m.flat = x.flat) and (x.status = 'waiting' or x.created_at > now() - interval '30 days')),
    'sos', (select coalesce(json_agg(row_to_json(s) order by s.created_at desc), '[]') from public.gate_sos s where exists (select 1 from public.gate_my_units() m where m.block = s.block and m.flat = s.flat) and s.created_at > now() - interval '30 days'),
    'people', (select coalesce(json_agg(json_build_object('id', r.id, 'name', r.name, 'relation', r.relation, 'role', r.role, 'child_alert', r.child_alert, 'unit', public.acc_unit_key(r.block, r.flat)) order by r.name), '[]')
               from public.res_people r where r.status = 'active' and r.role = 'family' and exists (select 1 from public.gate_my_units() m where m.block = r.block and m.flat = r.flat)),
    'contacts', (select coalesce(json_agg(json_build_object('name', e.name, 'relation', e.relation, 'has', e.mobile is not null) order by e.ord), '[]')
                 from public.res_emergency e where exists (select 1 from public.gate_my_units() m where m.block = e.block and m.flat = e.flat)),
    'gatepasses', (select coalesce(json_agg(row_to_json(g) order by g.created_at desc), '[]') from public.gate_gatepasses g
                   where exists (select 1 from public.gate_my_units() m where m.block = g.block and m.flat = g.flat) and g.created_at > now() - interval '60 days'),
    'to_approve', (select coalesce(json_agg(row_to_json(g) order by g.created_at), '[]') from public.gate_gatepasses g
                   where g.status = 'owner' and exists (select 1 from public.res_people r where r.block = g.block and r.flat = g.flat and r.role = 'owner' and r.status = 'active' and r.user_id = auth.uid())),
    'children_log', (select coalesce(json_agg(json_build_object('name', c.name, 'at', c.at, 'note', c.note, 'guard', c.guard_name) order by c.at desc), '[]')
                     from public.gate_child_log c where exists (select 1 from public.gate_my_units() m where m.block = c.block and m.flat = c.flat) and c.at > now() - interval '30 days'));
end $$;

-- ---------- committee: reports and settings ----------
create or replace function public.gate_admin_report(p_from date, p_to date) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('gate') then perform public.gate_err('Not allowed.', 'denied'); end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 92 then perform public.gate_err('Choose a from and to date, up to 3 months apart.', 'gDates'); end if;
  return (with v as (select * from public.gate_visits where (created_at at time zone 'Asia/Kolkata')::date between p_from and p_to)
  select json_build_object('from', p_from, 'to', p_to,
    'entries', (select coalesce(json_agg(json_build_object('id', x.id, 'at', x.created_at, 'kind', x.kind, 'name', x.name, 'company', x.company, 'mobile', public.acl_mask(x.mobile), 'vehicle', x.vehicle,
                 'unit', x.block || '-' || x.flat, 'status', x.status, 'via', x.via, 'decided_name', x.decided_name, 'in_at', x.in_at, 'out_at', x.out_at, 'group_size', x.group_size, 'night', x.night,
                 'resp_sec', case when x.decided_at is not null and x.via in ('app','call') then extract(epoch from (x.decided_at - x.created_at))::int end, 'call', x.call_at is not null,
                 'wrong', x.wrong_entry, 'offline', x.via = 'offline', 'vacant', exists (select 1 from public.society_flats s where s.block = x.block and s.flat = x.flat and s.status = 'vacant'))
                 order by x.created_at desc), '[]') from (select * from v order by created_at desc limit 3000) x),
    'by_kind', (select coalesce(json_object_agg(kind, n), '{}') from (select kind, count(*) n from v group by kind) z),
    'resp', (select json_build_object('avg', round(avg(extract(epoch from (decided_at - created_at)))), 'p90', round((percentile_cont(0.9) within group (order by extract(epoch from (decided_at - created_at))))::numeric), 'n', count(*),
                     'expired', (select count(*) from v where status = 'expired'))
             from v where decided_at is not null and via = 'app'),
    'parcels', (select coalesce(json_agg(row_to_json(x) order by x.created_at desc), '[]') from public.gate_parcels x where (x.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'gatepasses', (select coalesce(json_agg(row_to_json(g) order by g.created_at desc), '[]') from public.gate_gatepasses g where (g.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'sos', (select coalesce(json_agg(row_to_json(s) order by s.created_at desc), '[]') from public.gate_sos s where (s.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'children', (select coalesce(json_agg(row_to_json(c) order by c.at desc), '[]') from public.gate_child_log c where (c.at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'utility', (select coalesce(json_agg(row_to_json(u) order by u.in_at desc), '[]') from public.gate_utility u where (u.in_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'tanker_litres', (select coalesce(sum(litres), 0) from public.gate_utility u where kind = 'tanker' and (u.in_at at time zone 'Asia/Kolkata')::date between p_from and p_to)));
end $$;

create or replace function public.gate_settings2(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; k text; x text; c public.gate_config;
begin
  if not public.is_super_admin() then perform public.gate_err('Only the super admin can change gate settings.', 'denied'); end if;
  if p ? 'photo_rules' then foreach k in array array['guest','delivery','cab','help','group','vehicle'] loop
    if coalesce(p->'photo_rules'->>k, '') not in ('off','optional','required') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'photo_' || k, 'm', 'Choose off, optional or required.')); end if; end loop; end if;
  if p ? 'overstay_min' then foreach k in array array['guest','delivery','cab','help','group','vehicle'] loop
    if coalesce((p->'overstay_min'->>k)::int, 0) not between 5 and 1440 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'over_' || k, 'm', 'Between 5 and 1,440 minutes.')); end if; end loop; end if;
  if p ? 'call_after_sec' and coalesce((p->>'call_after_sec')::int, 0) not between 15 and 600 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'call_after_sec', 'm', 'Between 15 and 600 seconds.')); end if;
  if p ? 'parcel_remind_hours' and coalesce((p->>'parcel_remind_hours')::int, 0) not between 1 and 240 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'parcel_remind_hours', 'm', 'Between 1 and 240 hours.')); end if;
  if p ? 'pilot_flats' then
    select y into x from jsonb_array_elements_text(p->'pilot_flats') y where not public.res_unit_ok((public.res_split(upper(y)))[1], (public.res_split(upper(y)))[2]) limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'pilot_flats', 'm', format('Flat %s is not in the society list. Write it like E-903.', x))); end if;
  end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  update public.gate_config set photo_rules = coalesce(p->'photo_rules', photo_rules), overstay_min = coalesce(p->'overstay_min', overstay_min),
         call_after_sec = coalesce((p->>'call_after_sec')::int, call_after_sec), night_block = coalesce((p->>'night_block')::boolean, night_block),
         night_from = coalesce((p->>'night_from')::time, night_from), night_to = coalesce((p->>'night_to')::time, night_to),
         parcel_remind_hours = coalesce((p->>'parcel_remind_hours')::int, parcel_remind_hours), guards_enabled = coalesce((p->>'guards_enabled')::boolean, guards_enabled),
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(y)) from jsonb_array_elements_text(p->'pilot_flats') y) else pilot_flats end,
         photo_guest = coalesce(p->'photo_rules'->>'guest', photo_guest), photo_delivery = coalesce(p->'photo_rules'->>'delivery', photo_delivery), updated_at = now()
   where id = 1 returning * into c;
  return row_to_json(c);
end $$;

-- ---------- ticks: overstay alerts and parcel reminders (every 5 minutes) ----------
create or replace function public.gate_tick2() returns int language plpgsql security definer set search_path = public as $$
declare v public.gate_visits; x public.gate_parcels; cfg public.gate_config; n int := 0;
begin
  if not public.mod_on('gate') then return 0; end if;
  select * into cfg from public.gate_config where id = 1;
  for v in select * from public.gate_visits where status = 'inside' and kind in ('delivery','cab','help','guest','group','vehicle') and over_alert_at is null
             and in_at < now() - make_interval(mins => coalesce((cfg.overstay_min->>kind)::int, (cfg.overstay_hours * 60)::int)) and in_at > now() - interval '2 days' loop
    update public.gate_visits set over_alert_at = now() where id = v.id;
    perform public.gate_push(v.block, v.flat, public.gate_unit_users(v.block, v.flat) || public.gate_guards_on(), '⏰ Still inside: ' || coalesce(v.name, v.company, public.gate_kind_txt(v.kind, 'en')),
            format('%s for %s-%s came in at %s and has not left.', public.gate_kind_txt(v.kind, 'en'), v.block, v.flat, to_char(v.in_at at time zone 'Asia/Kolkata', 'HH12:MI AM')),
            '⏰ હજી અંદર: ' || coalesce(v.name, v.company, public.gate_kind_txt(v.kind, 'gu')), to_char(v.in_at at time zone 'Asia/Kolkata', 'HH12:MI AM') || ' થી અંદર', 'gate-' || v.id, 'events.html?gate=home');
    n := n + 1;
  end loop;
  for x in select * from public.gate_parcels where status = 'waiting' and reminded_at is null and created_at < now() - make_interval(hours => cfg.parcel_remind_hours) loop
    update public.gate_parcels set reminded_at = now() where id = x.id;
    perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat), '📦 Parcel still at the gate', format('Kept since %s. Code: %s', to_char(x.created_at at time zone 'Asia/Kolkata', 'DD-Mon HH12:MI AM'), x.otp),
            '📦 પાર્સલ હજી ગેટ પર', 'કોડ: ' || x.otp, 'gate-parcel-' || x.id, 'events.html?gate=home');
    n := n + 1;
  end loop;
  return n;
end $$;
do $$ begin perform cron.schedule('gate-tick2', '*/5 * * * *', 'select public.gate_tick2()'); exception when others then null; end $$;

-- storage: parcel / gatepass photos go in the existing 'gate' bucket (guards and gate members may upload; flat folders readable by the flat)
do $$ declare f text; begin
  foreach f in array array['gate_new_visit2(jsonb)','gate_call_log(uuid)','gate_call_list(text,text)','gate_create_pass2(jsonb)','gate_parcel_new(jsonb)','gate_parcel_collect(uuid,text,text)',
                           'gate_wrong_entry(uuid,text)','gate_sos_raise(jsonb)','gate_sos_act(uuid,text,text)','gate_child_set(uuid,boolean)','gate_children(text)','gate_child_exit(uuid,text)',
                           'gate_gp_request(jsonb)','gate_gp_decide(uuid,boolean,text)','gate_gp_cancel(uuid)','gate_gp_check(uuid,boolean,text)','gate_util(jsonb)','gate_offline_sync(jsonb)',
                           'gate_board2()','gate_res_extra()','gate_admin_report(date,date)','gate_settings2(jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  execute 'revoke all on function public.gate_tick2() from public, anon, authenticated';
end $$;
