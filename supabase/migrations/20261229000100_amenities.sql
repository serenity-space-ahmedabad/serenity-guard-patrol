-- Chairman, 25-Dec-2026 — Phase 6: Amenities (gym, TT, courts, other bookable facilities; the hall keeps its own booking module).
-- Decisions: every amenity is set up on its own (timings, slot length, capacity, limits, advance days, cancel cut-off, fees, guests, pass, approval,
-- check-in and no-show rules); dues older than 90 days or an expired pass block the amenity (door and bookings); gym monthly / yearly passes per person,
-- the fee goes on the flat's maintenance ledger with its own number; door unlock built but switched off (contract end not decided); pilot E-903 + committee.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs','helpdesk','mpay','amen'));
insert into public.app_modules (key, enabled) values ('amen', false) on conflict (key) do nothing;

-- amenity charges on the maintenance ledger (own kind, own income account)
alter table public.mt_entries drop constraint if exists mt_entries_kind_check;
alter table public.mt_entries add constraint mt_entries_kind_check check (kind in ('opening','bill','penalty','payment','credit','waiver','discount','reversal','refund','amenity'));
alter table public.mt_entries add column if not exists ledger_code text;
alter table public.mt_entries add column if not exists ref_id uuid;

do $$ declare d text; n text; begin
  d := pg_get_functiondef('public.mt_post_books(date)'::regprocedure);
  n := replace(d, 'coalesce(o.party_id, e.party_id) pid, s.bhk', 'coalesce(o.party_id, e.party_id) pid, coalesce(o.ledger_code, e.ledger_code) lc, s.bhk');
  n := replace(n, 'select case when k = ''bill'' and pid is not null', 'select case when k = ''amenity'' then public.acc_lg(coalesce(lc, ''4040'')) when k = ''bill'' and pid is not null');
  if n = d or position('lc, s.bhk' in n) = 0 then raise exception 'mt_post_books patch did not apply'; end if;
  execute n;
  d := pg_get_functiondef('public.mt_books_tick()'::regprocedure);
  n := replace(d, 'if not public.mod_on(''mpay'') or', 'if not (public.mod_on(''mpay'') or public.mod_on(''amen'')) or');
  if n = d then raise exception 'mt_books_tick patch did not apply'; end if;
  execute n;
end $$;

-- ---------- settings ----------
create table if not exists public.am_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}', pilot_all boolean not null default false,
  door_on boolean not null default false, remind_min int not null default 30 check (remind_min between 0 and 240),
  updated_at timestamptz, updated_by_name text
);
alter table public.am_config enable row level security;
insert into public.am_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.am_amenities (
  id text primary key check (id ~ '^[a-z0-9_]{2,30}$'),
  name text not null, name_gu text, icon text not null default '🏸', color text not null default '#0ea5e9', sort int not null default 100, active boolean not null default true,
  kind text not null default 'slot' check (kind in ('slot','pass','link')),          -- slot: book times · pass: pass only, walk in · link: opens another module (hall)
  link_app text,                                                                       -- e.g. 'vb' for the hall
  windows jsonb not null default '[{"from":"06:00","to":"22:00"}]',                   -- open hours (one or more windows)
  closed_days int[] not null default '{}',                                             -- 0 = Sunday … 6 = Saturday
  slot_min int not null default 60 check (slot_min between 15 and 480),
  book_mode text not null default 'person' check (book_mode in ('person','exclusive')),   -- person: capacity = people per slot · exclusive: one flat takes the slot
  capacity int not null default 10 check (capacity between 1 and 500),
  max_slots int not null default 1 check (max_slots between 1 and 8),                  -- slots in a row in one booking
  per_day int not null default 2 check (per_day between 1 and 20), per_week int not null default 10 check (per_week between 1 and 100),
  advance_days int not null default 2 check (advance_days between 0 and 90), cutoff_min int not null default 0 check (cutoff_min between 0 and 1440),
  cancel_min int not null default 60 check (cancel_min between 0 and 2880),
  fee_slot numeric(10,2) not null default 0 check (fee_slot >= 0), fee_guest numeric(10,2) not null default 0 check (fee_guest >= 0), guests_max int not null default 0 check (guests_max between 0 and 20),
  ledger_code text not null default '4110',
  pass_required boolean not null default false, min_age int not null default 0 check (min_age between 0 and 21),
  who text not null default 'all' check (who in ('all','owners')), approval boolean not null default false,
  checkin text not null default 'none' check (checkin in ('none','self','door','guard')), early_min int not null default 10 check (early_min between 0 and 60),
  noshow_limit int not null default 0 check (noshow_limit between 0 and 20), noshow_days int not null default 30 check (noshow_days between 1 and 365), pause_days int not null default 7 check (pause_days between 0 and 90),
  block_days int not null default 90 check (block_days between 0 and 365),            -- 0 = dues never block
  door_id text, rules text, rules_gu text,
  updated_at timestamptz, updated_by_name text
);
alter table public.am_amenities enable row level security;
insert into public.am_amenities (id, name, name_gu, icon, color, sort, kind, windows, slot_min, book_mode, capacity, per_day, per_week, advance_days, cancel_min, pass_required, min_age, checkin, noshow_limit, door_id, ledger_code, rules) values
 ('gym', 'Gym', 'જિમ', '🏋️', '#7c3aed', 10, 'slot', '[{"from":"05:00","to":"11:00"},{"from":"16:00","to":"23:00"}]', 60, 'person', 10, 2, 14, 2, 30, true, 15, 'door', 3, 'GYM1', '4040',
  'Gym shoes compulsory. Wipe machines after use. Children under 15 not allowed. Do not drop weights.'),
 ('tt', 'Table tennis', 'ટેબલ ટેનિસ', '🏓', '#0ea5e9', 20, 'slot', '[{"from":"06:00","to":"22:00"}]', 60, 'exclusive', 1, 1, 5, 3, 60, false, 0, 'self', 2, null, '4110', 'Bring your own bats and balls. Leave the table covered.'),
 ('badminton', 'Badminton court', 'બેડમિન્ટન કોર્ટ', '🏸', '#16a34a', 30, 'slot', '[{"from":"06:00","to":"10:00"},{"from":"17:00","to":"22:00"}]', 60, 'exclusive', 1, 1, 5, 3, 60, false, 0, 'self', 2, null, '4110', 'Non-marking shoes only.'),
 ('boxcricket', 'Box cricket', 'બોક્સ ક્રિકેટ', '🏏', '#f59e0b', 40, 'slot', '[{"from":"16:00","to":"22:00"}]', 60, 'exclusive', 1, 1, 3, 7, 120, false, 0, 'self', 2, null, '4110', 'Tennis ball only. No play after 10 pm.'),
 ('hall', 'Club house hall', 'ક્લબ હાઉસ હોલ', '🏛️', '#e11d48', 90, 'link', '[]', 60, 'exclusive', 1, 1, 1, 0, 0, false, 0, 'none', 0, null, '4070', null)
on conflict (id) do nothing;
update public.am_amenities set link_app = 'vb' where id = 'hall' and link_app is null;

create table if not exists public.am_plans (
  id uuid primary key default gen_random_uuid(), amenity text not null references public.am_amenities(id), name text not null, months int not null check (months between 1 and 24),
  price numeric(10,2) not null check (price >= 0), active boolean not null default true, sort int not null default 100
);
alter table public.am_plans enable row level security;
insert into public.am_plans (amenity, name, months, price, sort)
select 'gym', x.n, x.m, x.p, x.s from (values ('Monthly', 1, 200, 1), ('Quarterly', 3, 600, 2), ('Yearly', 12, 2400, 3)) x(n, m, p, s)
where not exists (select 1 from public.am_plans where amenity = 'gym');

