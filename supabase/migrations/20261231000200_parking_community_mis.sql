-- Chairman, 26-Dec-2026 — Phase 9: Parking & vehicles, community (groups, buy / sell, pets, local services), MIS.
-- Decisions: car slots per flat + two-wheeler zones by block (capacity, stickers counted per zone; visitors park outside as per the rules);
-- the 19:50 / 07:50 vehicle list becomes a guard round: the guard types each number (plate photo optional) and the app marks registered /
-- wrong place / unknown, the committee gets the unknown list with repeats; all four community features, each with its own switch;
-- the monthly one-page MIS report goes to the Chairman, Secretary and Treasurer only (made on the 2nd for the previous month).
-- Pilot (residents' app): E-903 only. Guard and committee screens work behind the switches. Reuses res_vehicles (number, sticker, RFID, slot),
-- gate_staff + staff_ratings (local services), gate_call_list (masked call), gate_push, AppPrint.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs','helpdesk','mpay','amen','gov','ops',
  'parking','groups','classifieds','pets','svc'));
insert into public.app_modules (key, enabled) values ('parking', false), ('groups', false), ('classifieds', false), ('pets', false), ('svc', false) on conflict (key) do nothing;

create or replace function public.acl_std() returns text[] language sql immutable as $$
  select array['residents','notices','helpdesk','staff','venue','noc','patrol','solar','plant','housekeeping','billing','ops','parking','community','events','scoring','mealpass']
$$;
update public.acl_roles set perms = perms || public.acl_p(array['parking'], case id when 'chairman' then 'EAX' when 'secretary' then 'EAX' when 'facility' then 'EAX'
       when 'block_rep' then '' when 'treasurer' then 'X' when 'auditor' then 'X' else '' end)
 where builtin and not is_super and id in ('chairman','secretary','facility','block_rep','treasurer','viewer','auditor') and not perms ? 'parking';
update public.acl_roles set perms = perms || public.acl_p(array['community'], case id when 'chairman' then 'EAX' when 'secretary' then 'EAX' when 'helpdesk' then 'EA'
       when 'block_rep' then 'E' when 'auditor' then 'X' else '' end)
 where builtin and not is_super and id in ('chairman','secretary','helpdesk','block_rep','viewer','auditor') and not perms ? 'community';

-- ---------- settings ----------
create table if not exists public.cm_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}', pilot_all boolean not null default false,
  car_limit jsonb not null default '{"2 BHK":1,"3 BHK":1,"Shop":0}',       -- car slots per flat by type (more only with the committee's approval)
  tw_limit int not null default 4 check (tw_limit between 0 and 12),         -- two-wheelers per flat
  round_times text[] not null default '{19:50,07:50}',
  ad_days int not null default 30 check (ad_days between 3 and 120), ad_max int not null default 5 check (ad_max between 1 and 20),
  ad_cats jsonb not null default '[["furniture","🪑 Furniture"],["electronics","📺 Electronics"],["vehicle","🚲 Vehicles & cycles"],["kids","🧸 Kids"],["books","📚 Books"],["home","🏠 Home & kitchen"],["services","🧑‍🔧 Services / tuition"],["other","📦 Other"]]',
  pet_remind_days int[] not null default '{7,0}',
  svc_trades text[] not null default '{electrician,plumber,carpenter,other}',
  mis_roles text[] not null default '{chairman,secretary,treasurer}',
  updated_at timestamptz, updated_by_name text
);
alter table public.cm_config enable row level security;
insert into public.cm_config (id) values (1) on conflict (id) do nothing;
create table if not exists public.cm_log (id bigint generated always as identity primary key, at timestamptz not null default now(), by_name text, obj text, obj_id uuid, action text not null, note text);
alter table public.cm_log enable row level security;
create table if not exists public.cm_remind_log (key text primary key, at timestamptz not null default now());
alter table public.cm_remind_log enable row level security;

-- ---------- 1. parking ----------
create table if not exists public.pk_slots (
  id uuid primary key default gen_random_uuid(), code text not null unique, kind text not null check (kind in ('car','tw')),
  block text, level text not null default 'Ground' check (level in ('Ground','Basement 1','Basement 2','Podium','Open')), zone text,
  capacity int not null default 1 check (capacity between 1 and 500),          -- car slot = 1, two-wheeler zone = how many fit
  status text not null default 'open' check (status in ('open','blocked')), note text, sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.pk_slots enable row level security;
create table if not exists public.pk_allot (                                     -- car slot → flat; two-wheeler zone → vehicle
  id uuid primary key default gen_random_uuid(), slot_id uuid not null references public.pk_slots(id) on delete cascade,
  block text not null, flat text not null, vehicle_id uuid references public.res_vehicles(id) on delete set null,
  from_on date not null default current_date, until_on date, active boolean not null default true, note text, by_name text, created_at timestamptz not null default now(),
  ended_at timestamptz, end_reason text
);
alter table public.pk_allot enable row level security;
create unique index if not exists pk_allot_car_one on public.pk_allot (slot_id) where active and vehicle_id is null;
create unique index if not exists pk_allot_vehicle_one on public.pk_allot (vehicle_id) where active and vehicle_id is not null;
create table if not exists public.pk_requests (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, kind text not null check (kind in ('slot','extra_slot','sticker','change')),
  vehicle_id uuid references public.res_vehicles(id) on delete set null, note text, status text not null default 'pending' check (status in ('pending','done','rejected','withdrawn')),
  reply text, by_user uuid default auth.uid(), by_name text, created_at timestamptz not null default now(), decided_at timestamptz, decided_by_name text
);
alter table public.pk_requests enable row level security;
create table if not exists public.pk_rounds (
  id uuid primary key default gen_random_uuid(), started_at timestamptz not null default now(), guard_id uuid references public.guards(id) on delete set null, guard_name text,
  slot_time text, done_at timestamptz, counts jsonb, note text
);
alter table public.pk_rounds enable row level security;
create table if not exists public.pk_sightings (
  id uuid primary key default gen_random_uuid(), round_id uuid references public.pk_rounds(id) on delete cascade, at timestamptz not null default now(),
  number text not null, place text, slot_id uuid references public.pk_slots(id) on delete set null, photo_path text,
  result text not null check (result in ('ok','no_sticker','wrong_place','unknown')), vehicle_id uuid references public.res_vehicles(id) on delete set null,
  block text, flat text, guard_id uuid, cleared boolean not null default false, clear_note text
);
alter table public.pk_sightings enable row level security;
create index if not exists pk_sightings_no on public.pk_sightings (number, at);

-- ---------- 2. community ----------
create table if not exists public.cm_groups (
  id uuid primary key default gen_random_uuid(), name text not null, name_gu text, about text, icon text not null default '👥',
  join_mode text not null default 'open' check (join_mode in ('open','approval')), status text not null default 'active' check (status in ('pending','active','closed')),
  created_by uuid default auth.uid(), created_by_name text, created_at timestamptz not null default now(), reason text
);
alter table public.cm_groups enable row level security;
create table if not exists public.cm_group_members (
  group_id uuid references public.cm_groups(id) on delete cascade, user_id uuid references auth.users(id) on delete cascade, unit text, name text,
  role text not null default 'member' check (role in ('member','admin')), status text not null default 'active' check (status in ('pending','active')), joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
alter table public.cm_group_members enable row level security;
create table if not exists public.cm_group_posts (
  id uuid primary key default gen_random_uuid(), group_id uuid not null references public.cm_groups(id) on delete cascade, user_id uuid default auth.uid(), name text, unit text,
  body text not null check (length(trim(body)) between 2 and 2000), at timestamptz not null default now(), removed boolean not null default false
);
alter table public.cm_group_posts enable row level security;
create table if not exists public.cm_ads (
  id uuid primary key default gen_random_uuid(), no text not null, block text not null, flat text not null, user_id uuid default auth.uid(), name text,
  kind text not null check (kind in ('sell','buy','free','rent')), category text not null, title text not null, details text, price numeric(12,2) check (price >= 0),
  photos jsonb not null default '[]', status text not null default 'active' check (status in ('active','sold','closed','removed','expired')),
  expires_at timestamptz not null, removed_reason text, reports int not null default 0, created_at timestamptz not null default now(), updated_at timestamptz
);
alter table public.cm_ads enable row level security;
create table if not exists public.cm_ad_interest (ad_id uuid references public.cm_ads(id) on delete cascade, user_id uuid, unit text, name text, msg text, at timestamptz not null default now(), primary key (ad_id, user_id));
alter table public.cm_ad_interest enable row level security;
create table if not exists public.cm_ad_reports (ad_id uuid references public.cm_ads(id) on delete cascade, user_id uuid, reason text, at timestamptz not null default now(), primary key (ad_id, user_id));
alter table public.cm_ad_reports enable row level security;
create table if not exists public.cm_pets (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, name text not null,
  species text not null check (species in ('dog','cat','bird','fish','other')), breed text, gender text check (gender in ('male','female')), dob date, colour text,
  neutered boolean, reg_no text, photo_path text, friendly boolean, note text, active boolean not null default true,
  by_user uuid default auth.uid(), by_name text, created_at timestamptz not null default now(), updated_at timestamptz
);
alter table public.cm_pets enable row level security;
create table if not exists public.cm_pet_vax (
  id uuid primary key default gen_random_uuid(), pet_id uuid not null references public.cm_pets(id) on delete cascade, vaccine text not null, given_on date not null, next_due date,
  vet text, file_path text, created_at timestamptz not null default now()
);
alter table public.cm_pet_vax enable row level security;

-- ---------- 3. MIS ----------
create table if not exists public.mis_reports (month date primary key, data jsonb not null, made_at timestamptz not null default now(), sent_to int not null default 0, made_by_name text);
alter table public.mis_reports enable row level security;

-- private files: plate photos, ad photos, pet photos and vaccination cards
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('community', 'community', false, 8388608, array['image/jpeg','image/png','application/pdf']) on conflict (id) do nothing;
do $$ begin create policy cm_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'community' and (storage.foldername(name))[1] = auth.uid()::text);
exception when duplicate_object then null; end $$;
do $$ begin create policy cm_files_read on storage.objects for select to authenticated using (bucket_id = 'community');
exception when duplicate_object then null; end $$;

-- ---------- helpers ----------
create or replace function public.cm_name() returns text language sql stable security definer set search_path = public as $$ select coalesce(public.res_my_name(), 'Member') $$;
create or replace function public.cm_fe(p jsonb) returns void language plpgsql as $$
begin if jsonb_array_length(coalesce(p, '[]')) > 0 then raise exception '%', (p->0->>'m') using hint = 'bFields', detail = p::text; end if; end $$;
create or replace function public.cm_log_add(p_obj text, p_id uuid, p_action text, p_note text) returns void language sql security definer set search_path = public as $$
  insert into public.cm_log (by_name, obj, obj_id, action, note) values (public.cm_name(), p_obj, p_id, p_action, left(p_note, 500))
$$;
create or replace function public.cm_units() returns setof text language sql stable security definer set search_path = public as $$
  select m.unit from public.shell_my_units() m, public.cm_config c where c.id = 1 and (c.pilot_all or m.unit = any(c.pilot_flats))
$$;
create or replace function public.cm_on(p_key text) returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on(p_key) and exists (select 1 from public.cm_units())
$$;
create or replace function public.cm_my_unit(p_unit text) returns text language sql stable security definer set search_path = public as $$
  select u from public.cm_units() u where p_unit is null or u = upper(p_unit) order by 1 limit 1
$$;
create or replace function public.cm_unit_users(p_block text, p_flat text) returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select p.user_id u from public.res_people p where p.block = p_block and p.flat = p_flat and p.status = 'active' and p.user_id is not null
    union select a.user_id from public.acc_unit_users a where upper(a.block) = p_block and a.flat = p_flat
    union select g.user_id from public.gate_members g where g.block = p_block and g.flat = p_flat and g.status = 'approved') x where u is not null
