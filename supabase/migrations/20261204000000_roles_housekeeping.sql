-- 1) Admin roles: super admin assigns modules (patrol, solar, plant, housekeeping) to committee admins.
-- 2) Housekeeping: agency attendance (daily photo + names) and cleaning tasks by frequency, reviewed by the committee.
-- Everything society-specific lives in settings / config tables so the same app can serve other societies.

-- ---------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------
alter table public.admins add column if not exists is_super boolean not null default false;
alter table public.admins add column if not exists modules text[] not null default '{}';
alter table public.admins add column if not exists email text;
update public.admins a set email = u.email from auth.users u where u.id = a.user_id and a.email is null;
-- existing admins keep everything they had; the super-admin email becomes super admin
update public.admins set modules = array['patrol','solar','plant','housekeeping'] where modules = '{}';
update public.admins a set is_super = true from auth.users u
 where u.id = a.user_id and lower(u.email) = lower(coalesce(public.setting('super_admin_email'), ''));

-- the super-admin email becomes super admin when it first signs up
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = lower(public.setting('super_admin_email')) then
    insert into public.admins(user_id, name, email, is_super, modules) values (new.id, 'Super admin', new.email, true, array['patrol','solar','plant','housekeeping'])
    on conflict (user_id) do update set is_super = true;
  end if;
  return new;
end $$;

create or replace function public.is_super_admin() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid() and is_super) $$;
create or replace function public.has_module(p_module text) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.admins where user_id = auth.uid() and (is_super or p_module = any(modules))) $$;

-- only the super admin can add/remove admins or change their modules; everyone can read their own row
drop policy if exists admin_all on public.admins;
create policy super_all on public.admins for all using (public.is_super_admin()) with check (public.is_super_admin());

-- a login can be a guard, a housekeeping supervisor, or both
alter table public.guards add column if not exists role text not null default 'guard';
alter table public.guards drop constraint if exists guards_role_check;
alter table public.guards add constraint guards_role_check check (role in ('guard','hk_supervisor','both'));

create or replace function public.is_hk_supervisor() returns boolean
language sql stable security definer set search_path = public as
$$ select exists (select 1 from public.guards where id = auth.uid() and active and role in ('hk_supervisor','both')) $$;

create or replace function public.my_role() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object(
    'role', (select role from public.guards where id = auth.uid() and active),
    'admin', (select json_build_object('is_super', is_super, 'modules', modules, 'name', name) from public.admins where user_id = auth.uid()))
$$;

-- new modules: only admins holding the module
drop policy if exists admin_all on public.solar_blocks;
drop policy if exists admin_read on public.solar_readings;
drop policy if exists admin_read on public.solar_reading_history;
drop policy if exists admin_read on public.solar_notify_log;
create policy mod_all on public.solar_blocks for all using (public.has_module('solar')) with check (public.has_module('solar'));
create policy mod_read on public.solar_readings for select using (public.has_module('solar'));
create policy mod_read on public.solar_reading_history for select using (public.has_module('solar'));
create policy mod_read on public.solar_notify_log for select using (public.is_admin());
drop policy if exists admin_all on public.plant_equipment;
drop policy if exists admin_all on public.plant_schedule;
drop policy if exists admin_all on public.plant_checks;
drop policy if exists admin_read on public.plant_check_places;
drop policy if exists admin_read on public.plant_check_items;
create policy mod_all on public.plant_equipment for all using (public.has_module('plant')) with check (public.has_module('plant'));
create policy mod_all on public.plant_schedule for all using (public.has_module('plant')) with check (public.has_module('plant'));
create policy mod_all on public.plant_checks for all using (public.has_module('plant')) with check (public.has_module('plant'));
create policy mod_read on public.plant_check_places for select using (public.has_module('plant'));
create policy mod_read on public.plant_check_items for select using (public.has_module('plant'));