create table if not exists public.am_passes (
  id uuid primary key default gen_random_uuid(), amenity text not null references public.am_amenities(id), plan_id uuid references public.am_plans(id),
  block text not null, flat text not null, person_id uuid references public.res_people(id), person_name text not null,
  valid_from date not null, valid_to date not null, price numeric(10,2) not null default 0, entry_id uuid,
  status text not null default 'active' check (status in ('active','cancelled')), note text, by_name text, created_at timestamptz not null default now(), cancelled_reason text
);
alter table public.am_passes enable row level security;
create index if not exists am_passes_person on public.am_passes (amenity, person_id, valid_to);

create table if not exists public.am_seq (fy text primary key, n int not null default 0);
alter table public.am_seq enable row level security;
create table if not exists public.am_bookings (
  id uuid primary key default gen_random_uuid(), no text not null, amenity text not null references public.am_amenities(id),
  on_date date not null, start_t time not null, end_t time not null, slots int not null default 1,
  block text not null, flat text not null, people jsonb not null default '[]', heads int not null default 1, guests int not null default 0,
  fee numeric(10,2) not null default 0, entry_id uuid,
  status text not null default 'booked' check (status in ('pending','booked','checked_in','no_show','cancelled','rejected')),
  checked_in_at timestamptz, checked_in_by text, reason text, by_user uuid default auth.uid(), by_name text, created_at timestamptz not null default now(), decided_by_name text, reminded boolean not null default false
);
alter table public.am_bookings enable row level security;
create index if not exists am_book_slot on public.am_bookings (amenity, on_date, start_t) where status in ('pending','booked','checked_in');
create index if not exists am_book_flat on public.am_bookings (block, flat, on_date);

create table if not exists public.am_closures (
  id uuid primary key default gen_random_uuid(), amenity text references public.am_amenities(id), from_at timestamptz not null, to_at timestamptz not null, reason text not null,
  by_name text, created_at timestamptz not null default now(), check (to_at > from_at)
);
alter table public.am_closures enable row level security;
create table if not exists public.am_overrides (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, until date not null, reason text not null, by_name text, created_at timestamptz not null default now()
);
alter table public.am_overrides enable row level security;
create table if not exists public.am_door_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(), amenity text, user_id uuid, block text, flat text, ok boolean not null, reason text, booking_id uuid
);
alter table public.am_door_log enable row level security;
create table if not exists public.am_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(), by_name text, amenity text, block text, flat text, action text not null, note text
);
alter table public.am_log enable row level security;