$$;
create or replace function public.pk_role(p_level text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or public.has_permission('parking', case when p_level = 'edit' then 'edit' else 'view' end, null)
$$;
create or replace function public.cm_mod(p_level text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or public.has_permission('community', case when p_level = 'edit' then 'edit' else 'view' end, null)
$$;
create or replace function public.mis_can() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (select 1 from public.acl_assign a, public.cm_config c where c.id = 1 and a.user_id = auth.uid() and a.role_id = any(c.mis_roles)
          and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
$$;
create or replace function public.pk_norm(p text) returns text language sql immutable as $$ select upper(regexp_replace(coalesce(p, ''), '[^A-Za-z0-9]', '', 'g')) $$;
create or replace function public.pk_flat_type(p_block text, p_flat text) returns text language sql stable security definer set search_path = public as $$
  select case when upper(p_block) = 'SHOP' then 'Shop' else coalesce((select s.bhk from public.society_flats s where s.block = p_block and s.flat = p_flat), '2 BHK') end
$$;
create or replace function public.pk_slot_json(s public.pk_slots) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(s) || jsonb_build_object(
    'used', (select count(*) from public.pk_allot a where a.slot_id = s.id and a.active),
    'flat', case when s.kind = 'car' then (select a.block || '-' || a.flat from public.pk_allot a where a.slot_id = s.id and a.active and a.vehicle_id is null limit 1) end,
    'allot_id', case when s.kind = 'car' then (select a.id from public.pk_allot a where a.slot_id = s.id and a.active and a.vehicle_id is null limit 1) end)
$$;
create or replace function public.pk_vehicle_json(v public.res_vehicles) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', v.id, 'unit', v.block || '-' || v.flat, 'block', v.block, 'flat', v.flat, 'type', v.type, 'number', v.number, 'sticker', v.sticker, 'rfid', v.rfid,
    'owner', (select split_part(p.name, ' ', 1) from public.res_people p where p.id = v.person_id),
    'zone', (select s.code || coalesce(' · ' || s.zone, '') from public.pk_allot a join public.pk_slots s on s.id = a.slot_id where a.vehicle_id = v.id and a.active limit 1),
    'car_slots', (select coalesce(jsonb_agg(s.code order by s.code), '[]') from public.pk_allot a join public.pk_slots s on s.id = a.slot_id where a.block = v.block and a.flat = v.flat and a.active and a.vehicle_id is null))
$$;

-- ---------- residents: one call for all community tiles ----------
create or replace function public.cm_res_home() returns json language plpgsql stable security definer set search_path = public as $$
declare u text[] := array(select public.cm_units()); c public.cm_config; un text;
begin
  select * into c from public.cm_config where id = 1;
  if cardinality(u) = 0 then return json_build_object('pilot_ok', false); end if;
  un := u[1];
  return json_build_object('pilot_ok', true, 'units', u, 'server_now', now(),
    'parking', case when public.mod_on('parking') then jsonb_build_object(
        'vehicles', (select coalesce(jsonb_agg(public.pk_vehicle_json(v) order by v.type, v.number), '[]') from public.res_vehicles v where v.active and v.block || '-' || v.flat = any(u)),
        'slots', (select coalesce(jsonb_agg(jsonb_build_object('code', s.code, 'level', s.level, 'zone', s.zone, 'block', s.block, 'unit', a.block || '-' || a.flat, 'from', a.from_on) order by s.code), '[]')
                    from public.pk_allot a join public.pk_slots s on s.id = a.slot_id where a.active and a.vehicle_id is null and a.block || '-' || a.flat = any(u)),
        'requests', (select coalesce(jsonb_agg(to_jsonb(r) - 'by_user' order by r.created_at desc), '[]') from public.pk_requests r where r.block || '-' || r.flat = any(u) and r.created_at > now() - interval '120 days'),
        'limits', jsonb_build_object('car', c.car_limit, 'tw', c.tw_limit)) end,
    'groups', case when public.mod_on('groups') then (select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'name_gu', g.name_gu, 'about', g.about, 'icon', g.icon, 'join_mode', g.join_mode, 'status', g.status,
        'members', (select count(*) from public.cm_group_members m where m.group_id = g.id and m.status = 'active'),
        'my', (select m.status || ':' || m.role from public.cm_group_members m where m.group_id = g.id and m.user_id = auth.uid()),
        'posts', case when exists (select 1 from public.cm_group_members m where m.group_id = g.id and m.user_id = auth.uid() and m.status = 'active') then
                   (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name, 'unit', p.unit, 'body', p.body, 'at', p.at, 'mine', p.user_id = auth.uid()) order by p.at desc), '[]')
                      from (select * from public.cm_group_posts p where p.group_id = g.id and not p.removed order by p.at desc limit 30) p) end) order by g.name), '[]')
        from public.cm_groups g where g.status = 'active' or (g.status = 'pending' and g.created_by = auth.uid())) end,
    'ads', case when public.mod_on('classifieds') then jsonb_build_object('cats', c.ad_cats, 'days', c.ad_days,
        'list', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'no', a.no, 'unit', a.block || '-' || a.flat, 'name', split_part(a.name, ' ', 1), 'kind', a.kind, 'category', a.category, 'title', a.title, 'details', a.details,
                 'price', a.price, 'photos', a.photos, 'status', a.status, 'expires_at', a.expires_at, 'created_at', a.created_at, 'mine', a.block || '-' || a.flat = any(u),
                 'interested', (select count(*) from public.cm_ad_interest i where i.ad_id = a.id), 'i_asked', exists (select 1 from public.cm_ad_interest i where i.ad_id = a.id and i.user_id = auth.uid()),
                 'asks', case when a.block || '-' || a.flat = any(u) then (select coalesce(jsonb_agg(jsonb_build_object('unit', i.unit, 'name', i.name, 'msg', i.msg, 'at', i.at) order by i.at desc), '[]') from public.cm_ad_interest i where i.ad_id = a.id) end)
                 order by a.created_at desc), '[]') from public.cm_ads a where (a.status = 'active' and a.expires_at > now()) or (a.block || '-' || a.flat = any(u) and a.created_at > now() - interval '90 days'))) end,
    'pets', case when public.mod_on('pets') then (select coalesce(jsonb_agg(to_jsonb(p) - 'by_user' || jsonb_build_object('unit', p.block || '-' || p.flat,
        'vax', (select coalesce(jsonb_agg(to_jsonb(x) order by x.given_on desc), '[]') from public.cm_pet_vax x where x.pet_id = p.id),
        'next_due', (select min(x.next_due) from public.cm_pet_vax x where x.pet_id = p.id and x.next_due is not null and not exists (select 1 from public.cm_pet_vax y where y.pet_id = p.id and y.vaccine = x.vaccine and y.given_on > x.given_on))) order by p.name), '[]')
        from public.cm_pets p where p.active and p.block || '-' || p.flat = any(u)) end,
    'svc', case when public.mod_on('svc') then jsonb_build_object('trades', (select jsonb_agg(t) from public.staff_config s, jsonb_array_elements(s.trades) t where s.id = 1 and t->>'k' = any(c.svc_trades)),
        'min_ratings', (select min_ratings from public.staff_config where id = 1),
        'people', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'kind', s.kind, 'trades', s.trades, 'photo_path', s.photo_path, 'mobile', s.mobile,
                 'rates', (select coalesce(jsonb_agg(jsonb_build_object('label', r.label, 'rate', r.rate, 'unit', r.unit) order by r.rate desc), '[]') from public.staff_rates r where r.staff_id = s.id),
                 'n_ratings', (select count(*) from public.staff_ratings x where x.staff_id = s.id),
                 'avg_rating', case when (select count(*) from public.staff_ratings x where x.staff_id = s.id) >= (select min_ratings from public.staff_config where id = 1) then (select round(avg(stars), 1) from public.staff_ratings x where x.staff_id = s.id) end,
                 'my_rating', (select jsonb_build_object('stars', x.stars, 'comment', x.comment) from public.staff_ratings x where x.staff_id = s.id and x.user_id = auth.uid()),
                 'reviews', (select coalesce(jsonb_agg(jsonb_build_object('stars', x.stars, 'comment', x.comment, 'at', x.updated_at) order by x.updated_at desc), '[]') from (select * from public.staff_ratings x where x.staff_id = s.id and nullif(trim(x.comment), '') is not null order by x.updated_at desc limit 10) x))
                 order by s.name), '[]')
          from public.gate_staff s where s.active and s.status = 'approved' and not coalesce(s.blacklisted, false)
           and (lower(s.kind) = any(c.svc_trades) or s.trades && c.svc_trades))) end);
end $$;