-- ---------------------------------------------------------------------
-- Society config (client level)
-- ---------------------------------------------------------------------
insert into public.app_settings (key, value, note) values
  ('society_name',          'Serenity Space',     'Society name shown in the apps'),
  ('society_blocks',        'A,B,C,D,E,F,G,H,I',  'Blocks / wings, comma separated (used for per-block cleaning tasks)'),
  ('year_start_month',      '4',                  'Financial year starts in this month (4 = April) – used for quarterly, 6-monthly and yearly tasks'),
  ('hk_work_start',         '09:00',              'Housekeeping working time starts'),
  ('hk_work_end',           '16:00',              'Housekeeping working time ends'),
  ('hk_break',              '13:00-14:00',        'Lunch break'),
  ('hk_photo_deadline',     '10:00',              'Attendance photo must be taken by this time (later = LATE)'),
  ('hk_required_staff',     '13',                 'Workers required every day as per contract'),
  ('hk_rate_month',         '11000',              'Contract rate per worker per month (₹) – used to estimate the bill'),
  ('hk_month_days',         '30',                 'Days used to convert the monthly rate to a daily rate'),
  ('hk_same_photo_bits',    '4',                  'Photo looks the same as another task''s photo when this many or fewer of 64 picture bits differ'),
  ('hk_reminders',          'off',                'on = phone alerts to the housekeeping supervisor (attendance and pending tasks)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Housekeeping tables
-- ---------------------------------------------------------------------
create table public.hk_workers (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  name_gu     text,
  name_hi     text,
  kind        text not null default 'regular' check (kind in ('regular','guest')),
  phone_last4 text,
  active      boolean not null default true,
  sort        integer not null default 0,
  created_at  timestamptz not null default now(),
  created_by  uuid references auth.users(id) on delete set null
);

create table public.hk_attendance_days (
  day          date primary key,
  photo_path   text,
  photo_hash   text,
  taken_at     timestamptz,
  supervisor_id uuid references public.guards(id) on delete set null,
  present      numeric(5,1) not null default 0,     -- full day = 1, half day = 0.5
  flags        text[] not null default '{}',
  note         text,
  updated_at   timestamptz not null default now(),
  reviewed_by  uuid references auth.users(id) on delete set null,
  reviewed_at  timestamptz,
  review_note  text
);

create table public.hk_attendance (
  day        date not null references public.hk_attendance_days(day) on delete cascade on update cascade,
  worker_id  uuid not null references public.hk_workers(id) on delete cascade,
  status     text not null check (status in ('P','H')),   -- present / half day (absent = no row)
  marked_at  timestamptz not null default now(),
  primary key (day, worker_id)
);

create table public.hk_tasks (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique,
  name           text not null,
  name_gu        text,
  name_hi        text,
  frequency      text not null check (frequency in ('daily','weekly','biweekly','monthly','quarterly','halfyearly','yearly')),
  icon           text not null default '🧹',
  area           text,
  per_block      boolean not null default false,
  photo_required boolean not null default true,
  sort           integer not null default 0,
  active         boolean not null default true,
  notes          text,
  created_at     timestamptz not null default now()
);

create table public.hk_task_logs (
  id            uuid primary key default gen_random_uuid(),
  task_id       uuid not null references public.hk_tasks(id) on delete cascade,
  block         text not null default '',
  period_start  date not null,
  period_end    date not null,
  status        text not null check (status in ('DONE','PARTIAL','NOT_DONE')),
  reason        text,
  photo_path    text,
  photo_hash    text,
  supervisor_id uuid references public.guards(id) on delete set null,
  logged_at     timestamptz not null default now(),
  flags         text[] not null default '{}',
  review        text check (review in ('MET','PARTLY_MET','NOT_MET')),
  review_note   text,
  reviewed_by   uuid references auth.users(id) on delete set null,
  reviewed_at   timestamptz,
  unique (task_id, block, period_start)
);
create index on public.hk_task_logs (logged_at);
create index on public.hk_task_logs (period_start);

-- ---------------------------------------------------------------------
-- Seed: Serenity Space workers (MyGate list, duplicates merged) and tasks (contract 2019 + proposed 2026)
-- ---------------------------------------------------------------------
insert into public.hk_workers (name, name_gu, sort) values
  ('Ashok Bhai','અશોકભાઈ',1), ('Bahelu Bhai','બહેલુભાઈ',2), ('Barsa Ben','બરસાબેન',3), ('Basanti Ben','બસંતીબેન',4),
  ('Bhagat Bhai','ભગતભાઈ',5), ('Alpeshbhai Bhagabhai','અલ્પેશભાઈ ભગાભાઈ',6), ('Bhemabhai','ભેમાભાઈ',7), ('Chabi','છબી',8),
  ('Champa Ben','ચંપાબેન',9), ('Harish Bhai','હરીશભાઈ',10), ('Joshna','જોશના',11), ('Kantilal','કાંતિલાલ',12),
  ('Kinjal Ben','કિંજલબેન',13), ('Manu Bhai','મનુભાઈ',14), ('Navya','નવ્યા',15), ('Sani Bhai','સનીભાઈ',16),
  ('Sanjay Bhai','સંજયભાઈ',17), ('Savitaben','સવિતાબેન',18), ('Shankar Bhai','શંકરભાઈ',19), ('Shera Khatun','શેરા ખાતુન',20),
  ('Sonal','સોનલ',21), ('Tina Bhai','ટીનાભાઈ',22);

insert into public.hk_tasks (code, frequency, per_block, icon, area, sort, name, name_gu, name_hi) values
  ('D01','daily',true ,'🗑️','Blocks',  10,'Collect garbage from every house (dry & wet kept separate)','દરેક ઘરેથી કચરો ઉઘરાવવો (સૂકો-ભીનો અલગ)','हर घर से कचरा इकट्ठा करना (सूखा-गीला अलग)'),
  ('D02','daily',true ,'🧹','Blocks',  20,'Staircase, foyer & lift – sweep, mop, wipe railing and lift','સીડી-ફોયર-લિફ્ટ કચરા પોતું, કઠેડા અને લિફ્ટ સફાઈ','सीढ़ी-फोयर-लिफ्ट झाड़ू पोछा, रेलिंग और लिफ्ट सफाई'),
  ('D03','daily',false,'🅿️','Parking', 30,'Ground floor parking – sweep and mop','ગ્રાઉન્ડ ફ્લોર પાર્કિંગ કચરા પોતું','ग्राउंड फ्लोर पार्किंग झाड़ू पोछा'),
  ('D04','daily',false,'🛣️','Roads',   40,'Society roads – sweep and mop tiles / stone','સોસાયટીના રોડ-રસ્તા સાવરણી અને પોતું','सोसाइटी की सड़कें झाड़ू और पोछा'),
  ('D05','daily',false,'🚪','Gate',    50,'Main gate and security cabin surroundings','મેઈન ગેટ અને સિક્યુરિટી કેબિન આસપાસ સફાઈ','मेन गेट और सिक्योरिटी केबिन के आसपास सफाई'),
  ('D06','daily',false,'🚻','Toilet',  60,'General toilet cleaning','જનરલ ટોયલેટ સફાઈ','सामान्य शौचालय सफाई'),
  ('D07','daily',false,'🏢','Office',  70,'Manager / chairman office cleaning','મેનેજર-ચેરમેન ઓફિસ સફાઈ','मैनेजर-चेयरमैन ऑफिस सफाई'),
  ('D08','daily',false,'🏋️','Clubhouse',80,'Clubhouse and gym – sweep and mop','ક્લબ હાઉસ અને જિમ કચરા પોતું','क्लब हाउस और जिम झाड़ू पोछा'),
  ('D09','daily',false,'🌳','Garden',  90,'Garden – pick up litter (not tree cuttings)','ગાર્ડનમાં પડેલો કચરો (કાપેલા ડાળા સિવાય)','गार्डन का कचरा (काटी डालियाँ छोड़कर)'),
  ('D10','daily',false,'🪑','Garden', 100,'Benches – wipe clean','બાંકડા પોતું','बेंच पोछा'),
  ('D11','daily',false,'🏪','Shops',  110,'Shop fronts – sweep and mop','દુકાન આગળ કચરા પોતું','दुकानों के आगे झाड़ू पोछा'),
  ('D12','daily',false,'🚮','Outside',120,'Main garbage storage area outside the society','સોસાયટી બહાર મુખ્ય કચરા જગ્યાની સફાઈ','सोसाइटी के बाहर मुख्य कचरा स्थान की सफाई'),
  ('W01','weekly',false,'🕸️','Blocks',200,'Remove cobwebs in staircases, foyers and common areas','સીડી-ફોયર અને કોમન એરિયાના બાવા-જાળા','सीढ़ी-फोयर और कॉमन एरिया के जाले'),
  ('W02','weekly',false,'🅿️','Basement',210,'Basement – sweep and dust','બેઝમેન્ટ સફાઈ','बेसमेंट सफाई'),
  ('W03','weekly',false,'💧','Parking',220,'Wash parking with water and detergent','પાર્કિંગ પાણી અને સર્ફથી ધોવું','पार्किंग पानी और सर्फ से धोना'),
  ('W04','weekly',false,'🗑️','Blocks',230,'Empty and clean ground floor dustbins near each block','દરેક બ્લોક પાસેના ડસ્ટબિન ખાલી અને સાફ','हर ब्लॉक के पास के डस्टबिन खाली और साफ'),
  ('W05','weekly',false,'🧽','Common',240,'Remove stains from common area walls','કોમન દીવાલો પરના ડાઘ સાફ','कॉमन दीवारों के दाग साफ'),
  ('B01','biweekly',false,'🪟','Common',300,'Glass doors and windows of common areas','કોમન એરિયાના કાચ અને દરવાજા સાફ','कॉमन एरिया के कांच और दरवाज़े'),
  ('M01','monthly',false,'✨','Clubhouse',400,'Deep cleaning – office, gym and clubhouse','ઓફિસ, જિમ, ક્લબ હાઉસ ડીપ સફાઈ','ऑफिस, जिम, क्लब हाउस गहरी सफाई'),
  ('M02','monthly',true ,'🧴','Blocks',410,'Stairs and passage – wash with bleach powder','સીડી-પેસેજ બ્લીચ પાઉડરથી સફાઈ','सीढ़ी-पैसेज ब्लीच पाउडर से सफाई'),
  ('M03','monthly',true ,'🛗','Blocks',420,'Lift machine room cleaning','લિફ્ટ રૂમ સફાઈ','लिफ्ट मशीन रूम सफाई'),
  ('M04','monthly',false,'💡','Common',430,'Dust common area and basement lights and CCTV cameras','કોમન-બેઝમેન્ટ લાઈટ અને કેમેરાની ડસ્ટ સાફ','कॉमन-बेसमेंट लाइट और कैमरों की धूल'),
  ('M05','monthly',false,'🚰','Drains',440,'Check and clear small drain lines inside the society','સોસાયટી અંદરની નાની ગટર લાઈન તપાસ અને સફાઈ','सोसाइटी के अंदर की छोटी नालियाँ जाँच और सफाई'),
  ('Q01','quarterly',false,'🅿️','Basement',500,'Basement deep wash','બેઝમેન્ટ ડીપ ધોલાઈ','बेसमेंट गहरी धुलाई'),
  ('H01','halfyearly',true,'🏠','Terrace',600,'Terrace cleaning','ટેરેસ સફાઈ','छत सफाई'),
  ('Y01','yearly',true ,'🌀','Blocks',700,'Clean ducts','ડક્ટ સફાઈ','डक्ट सफाई'),
  ('Y02','yearly',false,'🕳️','Drains',710,'Clean sewage lines and chambers (main line via AMC)','ગટર લાઈન અને ચેમ્બર સફાઈ (મુખ્ય લાઈન AMC)','सीवर लाइन और चैंबर सफाई (मुख्य लाइन AMC)');

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.hk_now() returns table (today date, nowt time)
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce(public.setting('timezone'), 'Asia/Kolkata'))::date,
         (now() at time zone coalesce(public.setting('timezone'), 'Asia/Kolkata'))::time