-- ---------- helpers ----------
create or replace function public.am_now() returns timestamp language sql stable as $$ select (now() at time zone 'Asia/Kolkata') $$;
create or replace function public.am_name() returns text language sql stable security definer set search_path = public as $$ select coalesce(public.res_my_name(), 'Committee') $$;
create or replace function public.am_committee() returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or exists (select 1 from public.acl_assign a where a.user_id = auth.uid() and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
$$;
create or replace function public.am_role(p_level text) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_level = 'admin' then public.is_super_admin() or public.has_permission('venue', 'edit', null)
              or exists (select 1 from public.acl_assign a where a.user_id = auth.uid() and a.role_id in ('chairman','secretary') and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
         else public.am_role('admin') or public.can_view('venue') or public.am_committee() end
$$;
create or replace function public.am_in_scope(p_block text, p_flat text) returns boolean language sql stable security definer set search_path = public as $$
  select c.pilot_all or public.acc_unit_key(p_block, p_flat) = any(c.pilot_flats)
      or exists (select 1 from public.res_people r join public.acl_assign a on a.user_id = r.user_id and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
                  where r.block = p_block and r.flat = p_flat and r.status = 'active')
    from public.am_config c where c.id = 1
$$;
create or replace function public.am_my_units() returns table (block text, flat text, role text) language sql stable security definer set search_path = public as $$
  select m.block, m.flat, m.role from public.shell_my_units() m where public.am_in_scope(m.block, m.flat)
$$;
create or replace function public.am_pilot() returns boolean language sql stable security definer set search_path = public as $$ select public.mod_on('amen') and exists (select 1 from public.am_my_units()) $$;
create or replace function public.am_log_add(p_am text, p_block text, p_flat text, p_action text, p_note text) returns void language sql security definer set search_path = public as $$
  insert into public.am_log (by_name, amenity, block, flat, action, note) values (public.am_name(), p_am, p_block, p_flat, p_action, left(p_note, 500))
$$;
-- days the flat's oldest dues are overdue: the app ledger where the flat is billed by the app, else the latest uploaded statement
create or replace function public.am_dues_days(p_block text, p_flat text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d jsonb;
begin
  if exists (select 1 from public.mt_entries e where e.block = p_block and e.flat = p_flat and e.kind in ('opening','bill')) then
    d := public.mt_dues(p_block, p_flat); return jsonb_build_object('days', coalesce((d->>'days')::int, 0), 'due', coalesce((d->>'due')::numeric, 0));
  end if;
  d := public.notice_dues(p_block, p_flat);
  return jsonb_build_object('days', case when coalesce((d->>'out')::numeric, 0) > 0 then coalesce((d->>'days')::int, 0) else 0 end, 'due', greatest(coalesce((d->>'out')::numeric, 0), 0));
end $$;
-- why a flat (and person) may not use an amenity now: null when allowed
create or replace function public.am_block_reason(p_am public.am_amenities, p_block text, p_flat text, p_person uuid, p_on date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare d jsonb; ns int; last_ns timestamptz; p public.res_people;
begin
  if p_am.block_days > 0 and not exists (select 1 from public.am_overrides o where o.block = p_block and o.flat = p_flat and o.until >= p_on) then
    d := public.am_dues_days(p_block, p_flat);
    if (d->>'days')::int > p_am.block_days then
      return jsonb_build_object('code', 'dues', 'm', format('Maintenance of ₹%s is overdue by %s days. Amenities are paused after %s days – please clear the dues.', to_char((d->>'due')::numeric, 'FM99,99,999'), d->>'days', p_am.block_days)); end if;
  end if;
  if p_am.noshow_limit > 0 then
    select count(*), max(on_date + end_t) into ns, last_ns from public.am_bookings b where b.amenity = p_am.id and b.block = p_block and b.flat = p_flat and b.status = 'no_show' and b.on_date > p_on - p_am.noshow_days;
    if ns >= p_am.noshow_limit and last_ns + make_interval(days => p_am.pause_days) > public.am_now() then
      return jsonb_build_object('code', 'noshow', 'm', format('Booking is paused until %s because of %s missed bookings.', to_char(last_ns + make_interval(days => p_am.pause_days), 'DD Mon'), ns)); end if;
  end if;
  if p_person is not null then
    select * into p from public.res_people where id = p_person;
    if p.id is null or p.block <> p_block or p.flat <> p_flat or p.status <> 'active' then return jsonb_build_object('code', 'person', 'm', 'Choose a member of this flat.'); end if;
    if p_am.min_age > 0 and p.dob is not null and p.dob > p_on - make_interval(years => p_am.min_age) then return jsonb_build_object('code', 'age', 'm', format('%s must be at least %s years old.', p.name, p_am.min_age)); end if;
    if p_am.pass_required and not exists (select 1 from public.am_passes s where s.amenity = p_am.id and s.person_id = p_person and s.status = 'active' and p_on between s.valid_from and s.valid_to) then
      return jsonb_build_object('code', 'pass', 'm', format('%s has no valid %s pass for %s.', p.name, lower(p_am.name), to_char(p_on, 'DD Mon'))); end if;
  end if;
  return null;
end $$;
create or replace function public.am_next_no() returns text language plpgsql security definer set search_path = public as $$
declare f text := public.hd_fy(now()); n int;
begin insert into public.am_seq as s (fy, n) values (f, 1) on conflict on constraint am_seq_pkey do update set n = s.n + 1 returning s.n into n; return 'SS/AM/' || f || '/' || lpad(n::text, 4, '0'); end $$;
-- a charge on the flat's maintenance ledger
create or replace function public.am_charge(p_block text, p_flat text, p_amount numeric, p_ledger text, p_note text, p_ref uuid) returns uuid language plpgsql security definer set search_path = public as $$
declare e uuid;
begin
  if coalesce(p_amount, 0) <= 0 then return null; end if;
  insert into public.mt_entries (block, flat, kind, month, doc_no, amount, note, source, ledger_code, ref_id, by_name)
  values (p_block, p_flat, 'amenity', date_trunc('month', public.am_now())::date, public.mt_next('amenity'), p_amount, p_note, 'app', p_ledger, p_ref, public.am_name()) returning id into e;
  return e;
end $$;
create or replace function public.am_uncharge(p_entry uuid, p_reason text) returns void language plpgsql security definer set search_path = public as $$
declare t public.mt_entries;
begin
  select * into t from public.mt_entries where id = p_entry for update;
  if t.id is null or t.reversed then return; end if;
  update public.mt_entries set reversed = true where id = t.id;
  insert into public.mt_entries (block, flat, kind, month, amount, note, reversal_of, reversed, source, ledger_code, ref_id, by_name)
  values (t.block, t.flat, 'reversal', t.month, -t.amount, 'Reversal of ' || coalesce(t.doc_no, 'amenity charge') || ': ' || p_reason, t.id, true, 'app', t.ledger_code, t.ref_id, public.am_name());
end $$;

-- slots of a day with what is taken
create or replace function public.am_slots(p_am text, p_date date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare a public.am_amenities; w jsonb; t time; t2 time; out jsonb := '[]'; taken int; closed text;
begin
  select * into a from public.am_amenities where id = p_am and active;
  if a.id is null or a.kind <> 'slot' then return '[]'; end if;
  if extract(dow from p_date)::int = any(a.closed_days) then return '[]'; end if;
  for w in select * from jsonb_array_elements(a.windows) loop
    t := (w->>'from')::time;
    while t + make_interval(mins => a.slot_min) <= (w->>'to')::time and t + make_interval(mins => a.slot_min) > t loop
      t2 := t + make_interval(mins => a.slot_min);
      select case when a.book_mode = 'person' then coalesce(sum(heads + guests), 0) else count(*) end into taken from public.am_bookings b
       where b.amenity = a.id and b.on_date = p_date and b.status in ('pending','booked','checked_in') and b.start_t < t2 and b.end_t > t;
      select c.reason into closed from public.am_closures c where (c.amenity is null or c.amenity = a.id) and c.from_at < (p_date + t2) at time zone 'Asia/Kolkata' and c.to_at > (p_date + t) at time zone 'Asia/Kolkata' limit 1;
      out := out || jsonb_build_array(jsonb_build_object('start', to_char(t, 'HH24:MI'), 'end', to_char(t2, 'HH24:MI'), 'taken', taken, 'cap', a.capacity, 'left', greatest(a.capacity - taken, 0),
        'past', (p_date + t) - make_interval(mins => a.cutoff_min) < public.am_now(), 'closed', closed));
      t := t2;
    end loop;
  end loop;
  return out;
end $$;

-- ---------- residents ----------
create or replace function public.am_res_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.am_pilot() then return json_build_object('pilot_ok', false); end if;
  return json_build_object('pilot_ok', true, 'server_now', now(), 'today', public.am_now()::date,
    'amenities', (select coalesce(json_agg(json_build_object('id', a.id, 'name', a.name, 'name_gu', a.name_gu, 'icon', a.icon, 'color', a.color, 'kind', a.kind, 'link_app', a.link_app, 'windows', a.windows, 'closed_days', a.closed_days,
                  'slot_min', a.slot_min, 'book_mode', a.book_mode, 'capacity', a.capacity, 'max_slots', a.max_slots, 'per_day', a.per_day, 'per_week', a.per_week, 'advance_days', a.advance_days, 'cutoff_min', a.cutoff_min,
                  'cancel_min', a.cancel_min, 'fee_slot', a.fee_slot, 'fee_guest', a.fee_guest, 'guests_max', a.guests_max, 'pass_required', a.pass_required, 'min_age', a.min_age, 'who', a.who, 'approval', a.approval,
                  'checkin', a.checkin, 'early_min', a.early_min, 'noshow_limit', a.noshow_limit, 'block_days', a.block_days, 'rules', a.rules, 'rules_gu', a.rules_gu,
                  'plans', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'months', p.months, 'price', p.price) order by p.sort), '[]') from public.am_plans p where p.amenity = a.id and p.active),
                  'closures', (select coalesce(json_agg(json_build_object('from', c.from_at, 'to', c.to_at, 'reason', c.reason) order by c.from_at), '[]') from public.am_closures c where (c.amenity is null or c.amenity = a.id) and c.to_at > now() and c.from_at < now() + interval '30 days'))
                  order by a.sort), '[]') from public.am_amenities a where a.active),
    'units', (select coalesce(json_agg(json_build_object('unit', public.acc_unit_key(m.block, m.flat), 'role', m.role, 'dues', public.am_dues_days(m.block, m.flat),
                 'override', (select max(o.until) from public.am_overrides o where o.block = m.block and o.flat = m.flat and o.until >= current_date),
                 'blocks', (select coalesce(json_object_agg(a.id, public.am_block_reason(a, m.block, m.flat, null, public.am_now()::date)), '{}') from public.am_amenities a where a.active and a.kind = 'slot'),
                 'people', (select coalesce(json_agg(json_build_object('id', r.id, 'name', r.name, 'role', r.role, 'age', case when r.dob is null then null else extract(year from age(r.dob))::int end,
                             'passes', (select coalesce(json_agg(json_build_object('amenity', s.amenity, 'from', s.valid_from, 'to', s.valid_to, 'plan', (select name from public.am_plans pl where pl.id = s.plan_id)) order by s.valid_to desc), '[]')
                                        from public.am_passes s where s.person_id = r.id and s.status = 'active' and s.valid_to >= current_date - 30)) order by r.is_primary desc, r.name), '[]')
                            from public.res_people r where r.block = m.block and r.flat = m.flat and r.status = 'active'),
                 'bookings', (select coalesce(json_agg(json_build_object('id', b.id, 'no', b.no, 'amenity', b.amenity, 'date', b.on_date, 'start', to_char(b.start_t, 'HH24:MI'), 'end', to_char(b.end_t, 'HH24:MI'), 'people', b.people,
                               'guests', b.guests, 'fee', b.fee, 'status', b.status, 'reason', b.reason, 'by', b.by_name,
                               'can_cancel', b.status in ('pending','booked') and (b.on_date + b.start_t) - make_interval(mins => a.cancel_min) > public.am_now(),
                               'can_checkin', b.status = 'booked' and a.checkin = 'self' and public.am_now() between (b.on_date + b.start_t) - make_interval(mins => a.early_min) and b.on_date + b.end_t)
                               order by b.on_date desc, b.start_t desc), '[]')
                              from public.am_bookings b join public.am_amenities a on a.id = b.amenity where b.block = m.block and b.flat = m.flat and b.on_date >= current_date - 30))), '[]')
              from public.am_my_units() m));
end $$;
create or replace function public.am_day(p_am text, p_date date) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.am_pilot() or public.am_role('view')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('amenity', p_am, 'date', p_date, 'slots', public.am_slots(p_am, p_date));
end $$;

create or replace function public.am_book(p jsonb) returns json language plpgsql security definer set search_path = public as $$
#variable_conflict use_variable
declare a public.am_amenities; u text := upper(coalesce(p->>'unit', '')); b text; f text; role text; d date := (p->>'date')::date; st time; en time; n int := greatest(1, coalesce((p->>'slots')::int, 1));
        ppl uuid[]; heads int; guests int := coalesce((p->>'guests')::int, 0); bad jsonb := '[]'; r jsonb; x uuid; s jsonb; taken int; fee numeric; bk public.am_bookings; names jsonb; dayn int; weekn int;
begin
  select m.block, m.flat, m.role into b, f, role from public.am_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null or not public.mod_on('amen') then raise exception 'Amenity booking is being tested with a few flats right now.' using hint = 'amPilot'; end if;
  select * into a from public.am_amenities where id = p->>'amenity' and active and kind = 'slot';
  if a.id is null then raise exception 'Choose an amenity.' using hint = 'bFields', detail = '[{"f":"amenity","m":"Choose an amenity."}]'; end if;
  if a.who = 'owners' and role not in ('owner','family') then raise exception '% is for owner families only.', a.name using hint = 'amWho'; end if;
  ppl := array(select jsonb_array_elements_text(coalesce(p->'people', '[]'))::uuid);
  heads := case when a.book_mode = 'person' then greatest(cardinality(ppl), 1) else 1 end;
  if d is null or d < public.am_now()::date or d > public.am_now()::date + a.advance_days then bad := bad || jsonb_build_array(jsonb_build_object('f', 'date', 'm', format('Choose a date from today to %s days ahead.', a.advance_days))); end if;
  st := nullif(p->>'start', '')::time;
  if st is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'start', 'm', 'Choose a time slot.')); end if;
  if n > a.max_slots then bad := bad || jsonb_build_array(jsonb_build_object('f', 'slots', 'm', format('Up to %s slot(s) in a row.', a.max_slots))); end if;
  if cardinality(ppl) = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'people', 'm', 'Choose who will come.')); end if;
  if guests < 0 or guests > a.guests_max then bad := bad || jsonb_build_array(jsonb_build_object('f', 'guests', 'm', case when a.guests_max = 0 then 'Guests are not allowed here.' else format('Up to %s guest(s).', a.guests_max) end)); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  -- the slot(s) exist, are open and have room
  en := st;
  for i in 1..n loop
    select e into s from jsonb_array_elements(public.am_slots(a.id, d)) e where e->>'start' = to_char(en, 'HH24:MI');
    if s is null then raise exception 'That time is not a slot for %. Choose a time from the list.', a.name using hint = 'bFields', detail = '[{"f":"start","m":"Choose a time from the list."}]'; end if;
    if (s->>'past')::boolean then raise exception 'This slot has started or is too close to book.' using hint = 'bFields', detail = '[{"f":"start","m":"Choose a later slot."}]'; end if;
    if s->>'closed' is not null then raise exception 'Closed: %', s->>'closed' using hint = 'bFields', detail = jsonb_build_array(jsonb_build_object('f', 'start', 'm', 'Closed: ' || (s->>'closed')))::text; end if;
    if (s->>'left')::int < heads + (case when a.book_mode = 'person' then guests else 0 end) then raise exception 'This slot is full.' using hint = 'bFields', detail = '[{"f":"start","m":"This slot is full. Choose another time."}]'; end if;
    en := (s->>'end')::time;
  end loop;
  -- each person: member of the flat, age, pass, dues / no-show pause
  foreach x in array ppl loop
    r := public.am_block_reason(a, b, f, x, d);
    if r is not null then raise exception '%', r->>'m' using hint = case when r->>'code' in ('pass','age','person') then 'bFields' else 'am' || initcap(r->>'code') end,
      detail = case when r->>'code' in ('pass','age','person') then jsonb_build_array(jsonb_build_object('f', 'people', 'm', r->>'m'))::text else '' end; end if;
  end loop;
  -- limits per flat
  select count(*) filter (where on_date = d), count(*) filter (where on_date between d - extract(isodow from d)::int + 1 and d - extract(isodow from d)::int + 7) into dayn, weekn
    from public.am_bookings where amenity = a.id and block = b and flat = f and status in ('pending','booked','checked_in');
  if dayn >= a.per_day then raise exception 'Your flat already has % booking(s) of % on this day (limit %).', dayn, a.name, a.per_day using hint = 'amLimit'; end if;
  if weekn >= a.per_week then raise exception 'Your flat has used the % booking(s) allowed this week.', a.per_week using hint = 'amLimit'; end if;
  if exists (select 1 from public.am_bookings x2 where x2.amenity = a.id and x2.block = b and x2.flat = f and x2.on_date = d and x2.status in ('pending','booked','checked_in') and x2.start_t < en and x2.end_t > st) then
    raise exception 'Your flat already has a booking at this time.' using hint = 'amLimit'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', r2.id, 'name', r2.name)), '[]') into names from public.res_people r2 where r2.id = any(ppl);
  fee := a.fee_slot * n + a.fee_guest * guests * n;
  insert into public.am_bookings (no, amenity, on_date, start_t, end_t, slots, block, flat, people, heads, guests, fee, status, by_name)
  values (public.am_next_no(), a.id, d, st, en, n, b, f, names, heads, guests, fee, case when a.approval then 'pending' else 'booked' end, public.am_name()) returning * into bk;
  if fee > 0 then update public.am_bookings set entry_id = public.am_charge(b, f, fee, a.ledger_code, format('%s %s %s–%s (%s)', a.name, to_char(d, 'DD-Mon'), to_char(st, 'HH24:MI'), to_char(en, 'HH24:MI'), bk.no), bk.id) where id = bk.id; end if;
  if a.approval then
    perform public.gate_push(b, f, array(select distinct a2.user_id from public.acl_assign a2 where a2.role_id in ('secretary','chairman') and a2.revoked_at is null) || public.gate_supers(),
            '📅 Booking to approve – ' || a.name, format('%s-%s · %s %s', b, f, to_char(d, 'DD Mon'), to_char(st, 'HH24:MI')), '📅 બુકિંગ મંજૂરી – ' || coalesce(a.name_gu, a.name), to_char(d, 'DD Mon'), 'am-' || bk.id, 'admin.html');
  end if;
  return json_build_object('id', bk.id, 'no', bk.no, 'status', case when a.approval then 'pending' else 'booked' end, 'fee', fee, 'start', to_char(st, 'HH24:MI'), 'end', to_char(en, 'HH24:MI'));