-- parking: my vehicles and requests
create or replace function public.pk_vehicle_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(nullif(p->>'unit', '')); e jsonb := '[]'; num text := public.pk_norm(p->>'number'); b text; f text; c public.cm_config; vid uuid; n int;
begin
  if not public.cm_on('parking') or un is null then raise exception 'Parking is being tested with a few flats right now.' using hint = 'cmPilot'; end if;
  select * into c from public.cm_config where id = 1;
  b := split_part(un, '-', 1); f := split_part(un, '-', 2);
  if p ? 'remove' then
    update public.res_vehicles set active = false, updated_by_name = public.cm_name() where id = (p->>'remove')::uuid and block = b and flat = f;
    update public.pk_allot set active = false, ended_at = now(), end_reason = 'Vehicle removed by the flat' where vehicle_id = (p->>'remove')::uuid and active;
    perform public.cm_log_add('vehicle', (p->>'remove')::uuid, 'remove', un); return json_build_object('ok', true);
  end if;
  if coalesce(p->>'type', '') not in ('car','bike','scooter','cycle','ev_car','ev_bike','other') then e := e || jsonb_build_object('f', 'type', 'm', 'Choose the vehicle type.'); end if;
  if num !~ '^[A-Z]{2}[0-9]{1,2}[A-Z]{0,3}[0-9]{1,4}$' and num !~ '^[0-9]{2}BH[0-9]{4}[A-Z]{1,2}$' and coalesce(p->>'type', '') <> 'cycle' then
    e := e || jsonb_build_object('f', 'number', 'm', 'Write the number as on the plate, e.g. GJ01AB1234.'); end if;
  if coalesce(p->>'type', '') = 'cycle' and length(num) < 4 then e := e || jsonb_build_object('f', 'number', 'm', 'For a cycle write any 4+ letter tag, e.g. CYCLE1.'); end if;
  if exists (select 1 from public.res_vehicles v where v.active and v.number = num) then e := e || jsonb_build_object('f', 'number', 'm', 'This number is already registered. Ask the committee if it is yours.'); end if;
  select count(*) into n from public.res_vehicles v where v.active and v.block = b and v.flat = f and v.type in ('bike','scooter','ev_bike','cycle');
  if p->>'type' in ('bike','scooter','ev_bike','cycle') and n >= c.tw_limit then e := e || jsonb_build_object('f', 'type', 'm', format('Up to %s two-wheelers per flat. Ask the committee for more.', c.tw_limit)); end if;
  perform public.cm_fe(e);
  insert into public.res_vehicles (block, flat, type, number, person_id, updated_by_name)
  values (b, f, p->>'type', num, (select id from public.res_people where user_id = auth.uid() and block = b and flat = f and status = 'active' limit 1), public.cm_name()) returning id into vid;
  insert into public.pk_requests (block, flat, kind, vehicle_id, note, by_name) values (b, f, 'sticker', vid, 'New vehicle – sticker needed', public.cm_name());
  perform public.cm_log_add('vehicle', vid, 'add', un || ' ' || num);
  return json_build_object('ok', true, 'id', vid);