$$;

-- the period (start, end) a date falls in, for a task frequency; quarters / halves / years follow the financial year
create or replace function public.hk_period(p_freq text, d date) returns table (pstart date, pend date)
language plpgsql stable security definer set search_path = public as $$
declare
  ys int := coalesce(nullif(public.setting('year_start_month'), ''), '4')::int;
  m int; fy_start date; idx int; s date;
begin
  if p_freq = 'daily' then pstart := d; pend := d;
  elsif p_freq = 'weekly' then pstart := date_trunc('week', d)::date; pend := pstart + 6;
  elsif p_freq = 'biweekly' then
    s := date '2024-01-01';                               -- a Monday; 2-week blocks counted from here
    pstart := s + ((d - s) / 14) * 14; pend := pstart + 13;
  elsif p_freq = 'monthly' then pstart := date_trunc('month', d)::date; pend := (pstart + interval '1 month')::date - 1;
  else
    m := extract(month from d)::int;
    fy_start := make_date(extract(year from d)::int - case when m < ys then 1 else 0 end, ys, 1);
    idx := ((extract(year from d)::int * 12 + m) - (extract(year from fy_start)::int * 12 + ys));   -- months since FY start (0..11)
    if p_freq = 'quarterly' then pstart := (fy_start + make_interval(months => (idx / 3) * 3))::date; pend := (pstart + interval '3 months')::date - 1;
    elsif p_freq = 'halfyearly' then pstart := (fy_start + make_interval(months => (idx / 6) * 6))::date; pend := (pstart + interval '6 months')::date - 1;
    else pstart := fy_start; pend := (fy_start + interval '1 year')::date - 1;
    end if;
  end if;
  return next;