end $$;

create or replace function public.am_cancel(p_id uuid, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare bk public.am_bookings; a public.am_amenities; refund boolean;
begin
  select * into bk from public.am_bookings where id = p_id for update;
  if bk.id is null or not exists (select 1 from public.am_my_units() m where m.block = bk.block and m.flat = bk.flat) then raise exception 'Booking not found.' using hint = 'amGone'; end if;
  if bk.status not in ('pending','booked') then raise exception 'This booking can no longer be cancelled.' using hint = 'amGone'; end if;
  select * into a from public.am_amenities where id = bk.amenity;
  if (bk.on_date + bk.start_t) - make_interval(mins => a.cancel_min) < public.am_now() then
    raise exception 'Cancel at least % minutes before the start. Too late now.', a.cancel_min using hint = 'amLate'; end if;
  update public.am_bookings set status = 'cancelled', reason = nullif(trim(p_reason), '') where id = p_id;
  if bk.entry_id is not null then perform public.am_uncharge(bk.entry_id, 'booking ' || bk.no || ' cancelled in time'); end if;
  perform public.am_log_add(bk.amenity, bk.block, bk.flat, 'cancelled', bk.no);
  return json_build_object('status', 'cancelled', 'refunded', bk.entry_id is not null);
end $$;
create or replace function public.am_checkin(p_id uuid) returns json language plpgsql security definer set search_path = public as $$
declare bk public.am_bookings; a public.am_amenities;
begin
  select * into bk from public.am_bookings where id = p_id for update;
  if bk.id is null or not exists (select 1 from public.am_my_units() m where m.block = bk.block and m.flat = bk.flat) then raise exception 'Booking not found.' using hint = 'amGone'; end if;
  select * into a from public.am_amenities where id = bk.amenity;
  if bk.status <> 'booked' or a.checkin <> 'self' then raise exception 'Check-in is not open for this booking.' using hint = 'amGone'; end if;
  if public.am_now() not between (bk.on_date + bk.start_t) - make_interval(mins => a.early_min) and bk.on_date + bk.end_t then
    raise exception 'Check in from % minutes before your slot until it ends.', a.early_min using hint = 'amEarly'; end if;
  update public.am_bookings set status = 'checked_in', checked_in_at = now(), checked_in_by = public.am_name() where id = p_id;
  return json_build_object('status', 'checked_in');
end $$;

create or replace function public.am_pass_buy(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(coalesce(p->>'unit', '')); b text; f text; pl public.am_plans; a public.am_amenities; pr public.res_people; st date := coalesce((p->>'from')::date, public.am_now()::date); s public.am_passes; bad jsonb := '[]'; last date; r jsonb;
begin
  select m.block, m.flat into b, f from public.am_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null or not public.mod_on('amen') then raise exception 'Amenities are being tested with a few flats right now.' using hint = 'amPilot'; end if;
  select * into pl from public.am_plans where id = nullif(p->>'plan_id', '')::uuid and active;
  select * into pr from public.res_people where id = nullif(p->>'person_id', '')::uuid and block = b and flat = f and status = 'active';
  if pl.id is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'plan_id', 'm', 'Choose a plan.')); end if;
  if pr.id is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'person_id', 'm', 'Choose a member of your flat.')); end if;
  if st < public.am_now()::date or st > public.am_now()::date + 30 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'from', 'm', 'Start from today or within 30 days.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  select * into a from public.am_amenities where id = pl.amenity;
  if a.min_age > 0 and pr.dob is not null and pr.dob > st - make_interval(years => a.min_age) then
    raise exception '% must be at least % years old.', pr.name, a.min_age using hint = 'bFields', detail = jsonb_build_array(jsonb_build_object('f', 'person_id', 'm', format('%s must be at least %s years old.', pr.name, a.min_age)))::text; end if;
  a.pass_required := false; r := public.am_block_reason(a, b, f, null, st);
  if r is not null and r->>'code' = 'dues' then raise exception '%', r->>'m' using hint = 'amDues'; end if;
  -- a renewal starts the day after the current pass ends
  select max(valid_to) into last from public.am_passes where amenity = pl.amenity and person_id = pr.id and status = 'active';
  if last is not null and last >= st then st := last + 1; end if;
  insert into public.am_passes (amenity, plan_id, block, flat, person_id, person_name, valid_from, valid_to, price, by_name)
  values (pl.amenity, pl.id, b, f, pr.id, pr.name, st, (st + make_interval(months => pl.months) - interval '1 day')::date, pl.price, public.am_name()) returning * into s;
  update public.am_passes set entry_id = public.am_charge(b, f, pl.price, a.ledger_code, format('%s pass – %s (%s, %s to %s)', a.name, pr.name, pl.name, to_char(s.valid_from, 'DD-Mon-YY'), to_char(s.valid_to, 'DD-Mon-YY')), s.id) where id = s.id;
  perform public.am_log_add(pl.amenity, b, f, 'pass', format('%s %s ₹%s', pr.name, pl.name, pl.price));
  return json_build_object('id', s.id, 'from', s.valid_from, 'to', s.valid_to, 'price', pl.price);