end $$;
create or replace function public.pk_request(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(nullif(p->>'unit', '')); e jsonb := '[]'; rid uuid;
begin
  if not public.cm_on('parking') or un is null then raise exception 'Parking is being tested with a few flats right now.' using hint = 'cmPilot'; end if;
  if p ? 'withdraw' then update public.pk_requests set status = 'withdrawn' where id = (p->>'withdraw')::uuid and block || '-' || flat = un and status = 'pending'; return json_build_object('ok', true); end if;
  if coalesce(p->>'kind', '') not in ('slot','extra_slot','sticker','change') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose what you need.'); end if;
  if length(trim(coalesce(p->>'note', ''))) < 5 then e := e || jsonb_build_object('f', 'note', 'm', 'Write a few words (at least 5 letters).'); end if;
  if exists (select 1 from public.pk_requests r where r.block || '-' || r.flat = un and r.kind = p->>'kind' and r.status = 'pending') then e := e || jsonb_build_object('f', 'kind', 'm', 'You already have this request waiting.'); end if;
  perform public.cm_fe(e);
  insert into public.pk_requests (block, flat, kind, vehicle_id, note, by_name) values (split_part(un, '-', 1), split_part(un, '-', 2), p->>'kind', nullif(p->>'vehicle_id', '')::uuid, trim(p->>'note'), public.cm_name()) returning id into rid;
  return json_build_object('ok', true, 'id', rid);
end $$;

-- ---------- guard phone: lookup and the vehicle round ----------
create or replace function public.pk_guard_home() returns json language plpgsql stable security definer set search_path = public as $$
declare g public.guards; c public.cm_config;
begin
  select * into g from public.guards where id = auth.uid() and active;
  if g.id is null or not public.mod_on('parking') or g.role = 'hk_supervisor' then return json_build_object('on', false); end if;
  select * into c from public.cm_config where id = 1;
  return json_build_object('on', true, 'times', c.round_times, 'server_now', now(),
    'open', (select row_to_json(r) from public.pk_rounds r where r.done_at is null and r.started_at > now() - interval '6 hours' order by r.started_at desc limit 1),
    'zones', (select coalesce(json_agg(json_build_object('id', s.id, 'code', s.code, 'zone', s.zone, 'block', s.block, 'kind', s.kind) order by s.sort, s.code), '[]') from public.pk_slots s where s.kind = 'tw' or s.zone is not null),
    'today', (select count(*) from public.pk_rounds r where (r.started_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date and r.done_at is not null),
    'pets', public.mod_on('pets'));
end $$;
create or replace function public.pk_lookup(p_q text) returns json language plpgsql stable security definer set search_path = public as $$
declare q text := public.pk_norm(p_q);
begin
  if not (exists (select 1 from public.guards where id = auth.uid() and active) or public.pk_role('view')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(q) < 3 then raise exception 'Type at least 3 letters or digits.' using hint = 'bFields', detail = '[{"f":"q","m":"Type at least 3 letters or digits."}]'; end if;
  return json_build_object('q', q,
    'vehicles', (select coalesce(json_agg(public.pk_vehicle_json(v) order by (v.number = q) desc, v.number), '[]') from (select * from public.res_vehicles v where v.active and v.number like '%' || q || '%' limit 15) v),
    'flat', case when q ~ '^[A-I][0-9]{3,4}$' or q ~ '^SHOP[0-9]+$' then (select json_build_object('unit', s.block || '-' || s.flat, 'block', s.block, 'flat', s.flat,
        'vehicles', (select coalesce(json_agg(public.pk_vehicle_json(v)), '[]') from public.res_vehicles v where v.active and v.block = s.block and v.flat = s.flat),
        'pets', case when public.mod_on('pets') then (select coalesce(json_agg(json_build_object('name', p.name, 'species', p.species, 'breed', p.breed, 'friendly', p.friendly, 'photo_path', p.photo_path)), '[]') from public.cm_pets p where p.active and p.block = s.block and p.flat = s.flat) end)
        from public.society_flats s where s.block || s.flat = q or 'SHOP' || s.flat = q limit 1) end,
    'seen', (select coalesce(json_agg(json_build_object('at', x.at, 'result', x.result, 'place', x.place) order by x.at desc), '[]') from (select * from public.pk_sightings x where x.number = q order by x.at desc limit 5) x));
end $$;
create or replace function public.pk_round_act(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare g public.guards; r public.pk_rounds; num text := public.pk_norm(p->>'number'); v public.res_vehicles; res text; sl public.pk_slots; al public.pk_allot; sid uuid; prev int; e jsonb := '[]';
begin
  select * into g from public.guards where id = auth.uid() and active;
  if g.id is null then raise exception 'Only the guard app can do the vehicle round.' using hint = 'denied'; end if;
  if not public.mod_on('parking') then raise exception 'Parking is not switched on yet.' using hint = 'cmOff'; end if;
  if p->>'action' = 'start' then
    select * into r from public.pk_rounds x where x.done_at is null and x.started_at > now() - interval '6 hours' order by x.started_at desc limit 1;
    if r.id is null then insert into public.pk_rounds (guard_id, guard_name, slot_time) values (g.id, g.name, nullif(p->>'slot', '')) returning * into r; end if;
    return json_build_object('ok', true, 'round', row_to_json(r));
  end if;
  select * into r from public.pk_rounds where id = (p->>'round_id')::uuid and done_at is null;
  if r.id is null then raise exception 'Start the round first.' using hint = 'pkNoRound'; end if;
  if p->>'action' = 'finish' then
    update public.pk_rounds set done_at = now(), note = nullif(trim(p->>'note'), ''),
      counts = (select jsonb_build_object('total', count(*), 'ok', count(*) filter (where result = 'ok'), 'no_sticker', count(*) filter (where result = 'no_sticker'),
                 'wrong_place', count(*) filter (where result = 'wrong_place'), 'unknown', count(*) filter (where result = 'unknown')) from public.pk_sightings where round_id = r.id)
     where id = r.id returning * into r;
    if coalesce((r.counts->>'unknown')::int, 0) + coalesce((r.counts->>'wrong_place')::int, 0) > 0 then
      perform public.gate_push(null, null, (select coalesce(array_agg(distinct a.user_id), '{}') from public.acl_assign a where a.revoked_at is null and public.acl_has(a.user_id, 'parking', 'edit', null)),
        '🚗 Vehicle round: ' || coalesce(r.counts->>'unknown', '0') || ' unknown, ' || coalesce(r.counts->>'wrong_place', '0') || ' wrong place',
        'Round by ' || coalesce(r.guard_name, 'guard') || ' at ' || to_char(r.started_at at time zone 'Asia/Kolkata', 'HH12:MI am') || ' – open Parking → Vehicle rounds.',
        '🚗 વાહન રાઉન્ડ: ' || coalesce(r.counts->>'unknown', '0') || ' અજાણ્યા', 'Parking → Vehicle rounds', 'pk-round-' || r.id, 'admin.html');
    end if;
    return json_build_object('ok', true, 'round', row_to_json(r));
  end if;
  -- one vehicle seen
  if length(num) < 4 then e := e || jsonb_build_object('f', 'number', 'm', 'Type the full number, e.g. GJ01AB1234.'); end if;
  perform public.cm_fe(e);
  sid := nullif(p->>'slot_id', '')::uuid;
  select * into v from public.res_vehicles x where x.active and x.number = num limit 1;
  if v.id is null then res := 'unknown';
  elsif coalesce(nullif(trim(v.sticker), ''), nullif(trim(v.rfid), '')) is null then res := 'no_sticker';
  else
    res := 'ok';
    if sid is not null then
      select * into sl from public.pk_slots where id = sid;
      if sl.kind = 'car' and not exists (select 1 from public.pk_allot a where a.slot_id = sid and a.active and a.block = v.block and a.flat = v.flat) then res := 'wrong_place';
      elsif sl.kind = 'tw' and exists (select 1 from public.pk_allot a where a.vehicle_id = v.id and a.active) and not exists (select 1 from public.pk_allot a where a.vehicle_id = v.id and a.active and a.slot_id = sid) then res := 'wrong_place'; end if;
    end if;
  end if;
  insert into public.pk_sightings (round_id, number, place, slot_id, photo_path, result, vehicle_id, block, flat, guard_id)
  values (r.id, num, nullif(trim(p->>'place'), ''), sid, nullif(p->>'photo_path', ''), res, v.id, v.block, v.flat, g.id)
  on conflict do nothing;
  select count(*) into prev from public.pk_sightings x where x.number = num and x.result = 'unknown' and x.at > now() - interval '30 days';
  return json_build_object('ok', true, 'result', res, 'number', num, 'unit', case when v.id is not null then v.block || '-' || v.flat end, 'type', v.type, 'times_unknown', prev);
end $$;

-- ---------- residents: groups, ads, pets, local services ----------
create or replace function public.cm_group_act(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(null); g public.cm_groups; e jsonb := '[]'; gid uuid := nullif(p->>'group_id', '')::uuid; a text := p->>'action'; adm boolean;
begin
  if not public.cm_on('groups') or un is null then raise exception 'Groups are being tested with a few flats right now.' using hint = 'cmPilot'; end if;
  if a = 'propose' then
    if length(trim(coalesce(p->>'name', ''))) < 3 then e := e || jsonb_build_object('f', 'name', 'm', 'Name the group (at least 3 letters).'); end if;
    if length(trim(coalesce(p->>'about', ''))) < 10 then e := e || jsonb_build_object('f', 'about', 'm', 'Write what the group is for (at least 10 letters).'); end if;
    if exists (select 1 from public.cm_groups x where lower(x.name) = lower(trim(p->>'name')) and x.status <> 'closed') then e := e || jsonb_build_object('f', 'name', 'm', 'A group with this name already exists.'); end if;
    perform public.cm_fe(e);
    insert into public.cm_groups (name, about, icon, join_mode, status, created_by_name) values (trim(p->>'name'), trim(p->>'about'), coalesce(nullif(p->>'icon', ''), '👥'), coalesce(nullif(p->>'join_mode', ''), 'open'), 'pending', public.cm_name()) returning * into g;
    insert into public.cm_group_members (group_id, user_id, unit, name, role) values (g.id, auth.uid(), un, public.cm_name(), 'admin');
    return json_build_object('ok', true, 'id', g.id, 'status', 'pending');
  end if;
  select * into g from public.cm_groups where id = gid and status = 'active';
  if g.id is null then raise exception 'This group is not open.' using hint = 'cmGone'; end if;
  adm := exists (select 1 from public.cm_group_members m where m.group_id = g.id and m.user_id = auth.uid() and m.role = 'admin' and m.status = 'active');
  if a = 'join' then
    insert into public.cm_group_members (group_id, user_id, unit, name, status) values (g.id, auth.uid(), un, public.cm_name(), case when g.join_mode = 'open' then 'active' else 'pending' end)
    on conflict (group_id, user_id) do nothing;
    if g.join_mode = 'approval' then perform public.gate_push(null, null, array(select m.user_id from public.cm_group_members m where m.group_id = g.id and m.role = 'admin'), '👥 Join request: ' || g.name, public.cm_name() || ' (' || un || ') wants to join.', '👥 જોડાવાની વિનંતી: ' || coalesce(g.name_gu, g.name), un, 'cm-g-' || g.id, 'events.html?app=groups'); end if;
  elsif a = 'leave' then delete from public.cm_group_members where group_id = g.id and user_id = auth.uid() and role <> 'admin';
  elsif a = 'post' then
    if not exists (select 1 from public.cm_group_members m where m.group_id = g.id and m.user_id = auth.uid() and m.status = 'active') then raise exception 'Join the group to post.' using hint = 'denied'; end if;
    if length(trim(coalesce(p->>'body', ''))) < 2 then perform public.cm_fe('[{"f":"body","m":"Write the message."}]'); end if;
    insert into public.cm_group_posts (group_id, name, unit, body) values (g.id, public.cm_name(), un, left(trim(p->>'body'), 2000));
    perform public.gate_push(null, null, array(select m.user_id from public.cm_group_members m where m.group_id = g.id and m.status = 'active' and m.user_id <> auth.uid()), '👥 ' || g.name, public.cm_name() || ': ' || left(trim(p->>'body'), 120), '👥 ' || coalesce(g.name_gu, g.name), left(trim(p->>'body'), 120), 'cm-g-' || g.id, 'events.html?app=groups');
  elsif a = 'approve' and adm then update public.cm_group_members set status = 'active' where group_id = g.id and user_id = (p->>'user_id')::uuid;
  elsif a = 'remove_post' and adm then update public.cm_group_posts set removed = true where id = (p->>'post_id')::uuid and group_id = g.id;
  else raise exception 'Not allowed.' using hint = 'denied';
  end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.cm_ad_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(nullif(p->>'unit', '')); c public.cm_config; e jsonb := '[]'; aid uuid := nullif(p->>'id', '')::uuid; a public.cm_ads; n int;
begin
  if not public.cm_on('classifieds') or un is null then raise exception 'Buy / sell is being tested with a few flats right now.' using hint = 'cmPilot'; end if;
  select * into c from public.cm_config where id = 1;
  if aid is not null then select * into a from public.cm_ads where id = aid and block || '-' || flat = un;
    if a.id is null then raise exception 'Not found.' using hint = 'cmGone'; end if;
    if p->>'action' in ('sold','closed') then update public.cm_ads set status = p->>'action', updated_at = now() where id = aid; return json_build_object('ok', true); end if;
    if p->>'action' = 'renew' then update public.cm_ads set status = 'active', expires_at = now() + make_interval(days => c.ad_days), updated_at = now() where id = aid and status in ('active','expired'); return json_build_object('ok', true); end if;
  end if;
  if coalesce(p->>'kind', '') not in ('sell','buy','free','rent') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose sell, want to buy, free or rent.'); end if;
  if not exists (select 1 from jsonb_array_elements(c.ad_cats) x where x->>0 = p->>'category') then e := e || jsonb_build_object('f', 'category', 'm', 'Choose the category.'); end if;
  if length(trim(coalesce(p->>'title', ''))) < 4 then e := e || jsonb_build_object('f', 'title', 'm', 'Write what it is (at least 4 letters).'); end if;
  if p->>'kind' in ('sell','rent') and coalesce(nullif(p->>'price', '')::numeric, -1) < 0 then e := e || jsonb_build_object('f', 'price', 'm', 'Enter the price (0 if you will discuss).'); end if;
  if jsonb_array_length(coalesce(p->'photos', '[]')) > 4 then e := e || jsonb_build_object('f', 'photos', 'm', 'Up to 4 photos.'); end if;
  select count(*) into n from public.cm_ads x where x.block || '-' || x.flat = un and x.status = 'active' and x.expires_at > now() and x.id is distinct from aid;
  if n >= c.ad_max then e := e || jsonb_build_object('f', 'title', 'm', format('Up to %s active posts per flat. Mark one sold or closed first.', c.ad_max)); end if;
  perform public.cm_fe(e);
  if aid is null then
    insert into public.cm_ads (no, block, flat, name, kind, category, title, expires_at) values ('SS/AD/' || to_char(now() at time zone 'Asia/Kolkata', 'YYMM') || '/' || lpad((select count(*) + 1 from public.cm_ads)::text, 4, '0'),
      split_part(un, '-', 1), split_part(un, '-', 2), public.cm_name(), p->>'kind', p->>'category', trim(p->>'title'), now() + make_interval(days => c.ad_days)) returning id into aid;
  end if;
  update public.cm_ads set kind = p->>'kind', category = p->>'category', title = trim(p->>'title'), details = nullif(trim(p->>'details'), ''), price = nullif(p->>'price', '')::numeric,
     photos = coalesce(p->'photos', photos), updated_at = now() where id = aid;
  return json_build_object('ok', true, 'id', aid);
end $$;
create or replace function public.cm_ad_act(p_id uuid, p_action text, p_msg text) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(null); a public.cm_ads;
begin
  if not public.cm_on('classifieds') or un is null then raise exception 'Not allowed.' using hint = 'cmPilot'; end if;
  select * into a from public.cm_ads where id = p_id and status = 'active';
  if a.id is null then raise exception 'This post is no longer open.' using hint = 'cmGone'; end if;
  if a.block || '-' || a.flat = un then raise exception 'This is your own post.' using hint = 'denied'; end if;
  if p_action = 'interest' then
    insert into public.cm_ad_interest (ad_id, user_id, unit, name, msg) values (a.id, auth.uid(), un, public.cm_name(), left(nullif(trim(p_msg), ''), 300)) on conflict (ad_id, user_id) do update set msg = excluded.msg, at = now();
    perform public.gate_push(a.block, a.flat, public.cm_unit_users(a.block, a.flat), '🛍️ Interested in: ' || a.title, public.cm_name() || ' (' || un || ')' || coalesce(': ' || left(trim(p_msg), 120), ''),
            '🛍️ રસ છે: ' || a.title, un, 'cm-ad-' || a.id, 'events.html?app=ads');
  elsif p_action = 'report' then
    if length(trim(coalesce(p_msg, ''))) < 5 then perform public.cm_fe('[{"f":"msg","m":"Write why (at least 5 letters)."}]'); end if;
    insert into public.cm_ad_reports (ad_id, user_id, reason) values (a.id, auth.uid(), trim(p_msg)) on conflict do nothing;
    update public.cm_ads set reports = (select count(*) from public.cm_ad_reports r where r.ad_id = a.id) where id = a.id;
  else raise exception 'Unknown action.' using hint = 'denied';
  end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.cm_pet_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(nullif(p->>'unit', '')); e jsonb := '[]'; pid uuid := nullif(p->>'id', '')::uuid; x public.cm_pets;
begin
  if not public.cm_on('pets') or un is null then raise exception 'The pets register is being tested with a few flats right now.' using hint = 'cmPilot'; end if;
  if pid is not null then select * into x from public.cm_pets where id = pid and block || '-' || flat = un; if x.id is null then raise exception 'Not found.' using hint = 'cmGone'; end if; end if;
  if p ? 'vax' then
    if pid is null then raise exception 'Not found.' using hint = 'cmGone'; end if;
    if length(trim(coalesce(p->'vax'->>'vaccine', ''))) < 2 then e := e || jsonb_build_object('f', 'vaccine', 'm', 'Write the vaccine, e.g. Anti-rabies.'); end if;
    if nullif(p->'vax'->>'given_on', '') is null or (p->'vax'->>'given_on')::date > (now() at time zone 'Asia/Kolkata')::date then e := e || jsonb_build_object('f', 'given_on', 'm', 'Choose the date given (today or earlier).'); end if;
    if nullif(p->'vax'->>'next_due', '') is not null and nullif(p->'vax'->>'given_on', '') is not null and (p->'vax'->>'next_due')::date <= (p->'vax'->>'given_on')::date then e := e || jsonb_build_object('f', 'next_due', 'm', 'Next due must be after the date given.'); end if;
    perform public.cm_fe(e);
    insert into public.cm_pet_vax (pet_id, vaccine, given_on, next_due, vet, file_path) values (pid, trim(p->'vax'->>'vaccine'), (p->'vax'->>'given_on')::date, nullif(p->'vax'->>'next_due', '')::date, nullif(trim(p->'vax'->>'vet'), ''), nullif(p->'vax'->>'file_path', ''));
    return json_build_object('ok', true);
  end if;
  if p ? 'remove' then update public.cm_pets set active = false, updated_at = now() where id = pid; return json_build_object('ok', true); end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then e := e || jsonb_build_object('f', 'name', 'm', 'Write the pet''s name.'); end if;
  if coalesce(p->>'species', '') not in ('dog','cat','bird','fish','other') then e := e || jsonb_build_object('f', 'species', 'm', 'Choose dog, cat, bird, fish or other.'); end if;
  if nullif(p->>'dob', '') is not null and (p->>'dob')::date > (now() at time zone 'Asia/Kolkata')::date then e := e || jsonb_build_object('f', 'dob', 'm', 'Birth date cannot be in the future.'); end if;
  if coalesce(p->>'gender', '') not in ('', 'male', 'female') then e := e || jsonb_build_object('f', 'gender', 'm', 'Choose male or female.'); end if;
  perform public.cm_fe(e);
  if pid is null then insert into public.cm_pets (block, flat, name, species, by_name) values (split_part(un, '-', 1), split_part(un, '-', 2), trim(p->>'name'), p->>'species', public.cm_name()) returning id into pid; end if;
  update public.cm_pets set name = trim(p->>'name'), species = p->>'species', breed = nullif(trim(p->>'breed'), ''), gender = nullif(p->>'gender', ''), dob = nullif(p->>'dob', '')::date,
     colour = nullif(trim(p->>'colour'), ''), neutered = (p->>'neutered')::boolean, reg_no = nullif(trim(p->>'reg_no'), ''), friendly = (p->>'friendly')::boolean,
     photo_path = coalesce(nullif(p->>'photo_path', ''), photo_path), note = nullif(trim(p->>'note'), ''), updated_at = now() where id = pid;
  perform public.cm_log_add('pet', pid, case when p ? 'id' then 'edit' else 'add' end, un || ' ' || trim(p->>'name'));
  return json_build_object('ok', true, 'id', pid);
end $$;
-- local services: anyone in the pilot may rate a person they used (one rating per resident, shown after the minimum count)
create or replace function public.cm_svc_rate(p_staff uuid, p_stars int, p_comment text) returns json language plpgsql security definer set search_path = public as $$
declare un text := public.cm_my_unit(null);
begin
  if not public.cm_on('svc') or un is null then raise exception 'Local services are being tested with a few flats right now.' using hint = 'cmPilot'; end if;
  if p_stars is null or p_stars not between 1 and 5 then perform public.cm_fe('[{"f":"stars","m":"Choose 1 to 5 stars."}]'); end if;
  if length(coalesce(p_comment, '')) > 500 then perform public.cm_fe('[{"f":"comment","m":"Please keep it under 500 letters."}]'); end if;
  if not exists (select 1 from public.gate_staff s where s.id = p_staff and s.active and s.status = 'approved') then raise exception 'Not found.' using hint = 'cmGone'; end if;
  insert into public.staff_ratings (staff_id, user_id, block, flat, stars, comment) values (p_staff, auth.uid(), split_part(un, '-', 1), split_part(un, '-', 2), p_stars, nullif(trim(p_comment), ''))
  on conflict (staff_id, user_id) do update set stars = excluded.stars, comment = excluded.comment, updated_at = now();
  return json_build_object('ok', true);
end $$;

-- ---------- committee ----------
create or replace function public.pk_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pk_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'module_on', public.mod_on('parking'), 'can_edit', public.pk_role('edit'), 'cfg', (select row_to_json(c) from public.cm_config c where c.id = 1),
    'slots', (select coalesce(json_agg(public.pk_slot_json(s) order by s.sort, s.code), '[]') from public.pk_slots s),
    'requests', (select coalesce(json_agg(to_jsonb(r) - 'by_user' || jsonb_build_object('unit', r.block || '-' || r.flat, 'number', (select v.number from public.res_vehicles v where v.id = r.vehicle_id)) order by r.created_at), '[]') from public.pk_requests r where r.status = 'pending'),
    'flats', (select coalesce(json_agg(json_build_object('unit', f.block || '-' || f.flat, 'block', f.block, 'flat', f.flat, 'type', public.pk_flat_type(f.block, f.flat),
        'cars', (select count(*) from public.res_vehicles v where v.active and v.block = f.block and v.flat = f.flat and v.type in ('car','ev_car')),
        'tws', (select count(*) from public.res_vehicles v where v.active and v.block = f.block and v.flat = f.flat and v.type in ('bike','scooter','ev_bike','cycle')),
        'slots', (select coalesce(json_agg(s.code order by s.code), '[]') from public.pk_allot a join public.pk_slots s on s.id = a.slot_id where a.active and a.vehicle_id is null and a.block = f.block and a.flat = f.flat),
        'no_sticker', (select count(*) from public.res_vehicles v where v.active and v.block = f.block and v.flat = f.flat and coalesce(nullif(trim(v.sticker), ''), nullif(trim(v.rfid), '')) is null))
        order by f.block, f.flat), '[]') from public.society_flats f where exists (select 1 from public.res_vehicles v where v.active and v.block = f.block and v.flat = f.flat) or exists (select 1 from public.pk_allot a where a.active and a.block = f.block and a.flat = f.flat)),
    'kpi', json_build_object('car_slots', (select count(*) from public.pk_slots where kind = 'car'), 'car_free', (select count(*) from public.pk_slots s where s.kind = 'car' and s.status = 'open' and not exists (select 1 from public.pk_allot a where a.slot_id = s.id and a.active)),
       'tw_capacity', (select coalesce(sum(capacity), 0) from public.pk_slots where kind = 'tw'), 'tw_used', (select count(*) from public.pk_allot a join public.pk_slots s on s.id = a.slot_id where s.kind = 'tw' and a.active),
       'vehicles', (select count(*) from public.res_vehicles where active), 'no_sticker', (select count(*) from public.res_vehicles where active and coalesce(nullif(trim(sticker), ''), nullif(trim(rfid), '')) is null),
       'requests', (select count(*) from public.pk_requests where status = 'pending'), 'unknown_30', (select count(distinct number) from public.pk_sightings where result = 'unknown' and not cleared and at > now() - interval '30 days')));
end $$;
create or replace function public.pk_rounds_report(p_days int default 30) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pk_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('rounds', (select coalesce(json_agg(row_to_json(r) order by r.started_at desc), '[]') from (select * from public.pk_rounds r where r.started_at > now() - make_interval(days => coalesce(p_days, 30)) order by r.started_at desc limit 120) r),
    'unknown', (select coalesce(json_agg(json_build_object('number', x.number, 'times', x.n, 'last', x.last_at, 'places', x.places, 'photo', x.photo) order by x.n desc, x.last_at desc), '[]') from (
        select number, count(*) n, max(at) last_at, string_agg(distinct coalesce(place, s.code), ', ') places, (array_agg(photo_path order by at desc) filter (where photo_path is not null))[1] photo
          from public.pk_sightings k left join public.pk_slots s on s.id = k.slot_id where result = 'unknown' and not cleared and at > now() - make_interval(days => coalesce(p_days, 30)) group by number) x),
    'wrong', (select coalesce(json_agg(json_build_object('id', k.id, 'number', k.number, 'unit', k.block || '-' || k.flat, 'place', coalesce(k.place, s.code), 'at', k.at, 'result', k.result) order by k.at desc), '[]')
        from public.pk_sightings k left join public.pk_slots s on s.id = k.slot_id where k.result in ('wrong_place','no_sticker') and not k.cleared and k.at > now() - make_interval(days => coalesce(p_days, 30))));
end $$;
create or replace function public.pk_admin_act(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare a text := p->>'action'; e jsonb := '[]'; s public.pk_slots; b text; f text; lim int; n int; v public.res_vehicles; r public.pk_requests; sid uuid; i int; c public.cm_config;
begin
  if not public.pk_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into c from public.cm_config where id = 1;
  if a = 'slot' then
    sid := nullif(p->>'id', '')::uuid;
    if length(trim(coalesce(p->>'code', ''))) < 2 then e := e || jsonb_build_object('f', 'code', 'm', 'Write the slot code, e.g. E-B1-014.'); end if;
    if coalesce(p->>'kind', '') not in ('car','tw') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose car slot or two-wheeler zone.'); end if;
    if p->>'kind' = 'tw' and coalesce(nullif(p->>'capacity', '')::int, 0) < 1 then e := e || jsonb_build_object('f', 'capacity', 'm', 'How many two-wheelers fit here?'); end if;
    if exists (select 1 from public.pk_slots x where upper(x.code) = upper(trim(p->>'code')) and x.id is distinct from sid) then e := e || jsonb_build_object('f', 'code', 'm', 'This code is already used.'); end if;
    perform public.cm_fe(e);
    if sid is null then insert into public.pk_slots (code, kind) values (upper(trim(p->>'code')), p->>'kind') returning id into sid; end if;
    update public.pk_slots set code = upper(trim(p->>'code')), kind = p->>'kind', block = nullif(upper(trim(p->>'block')), ''), level = coalesce(nullif(p->>'level', ''), 'Ground'), zone = nullif(trim(p->>'zone'), ''),
       capacity = case when p->>'kind' = 'car' then 1 else (p->>'capacity')::int end, status = coalesce(nullif(p->>'status', ''), 'open'), note = nullif(trim(p->>'note'), '') where id = sid;
    perform public.cm_log_add('slot', sid, 'save', upper(trim(p->>'code')));
    return json_build_object('ok', true, 'id', sid);
  elsif a = 'bulk' then                                   -- e.g. prefix E-B1-, from 1 to 40
    if length(trim(coalesce(p->>'prefix', ''))) < 1 then e := e || jsonb_build_object('f', 'prefix', 'm', 'Write the code start, e.g. E-B1-.'); end if;
    if coalesce(nullif(p->>'from', '')::int, 0) < 1 or coalesce(nullif(p->>'to', '')::int, 0) < coalesce(nullif(p->>'from', '')::int, 0) or (p->>'to')::int - (p->>'from')::int > 300 then e := e || jsonb_build_object('f', 'to', 'm', 'Numbers from 1, up to 300 at a time.'); end if;
    perform public.cm_fe(e);
    n := 0;
    for i in (p->>'from')::int .. (p->>'to')::int loop
      insert into public.pk_slots (code, kind, block, level, zone, sort) values (upper(trim(p->>'prefix')) || lpad(i::text, 3, '0'), 'car', nullif(upper(trim(p->>'block')), ''), coalesce(nullif(p->>'level', ''), 'Ground'), nullif(trim(p->>'zone'), ''), i)
      on conflict (code) do nothing;
      get diagnostics lim = row_count; n := n + lim;
    end loop;
    return json_build_object('ok', true, 'n', n);
  elsif a = 'allot' then                                  -- car slot → flat
    select * into s from public.pk_slots where id = (p->>'slot_id')::uuid;
    b := upper(split_part(coalesce(p->>'unit', ''), '-', 1)); f := split_part(coalesce(p->>'unit', ''), '-', 2);
    if s.id is null or s.kind <> 'car' then e := e || jsonb_build_object('f', 'slot_id', 'm', 'Choose a car slot.'); end if;
    if not exists (select 1 from public.society_flats x where x.block = b and x.flat = f) then e := e || jsonb_build_object('f', 'unit', 'm', 'Write the flat as E-903.'); end if;
    if s.status = 'blocked' then e := e || jsonb_build_object('f', 'slot_id', 'm', 'This slot is blocked.'); end if;
    if exists (select 1 from public.pk_allot x where x.slot_id = s.id and x.active) then e := e || jsonb_build_object('f', 'slot_id', 'm', 'This slot is already given. Free it first.'); end if;
    perform public.cm_fe(e);
    lim := coalesce((c.car_limit->>public.pk_flat_type(b, f))::int, 1);
    select count(*) into n from public.pk_allot x where x.active and x.vehicle_id is null and x.block = b and x.flat = f;
    if n >= lim and length(trim(coalesce(p->>'note', ''))) < 5 then
      perform public.cm_fe(jsonb_build_array(jsonb_build_object('f', 'note', 'm', format('%s already has %s slot(s) – the limit for a %s is %s. Write why an extra slot is given.', b || '-' || f, n, public.pk_flat_type(b, f), lim))));
    end if;
    insert into public.pk_allot (slot_id, block, flat, note, by_name) values (s.id, b, f, nullif(trim(p->>'note'), ''), public.cm_name());
    update public.res_vehicles set slot = s.code where block = b and flat = f and active and type in ('car','ev_car') and nullif(slot, '') is null;
    perform public.cm_log_add('slot', s.id, 'allot', s.code || ' → ' || b || '-' || f);
    perform public.gate_push(b, f, public.cm_unit_users(b, f), '🅿️ Parking slot ' || s.code, 'Your car slot is ' || s.code || coalesce(' (' || s.level || coalesce(', ' || s.zone, '') || ')', '') || '.', '🅿️ પાર્કિંગ ' || s.code, s.code, 'cm-pk-' || s.id, 'events.html?app=park');
  elsif a = 'free' then
    update public.pk_allot set active = false, ended_at = now(), end_reason = coalesce(nullif(trim(p->>'reason'), ''), 'Freed by the committee') where id = (p->>'allot_id')::uuid and active;
    perform public.cm_log_add('slot', null, 'free', p->>'reason');
  elsif a = 'zone' then                                   -- two-wheeler → zone
    select * into s from public.pk_slots where id = (p->>'slot_id')::uuid;
    select * into v from public.res_vehicles where id = (p->>'vehicle_id')::uuid and active;
    if s.id is null or s.kind <> 'tw' then e := e || jsonb_build_object('f', 'slot_id', 'm', 'Choose a two-wheeler zone.'); end if;
    if v.id is null then e := e || jsonb_build_object('f', 'vehicle_id', 'm', 'Choose the vehicle.'); end if;
    if s.id is not null and (select count(*) from public.pk_allot x where x.slot_id = s.id and x.active and x.vehicle_id is distinct from v.id) >= s.capacity then e := e || jsonb_build_object('f', 'slot_id', 'm', format('Zone %s is full (%s).', s.code, s.capacity)); end if;
    perform public.cm_fe(e);
    update public.pk_allot set active = false, ended_at = now(), end_reason = 'Moved to ' || s.code where vehicle_id = v.id and active;
    insert into public.pk_allot (slot_id, block, flat, vehicle_id, by_name) values (s.id, v.block, v.flat, v.id, public.cm_name());
    update public.res_vehicles set slot = s.code where id = v.id;
  elsif a = 'sticker' then
    select * into v from public.res_vehicles where id = (p->>'vehicle_id')::uuid and active;
    if v.id is null then raise exception 'Not found.' using hint = 'cmGone'; end if;
    if length(trim(coalesce(p->>'sticker', ''))) < 2 and length(trim(coalesce(p->>'rfid', ''))) < 2 then e := e || jsonb_build_object('f', 'sticker', 'm', 'Enter the sticker or RFID number.'); end if;
    if nullif(trim(p->>'sticker'), '') is not null and exists (select 1 from public.res_vehicles x where x.active and upper(x.sticker) = upper(trim(p->>'sticker')) and x.id <> v.id) then e := e || jsonb_build_object('f', 'sticker', 'm', 'This sticker number is on another vehicle.'); end if;
    if nullif(trim(p->>'rfid'), '') is not null and exists (select 1 from public.res_vehicles x where x.active and upper(x.rfid) = upper(trim(p->>'rfid')) and x.id <> v.id) then e := e || jsonb_build_object('f', 'rfid', 'm', 'This RFID is on another vehicle.'); end if;
    perform public.cm_fe(e);
    update public.res_vehicles set sticker = coalesce(nullif(upper(trim(p->>'sticker')), ''), sticker), rfid = coalesce(nullif(upper(trim(p->>'rfid')), ''), rfid), updated_by_name = public.cm_name() where id = v.id;
    update public.pk_requests set status = 'done', reply = 'Sticker ' || coalesce(nullif(upper(trim(p->>'sticker')), ''), upper(trim(p->>'rfid'))), decided_at = now(), decided_by_name = public.cm_name()
     where vehicle_id = v.id and kind = 'sticker' and status = 'pending';
  elsif a = 'request' then
    select * into r from public.pk_requests where id = (p->>'id')::uuid and status = 'pending';
    if r.id is null then raise exception 'Not found.' using hint = 'cmGone'; end if;
    if p->>'decision' = 'rejected' and length(trim(coalesce(p->>'reply', ''))) < 5 then perform public.cm_fe('[{"f":"reply","m":"Write the reason (at least 5 letters)."}]'); end if;
    update public.pk_requests set status = case when p->>'decision' = 'rejected' then 'rejected' else 'done' end, reply = nullif(trim(p->>'reply'), ''), decided_at = now(), decided_by_name = public.cm_name() where id = r.id;
    perform public.gate_push(r.block, r.flat, public.cm_unit_users(r.block, r.flat), case when p->>'decision' = 'rejected' then '❌ Parking request not approved' else '✅ Parking request done' end, coalesce(nullif(trim(p->>'reply'), ''), 'See Parking in the app.'),
            case when p->>'decision' = 'rejected' then '❌ પાર્કિંગ વિનંતી નામંજૂર' else '✅ પાર્કિંગ વિનંતી પૂરી' end, coalesce(nullif(trim(p->>'reply'), ''), ''), 'cm-pkr-' || r.id, 'events.html?app=park');
  elsif a = 'clear' then
    if length(trim(coalesce(p->>'note', ''))) < 5 then perform public.cm_fe('[{"f":"note","m":"Write what was done (at least 5 letters)."}]'); end if;
    update public.pk_sightings set cleared = true, clear_note = trim(p->>'note') where (nullif(p->>'id', '') is not null and id = (p->>'id')::uuid) or (nullif(p->>'number', '') is not null and number = public.pk_norm(p->>'number') and result = 'unknown');
  else raise exception 'Unknown action.' using hint = 'denied';
  end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.cm_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cm_mod('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'can_edit', public.cm_mod('edit'), 'can_super', public.is_super_admin(), 'cfg', (select row_to_json(c) from public.cm_config c where c.id = 1),
    'switches', (select json_object_agg(key, enabled) from public.app_modules where key in ('parking','groups','classifieds','pets','svc')),
    'groups', (select coalesce(json_agg(to_jsonb(g) || jsonb_build_object('members', (select count(*) from public.cm_group_members m where m.group_id = g.id and m.status = 'active'),
        'posts', (select count(*) from public.cm_group_posts x where x.group_id = g.id and not x.removed), 'admins', (select coalesce(jsonb_agg(m.name || ' (' || m.unit || ')'), '[]') from public.cm_group_members m where m.group_id = g.id and m.role = 'admin')) order by g.status, g.name), '[]') from public.cm_groups g),
    'ads', (select coalesce(json_agg(to_jsonb(a) - 'user_id' || jsonb_build_object('unit', a.block || '-' || a.flat, 'interested', (select count(*) from public.cm_ad_interest i where i.ad_id = a.id),
        'report_reasons', (select coalesce(jsonb_agg(r.reason), '[]') from public.cm_ad_reports r where r.ad_id = a.id)) order by a.reports desc, a.created_at desc), '[]') from public.cm_ads a where a.created_at > now() - interval '120 days'),
    'pets', (select coalesce(json_agg(to_jsonb(p) - 'by_user' || jsonb_build_object('unit', p.block || '-' || p.flat,
        'next_due', (select min(x.next_due) from public.cm_pet_vax x where x.pet_id = p.id and x.next_due is not null and not exists (select 1 from public.cm_pet_vax y where y.pet_id = p.id and y.vaccine = x.vaccine and y.given_on > x.given_on)),
        'last_vax', (select max(x.given_on) from public.cm_pet_vax x where x.pet_id = p.id)) order by p.block, p.flat, p.name), '[]') from public.cm_pets p where p.active),
    'svc', (select coalesce(json_agg(json_build_object('id', s.id, 'name', s.name, 'kind', s.kind, 'n', (select count(*) from public.staff_ratings r where r.staff_id = s.id), 'avg', (select round(avg(stars), 1) from public.staff_ratings r where r.staff_id = s.id),
        'low', (select count(*) from public.staff_ratings r where r.staff_id = s.id and r.stars <= 2)) order by s.name), '[]')
        from public.gate_staff s, public.cm_config c where c.id = 1 and s.active and s.status = 'approved' and (lower(s.kind) = any(c.svc_trades) or s.trades && c.svc_trades)),
    'log', (select coalesce(json_agg(row_to_json(l) order by l.at desc), '[]') from (select * from public.cm_log order by at desc limit 40) l));
end $$;
create or replace function public.cm_admin_act(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare a text := p->>'action'; e jsonb := '[]'; g public.cm_groups; ad public.cm_ads; gid uuid;
begin
  if not public.cm_mod('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if a = 'group' then
    gid := nullif(p->>'id', '')::uuid;
    if length(trim(coalesce(p->>'name', ''))) < 3 then e := e || jsonb_build_object('f', 'name', 'm', 'Name the group (at least 3 letters).'); end if;
    if exists (select 1 from public.cm_groups x where lower(x.name) = lower(trim(p->>'name')) and x.id is distinct from gid and x.status <> 'closed') then e := e || jsonb_build_object('f', 'name', 'm', 'A group with this name already exists.'); end if;
    perform public.cm_fe(e);
    if gid is null then insert into public.cm_groups (name, status, created_by_name) values (trim(p->>'name'), 'active', public.cm_name()) returning id into gid; end if;
    update public.cm_groups set name = trim(p->>'name'), name_gu = nullif(trim(p->>'name_gu'), ''), about = nullif(trim(p->>'about'), ''), icon = coalesce(nullif(p->>'icon', ''), icon), join_mode = coalesce(nullif(p->>'join_mode', ''), join_mode),
       status = coalesce(nullif(p->>'status', ''), status) where id = gid;
    perform public.cm_log_add('group', gid, 'save', trim(p->>'name'));
  elsif a in ('group_approve','group_reject') then
    select * into g from public.cm_groups where id = (p->>'id')::uuid and status = 'pending';
    if g.id is null then raise exception 'Not found.' using hint = 'cmGone'; end if;
    if a = 'group_reject' and length(trim(coalesce(p->>'reason', ''))) < 5 then perform public.cm_fe('[{"f":"reason","m":"Write the reason (at least 5 letters)."}]'); end if;
    update public.cm_groups set status = case when a = 'group_approve' then 'active' else 'closed' end, reason = nullif(trim(p->>'reason'), '') where id = g.id;
    perform public.gate_push(null, null, array[g.created_by], case when a = 'group_approve' then '✅ Group approved: ' else '❌ Group not approved: ' end || g.name, coalesce(nullif(trim(p->>'reason'), ''), 'Members can join now.'), null, null, 'cm-g-' || g.id, 'events.html?app=groups');
    perform public.cm_log_add('group', g.id, a, p->>'reason');
  elsif a = 'ad_remove' then
    if length(trim(coalesce(p->>'reason', ''))) < 5 then perform public.cm_fe('[{"f":"reason","m":"Write the reason (at least 5 letters) – the flat sees it."}]'); end if;
    update public.cm_ads set status = 'removed', removed_reason = trim(p->>'reason'), updated_at = now() where id = (p->>'id')::uuid returning * into ad;
    perform public.gate_push(ad.block, ad.flat, public.cm_unit_users(ad.block, ad.flat), '🛍️ Post removed: ' || ad.title, trim(p->>'reason'), null, null, 'cm-ad-' || ad.id, 'events.html?app=ads');
    perform public.cm_log_add('ad', ad.id, 'remove', trim(p->>'reason'));
  elsif a = 'post_remove' then
    update public.cm_group_posts set removed = true where id = (p->>'id')::uuid;
    perform public.cm_log_add('post', (p->>'id')::uuid, 'remove', p->>'reason');
  else raise exception 'Unknown action.' using hint = 'denied';
  end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.cm_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]';
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  if coalesce(nullif(p->>'tw_limit', '')::int, 4) not between 0 and 12 then e := e || jsonb_build_object('f', 'tw_limit', 'm', '0 to 12.'); end if;
  if coalesce(nullif(p->>'ad_days', '')::int, 30) not between 3 and 120 then e := e || jsonb_build_object('f', 'ad_days', 'm', '3 to 120 days.'); end if;
  if p ? 'round_times' and exists (select 1 from jsonb_array_elements_text(p->'round_times') t where t !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then e := e || jsonb_build_object('f', 'round_times', 'm', 'Times as HH:MM, e.g. 19:50, 07:50.'); end if;
  if p ? 'mis_roles' and jsonb_array_length(p->'mis_roles') = 0 then e := e || jsonb_build_object('f', 'mis_roles', 'm', 'Choose at least one role.'); end if;
  perform public.cm_fe(e);
  update public.cm_config set car_limit = coalesce(p->'car_limit', car_limit), tw_limit = coalesce(nullif(p->>'tw_limit', '')::int, tw_limit),
     round_times = coalesce(array(select jsonb_array_elements_text(p->'round_times')), round_times), ad_days = coalesce(nullif(p->>'ad_days', '')::int, ad_days), ad_max = coalesce(nullif(p->>'ad_max', '')::int, ad_max),
     pet_remind_days = coalesce(array(select jsonb_array_elements_text(p->'pet_remind_days')::int), pet_remind_days), svc_trades = coalesce(array(select jsonb_array_elements_text(p->'svc_trades')), svc_trades),
     mis_roles = coalesce(array(select jsonb_array_elements_text(p->'mis_roles')), mis_roles), pilot_flats = coalesce(array(select upper(jsonb_array_elements_text(p->'pilot_flats'))), pilot_flats),
     updated_at = now(), updated_by_name = public.cm_name() where id = 1;
  return (select row_to_json(c) from public.cm_config c where c.id = 1);
end $$;

-- ---------- MIS: one month in numbers (each part on its own, so one missing area never stops the report) ----------
create or replace function public.mis_build(p_month date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; e date; f timestamptz; t timestamptz; r jsonb := '{}'; x jsonb; up record;
begin
  e := (m + interval '1 month')::date; f := m::timestamp at time zone 'Asia/Kolkata'; t := e::timestamp at time zone 'Asia/Kolkata';
  begin
    select jsonb_build_object('entries', (select count(*) from public.gate_visits where in_at >= f and in_at < t), 'guests', (select count(*) from public.gate_visits where in_at >= f and in_at < t and kind = 'guest'),
      'deliveries', (select count(*) from public.gate_visits where in_at >= f and in_at < t and kind in ('delivery','cab')), 'staff', (select count(*) from public.gate_visits where in_at >= f and in_at < t and kind in ('help','staff')),
      'denied', (select count(*) from public.gate_visits where created_at >= f and created_at < t and status = 'denied'),
      'sos', (select count(*) from public.gate_sos where created_at >= f and created_at < t),
      'sos_mins', (select round(avg(extract(epoch from ack_at - created_at) / 60)) from public.gate_sos where created_at >= f and created_at < t and ack_at is not null),
      'rounds', (select count(*) from public.rounds where due_start >= f and due_start < t and due_end < now()),
      'rounds_done', (select count(*) from public.rounds ro where ro.due_start >= f and ro.due_start < t and ro.due_end < now() and ro.started_at is not null
                        and (select count(distinct s.checkpoint_id) from public.scans s where s.round_id = ro.id) >= (select count(*) from public.route_checkpoints rc where rc.route_id = ro.route_id)),
      'unknown_vehicles', (select count(distinct number) from public.pk_sightings where at >= f and at < t and result = 'unknown')) into x;
    r := r || jsonb_build_object('security', x || jsonb_build_object('patrol_pct', case when (x->>'rounds')::int > 0 then round(100.0 * (x->>'rounds_done')::int / (x->>'rounds')::int) end));
  exception when others then r := r || jsonb_build_object('security', jsonb_build_object('error', SQLERRM)); end;
  begin
    select jsonb_build_object('circulars', (select count(*) from public.board_posts where status in ('published','archived') and coalesce(publish_at, created_at) >= f and coalesce(publish_at, created_at) < t),
      'letters', (select count(*) from public.notices where created_at >= f and created_at < t),
      'complaints', (select count(*) from public.hd_tickets where created_at >= f and created_at < t),
      'resolved', (select count(*) from public.hd_tickets where resolved_at >= f and resolved_at < t),
      'sla_pct', (select round(100.0 * count(*) filter (where resolved_at <= created_at + make_interval(hours => sla_hours)) / nullif(count(*), 0)) from public.hd_tickets where resolved_at >= f and resolved_at < t),
      'open_end', (select count(*) from public.hd_tickets where created_at < t and (resolved_at is null or resolved_at >= t) and status not in ('cancelled')),
      'avg_hours', (select round(avg(extract(epoch from resolved_at - created_at) / 3600)) from public.hd_tickets where resolved_at >= f and resolved_at < t),
      'polls', (select count(*) from public.gv_polls where status in ('open','closed','declared') and coalesce(opens_at, created_at) < t and coalesce(closes_at, t) >= f),
      'meetings', (select count(*) from public.gv_meetings where at >= f and at < t and status <> 'cancelled'),
      'new_ads', (select count(*) from public.cm_ads where created_at >= f and created_at < t), 'group_posts', (select count(*) from public.cm_group_posts where at >= f and at < t)) into x;
    r := r || jsonb_build_object('community', x);
  exception when others then r := r || jsonb_build_object('community', jsonb_build_object('error', SQLERRM)); end;
  begin
    select jsonb_build_object('billed', coalesce(sum(amount) filter (where kind = 'bill' and month = m and not reversed), 0),
      'collected', coalesce(-sum(amount) filter (where kind = 'payment' and not reversed and paid_on >= m and paid_on < e), 0),
      'penalty', coalesce(sum(amount) filter (where kind = 'penalty' and month = m and not reversed), 0)) into x from public.mt_entries;
    select * into up from public.acc_maint_uploads where not replaced and month <= m order by month desc, created_at desc limit 1;
    if (x->>'billed')::numeric = 0 and up.id is not null then
      x := jsonb_build_object('source', 'statement', 'statement_month', up.month, 'billed', up.billed, 'collected', up.received, 'outstanding', up.outstanding);
    else
      x := x || jsonb_build_object('source', 'app', 'outstanding', (select coalesce(sum((public.mt_dues(s.block, s.flat)->>'due')::numeric), 0) from public.society_flats s));
    end if;
    x := x || jsonb_build_object('collection_pct', case when (x->>'billed')::numeric > 0 then round(100.0 * (x->>'collected')::numeric / (x->>'billed')::numeric) end,
      'ageing', (select jsonb_build_object('d0_30', count(*) filter (where d between 1 and 30), 'd31_90', count(*) filter (where d between 31 and 90), 'd90', count(*) filter (where d > 90))
                   from (select (public.notice_dues(s.block, s.flat)->>'days')::int d from public.society_flats s) q),
      'expenses', (select coalesce(sum(total_amount), 0) from public.bill_totals where bill_month = m and status in ('approved','paid')));
    r := r || jsonb_build_object('accounts', x);
  exception when others then r := r || jsonb_build_object('accounts', jsonb_build_object('error', SQLERRM)); end;
  begin
    select jsonb_build_object('amenity_bookings', (select count(*) from public.am_bookings where on_date >= m and on_date < e and status in ('booked','checked_in','no_show')),
      'no_shows', (select count(*) from public.am_bookings where on_date >= m and on_date < e and status = 'no_show'),
      'amenity_income', (select coalesce(sum(fee), 0) from public.am_bookings where on_date >= m and on_date < e and status in ('booked','checked_in','no_show'))
                        + (select coalesce(sum(price), 0) from public.am_passes where created_at >= f and created_at < t and status <> 'cancelled'),
      'hall_bookings', (select count(*) from public.vb_bookings where on_date >= m and on_date < e and status in ('approved','completed')),
      'hall_income', (select coalesce(sum(charge), 0) from public.vb_bookings where on_date >= m and on_date < e and status in ('approved','completed'))) into x;
    r := r || jsonb_build_object('facilities', x);
  exception when others then
    begin
      r := r || jsonb_build_object('facilities', jsonb_build_object('amenity_bookings', (select count(*) from public.am_bookings where on_date >= m and on_date < e and status in ('booked','checked_in','no_show')),
        'hall_bookings', (select count(*) from public.vb_bookings where on_date >= m and on_date < e)));
    exception when others then r := r || jsonb_build_object('facilities', jsonb_build_object('error', SQLERRM)); end;
  end;
  begin
    select jsonb_build_object('staff_present', (select count(*) from public.op_att where day >= m and day < e and in_at is not null),
      'staff_late', (select count(*) from public.op_att where day >= m and day < e and late_min > 0),
      'hk_avg', (select round(avg(present), 1) from public.hk_attendance_days where day >= m and day < e), 'hk_required', coalesce(public.setting('hk_required_staff'), '0')::int,
      'hk_short_days', (select count(*) from public.hk_attendance_days where day >= m and day < e and present < coalesce(public.setting('hk_required_staff'), '0')::int),
      'amc_due', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.licence_until), (a.warranty_until)) v(dd) where v.dd >= e and v.dd < e + 30 and a.status <> 'retired'),
      'amc_lapsed', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.licence_until)) v(dd) where v.dd < e and a.status <> 'retired'),
      'purchases', (select count(*) from public.op_pr where po_date >= m and po_date < e), 'purchase_value', (select coalesce(sum(amount), 0) from public.op_pr where po_date >= m and po_date < e),
      'low_stock', (select count(*) from public.op_items where active and stock < min_level),
      'solar_days', (select count(distinct reading_date) from public.solar_readings where reading_date >= m and reading_date < e)) into x;
    r := r || jsonb_build_object('operations', x);
  exception when others then
    r := r || jsonb_build_object('operations', jsonb_build_object('staff_present', (select count(*) from public.op_att where day >= m and day < e and in_at is not null),
      'hk_avg', (select round(avg(present), 1) from public.hk_attendance_days where day >= m and day < e), 'amc_lapsed', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.licence_until)) v(dd) where v.dd < e and a.status <> 'retired')));
  end;
  return r || jsonb_build_object('month', m, 'made_at', now());