end $$;

-- Hamming distance between two 64-bit picture fingerprints (hex)
create or replace function public.hk_hash_dist(a text, b text) returns int
language sql immutable as $$
  select case when a ~ '^[0-9a-f]{16}$' and b ~ '^[0-9a-f]{16}$'
    then bit_count(('x' || a)::bit(64) # ('x' || b)::bit(64))::int end
$$;

-- media must be a fresh file from this login's camera (no gallery / old photos)
create or replace function public.hk_fresh(p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_path is not null and exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = p_path
           and o.name like (auth.uid()::text || '/hk/%') and o.created_at > now() - interval '30 minutes')
$$;

-- ---------------------------------------------------------------------
-- Supervisor: today's screen
-- ---------------------------------------------------------------------
create or replace function public.hk_today() returns json
language plpgsql security definer set search_path = public as $$
declare n record; blocks text[] := string_to_array(replace(coalesce(public.setting('society_blocks'), ''), ' ', ''), ',');
begin
  if not public.is_hk_supervisor() and not public.has_module('housekeeping') then raise exception 'Not allowed'; end if;
  select * into n from public.hk_now();
  return json_build_object(
    'server_now', now(), 'date', n.today, 'deadline', public.setting('hk_photo_deadline'),
    'late', n.nowt > coalesce(public.setting('hk_photo_deadline'), '10:00')::time,
    'required', coalesce(public.setting('hk_required_staff'), '0')::int, 'blocks', blocks,
    'work_start', public.setting('hk_work_start'), 'work_end', public.setting('hk_work_end'),
    'attendance', (select json_build_object('taken_at', d.taken_at, 'present', d.present, 'flags', d.flags,
                     'marks', coalesce((select json_object_agg(a.worker_id, a.status) from public.hk_attendance a where a.day = d.day), '{}'::json))
                   from public.hk_attendance_days d where d.day = n.today),
    'workers', coalesce((select json_agg(json_build_object('id', w.id, 'name', w.name, 'name_gu', w.name_gu, 'name_hi', w.name_hi, 'kind', w.kind)
                          order by w.kind, w.sort, w.name) from public.hk_workers w where w.active), '[]'::json),
    'tasks', coalesce((select json_agg(x order by x.sort) from (
        select t.sort, json_build_object('id', t.id, 'code', t.code, 'name', t.name, 'name_gu', t.name_gu, 'name_hi', t.name_hi,
          'frequency', t.frequency, 'icon', t.icon, 'area', t.area, 'per_block', t.per_block, 'photo_required', t.photo_required,
          'period_start', p.pstart, 'period_end', p.pend, 'days_left', p.pend - n.today,
          'items', (select json_agg(json_build_object('block', b.blk, 'status', l.status, 'at', l.logged_at, 'review', l.review) order by b.blk)
                    from unnest(case when t.per_block then blocks else array[''] end) as b(blk)
                    left join public.hk_task_logs l on l.task_id = t.id and l.block = b.blk and l.period_start = p.pstart)) x
        from public.hk_tasks t cross join lateral public.hk_period(t.frequency, n.today) p
        where t.active) x), '[]'::json)
  );
end $$;

-- attendance: one live group photo + who is present (P) / half day (H); guests are added by name
create or replace function public.hk_save_attendance(p_photo_path text, p_photo_hash text, p_marks jsonb, p_guests jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  n record; d public.hk_attendance_days; v_flags text[] := '{}'; g jsonb; gid uuid; k text; v text; pres numeric; req int;
  bits int := coalesce(public.setting('hk_same_photo_bits'), '4')::int; photo_ok boolean := public.hk_fresh(p_photo_path);
begin
  if not public.is_hk_supervisor() then raise exception 'Only the housekeeping supervisor can mark attendance'; end if;
  select * into n from public.hk_now();
  select * into d from public.hk_attendance_days where day = n.today;
  if p_photo_path is not null and not photo_ok then raise exception 'Photo must be taken now with the app camera'; end if;
  if (d.day is null or d.photo_path is null) and not photo_ok then raise exception 'Take the group photo first'; end if;

  insert into public.hk_attendance_days (day, supervisor_id) values (n.today, auth.uid()) on conflict (day) do nothing;
  if photo_ok then
    if exists (select 1 from public.hk_attendance_days x where x.day <> n.today and x.day > n.today - 60
                 and public.hk_hash_dist(x.photo_hash, p_photo_hash) <= bits) then
      v_flags := v_flags || 'SAME_PHOTO'::text;
    end if;
    if n.nowt > coalesce(public.setting('hk_photo_deadline'), '10:00')::time and d.taken_at is null then v_flags := v_flags || 'LATE'::text; end if;
    update public.hk_attendance_days set photo_path = p_photo_path, photo_hash = p_photo_hash,
      taken_at = coalesce(taken_at, now()), flags = (select array(select distinct unnest(flags || v_flags))) where day = n.today;
  end if;

  delete from public.hk_attendance where day = n.today;
  for k, v in select * from jsonb_each_text(coalesce(p_marks, '{}'::jsonb)) loop
    if v in ('P','H') and exists (select 1 from public.hk_workers where id = k::uuid) then
      insert into public.hk_attendance (day, worker_id, status) values (n.today, k::uuid, v);
    end if;
  end loop;
  for g in select * from jsonb_array_elements(coalesce(p_guests, '[]'::jsonb)) loop
    if nullif(trim(g->>'name'), '') is null then continue; end if;
    select id into gid from public.hk_workers where lower(name) = lower(trim(g->>'name')) limit 1;
    if gid is null then
      insert into public.hk_workers (name, kind, created_by) values (trim(g->>'name'), 'guest', auth.uid()) returning id into gid;
    end if;
    insert into public.hk_attendance (day, worker_id, status) values (n.today, gid, coalesce(nullif(g->>'status', ''), 'P'))
    on conflict (day, worker_id) do update set status = excluded.status;
  end loop;

  select coalesce(sum(case status when 'P' then 1 else 0.5 end), 0) into pres from public.hk_attendance where day = n.today;
  req := coalesce(public.setting('hk_required_staff'), '0')::int;
  update public.hk_attendance_days set present = pres, updated_at = now(), supervisor_id = auth.uid(),
    flags = array(select distinct f from unnest(flags) f where f <> 'SHORT_STAFF') || case when pres < req then array['SHORT_STAFF'] else '{}'::text[] end
  where day = n.today returning * into d;
  return json_build_object('ok', true, 'present', pres, 'required', req, 'flags', d.flags, 'server_time', now());
end $$;

-- one cleaning task (optionally one block) for its current period
create or replace function public.hk_log_task(p_task_id uuid, p_block text, p_status text, p_reason text, p_photo_path text, p_photo_hash text)
returns json language plpgsql security definer set search_path = public as $$
declare
  n record; t public.hk_tasks; p record; l public.hk_task_logs; v_flags text[] := '{}'; photo_ok boolean := public.hk_fresh(p_photo_path);
  bits int := coalesce(public.setting('hk_same_photo_bits'), '4')::int; blk text := coalesce(p_block, '');
  blocks text[] := string_to_array(replace(coalesce(public.setting('society_blocks'), ''), ' ', ''), ',');
begin
  if not public.is_hk_supervisor() then raise exception 'Only the housekeeping supervisor can update tasks'; end if;
  select * into t from public.hk_tasks where id = p_task_id and active;
  if t.id is null then raise exception 'Unknown task'; end if;
  if t.per_block and not (blk = any(blocks)) then raise exception 'Choose the block'; end if;
  if not t.per_block then blk := ''; end if;
  if p_status not in ('DONE','PARTIAL','NOT_DONE') then raise exception 'Choose done / partly / not done'; end if;
  if p_status <> 'DONE' and nullif(trim(p_reason), '') is null then raise exception 'Give the reason'; end if;
  if p_status <> 'NOT_DONE' and t.photo_required and not photo_ok then raise exception 'Take the photo now with the app camera'; end if;
  if p_photo_path is not null and not photo_ok then raise exception 'Photo must be taken now with the app camera'; end if;
  select * into n from public.hk_now();
  select * into p from public.hk_period(t.frequency, n.today);
  select * into l from public.hk_task_logs where task_id = t.id and block = blk and period_start = p.pstart;
  if l.reviewed_at is not null then raise exception 'Already checked by the committee'; end if;

  -- same-looking photo used for another task / block in the last 2 days, or the very same picture as an earlier day
  if photo_ok and p_photo_hash is not null and exists (
       select 1 from public.hk_task_logs x
        where x.logged_at > now() - interval '60 days' and x.photo_hash is not null
          and not (x.task_id = t.id and x.block = blk and x.period_start = p.pstart)
          and ((x.logged_at > now() - interval '2 days' and public.hk_hash_dist(x.photo_hash, p_photo_hash) <= bits)
               or public.hk_hash_dist(x.photo_hash, p_photo_hash) <= 1)) then
    v_flags := v_flags || 'SAME_PHOTO'::text;
  end if;

  insert into public.hk_task_logs (task_id, block, period_start, period_end, status, reason, photo_path, photo_hash, supervisor_id, flags)
  values (t.id, blk, p.pstart, p.pend, p_status, nullif(trim(p_reason), ''), case when photo_ok then p_photo_path end,
          case when photo_ok then p_photo_hash end, auth.uid(), v_flags)
  on conflict (task_id, block, period_start) do update set status = excluded.status, reason = excluded.reason,
     photo_path = coalesce(excluded.photo_path, hk_task_logs.photo_path), photo_hash = coalesce(excluded.photo_hash, hk_task_logs.photo_hash),
     supervisor_id = excluded.supervisor_id, logged_at = now(), flags = excluded.flags
  returning * into l;
  return json_build_object('ok', true, 'flags', l.flags, 'period_start', l.period_start, 'period_end', l.period_end, 'server_time', now());
end $$;

-- ---------------------------------------------------------------------
-- Security
-- ---------------------------------------------------------------------
alter table public.hk_workers         enable row level security;
alter table public.hk_attendance_days enable row level security;
alter table public.hk_attendance      enable row level security;
alter table public.hk_tasks           enable row level security;
alter table public.hk_task_logs       enable row level security;
create policy mod_all on public.hk_workers         for all using (public.has_module('housekeeping')) with check (public.has_module('housekeeping'));
create policy mod_all on public.hk_attendance_days for all using (public.has_module('housekeeping')) with check (public.has_module('housekeeping'));
create policy mod_read on public.hk_attendance     for select using (public.has_module('housekeeping'));
create policy mod_all on public.hk_tasks           for all using (public.has_module('housekeeping')) with check (public.has_module('housekeeping'));
create policy mod_all on public.hk_task_logs       for all using (public.has_module('housekeeping')) with check (public.has_module('housekeeping'));

revoke all on function public.is_super_admin(), public.has_module(text), public.is_hk_supervisor(), public.my_role() from public, anon;
grant execute on function public.is_super_admin(), public.has_module(text), public.is_hk_supervisor(), public.my_role() to authenticated;
revoke all on function public.hk_now(), public.hk_period(text, date), public.hk_fresh(text) from public, anon, authenticated;
revoke all on function public.hk_today(), public.hk_save_attendance(text, text, jsonb, jsonb),
  public.hk_log_task(uuid, text, text, text, text, text) from public, anon;
grant execute on function public.hk_today(), public.hk_save_attendance(text, text, jsonb, jsonb),
  public.hk_log_task(uuid, text, text, text, text, text) to authenticated;