end $$;

-- the door (gym): may this signed-in resident open it now?
create or replace function public.am_door_check(p_door text) returns json language plpgsql security definer set search_path = public as $$
declare a public.am_amenities; bk record; r jsonb; me uuid; u record;
begin
  select * into a from public.am_amenities where door_id = p_door and active;
  if a.id is null then return json_build_object('ok', false, 'reason', 'Unknown door.'); end if;
  if not (select door_on from public.am_config where id = 1) then return json_build_object('ok', false, 'reason', 'Opening from the app is switched off. Use your card.'); end if;
  if public.am_committee() then insert into public.am_door_log (amenity, user_id, ok, reason) values (a.id, auth.uid(), true, 'committee'); return json_build_object('ok', true, 'who', 'committee'); end if;
  select r2.id into me from public.res_people r2 where r2.user_id = auth.uid() and r2.status = 'active' limit 1;
  for u in select * from public.am_my_units() loop
    select b.* into bk from public.am_bookings b where b.amenity = a.id and b.block = u.block and b.flat = u.flat and b.status in ('booked','checked_in')
       and public.am_now() between (b.on_date + b.start_t) - make_interval(mins => a.early_min) and b.on_date + b.end_t
       and (me is null or a.book_mode = 'exclusive' or b.people @> jsonb_build_array(jsonb_build_object('id', me))) limit 1;
    if bk.id is not null then
      r := public.am_block_reason(a, u.block, u.flat, case when a.pass_required then me else null end, public.am_now()::date);
      if r is not null then insert into public.am_door_log (amenity, user_id, block, flat, ok, reason, booking_id) values (a.id, auth.uid(), u.block, u.flat, false, r->>'code', bk.id); return json_build_object('ok', false, 'reason', r->>'m'); end if;
      update public.am_bookings set status = 'checked_in', checked_in_at = coalesce(checked_in_at, now()), checked_in_by = 'door' where id = bk.id and status = 'booked';
      insert into public.am_door_log (amenity, user_id, block, flat, ok, booking_id) values (a.id, auth.uid(), u.block, u.flat, true, bk.id);
      return json_build_object('ok', true, 'booking', bk.no);
    end if;
  end loop;
  insert into public.am_door_log (amenity, user_id, ok, reason) values (a.id, auth.uid(), false, 'no booking');
  return json_build_object('ok', false, 'reason', format('No %s booking for you right now. Book a slot first (the door opens %s minutes early).', lower(a.name), a.early_min));
end $$;