end $$;
create or replace function public.mis_home(p_month date default null) returns json language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', coalesce(p_month, (now() at time zone 'Asia/Kolkata')::date))::date; cur boolean;
begin
  if not public.mis_can() then raise exception 'The MIS report is for the Chairman, Secretary and Treasurer.' using hint = 'denied'; end if;
  cur := m = date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date;
  return json_build_object('month', m, 'current', cur, 'roles', (select mis_roles from public.cm_config where id = 1),
    'data', case when cur or not exists (select 1 from public.mis_reports r where r.month = m) then public.mis_build(m) else (select r.data from public.mis_reports r where r.month = m) end,
    'saved', (select json_build_object('made_at', r.made_at, 'sent_to', r.sent_to, 'by', r.made_by_name) from public.mis_reports r where r.month = m),
    'prev', (select r.data from public.mis_reports r where r.month = (m - interval '1 month')::date),
    'months', (select coalesce(json_agg(r.month order by r.month desc), '[]') from public.mis_reports r),
    'trend', (select coalesce(json_agg(json_build_object('month', r.month, 'collection_pct', r.data->'accounts'->'collection_pct', 'sla_pct', r.data->'community'->'sla_pct', 'patrol_pct', r.data->'security'->'patrol_pct', 'entries', r.data->'security'->'entries') order by r.month), '[]')
                from (select * from public.mis_reports order by month desc limit 12) r));
end $$;
create or replace function public.mis_make(p_month date, p_send boolean) returns json language plpgsql security definer set search_path = public as $$
declare m date := date_trunc('month', p_month)::date; d jsonb; users uuid[]; n int := 0;
begin
  if auth.uid() is not null and not (public.is_super_admin() or public.mis_can()) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if m >= date_trunc('month', (now() at time zone 'Asia/Kolkata')::date)::date then raise exception 'A month can be closed only after it ends.' using hint = 'bFields', detail = '[{"f":"month","m":"Choose a past month."}]'; end if;
  d := public.mis_build(m);
  insert into public.mis_reports (month, data, made_by_name) values (m, d, coalesce(public.res_my_name(), 'Automatic')) on conflict (month) do update set data = excluded.data, made_at = now(), made_by_name = excluded.made_by_name;
  if p_send then
    users := array(select distinct a.user_id from public.acl_assign a, public.cm_config c where c.id = 1 and a.role_id = any(c.mis_roles) and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
                   union select a.user_id from public.acl_assign a join public.acl_roles r on r.id = a.role_id where r.is_super and a.revoked_at is null);
    n := coalesce(cardinality(users), 0);
    perform public.gate_push(null, null, users, '📈 Monthly report – ' || to_char(m, 'Mon YYYY'),
      'Collection ' || coalesce(d->'accounts'->>'collection_pct', '–') || '% · complaints in time ' || coalesce(d->'community'->>'sla_pct', '–') || '% · patrol ' || coalesce(d->'security'->>'patrol_pct', '–') || '%. Open MIS in the admin app.',
      '📈 માસિક રિપોર્ટ – ' || to_char(m, 'Mon YYYY'), 'MIS', 'mis-' || to_char(m, 'YYYYMM'), 'admin.html');
    update public.mis_reports set sent_to = n where month = m;
  end if;
  return json_build_object('ok', true, 'month', m, 'sent_to', n);