-- ---------- committee ----------
create or replace function public.am_admin_home(p_date date default null) returns json language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_date, public.am_now()::date);
begin
  if not public.am_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'date', d, 'module_on', public.mod_on('amen'), 'can_admin', public.am_role('admin'), 'cfg', (select row_to_json(c) from public.am_config c where c.id = 1),
    'amenities', (select coalesce(json_agg(row_to_json(a) order by a.sort), '[]') from public.am_amenities a),
    'plans', (select coalesce(json_agg(row_to_json(p) order by p.amenity, p.sort), '[]') from public.am_plans p),
    'bookings', (select coalesce(json_agg(json_build_object('id', b.id, 'no', b.no, 'amenity', b.amenity, 'date', b.on_date, 'start', to_char(b.start_t, 'HH24:MI'), 'end', to_char(b.end_t, 'HH24:MI'), 'unit', b.block || '-' || b.flat,
                 'people', b.people, 'heads', b.heads, 'guests', b.guests, 'fee', b.fee, 'status', b.status, 'reason', b.reason, 'by', b.by_name, 'at', b.created_at, 'checked_in_at', b.checked_in_at) order by b.on_date, b.start_t), '[]')
                 from public.am_bookings b where b.on_date between d - 1 and d + 14 or b.status = 'pending'),
    'passes', (select coalesce(json_agg(json_build_object('id', s.id, 'amenity', s.amenity, 'unit', s.block || '-' || s.flat, 'person', s.person_name, 'plan', (select name from public.am_plans p where p.id = s.plan_id), 'from', s.valid_from, 'to', s.valid_to,
                 'price', s.price, 'status', s.status, 'by', s.by_name, 'at', s.created_at) order by s.valid_to desc), '[]') from public.am_passes s where s.valid_to >= d - 60 or s.created_at > now() - interval '60 days'),
    'closures', (select coalesce(json_agg(row_to_json(c) order by c.from_at), '[]') from public.am_closures c where c.to_at > now() - interval '7 days'),
    'overrides', (select coalesce(json_agg(row_to_json(o) order by o.until desc), '[]') from public.am_overrides o where o.until >= current_date),
    'kpi', json_build_object('today', (select count(*) from public.am_bookings where on_date = d and status in ('booked','checked_in')), 'checked_in', (select count(*) from public.am_bookings where on_date = d and status = 'checked_in'),
              'pending', (select count(*) from public.am_bookings where status = 'pending'), 'passes', (select count(*) from public.am_passes where status = 'active' and d between valid_from and valid_to),
              'expiring', (select count(*) from public.am_passes where status = 'active' and valid_to between d and d + 7), 'noshow30', (select count(*) from public.am_bookings where status = 'no_show' and on_date > d - 30),
              'doors_today', (select count(*) from public.am_door_log where at::date = d and ok), 'door_refused', (select count(*) from public.am_door_log where at::date = d and not ok)));
end $$;

create or replace function public.am_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; w jsonb; id_ text := lower(trim(coalesce(p->>'id', '')));
begin
  if not public.am_role('admin') then raise exception 'Only the Chairman, Secretary, hall/amenity admins or super admin can change amenities.' using hint = 'denied'; end if;
  if id_ !~ '^[a-z0-9_]{2,30}$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'id', 'm', 'Short code: 2–30 small letters, digits or _ (e.g. swimming).')); end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'name', 'm', 'Write the name.')); end if;
  if coalesce(p->>'kind', 'slot') not in ('slot','pass','link') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose the type.')); end if;
  if coalesce(p->>'kind', 'slot') = 'slot' then
    if jsonb_typeof(p->'windows') <> 'array' or jsonb_array_length(p->'windows') = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'windows', 'm', 'Add at least one open time, e.g. 06:00–10:00.'));
    else for w in select * from jsonb_array_elements(p->'windows') loop
      if coalesce(w->>'from', '') !~ '^([01]\d|2[0-3]):[0-5]\d$' or coalesce(w->>'to', '') !~ '^([01]\d|2[0-3]):[0-5]\d$|^24:00$' or (w->>'to') <= (w->>'from') then
        bad := bad || jsonb_build_array(jsonb_build_object('f', 'windows', 'm', 'Each open time needs a start before its end, like 06:00–10:00.')); exit; end if;
    end loop; end if;
    if coalesce((p->>'slot_min')::int, 0) not between 15 and 480 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'slot_min', 'm', 'Slot length 15 to 480 minutes.')); end if;
    if coalesce((p->>'capacity')::int, 0) not between 1 and 500 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'capacity', 'm', 'Capacity 1 to 500.')); end if;
    if coalesce((p->>'per_day')::int, 0) not between 1 and 20 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'per_day', 'm', '1 to 20 bookings a day.')); end if;
    if coalesce((p->>'per_week')::int, 0) not between 1 and 100 or coalesce((p->>'per_week')::int, 0) < coalesce((p->>'per_day')::int, 0) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'per_week', 'm', 'Weekly limit must be at least the daily limit.')); end if;
    if coalesce((p->>'advance_days')::int, -1) not between 0 and 90 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'advance_days', 'm', '0 to 90 days ahead.')); end if;
  end if;
  if coalesce(p->>'kind', 'slot') = 'link' and coalesce(p->>'link_app', '') not in ('vb','evc') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'link_app', 'm', 'Choose the module it opens.')); end if;
  if coalesce((p->>'fee_slot')::numeric, 0) < 0 or coalesce((p->>'fee_guest')::numeric, 0) < 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'fee_slot', 'm', 'Fees cannot be negative.')); end if;
  if not exists (select 1 from public.acc_ledgers where code = coalesce(p->>'ledger_code', '4110') and grp = 'income') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'ledger_code', 'm', 'Choose an income account.')); end if;
  if coalesce((p->>'block_days')::int, 90) not between 0 and 365 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'block_days', 'm', '0 (never) to 365 days.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  insert into public.am_amenities as t (id, name, name_gu, icon, color, sort, active, kind, link_app, windows, closed_days, slot_min, book_mode, capacity, max_slots, per_day, per_week, advance_days, cutoff_min, cancel_min,
         fee_slot, fee_guest, guests_max, ledger_code, pass_required, min_age, who, approval, checkin, early_min, noshow_limit, noshow_days, pause_days, block_days, door_id, rules, rules_gu, updated_at, updated_by_name)
  values (id_, trim(p->>'name'), nullif(trim(p->>'name_gu'), ''), coalesce(nullif(p->>'icon', ''), '🏸'), coalesce(nullif(p->>'color', ''), '#0ea5e9'), coalesce((p->>'sort')::int, 100), coalesce((p->>'active')::boolean, true),
          coalesce(p->>'kind', 'slot'), nullif(p->>'link_app', ''), coalesce(p->'windows', '[]'), coalesce(array(select jsonb_array_elements_text(coalesce(p->'closed_days', '[]'))::int), '{}'),
          coalesce((p->>'slot_min')::int, 60), coalesce(p->>'book_mode', 'person'), coalesce((p->>'capacity')::int, 10), coalesce((p->>'max_slots')::int, 1), coalesce((p->>'per_day')::int, 2), coalesce((p->>'per_week')::int, 10),
          coalesce((p->>'advance_days')::int, 2), coalesce((p->>'cutoff_min')::int, 0), coalesce((p->>'cancel_min')::int, 60), coalesce((p->>'fee_slot')::numeric, 0), coalesce((p->>'fee_guest')::numeric, 0), coalesce((p->>'guests_max')::int, 0),
          coalesce(p->>'ledger_code', '4110'), coalesce((p->>'pass_required')::boolean, false), coalesce((p->>'min_age')::int, 0), coalesce(p->>'who', 'all'), coalesce((p->>'approval')::boolean, false), coalesce(p->>'checkin', 'none'),
          coalesce((p->>'early_min')::int, 10), coalesce((p->>'noshow_limit')::int, 0), coalesce((p->>'noshow_days')::int, 30), coalesce((p->>'pause_days')::int, 7), coalesce((p->>'block_days')::int, 90),
          nullif(trim(p->>'door_id'), ''), nullif(trim(p->>'rules'), ''), nullif(trim(p->>'rules_gu'), ''), now(), public.am_name())
  on conflict (id) do update set name = excluded.name, name_gu = excluded.name_gu, icon = excluded.icon, color = excluded.color, sort = excluded.sort, active = excluded.active, kind = excluded.kind, link_app = excluded.link_app,
         windows = excluded.windows, closed_days = excluded.closed_days, slot_min = excluded.slot_min, book_mode = excluded.book_mode, capacity = excluded.capacity, max_slots = excluded.max_slots, per_day = excluded.per_day,
         per_week = excluded.per_week, advance_days = excluded.advance_days, cutoff_min = excluded.cutoff_min, cancel_min = excluded.cancel_min, fee_slot = excluded.fee_slot, fee_guest = excluded.fee_guest, guests_max = excluded.guests_max,
         ledger_code = excluded.ledger_code, pass_required = excluded.pass_required, min_age = excluded.min_age, who = excluded.who, approval = excluded.approval, checkin = excluded.checkin, early_min = excluded.early_min,
         noshow_limit = excluded.noshow_limit, noshow_days = excluded.noshow_days, pause_days = excluded.pause_days, block_days = excluded.block_days, door_id = excluded.door_id, rules = excluded.rules, rules_gu = excluded.rules_gu,
         updated_at = now(), updated_by_name = excluded.updated_by_name;
  perform public.am_log_add(id_, null, null, 'amenity saved', trim(p->>'name'));
  return json_build_object('id', id_);
end $$;

create or replace function public.am_master(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare t text := p->>'type'; bad jsonb := '[]'; b text; f text;
begin
  if not public.am_role('admin') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if t = 'plan' then
    if not exists (select 1 from public.am_amenities where id = p->>'amenity') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amenity', 'm', 'Choose the amenity.')); end if;
    if length(trim(coalesce(p->>'name', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'name', 'm', 'Write the plan name, e.g. Monthly.')); end if;
    if coalesce((p->>'months')::int, 0) not between 1 and 24 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'months', 'm', '1 to 24 months.')); end if;
    if coalesce((p->>'price')::numeric, -1) < 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'price', 'm', 'Enter the price (0 if free).')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    if nullif(p->>'id', '') is null then insert into public.am_plans (amenity, name, months, price, sort) values (p->>'amenity', trim(p->>'name'), (p->>'months')::int, (p->>'price')::numeric, coalesce((p->>'sort')::int, 100));
    else update public.am_plans set name = trim(p->>'name'), months = (p->>'months')::int, price = (p->>'price')::numeric, active = coalesce((p->>'active')::boolean, active) where id = (p->>'id')::uuid; end if;
  elsif t = 'closure' then
    if p ? 'remove' then delete from public.am_closures where id = (p->>'remove')::uuid; return json_build_object('ok', true); end if;
    if (p->>'from') is null or (p->>'to') is null or (p->>'to')::timestamptz <= (p->>'from')::timestamptz then bad := bad || jsonb_build_array(jsonb_build_object('f', 'to', 'm', 'End must be after the start.')); end if;
    if length(trim(coalesce(p->>'reason', ''))) < 3 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'reason', 'm', 'Write the reason residents will see.')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    insert into public.am_closures (amenity, from_at, to_at, reason, by_name) values (nullif(p->>'amenity', ''), (p->>'from')::timestamptz, (p->>'to')::timestamptz, trim(p->>'reason'), public.am_name());
    -- tell flats whose bookings fall in the closure
    perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat), '⚠️ Amenity closed', trim(p->>'reason'), '⚠️ સુવિધા બંધ', trim(p->>'reason'), 'am-close-' || x.id, 'events.html?app=amen')
       from public.am_bookings x where x.status in ('pending','booked') and (nullif(p->>'amenity', '') is null or x.amenity = p->>'amenity')
        and (x.on_date + x.start_t) at time zone 'Asia/Kolkata' < (p->>'to')::timestamptz and (x.on_date + x.end_t) at time zone 'Asia/Kolkata' > (p->>'from')::timestamptz;
  elsif t = 'override' then
    if p ? 'remove' then delete from public.am_overrides where id = (p->>'remove')::uuid; return json_build_object('ok', true); end if;
    b := (public.res_split(upper(coalesce(p->>'unit', ''))))[1]; f := (public.res_split(upper(coalesce(p->>'unit', ''))))[2];
    if not public.res_unit_ok(b, f) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Write the flat like E-903.')); end if;
    if (p->>'until') is null or (p->>'until')::date < current_date or (p->>'until')::date > current_date + 90 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'until', 'm', 'Until a date within the next 90 days.')); end if;
    if length(trim(coalesce(p->>'reason', ''))) < 5 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'reason', 'm', 'Write the committee''s reason.')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    insert into public.am_overrides (block, flat, until, reason, by_name) values (b, f, (p->>'until')::date, trim(p->>'reason'), public.am_name());
    perform public.am_log_add(null, b, f, 'allowed despite dues', format('until %s – %s', p->>'until', trim(p->>'reason')));
  elsif t = 'settings' then
    if p ? 'pilot_flats' then
      select y into b from jsonb_array_elements_text(p->'pilot_flats') y where not public.res_unit_ok((public.res_split(upper(y)))[1], (public.res_split(upper(y)))[2]) limit 1;
      if b is not null then raise exception 'Flat % is not in the society list.', b using hint = 'bFields', detail = jsonb_build_array(jsonb_build_object('f', 'pilot_flats', 'm', format('Flat %s is not in the society list.', b)))::text; end if;
    end if;
    if coalesce((p->>'door_on')::boolean, false) and not public.is_super_admin() then raise exception 'Only the super admin can switch on opening the door from the app.' using hint = 'bFields', detail = '[{"f":"door_on","m":"Only the super admin can switch this on (after the door board is fitted)."}]'; end if;
    update public.am_config set pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(y)) from jsonb_array_elements_text(p->'pilot_flats') y) else pilot_flats end,
           pilot_all = coalesce((p->>'pilot_all')::boolean, pilot_all), door_on = coalesce((p->>'door_on')::boolean, door_on), remind_min = coalesce((p->>'remind_min')::int, remind_min), updated_at = now(), updated_by_name = public.am_name() where id = 1;
  else raise exception 'Unknown.' using hint = 'denied'; end if;
  return json_build_object('ok', true);
end $$;