end $$;

-- ---------- daily: pet vaccinations, ad expiry, monthly report on the 2nd ----------
create or replace function public.cm_tick() returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; x record; k text; d date := (now() at time zone 'Asia/Kolkata')::date; lm date;
begin
  update public.cm_ads set status = 'expired' where status = 'active' and expires_at < now();
  if public.mod_on('pets') then
    for x in select p.id, p.name, p.block, p.flat, v.vaccine, v.next_due from public.cm_pets p join public.cm_pet_vax v on v.pet_id = p.id
              where p.active and v.next_due is not null and not exists (select 1 from public.cm_pet_vax y where y.pet_id = p.id and y.vaccine = v.vaccine and y.given_on > v.given_on)
                and (v.next_due - d) = any(coalesce((select pet_remind_days from public.cm_config where id = 1), '{}'::int[])) loop
      k := 'pet:' || x.id || ':' || x.vaccine || ':' || x.next_due || ':' || (x.next_due - d);
      if not exists (select 1 from public.cm_remind_log where key = k) then
        insert into public.cm_remind_log (key) values (k);
        perform public.gate_push(x.block, x.flat, public.cm_unit_users(x.block, x.flat), '🐾 ' || x.name || ': ' || x.vaccine || case when x.next_due = d then ' is due today' else ' due on ' || to_char(x.next_due, 'DD-Mon') end,
                'Please get it done and add it in Pets in the app.', '🐾 ' || x.name || ': ' || x.vaccine || ' રસી ' || to_char(x.next_due, 'DD-Mon'), 'એપમાં ઉમેરશો.', 'cm-pet-' || x.id, 'events.html?app=pets');
        n := n + 1;
      end if;
    end loop;
  end if;
  if extract(day from d) = 2 and extract(hour from now() at time zone 'Asia/Kolkata') >= 8 then
    lm := (date_trunc('month', d) - interval '1 month')::date;
    if not exists (select 1 from public.mis_reports where month = lm and sent_to > 0) then perform public.mis_make(lm, true); n := n + 1; end if;
  end if;
  delete from public.cm_remind_log where at < now() - interval '400 days';
  return n;