create or replace function public.am_admin_act(p_id uuid, p_action text, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare bk public.am_bookings; s public.am_passes;
begin
  if not public.am_role('admin') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_action in ('pass_cancel') then
    select * into s from public.am_passes where id = p_id for update;
    if s.id is null or s.status <> 'active' then raise exception 'Pass not found.' using hint = 'amGone'; end if;
    if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Write the reason.' using hint = 'amReason'; end if;
    update public.am_passes set status = 'cancelled', cancelled_reason = trim(p_reason) where id = p_id;
    if s.entry_id is not null and s.valid_from > public.am_now()::date then perform public.am_uncharge(s.entry_id, 'pass cancelled before start: ' || trim(p_reason)); end if;
    perform public.am_log_add(s.amenity, s.block, s.flat, 'pass cancelled', s.person_name || ' – ' || trim(p_reason));
    return json_build_object('status', 'cancelled');
  end if;
  select * into bk from public.am_bookings where id = p_id for update;
  if bk.id is null then raise exception 'Booking not found.' using hint = 'amGone'; end if;
  if p_action in ('cancel','reject') and length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Write the reason (the flat sees it).' using hint = 'amReason'; end if;
  if p_action = 'approve' and bk.status = 'pending' then update public.am_bookings set status = 'booked', decided_by_name = public.am_name() where id = p_id;
  elsif p_action = 'reject' and bk.status = 'pending' then update public.am_bookings set status = 'rejected', reason = trim(p_reason), decided_by_name = public.am_name() where id = p_id;
  elsif p_action = 'cancel' and bk.status in ('pending','booked') then update public.am_bookings set status = 'cancelled', reason = trim(p_reason), decided_by_name = public.am_name() where id = p_id;
  elsif p_action = 'checked_in' and bk.status in ('booked','no_show') then update public.am_bookings set status = 'checked_in', checked_in_at = now(), checked_in_by = public.am_name() where id = p_id;
  elsif p_action = 'no_show' and bk.status in ('booked','checked_in') then update public.am_bookings set status = 'no_show', checked_in_at = null where id = p_id;
  else raise exception 'This change is not possible for a % booking.', bk.status using hint = 'amGone'; end if;
  if p_action in ('reject','cancel') and bk.entry_id is not null then perform public.am_uncharge(bk.entry_id, 'booking ' || bk.no || ' ' || p_action || 'ed by committee'); end if;
  if p_action in ('approve','reject','cancel') then
    perform public.gate_push(bk.block, bk.flat, public.gate_unit_users(bk.block, bk.flat), case p_action when 'approve' then '✅ Booking approved' when 'reject' then '❌ Booking not approved' else '❌ Booking cancelled by committee' end,
            format('%s · %s %s%s', (select name from public.am_amenities where id = bk.amenity), to_char(bk.on_date, 'DD Mon'), to_char(bk.start_t, 'HH24:MI'), coalesce(' – ' || nullif(trim(p_reason), ''), '')),
            case p_action when 'approve' then '✅ બુકિંગ મંજૂર' else '❌ બુકિંગ રદ' end, to_char(bk.on_date, 'DD Mon'), 'am-' || bk.id, 'events.html?app=amen');
  end if;
  perform public.am_log_add(bk.amenity, bk.block, bk.flat, p_action, bk.no || coalesce(' – ' || nullif(trim(p_reason), ''), ''));
  return json_build_object('status', (select status from public.am_bookings where id = p_id));
end $$;

create or replace function public.am_report(p_from date, p_to date) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.am_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose from and to dates.' using hint = 'amDates'; end if;
  return json_build_object('from', p_from, 'to', p_to,
    'by_amenity', (select coalesce(json_agg(json_build_object('amenity', a.id, 'name', a.name, 'bookings', z.n, 'used', z.used, 'noshow', z.ns, 'cancelled', z.c, 'people', z.heads, 'fee', z.fee,
                   'slots_open', (select coalesce(sum(jsonb_array_length(public.am_slots(a.id, dd::date))), 0) from generate_series(p_from, p_to, '1 day') dd)) order by a.sort), '[]')
                   from public.am_amenities a join lateral (select count(*) filter (where status <> 'cancelled' and status <> 'rejected') n, count(*) filter (where status = 'checked_in') used, count(*) filter (where status = 'no_show') ns,
                     count(*) filter (where status = 'cancelled') c, coalesce(sum(heads + guests) filter (where status in ('booked','checked_in')), 0) heads, coalesce(sum(fee) filter (where status not in ('cancelled','rejected')), 0) fee
                     from public.am_bookings b where b.amenity = a.id and b.on_date between p_from and p_to) z on true where a.kind = 'slot'),
    'by_hour', (select coalesce(json_agg(json_build_object('amenity', amenity, 'hour', h, 'n', n) order by amenity, h), '[]') from (select amenity, extract(hour from start_t)::int h, count(*) n from public.am_bookings
                 where on_date between p_from and p_to and status in ('booked','checked_in','no_show') group by 1, 2) z),
    'top_flats', (select coalesce(json_agg(json_build_object('unit', u, 'n', n, 'noshow', ns) order by n desc), '[]') from (select block || '-' || flat u, count(*) n, count(*) filter (where status = 'no_show') ns from public.am_bookings
                 where on_date between p_from and p_to and status not in ('cancelled','rejected') group by 1 order by 2 desc limit 15) z),
    'passes', (select coalesce(json_agg(json_build_object('amenity', s.amenity, 'unit', s.block || '-' || s.flat, 'person', s.person_name, 'plan', (select name from public.am_plans p where p.id = s.plan_id), 'from', s.valid_from, 'to', s.valid_to,
                 'price', s.price, 'status', s.status) order by s.created_at), '[]') from public.am_passes s where s.created_at::date between p_from and p_to),
    'bookings', (select coalesce(json_agg(json_build_object('no', b.no, 'amenity', b.amenity, 'date', b.on_date, 'start', to_char(b.start_t, 'HH24:MI'), 'end', to_char(b.end_t, 'HH24:MI'), 'unit', b.block || '-' || b.flat,
                 'people', (select string_agg(x->>'name', ', ') from jsonb_array_elements(b.people) x), 'guests', b.guests, 'fee', b.fee, 'status', b.status, 'reason', b.reason) order by b.on_date, b.start_t), '[]')
                 from public.am_bookings b where b.on_date between p_from and p_to),
    'door', (select coalesce(json_agg(json_build_object('at', l.at, 'amenity', l.amenity, 'unit', l.block || '-' || l.flat, 'ok', l.ok, 'reason', l.reason) order by l.at desc), '[]') from (select * from public.am_door_log where at::date between p_from and p_to order by at desc limit 500) l));
end $$;

-- ---------- schedule: reminders, no-shows ----------
create or replace function public.am_tick() returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; rm int := (select remind_min from public.am_config where id = 1);
begin
  if not public.mod_on('amen') then return 0; end if;
  for r in select b.*, a.name an, a.name_gu ag from public.am_bookings b join public.am_amenities a on a.id = b.amenity
            where b.status = 'booked' and not b.reminded and rm > 0 and (b.on_date + b.start_t) between public.am_now() and public.am_now() + make_interval(mins => rm) loop
    perform public.gate_push(r.block, r.flat, public.gate_unit_users(r.block, r.flat), '⏰ ' || r.an || ' at ' || to_char(r.start_t, 'HH12:MI am'), 'Your booking ' || r.no || ' starts soon. Cancel in the app if you cannot come.',
            '⏰ ' || coalesce(r.ag, r.an) || ' ' || to_char(r.start_t, 'HH24:MI'), 'આપનું બુકિંગ જલ્દી શરૂ થશે.', 'am-rem-' || r.id, 'events.html?app=amen');
    update public.am_bookings set reminded = true where id = r.id; n := n + 1;
  end loop;
  update public.am_bookings b set status = 'no_show' from public.am_amenities a
   where a.id = b.amenity and a.checkin in ('self','door') and b.status = 'booked' and (b.on_date + b.end_t) < public.am_now();
  return n;
end $$;
do $$ begin perform cron.schedule('am-tick', '*/10 * * * *', 'select public.am_tick()'); exception when others then null; end $$;

-- ---------- committee home card ----------
do $$ begin
  if to_regprocedure('public.cshell_home__raw4()') is null then alter function public.cshell_home() rename to cshell_home__raw4; end if;
end $$;
revoke all on function public.cshell_home__raw4() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw4()::jsonb; d date := public.am_now()::date;
begin
  if public.mod_on('amen') and public.am_role('view') then
    h := jsonb_set(h, '{nums}', coalesce(h->'nums', '[]') || jsonb_build_array(jsonb_build_object('key', 'amen',
      'today', (select count(*) from public.am_bookings where on_date = d and status in ('booked','checked_in')), 'passes', (select count(*) from public.am_passes where status = 'active' and d between valid_from and valid_to),
      'expiring', (select count(*) from public.am_passes where status = 'active' and valid_to between d and d + 7), 'go', 'amHome')));
    h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'am_pending', 'n', (select count(*) from public.am_bookings where status = 'pending'), 'urgent', false, 'go', 'amHome')));
  end if;
  return h::json;
end $$;

do $$ declare f text; begin
  foreach f in array array['am_res_home()','am_day(text,date)','am_book(jsonb)','am_cancel(uuid,text)','am_checkin(uuid)','am_pass_buy(jsonb)','am_door_check(text)','am_admin_home(date)','am_save(jsonb)','am_master(jsonb)',
                           'am_admin_act(uuid,text,text)','am_report(date,date)','cshell_home()'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['am_now()','am_name()','am_committee()','am_role(text)','am_in_scope(text,text)','am_my_units()','am_pilot()','am_log_add(text,text,text,text,text)','am_dues_days(text,text)',
                           'am_block_reason(am_amenities,text,text,uuid,date)','am_next_no()','am_charge(text,text,numeric,text,text,uuid)','am_uncharge(uuid,text)','am_slots(text,date)','am_tick()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