end $$;
do $$ begin perform cron.schedule('cm-tick', '15 * * * *', 'select public.cm_tick()'); exception when others then null; end $$;

-- ---------- committee home ----------
do $$ begin if to_regprocedure('public.cshell_home__raw7()') is null then alter function public.cshell_home() rename to cshell_home__raw7; end if; end $$;
revoke all on function public.cshell_home__raw7() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw7()::jsonb; n int;
begin
  if public.pk_role('view') then
    h := jsonb_set(h, '{nums}', coalesce(h->'nums', '[]') || jsonb_build_array(jsonb_build_object('key', 'parking', 'vehicles', (select count(*) from public.res_vehicles where active),
      'no_sticker', (select count(*) from public.res_vehicles where active and coalesce(nullif(trim(sticker), ''), nullif(trim(rfid), '')) is null),
      'unknown', (select count(distinct number) from public.pk_sightings where result = 'unknown' and not cleared and at > now() - interval '7 days'), 'go', 'pkHome')));
    select count(*) into n from public.pk_requests where status = 'pending';
    if n > 0 then h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'pk_req', 'n', n, 'urgent', false, 'go', 'pkReq'))); end if;
  end if;
  if public.cm_mod('view') then
    select count(*) into n from public.cm_groups where status = 'pending';
    select n + count(*) into n from public.cm_ads where status = 'active' and reports > 0;
    if n > 0 then h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'cm_mod', 'n', n, 'urgent', false, 'go', 'cmHome'))); end if;
  end if;
  if public.mis_can() then
    h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || case when exists (select 1 from public.mis_reports r where r.month = (date_trunc('month', (now() at time zone 'Asia/Kolkata')::date) - interval '1 month')::date)
         then jsonb_build_array(jsonb_build_object('key', 'mis_ready', 'n', 1, 'urgent', false, 'go', 'misMonth')) else '[]'::jsonb end);
  end if;
  return h::json;
end $$;

-- ---------- starting data ----------
-- the vehicle list duty becomes the vehicle round only after the switch is on (Daily duties keep it until then)

-- ---------- access ----------
do $$ declare f text; begin
  foreach f in array array['cm_res_home()','pk_vehicle_save(jsonb)','pk_request(jsonb)','pk_guard_home()','pk_lookup(text)','pk_round_act(jsonb)','cm_group_act(jsonb)','cm_ad_save(jsonb)','cm_ad_act(uuid,text,text)',
                           'cm_pet_save(jsonb)','cm_svc_rate(uuid,integer,text)','pk_admin_home()','pk_rounds_report(integer)','pk_admin_act(jsonb)','cm_admin_home()','cm_admin_act(jsonb)','cm_settings(jsonb)',
                           'mis_home(date)','mis_make(date,boolean)','cshell_home()'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['cm_name()','cm_log_add(text,uuid,text,text)','cm_units()','cm_on(text)','cm_my_unit(text)','cm_unit_users(text,text)','pk_role(text)','cm_mod(text)','mis_can()','pk_flat_type(text,text)',
                           'pk_slot_json(pk_slots)','pk_vehicle_json(res_vehicles)','mis_build(date)','cm_tick()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
