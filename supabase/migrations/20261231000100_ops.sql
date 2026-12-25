-- Chairman, 26-Dec-2026 — Phase 8: Staff attendance, vendors & purchasing, assets, inventory.
-- Decisions: attendance is mixed – guards and in-house staff take their own selfie on the guard phone (location + duplicate-photo check);
-- housekeeping keeps the supervisor's group photo (hk_attendance). Purchases are approved by amount: up to ₹5,000 Secretary or Treasurer,
-- ₹5,001–₹50,000 Chairman, above ₹50,000 Chairman + Treasurer; three quotations are needed above ₹10,000 (or a written reason).
-- A committee admin with the new "Staff, vendors & assets" module keeps assets and the store; the housekeeping supervisor issues cleaning stock from the staff app.
-- No residents' screens in this phase. Switch "ops" starts OFF (the committee screens work for testing; the staff-app tiles appear only when it is on).
-- Reuses: guards (logins), hk_workers / hk_attendance (housekeeping), bill_vendors (vendor master), bill_heads / bills / bill_lines (vendor bills),
-- app_take_no (outward / inward numbers), gate_push (notifications), patrol-media bucket (selfies).

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs','helpdesk','mpay','amen','gov','ops'));
insert into public.app_modules (key, enabled) values ('ops', false) on conflict (key) do nothing;

alter table public.app_numbers drop constraint if exists app_numbers_kind_check;
alter table public.app_numbers add constraint app_numbers_kind_check check (kind in ('NOC','HALL','EV','NOTICE','PO'));

-- role editor gets the module; built-in roles keep what they had
create or replace function public.acl_std() returns text[] language sql immutable as $$
  select array['residents','notices','helpdesk','staff','venue','noc','patrol','solar','plant','housekeeping','billing','ops','events','scoring','mealpass']
$$;
update public.acl_roles set perms = perms || public.acl_p(array['ops'], case id when 'chairman' then 'EAX' when 'secretary' then 'EAX' when 'treasurer' then 'EAX'
       when 'facility' then 'EAX' when 'accountant' then 'EX' when 'auditor' then 'X' else '' end)
 where builtin and not is_super and id in ('chairman','secretary','treasurer','facility','accountant','viewer','auditor') and not perms ? 'ops';
update public.acl_roles set description = description || ' Staff, vendors & assets: full.' where id = 'facility' and builtin and description not like '%Staff, vendors%';

-- ---------- settings ----------
create table if not exists public.op_config (
  id int primary key default 1 check (id = 1),
  slabs jsonb not null default '[{"upto":5000,"roles":["secretary","treasurer"],"all":false,"need":1},{"upto":50000,"roles":["chairman"],"all":false,"need":1},{"upto":null,"roles":["chairman","treasurer"],"all":true,"need":2}]',
  quotes_over numeric(12,2) not null default 10000 check (quotes_over >= 0), quotes_need int not null default 3 check (quotes_need between 1 and 6),
  remind_days int[] not null default '{30,7}',
  geo_lat numeric(9,6), geo_lng numeric(9,6), geo_radius int not null default 300 check (geo_radius between 50 and 5000),
  grace_min int not null default 10 check (grace_min between 0 and 120), ot_after_min int not null default 30 check (ot_after_min between 0 and 240),
  photo_bits int not null default 4 check (photo_bits between 0 and 16),
  hk_rate_day numeric(10,2),                                         -- null = from the Housekeeping rate list (per person-day)
  po_terms text not null default E'1. Prices are final and include delivery to the society unless written otherwise.\n2. Payment after receipt of goods / completion of work and the original bill.\n3. Quote this PO number on your bill.',
  asset_cats jsonb not null default '[["lift","🛗 Lift"],["pump","💧 Pump / motor"],["dg","⚡ DG set"],["solar","☀️ Solar"],["cctv","📹 CCTV"],["fire","🧯 Fire safety"],["gym","🏋️ Gym equipment"],["electrical","💡 Electrical"],["furniture","🪑 Furniture"],["it","💻 IT / devices"],["other","📦 Other"]]',
  item_cats jsonb not null default '[["cleaning","🧴 Cleaning"],["electrical","💡 Electrical"],["chemical","🧪 Chemicals"],["plumbing","🚰 Plumbing"],["spares","🔩 Spares"],["office","📎 Office"],["other","📦 Other"]]',
  updated_at timestamptz, updated_by_name text
);
alter table public.op_config enable row level security;
insert into public.op_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.op_seq (kind text, fy text, n int not null default 0, primary key (kind, fy));
alter table public.op_seq enable row level security;
create table if not exists public.op_log (id bigint generated always as identity primary key, at timestamptz not null default now(), by_name text, obj text, obj_id uuid, action text not null, note text);
alter table public.op_log enable row level security;
create table if not exists public.op_remind_log (key text primary key, at timestamptz not null default now());
alter table public.op_remind_log enable row level security;

-- ---------- 1. staff attendance ----------
create table if not exists public.op_shifts (
  id uuid primary key default gen_random_uuid(), name text not null, starts time not null, ends time not null,
  active boolean not null default true, sort int not null default 0
);
alter table public.op_shifts enable row level security;
create table if not exists public.op_staff (
  id uuid primary key default gen_random_uuid(), name text not null, name_gu text,
  kind text not null default 'guard' check (kind in ('guard','society')),          -- housekeeping workers stay in hk_workers
  guard_id uuid unique references public.guards(id) on delete set null,          -- own login: checks in only from it
  head_id uuid references public.bill_heads(id) on delete set null,              -- bill head the cost goes to (security agency / in-house guards / …)
  agency text, role_title text, phone_last4 text,
  shift_id uuid references public.op_shifts(id) on delete set null, week_off smallint check (week_off between 0 and 6),
  pay_basis text not null default 'month' check (pay_basis in ('month','day','shift')), rate numeric(12,2) not null default 0 check (rate >= 0),
  leave_deduct numeric(10,2) not null default 0 check (leave_deduct >= 0),
  joined_on date, active boolean not null default true, sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.op_staff enable row level security;
create table if not exists public.op_roster (staff_id uuid references public.op_staff(id) on delete cascade, day date, shift_id uuid references public.op_shifts(id) on delete cascade, primary key (staff_id, day));  -- shift null = off
alter table public.op_roster enable row level security;
create table if not exists public.op_att (
  id uuid primary key default gen_random_uuid(), staff_id uuid not null references public.op_staff(id) on delete cascade, day date not null,
  shift_id uuid references public.op_shifts(id) on delete set null,
  in_at timestamptz, in_photo text, in_hash text, in_lat numeric(9,6), in_lng numeric(9,6), in_acc int, in_dist int, in_by uuid,
  out_at timestamptz, out_photo text, out_hash text, out_lat numeric(9,6), out_lng numeric(9,6), out_dist int, out_by uuid,
  late_min int not null default 0, early_min int not null default 0, ot_min int not null default 0,
  status_override text check (status_override in ('P','H','A','LV')), flags text[] not null default '{}',
  fix_reason text, fixed_by_name text, fixed_at timestamptz, created_at timestamptz not null default now(),
  unique (staff_id, day)
);
alter table public.op_att enable row level security;
create index if not exists op_att_open on public.op_att (staff_id) where out_at is null;

-- ---------- 2. vendors (extends the billing vendor master) & purchasing ----------
alter table public.bill_vendors add column if not exists category text;
alter table public.bill_vendors add column if not exists services text;
alter table public.bill_vendors add column if not exists email text;
alter table public.bill_vendors add column if not exists contact_name text;
alter table public.bill_vendors add column if not exists contacts jsonb not null default '[]';
alter table public.bill_vendors add column if not exists bank_name text;
alter table public.bill_vendors add column if not exists bank_ifsc text;
alter table public.bill_vendors add column if not exists bank_account text;
alter table public.bill_vendors add column if not exists bank_holder text;
alter table public.bill_vendors add column if not exists contract_from date;
alter table public.bill_vendors add column if not exists contract_to date;
alter table public.bill_vendors add column if not exists amc_from date;
alter table public.bill_vendors add column if not exists amc_to date;
alter table public.bill_vendors add column if not exists amc_amount numeric(12,2);
alter table public.bill_vendors add column if not exists docs jsonb not null default '[]';

create table if not exists public.op_pr (
  id uuid primary key default gen_random_uuid(), no text not null unique,
  kind text not null default 'goods' check (kind in ('goods','service')),
  title text not null, details text, head_id uuid references public.bill_heads(id) on delete set null,
  items jsonb not null default '[]',                                   -- [{name, qty, unit, rate}]
  est_amount numeric(12,2) not null default 0 check (est_amount >= 0), need_by date,
  quotes_skip text,                                                     -- reason when fewer quotations than required
  status text not null default 'draft' check (status in ('draft','pending','approved','rejected','ordered','received','billed','cancelled')),
  slab jsonb, amount numeric(12,2),                                     -- set on submit: approval rule used and the amount it was judged on
  approvals jsonb not null default '[]',                                -- [{user_id, name, role, at, note}]
  reason text,                                                          -- reject / send back / cancel reason
  po_no text, po_date date, po_terms text, delivery_by date, po_at timestamptz,
  grn_no text, received_on date, received_note text, received_by_name text, received_photo text,
  bill_id uuid references public.bills(id) on delete set null,
  requested_by uuid default auth.uid(), requested_by_name text, created_at timestamptz not null default now(), updated_at timestamptz
);
alter table public.op_pr enable row level security;
create table if not exists public.op_quotes (
  id uuid primary key default gen_random_uuid(), pr_id uuid not null references public.op_pr(id) on delete cascade,
  vendor_id uuid not null references public.bill_vendors(id), amount numeric(12,2) not null check (amount > 0), gst numeric(12,2) not null default 0 check (gst >= 0),
  total numeric(12,2) generated always as (amount + gst) stored, valid_till date, delivery_days int, note text, file_path text,
  chosen boolean not null default false, created_at timestamptz not null default now()
);
alter table public.op_quotes enable row level security;
create unique index if not exists op_quotes_one_chosen on public.op_quotes (pr_id) where chosen;
alter table public.bills add column if not exists pr_id uuid references public.op_pr(id) on delete set null;

-- ---------- 3. assets ----------
create table if not exists public.op_assets (
  id uuid primary key default gen_random_uuid(), code text not null unique, qr_token text not null unique default substr(md5(gen_random_uuid()::text), 1, 12),
  name text not null, category text not null, block text, location text not null, make text, model text, serial_no text,
  purchase_date date, cost numeric(12,2) check (cost >= 0), warranty_until date,
  amc_vendor_id uuid references public.bill_vendors(id) on delete set null, amc_from date, amc_to date, amc_amount numeric(12,2),
  licence_no text, licence_until date,                                    -- lift licence / fire NOC / statutory certificate
  service_every_days int check (service_every_days between 7 and 730), last_service date, next_service date,
  plant_equipment_id uuid unique references public.plant_equipment(id) on delete set null,
  status text not null default 'working' check (status in ('working','repair','standby','retired')),
  photo_path text, notes text, created_at timestamptz not null default now(), updated_at timestamptz
);
alter table public.op_assets enable row level security;
create table if not exists public.op_service (
  id uuid primary key default gen_random_uuid(), asset_id uuid not null references public.op_assets(id) on delete cascade,
  on_date date not null, kind text not null check (kind in ('service','repair','breakdown','amc_visit','inspection','licence','other')),
  vendor_id uuid references public.bill_vendors(id) on delete set null, cost numeric(12,2) not null default 0 check (cost >= 0),
  note text not null, down_hours numeric(6,1), file_path text, by_name text, created_at timestamptz not null default now()
);
alter table public.op_service enable row level security;

-- ---------- 4. inventory ----------
create table if not exists public.op_items (
  id uuid primary key default gen_random_uuid(), code text not null unique, name text not null, name_gu text, category text not null default 'other',
  unit text not null default 'pc', min_level numeric(12,2) not null default 0 check (min_level >= 0), stock numeric(12,2) not null default 0,
  last_rate numeric(12,2), place text, hk_issue boolean not null default false, active boolean not null default true, sort int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.op_items enable row level security;
create table if not exists public.op_moves (
  id uuid primary key default gen_random_uuid(), item_id uuid not null references public.op_items(id) on delete cascade,
  at timestamptz not null default now(), kind text not null check (kind in ('in','out','count')),
  qty numeric(12,2) not null,                                            -- in / out: positive; count: the difference (+/-)
  rate numeric(12,2), stock_after numeric(12,2) not null,
  issued_to text, purpose text, block text, pr_id uuid references public.op_pr(id) on delete set null, note text,
  by_user uuid default auth.uid(), by_name text
);
alter table public.op_moves enable row level security;
create index if not exists op_moves_item on public.op_moves (item_id, at);

-- private files: quotations, asset photos, service reports, delivery photos
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ops', 'ops', false, 10485760, array['image/jpeg','image/png','application/pdf']) on conflict (id) do nothing;
do $$ begin
  create policy ops_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'ops' and (select public.has_permission('ops', 'edit', null)));
exception when duplicate_object then null; end $$;
do $$ begin
  create policy ops_files_read on storage.objects for select to authenticated using (bucket_id = 'ops' and (select public.has_permission('ops', 'view', null)));
exception when duplicate_object then null; end $$;

-- ---------- helpers ----------
create or replace function public.op_name() returns text language sql stable security definer set search_path = public as $$ select coalesce(public.res_my_name(), 'Committee') $$;
create or replace function public.op_role(p_level text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() or public.has_permission('ops', case p_level when 'edit' then 'edit' when 'export' then 'export' else 'view' end, null)
$$;
create or replace function public.op_now() returns timestamp language sql stable as $$ select (now() at time zone 'Asia/Kolkata') $$;
create or replace function public.op_next(p_kind text) returns text language plpgsql security definer set search_path = public as $$
declare f text := case when p_kind in ('AST','ITM') then 'all' else public.hd_fy() end; n int;
begin
  insert into public.op_seq (kind, fy, n) values (p_kind, f, 1) on conflict (kind, fy) do update set n = public.op_seq.n + 1 returning public.op_seq.n into n;
  return case when f = 'all' then format('SS/%s/%s', p_kind, lpad(n::text, 4, '0')) else format('SS/%s/%s/%s', p_kind, f, lpad(n::text, 4, '0')) end;
end $$;
create or replace function public.op_log_add(p_obj text, p_id uuid, p_action text, p_note text) returns void language sql security definer set search_path = public as $$
  insert into public.op_log (by_name, obj, obj_id, action, note) values (public.op_name(), p_obj, p_id, p_action, left(p_note, 500))
$$;
create or replace function public.op_fe(p jsonb) returns void language plpgsql as $$
begin
  if jsonb_array_length(coalesce(p, '[]')) > 0 then
    raise exception '%', (p->0->>'m') using hint = 'bFields', detail = p::text;
  end if;
end $$;
create or replace function public.op_dist(a_lat numeric, a_lng numeric, b_lat numeric, b_lng numeric) returns int language sql immutable as $$
  select case when a_lat is null or b_lat is null then null else round(6371000 * 2 * asin(sqrt(power(sin(radians(b_lat - a_lat) / 2), 2)
         + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng - a_lng) / 2), 2))))::int end
$$;
-- people to tell about stock, reminders and purchases: super admins + everyone whose role can change this module
create or replace function public.op_users() returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct u), '{}') from (
    select a.user_id u from public.acl_assign a where a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
       and public.acl_has(a.user_id, 'ops', 'edit', null)) x
$$;
-- current holders of a committee role (for purchase approval)
create or replace function public.op_role_users(p_roles text[]) returns uuid[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct a.user_id), '{}') from public.acl_assign a
   where a.role_id = any(p_roles) and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
$$;
create or replace function public.op_my_roles(p_user uuid default auth.uid()) returns text[] language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct a.role_id), '{}') from public.acl_assign a
   where a.user_id = p_user and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
$$;
create or replace function public.op_slab_for(p_amount numeric) returns jsonb language sql stable security definer set search_path = public as $$
  select s from public.op_config c, jsonb_array_elements(c.slabs) with ordinality x(s, i)
   where c.id = 1 and (s->>'upto' is null or p_amount <= (s->>'upto')::numeric) order by i limit 1
$$;
-- which role slot this user would fill on this request (null = cannot approve)
create or replace function public.op_approve_slot(r public.op_pr, p_user uuid default auth.uid()) returns text language plpgsql stable security definer set search_path = public as $$
declare roles text[] := array(select jsonb_array_elements_text(r.slab->'roles')); mine text[] := public.op_my_roles(p_user);
        done text[] := array(select x->>'role' from jsonb_array_elements(r.approvals) x); sup boolean;
begin
  if r.status <> 'pending' or r.slab is null then return null; end if;
  if exists (select 1 from jsonb_array_elements(r.approvals) x where x->>'user_id' = p_user::text) then return null; end if;
  sup := exists (select 1 from public.acl_assign a join public.acl_roles ro on ro.id = a.role_id where a.user_id = p_user and ro.is_super and a.revoked_at is null);
  if r.requested_by = p_user and not sup then return null; end if;                -- nobody approves their own request (the super admin may)
  if coalesce((r.slab->>'all')::boolean, false) then
    return coalesce((select x from unnest(roles) x where x = any(mine) and not (x = any(done)) limit 1),
                    case when sup then (select x from unnest(roles) x where not (x = any(done)) limit 1) end);
  end if;
  return coalesce((select x from unnest(roles) x where x = any(mine) limit 1), case when sup then 'super' end);
end $$;

-- ---------- staff app (guard phone) ----------
create or replace function public.op_shift_of(p_staff uuid, p_day date) returns uuid language sql stable security definer set search_path = public as $$
  select case when exists (select 1 from public.op_roster r where r.staff_id = p_staff and r.day = p_day) then (select r.shift_id from public.op_roster r where r.staff_id = p_staff and r.day = p_day)
              when (select s.week_off from public.op_staff s where s.id = p_staff) = extract(dow from p_day) then null
              else (select s.shift_id from public.op_staff s where s.id = p_staff) end
$$;
create or replace function public.op_shift_ts(p_shift uuid, p_day date) returns table (s timestamptz, e timestamptz) language sql stable security definer set search_path = public as $$
  select (p_day + sh.starts) at time zone 'Asia/Kolkata', (p_day + sh.ends + case when sh.ends <= sh.starts then interval '1 day' else interval '0' end) at time zone 'Asia/Kolkata'
    from public.op_shifts sh where sh.id = p_shift
$$;
create or replace function public.op_att_json(s public.op_staff, p_day date) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', s.id, 'name', s.name, 'name_gu', s.name_gu, 'kind', s.kind, 'own_login', s.guard_id is not null, 'role_title', s.role_title,
    'shift', (select jsonb_build_object('id', sh.id, 'name', sh.name, 'starts', to_char(sh.starts, 'HH24:MI'), 'ends', to_char(sh.ends, 'HH24:MI')) from public.op_shifts sh where sh.id = public.op_shift_of(s.id, p_day)),
    'att', (select jsonb_build_object('id', a.id, 'day', a.day, 'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min, 'ot_min', a.ot_min, 'flags', a.flags)
              from public.op_att a where a.staff_id = s.id and (a.day = p_day or (a.out_at is null and a.in_at > now() - interval '20 hours')) order by a.in_at desc nulls last limit 1))
$$;
create or replace function public.op_staff_home() returns json language plpgsql stable security definer set search_path = public as $$
declare g public.guards; d date := public.op_now()::date; sup boolean;
begin
  select * into g from public.guards where id = auth.uid() and active;
  if g.id is null or not public.mod_on('ops') then return json_build_object('on', false); end if;
  sup := g.role in ('hk_supervisor','both');
  return json_build_object('on', true, 'server_now', now(), 'day', d,
    'me', (select public.op_att_json(s, d) from public.op_staff s where s.guard_id = g.id and s.active),
    'kiosk', case when g.role in ('guard','both') then (select coalesce(jsonb_agg(public.op_att_json(s, d) order by s.sort, s.name), '[]') from public.op_staff s where s.active and s.guard_id is null) else '[]'::jsonb end,
    'store', case when sup then jsonb_build_object(
        'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'name_gu', i.name_gu, 'unit', i.unit, 'stock', i.stock, 'low', i.stock < i.min_level) order by i.sort, i.name), '[]') from public.op_items i where i.active and i.hk_issue),
        'workers', (select coalesce(jsonb_agg(w.name order by w.sort, w.name), '[]') from public.hk_workers w where w.active and w.kind = 'regular'),
        'today', (select coalesce(jsonb_agg(jsonb_build_object('item', i.name, 'unit', i.unit, 'qty', m.qty, 'to', m.issued_to, 'at', m.at) order by m.at desc), '[]')
                    from public.op_moves m join public.op_items i on i.id = m.item_id where m.kind = 'out' and m.by_user = auth.uid() and (m.at at time zone 'Asia/Kolkata')::date = d)) end);
end $$;

create or replace function public.op_checkin(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare g public.guards; s public.op_staff; c public.op_config; a public.op_att; d date; nowl timestamp := public.op_now(); sh uuid; st timestamptz; en timestamptz;
        path text := nullif(p->>'photo_path', ''); hash text := nullif(p->>'hash', ''); lat numeric := nullif(p->>'lat', '')::numeric; lng numeric := nullif(p->>'lng', '')::numeric;
        dist int; fl text[] := '{}'; dir text := coalesce(p->>'dir', 'in'); prev_sh uuid;
begin
  select * into g from public.guards where id = auth.uid() and active;
  if g.id is null then raise exception 'Only the staff app can mark attendance.' using hint = 'denied'; end if;
  if not public.mod_on('ops') then raise exception 'Staff attendance is not switched on yet.' using hint = 'opOff'; end if;
  select * into s from public.op_staff where id = (p->>'staff_id')::uuid and active;
  if s.id is null then raise exception 'This person is not on the staff list.' using hint = 'opGone'; end if;
  if s.guard_id is not null and s.guard_id <> g.id then raise exception 'Please check in from your own login.' using hint = 'opNotYou'; end if;
  if path is null or not exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = path and o.name like (auth.uid()::text || '/att/%')
                                   and o.created_at > now() - interval '10 minutes') then
    raise exception 'Take the selfie now with the app camera.' using hint = 'opPhoto';
  end if;
  select * into c from public.op_config where id = 1;
  dist := public.op_dist(c.geo_lat, c.geo_lng, lat, lng);
  if lat is null then fl := fl || 'NO_GPS'::text; elsif dist is not null and dist > c.geo_radius then fl := fl || 'FAR'::text; end if;
  if hash is not null and exists (select 1 from public.op_att x where x.created_at > now() - interval '60 days' and (
        (x.staff_id = s.id and (public.hk_hash_dist(x.in_hash, hash) <= c.photo_bits or public.hk_hash_dist(x.out_hash, hash) <= c.photo_bits))
        or (x.staff_id <> s.id and x.day >= nowl::date - 1 and (public.hk_hash_dist(x.in_hash, hash) <= c.photo_bits or public.hk_hash_dist(x.out_hash, hash) <= c.photo_bits)))) then
    fl := fl || 'SAME_PHOTO'::text;
  end if;
  select * into a from public.op_att where staff_id = s.id and in_at is not null and out_at is null and in_at > now() - interval '20 hours' order by in_at desc limit 1;
  if dir = 'in' then
    if a.id is not null then raise exception 'Already checked in at %. Check out first.', to_char(a.in_at at time zone 'Asia/Kolkata', 'HH12:MI am') using hint = 'opAlreadyIn'; end if;
    d := nowl::date;
    -- which duty is this? yesterday's (a night shift still running or just ended) or today's: the one whose start is nearer
    prev_sh := public.op_shift_of(s.id, d - 1); sh := public.op_shift_of(s.id, d);
    if prev_sh is not null and exists (select 1 from public.op_shifts x where x.id = prev_sh and x.ends <= x.starts) then
      select x.s, x.e into st, en from public.op_shift_ts(prev_sh, d - 1) x;
      if now() < en + interval '2 hours' and (sh is null or abs(extract(epoch from now() - st)) < abs(extract(epoch from now() - (select y.s from public.op_shift_ts(sh, d) y)))) then d := d - 1; end if;
      st := null; en := null;
    end if;
    if exists (select 1 from public.op_att x where x.staff_id = s.id and x.day = d and x.in_at is not null) then
      raise exception 'Attendance for this duty is already marked.' using hint = 'opAlreadyIn';
    end if;
    sh := public.op_shift_of(s.id, d);
    if sh is null then fl := fl || 'OFF_DAY'::text; else select x.s into st from public.op_shift_ts(sh, d) x; end if;
    insert into public.op_att (staff_id, day, shift_id, in_at, in_photo, in_hash, in_lat, in_lng, in_acc, in_dist, in_by, late_min, flags)
    values (s.id, d, sh, now(), path, hash, lat, lng, nullif(p->>'acc', '')::numeric::int, dist, g.id,
            case when st is null then 0 else greatest(0, floor(extract(epoch from now() - st) / 60)::int - c.grace_min) end, fl)
    on conflict (staff_id, day) do update set shift_id = excluded.shift_id, in_at = excluded.in_at, in_photo = excluded.in_photo, in_hash = excluded.in_hash, in_lat = excluded.in_lat,
       in_lng = excluded.in_lng, in_acc = excluded.in_acc, in_dist = excluded.in_dist, in_by = excluded.in_by, late_min = excluded.late_min,
       flags = array(select distinct x from unnest(public.op_att.flags || excluded.flags) x)
    returning * into a;
  elsif dir = 'out' then
    if a.id is null then raise exception 'Not checked in yet. Check in first.' using hint = 'opNotIn'; end if;
    if a.shift_id is not null then select x.e into en from public.op_shift_ts(a.shift_id, a.day) x; end if;
    update public.op_att set out_at = now(), out_photo = path, out_hash = hash, out_lat = lat, out_lng = lng, out_dist = dist, out_by = g.id,
       early_min = case when en is null then 0 else greatest(0, floor(extract(epoch from en - now()) / 60)::int) end,
       ot_min = case when en is null then floor(extract(epoch from now() - a.in_at) / 60)::int   -- off-day duty: all of it is extra
                     when extract(epoch from now() - en) / 60 >= c.ot_after_min then floor(extract(epoch from now() - en) / 60)::int else 0 end,
       flags = array(select distinct x from unnest(flags || fl) x)
     where id = a.id returning * into a;
  else raise exception 'Unknown action.' using hint = 'denied';
  end if;
  return json_build_object('ok', true, 'dir', dir, 'att', row_to_json(a), 'flags', fl, 'name', s.name, 'server_now', now());
end $$;

-- housekeeping supervisor (or an admin) issues stock
create or replace function public.op_move(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare i public.op_items; k text := coalesce(p->>'kind', 'out'); q numeric; e jsonb := '[]'; adm boolean := public.op_role('edit'); after numeric; was_ok boolean; diff numeric;
        sup boolean := exists (select 1 from public.guards where id = auth.uid() and active and role in ('hk_supervisor','both'));
begin
  if not adm and not sup then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if not adm and (k <> 'out' or not public.mod_on('ops')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into i from public.op_items where id = nullif(p->>'item_id', '')::uuid and active for update;
  if i.id is null then e := e || jsonb_build_object('f', 'item_id', 'm', 'Choose an item.'); end if;
  if not adm and i.id is not null and not i.hk_issue then raise exception 'This item is issued by the committee only.' using hint = 'denied'; end if;
  begin q := nullif(p->>'qty', '')::numeric; exception when others then q := null; end;
  if k in ('in','out') and (q is null or q <= 0) then e := e || jsonb_build_object('f', 'qty', 'm', 'Enter a quantity above 0.'); end if;
  if k = 'count' and (q is null or q < 0) then e := e || jsonb_build_object('f', 'qty', 'm', 'Enter the counted stock (0 or more).'); end if;
  if k = 'out' and q is not null and i.id is not null and q > i.stock then e := e || jsonb_build_object('f', 'qty', 'm', format('Only %s %s in stock.', i.stock, i.unit)); end if;
  if k = 'out' and length(trim(coalesce(p->>'issued_to', ''))) < 2 then e := e || jsonb_build_object('f', 'issued_to', 'm', 'Write who received it.'); end if;
  if k = 'count' and length(trim(coalesce(p->>'note', ''))) < 5 then e := e || jsonb_build_object('f', 'note', 'm', 'Write why the stock is corrected (at least 5 letters).'); end if;
  if k not in ('in','out','count') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose in, out or count.'); end if;
  perform public.op_fe(e);
  was_ok := i.stock >= i.min_level;
  diff := case k when 'in' then q when 'out' then -q else q - i.stock end;
  after := i.stock + diff;
  update public.op_items set stock = after, last_rate = case when k = 'in' and nullif(p->>'rate', '') is not null then (p->>'rate')::numeric else last_rate end where id = i.id;
  insert into public.op_moves (item_id, kind, qty, rate, stock_after, issued_to, purpose, block, pr_id, note, by_name)
  values (i.id, k, case when k = 'count' then diff else q end, coalesce(nullif(p->>'rate', '')::numeric, i.last_rate), after, nullif(trim(p->>'issued_to'), ''), nullif(trim(p->>'purpose'), ''),
          nullif(upper(trim(p->>'block')), ''), nullif(p->>'pr_id', '')::uuid, nullif(trim(p->>'note'), ''), public.op_name());
  if was_ok and after < i.min_level then
    perform public.gate_push(null, null, public.op_users(), '📦 Low stock: ' || i.name, format('%s %s left (minimum %s). Please reorder.', after, i.unit, i.min_level),
            '📦 સ્ટોક ઓછો: ' || coalesce(i.name_gu, i.name), format('%s %s બાકી (ઓછામાં ઓછું %s).', after, i.unit, i.min_level), 'ops-stock-' || i.id, 'admin.html');
  end if;
  return json_build_object('ok', true, 'stock', after, 'low', after < i.min_level);
end $$;

-- ---------- committee: attendance ----------
create or replace function public.op_day_status(s public.op_staff, a public.op_att, p_day date, p_shift uuid) returns text language sql stable as $$
  select case when a.status_override is not null then a.status_override
              when a.in_at is not null and p_shift is null then 'X'
              when a.in_at is not null and a.late_min > 0 then 'L'
              when a.in_at is not null then 'P'
              when p_shift is null then 'O'
              when p_day < (now() at time zone 'Asia/Kolkata')::date then 'A'
              else '' end
$$;
create or replace function public.op_att_day(p_day date) returns json language plpgsql stable security definer set search_path = public as $$
declare d date := coalesce(p_day, public.op_now()::date);
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('day', d, 'server_now', now(),
    'rows', (select coalesce(json_agg(r order by r->>'sort_key'), '[]') from (
      select jsonb_build_object('sort_key', lpad(s.sort::text, 4, '0') || s.name, 'staff_id', s.id, 'name', s.name, 'kind', s.kind, 'agency', s.agency, 'role_title', s.role_title,
        'shift', (select sh.name || ' ' || to_char(sh.starts, 'HH24:MI') || '–' || to_char(sh.ends, 'HH24:MI') from public.op_shifts sh where sh.id = public.op_shift_of(s.id, d)),
        'code', public.op_day_status(s, a, d, public.op_shift_of(s.id, d)),
        'att', case when a.id is null then null else jsonb_build_object('id', a.id, 'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min, 'early_min', a.early_min, 'ot_min', a.ot_min,
               'flags', a.flags, 'in_photo', a.in_photo, 'out_photo', a.out_photo, 'in_dist', a.in_dist, 'out_dist', a.out_dist, 'override', a.status_override, 'fix_reason', a.fix_reason, 'fixed_by', a.fixed_by_name) end) r
        from public.op_staff s left join public.op_att a on a.staff_id = s.id and a.day = d where s.active or a.id is not null) x(r)),
    'hk', (select jsonb_build_object('present', h.present, 'taken_at', h.taken_at, 'flags', h.flags, 'required', coalesce(public.setting('hk_required_staff'), '0')::int) from public.hk_attendance_days h where h.day = d));
end $$;

create or replace function public.op_att_fix(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare s public.op_staff; d date; e jsonb := '[]'; i timestamptz; o timestamptz; m text := nullif(p->>'mark', ''); sh uuid; st timestamptz; en timestamptz; c public.op_config;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into s from public.op_staff where id = nullif(p->>'staff_id', '')::uuid;
  select * into c from public.op_config where id = 1;
  begin d := (p->>'day')::date; exception when others then d := null; end;
  begin i := nullif(p->>'in_at', '')::timestamptz; o := nullif(p->>'out_at', '')::timestamptz; exception when others then e := e || jsonb_build_object('f', 'in_at', 'm', 'Enter the times again.'); end;
  if s.id is null then e := e || jsonb_build_object('f', 'staff_id', 'm', 'Choose the person.'); end if;
  if d is null or d > public.op_now()::date then e := e || jsonb_build_object('f', 'day', 'm', 'Choose a date up to today.'); end if;
  if m is not null and m not in ('P','H','A','LV') then e := e || jsonb_build_object('f', 'mark', 'm', 'Choose a valid mark.'); end if;
  if m is null and i is null then e := e || jsonb_build_object('f', 'in_at', 'm', 'Enter the check-in time or choose a mark.'); end if;
  if i is not null and o is not null and o <= i then e := e || jsonb_build_object('f', 'out_at', 'm', 'Check-out must be after check-in.'); end if;
  if length(trim(coalesce(p->>'reason', ''))) < 5 then e := e || jsonb_build_object('f', 'reason', 'm', 'Write the reason for the correction (at least 5 letters).'); end if;
  perform public.op_fe(e);
  sh := public.op_shift_of(s.id, d);
  if sh is not null then select x.s, x.e into st, en from public.op_shift_ts(sh, d) x; end if;
  insert into public.op_att (staff_id, day, shift_id, in_at, out_at, status_override, late_min, early_min, ot_min, flags, fix_reason, fixed_by_name, fixed_at)
  values (s.id, d, sh, i, o, m,
          case when i is null or st is null then 0 else greatest(0, floor(extract(epoch from i - st) / 60)::int - c.grace_min) end,
          case when o is null or en is null then 0 else greatest(0, floor(extract(epoch from en - o) / 60)::int) end,
          case when o is null then 0 when en is null then floor(extract(epoch from o - i) / 60)::int when extract(epoch from o - en) / 60 >= c.ot_after_min then floor(extract(epoch from o - en) / 60)::int else 0 end,
          '{MANUAL}', trim(p->>'reason'), public.op_name(), now())
  on conflict (staff_id, day) do update set in_at = coalesce(excluded.in_at, public.op_att.in_at), out_at = coalesce(excluded.out_at, public.op_att.out_at),
     status_override = excluded.status_override, late_min = case when excluded.in_at is null then public.op_att.late_min else excluded.late_min end,
     early_min = case when excluded.out_at is null then public.op_att.early_min else excluded.early_min end, ot_min = case when excluded.out_at is null then public.op_att.ot_min else excluded.ot_min end,
     flags = array(select distinct x from unnest(public.op_att.flags || '{MANUAL}'::text[]) x), fix_reason = excluded.fix_reason, fixed_by_name = excluded.fixed_by_name, fixed_at = now();
  perform public.op_log_add('att', s.id, 'fix', to_char(d, 'DD-Mon-YYYY') || ': ' || coalesce(m, '') || ' ' || trim(p->>'reason'));
  return json_build_object('ok', true);
end $$;

-- monthly sheet: one row per person, codes per day, totals, amount, and the agency bill for the same month
create or replace function public.op_att_sheet(p_month date) returns json language plpgsql stable security definer set search_path = public as $$
declare m date := date_trunc('month', coalesce(p_month, public.op_now()::date))::date; e date; days date[]; rows jsonb := '[]'; r jsonb; s public.op_staff; dd date; a public.op_att; sh uuid; codes jsonb;
        np numeric; nl int; nh int; na int; nlv int; no_ int; nx int; ot int; late int; amt numeric; nd int; hk_rate numeric; grp jsonb := '[]'; hk_head uuid; req int; v_code text;
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  e := (m + interval '1 month - 1 day')::date; nd := extract(day from e)::int;
  days := array(select g::date from generate_series(m, e, interval '1 day') g);
  for s in select * from public.op_staff x where x.active or exists (select 1 from public.op_att y where y.staff_id = x.id and y.day between m and e) order by x.sort, x.name loop
    codes := '{}'; np := 0; nl := 0; nh := 0; na := 0; nlv := 0; no_ := 0; nx := 0; ot := 0; late := 0;
    foreach dd in array days loop
      select * into a from public.op_att where staff_id = s.id and day = dd;
      sh := public.op_shift_of(s.id, dd);
      v_code := case when dd < coalesce(s.joined_on, (s.created_at at time zone 'Asia/Kolkata')::date) then '' else public.op_day_status(s, a, dd, sh) end;
      codes := codes || jsonb_build_object(to_char(dd, 'YYYY-MM-DD'), v_code);
      case v_code when 'P' then np := np + 1; when 'L' then np := np + 1; nl := nl + 1; when 'H' then nh := nh + 1; when 'A' then na := na + 1; when 'LV' then nlv := nlv + 1; when 'O' then no_ := no_ + 1; when 'X' then nx := nx + 1; else null; end case;
      ot := ot + coalesce(a.ot_min, 0); late := late + coalesce(a.late_min, 0);
    end loop;
    amt := case s.pay_basis when 'month' then greatest(0, s.rate - (na + nlv + 0.5 * nh) * s.leave_deduct + case when s.rate > 0 then nx * round(s.rate / nd, 2) else 0 end)
                            else (np + nx + 0.5 * nh) * s.rate end;
    rows := rows || jsonb_build_object('staff_id', s.id, 'name', s.name, 'kind', s.kind, 'agency', s.agency, 'head_id', s.head_id, 'codes', codes,
      'present', np, 'late', nl, 'half', nh, 'absent', na, 'leave', nlv, 'off', no_, 'extra', nx, 'ot_hours', round(ot / 60.0, 1), 'late_min', late,
      'basis', s.pay_basis, 'rate', s.rate, 'leave_deduct', s.leave_deduct, 'amount', round(amt, 2));
  end loop;
  -- housekeeping from the supervisor's group photo (absent = not ticked that day)
  select id into hk_head from public.bill_heads where code = 'HK';
  hk_rate := coalesce((select hk_rate_day from public.op_config where id = 1), (select rate from public.bill_particulars where head_id = hk_head and active and unit like 'person-day%' order by sort limit 1), 0);
  req := coalesce(public.setting('hk_required_staff'), '0')::int;
  for r in select jsonb_build_object('worker_id', w.id, 'name', w.name, 'kind', 'hk', 'agency', 'Housekeeping agency', 'head_id', hk_head,
             'codes', (select coalesce(jsonb_object_agg(to_char(g::date, 'YYYY-MM-DD'), coalesce((select x.status from public.hk_attendance x where x.worker_id = w.id and x.day = g::date),
                        case when exists (select 1 from public.hk_attendance_days hd where hd.day = g::date) then 'A' else '' end)), '{}') from generate_series(m, e, interval '1 day') g),
             'present', (select count(*) from public.hk_attendance x where x.worker_id = w.id and x.day between m and e and x.status = 'P'),
             'half', (select count(*) from public.hk_attendance x where x.worker_id = w.id and x.day between m and e and x.status = 'H'),
             'basis', 'day', 'rate', hk_rate)
             from public.hk_workers w where w.active or exists (select 1 from public.hk_attendance x where x.worker_id = w.id and x.day between m and e) order by w.kind, w.sort, w.name loop
    rows := rows || (r || jsonb_build_object('amount', round(((r->>'present')::numeric + 0.5 * (r->>'half')::numeric) * hk_rate, 2)));
  end loop;
  -- per bill head: our amount vs the bill(s) entered for this month
  select coalesce(jsonb_agg(jsonb_build_object('head_id', h.id, 'code', h.code, 'name', h.name, 'icon', h.icon,
           'computed', (select coalesce(sum((x->>'amount')::numeric), 0) from jsonb_array_elements(rows) x where x->>'head_id' = h.id::text),
           'billed', (select coalesce(sum(t.total_amount), 0) from public.bill_totals t where t.head_id = h.id and t.bill_month = m and t.status <> 'cancelled'),
           'bills', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'bill_no', t.bill_no, 'total', t.total_amount, 'status', t.status)), '[]') from public.bill_totals t where t.head_id = h.id and t.bill_month = m and t.status <> 'cancelled'))
         order by h.sort), '[]') into grp
    from public.bill_heads h where exists (select 1 from jsonb_array_elements(rows) x where x->>'head_id' = h.id::text);
  return json_build_object('month', m, 'days', to_jsonb(days), 'rows', rows, 'groups', grp, 'hk_rate', hk_rate, 'hk_required', req,
    'hk_short_days', (select count(*) from public.hk_attendance_days h where h.day between m and e and h.present < req));
end $$;

create or replace function public.op_roster_get(p_from date) returns json language plpgsql stable security definer set search_path = public as $$
declare f date := coalesce(p_from, public.op_now()::date); d0 date := f - ((extract(isodow from f)::int) - 1);
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('from', d0, 'days', (select json_agg(g::date) from generate_series(d0, d0 + 6, interval '1 day') g),
    'rows', (select coalesce(json_agg(json_build_object('staff_id', s.id, 'name', s.name, 'default_shift', s.shift_id, 'week_off', s.week_off,
        'cells', (select json_object_agg(to_char(g::date, 'YYYY-MM-DD'), json_build_object('shift', public.op_shift_of(s.id, g::date),
                    'override', exists (select 1 from public.op_roster r where r.staff_id = s.id and r.day = g::date))) from generate_series(d0, d0 + 6, interval '1 day') g)) order by s.sort, s.name), '[]')
        from public.op_staff s where s.active));
end $$;
create or replace function public.op_roster_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare c jsonb; k text; v text; n int := 0; d0 date; src date;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p ? 'copy_from' then                                       -- copy one week's roster onto the next week
    src := (p->>'copy_from')::date; d0 := (p->>'to')::date;
    delete from public.op_roster where day between d0 and d0 + 6;
    insert into public.op_roster (staff_id, day, shift_id) select r.staff_id, r.day + (d0 - src), r.shift_id from public.op_roster r where r.day between src and src + 6;
    get diagnostics n = row_count;
    perform public.op_log_add('roster', null, 'copy', to_char(src, 'DD-Mon') || ' → ' || to_char(d0, 'DD-Mon'));
    return json_build_object('ok', true, 'n', n);
  end if;
  for c in select * from jsonb_array_elements(coalesce(p->'rows', '[]')) loop
    for k, v in select * from jsonb_each_text(coalesce(c->'cells', '{}')) loop
      delete from public.op_roster where staff_id = (c->>'staff_id')::uuid and day = k::date;
      if v = 'off' then insert into public.op_roster values ((c->>'staff_id')::uuid, k::date, null); n := n + 1;
      elsif v <> '' then insert into public.op_roster values ((c->>'staff_id')::uuid, k::date, v::uuid); n := n + 1; end if;
    end loop;
  end loop;
  perform public.op_log_add('roster', null, 'save', n || ' change(s)');
  return json_build_object('ok', true, 'n', n);
end $$;

create or replace function public.op_staff_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; sid uuid := nullif(p->>'id', '')::uuid; r public.op_staff;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then e := e || jsonb_build_object('f', 'name', 'm', 'Write the name.'); end if;
  if coalesce(p->>'kind', '') not in ('guard','society') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose guard or society staff.'); end if;
  if coalesce(p->>'pay_basis', 'month') not in ('month','day','shift') then e := e || jsonb_build_object('f', 'pay_basis', 'm', 'Choose how they are paid.'); end if;
  if coalesce(nullif(p->>'rate', '')::numeric, 0) < 0 then e := e || jsonb_build_object('f', 'rate', 'm', 'Rate cannot be below 0.'); end if;
  if nullif(p->>'guard_id', '') is not null and exists (select 1 from public.op_staff x where x.guard_id = (p->>'guard_id')::uuid and x.id is distinct from sid) then
    e := e || jsonb_build_object('f', 'guard_id', 'm', 'This login is already linked to another person.'); end if;
  if nullif(p->>'phone_last4', '') is not null and (p->>'phone_last4') !~ '^[0-9]{4}$' then e := e || jsonb_build_object('f', 'phone_last4', 'm', 'Write only the last 4 digits.'); end if;
  if nullif(p->>'week_off', '') is not null and (p->>'week_off')::int not between 0 and 6 then e := e || jsonb_build_object('f', 'week_off', 'm', 'Choose a day.'); end if;
  perform public.op_fe(e);
  if sid is null then
    insert into public.op_staff (name) values (trim(p->>'name')) returning * into r; sid := r.id;
  end if;
  update public.op_staff set name = trim(p->>'name'), name_gu = nullif(trim(p->>'name_gu'), ''), kind = p->>'kind', guard_id = nullif(p->>'guard_id', '')::uuid,
     head_id = nullif(p->>'head_id', '')::uuid, agency = nullif(trim(p->>'agency'), ''), role_title = nullif(trim(p->>'role_title'), ''), phone_last4 = nullif(p->>'phone_last4', ''),
     shift_id = nullif(p->>'shift_id', '')::uuid, week_off = nullif(p->>'week_off', '')::smallint, pay_basis = coalesce(nullif(p->>'pay_basis', ''), 'month'),
     rate = coalesce(nullif(p->>'rate', '')::numeric, 0), leave_deduct = coalesce(nullif(p->>'leave_deduct', '')::numeric, 0), joined_on = nullif(p->>'joined_on', '')::date,
     active = coalesce((p->>'active')::boolean, true), sort = coalesce(nullif(p->>'sort', '')::int, sort)
   where id = sid;
  perform public.op_log_add('staff', sid, case when p ? 'id' then 'edit' else 'add' end, trim(p->>'name'));
  return json_build_object('ok', true, 'id', sid);
end $$;
create or replace function public.op_shift_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; sid uuid := nullif(p->>'id', '')::uuid; a time; b time;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  begin a := (p->>'starts')::time; b := (p->>'ends')::time; exception when others then a := null; end;
  if length(trim(coalesce(p->>'name', ''))) < 2 then e := e || jsonb_build_object('f', 'name', 'm', 'Name the shift.'); end if;
  if a is null then e := e || jsonb_build_object('f', 'starts', 'm', 'Enter start and end times.'); elsif a = b then e := e || jsonb_build_object('f', 'ends', 'm', 'End must differ from start.'); end if;
  perform public.op_fe(e);
  if sid is null then insert into public.op_shifts (name, starts, ends, sort) values (trim(p->>'name'), a, b, coalesce(nullif(p->>'sort', '')::int, 9)) returning id into sid;
  else update public.op_shifts set name = trim(p->>'name'), starts = a, ends = b, active = coalesce((p->>'active')::boolean, true) where id = sid; end if;
  return json_build_object('ok', true, 'id', sid);
end $$;

-- ---------- committee: vendors ----------
create or replace function public.op_vendor_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; vid uuid := nullif(p->>'id', '')::uuid; ba text := nullif(regexp_replace(coalesce(p->>'bank_account', ''), '\s', '', 'g'), '');
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then e := e || jsonb_build_object('f', 'name', 'm', 'Write the vendor name.'); end if;
  if nullif(trim(p->>'gstin'), '') is not null and upper(trim(p->>'gstin')) !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$' then e := e || jsonb_build_object('f', 'gstin', 'm', 'GSTIN has 15 characters, e.g. 24ABCDE1234F1Z5.'); end if;
  if nullif(trim(p->>'pan'), '') is not null and upper(trim(p->>'pan')) !~ '^[A-Z]{5}[0-9]{4}[A-Z]$' then e := e || jsonb_build_object('f', 'pan', 'm', 'PAN has 10 characters, e.g. ABCDE1234F.'); end if;
  if nullif(trim(p->>'bank_ifsc'), '') is not null and upper(trim(p->>'bank_ifsc')) !~ '^[A-Z]{4}0[A-Z0-9]{6}$' then e := e || jsonb_build_object('f', 'bank_ifsc', 'm', 'IFSC has 11 characters, e.g. SBIN0001234.'); end if;
  if ba is not null and ba !~ '^[0-9]{6,18}$' then e := e || jsonb_build_object('f', 'bank_account', 'm', 'Account number: 6 to 18 digits.'); end if;
  if nullif(trim(p->>'phone'), '') is not null and regexp_replace(p->>'phone', '\D', '', 'g') !~ '^(91)?[6-9][0-9]{9}$' then e := e || jsonb_build_object('f', 'phone', 'm', 'Enter a 10-digit mobile number.'); end if;
  if nullif(trim(p->>'email'), '') is not null and trim(p->>'email') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then e := e || jsonb_build_object('f', 'email', 'm', 'Enter a valid email.'); end if;
  if nullif(p->>'contract_to', '') is not null and nullif(p->>'contract_from', '') is not null and (p->>'contract_to')::date < (p->>'contract_from')::date then e := e || jsonb_build_object('f', 'contract_to', 'm', 'Contract end must be after the start.'); end if;
  if nullif(p->>'amc_to', '') is not null and nullif(p->>'amc_from', '') is not null and (p->>'amc_to')::date < (p->>'amc_from')::date then e := e || jsonb_build_object('f', 'amc_to', 'm', 'AMC end must be after the start.'); end if;
  if exists (select 1 from public.bill_vendors v where lower(v.name) = lower(trim(p->>'name')) and v.id is distinct from vid) then e := e || jsonb_build_object('f', 'name', 'm', 'A vendor with this name already exists.'); end if;
  perform public.op_fe(e);
  if vid is null then insert into public.bill_vendors (name) values (trim(p->>'name')) returning id into vid; end if;
  update public.bill_vendors set name = trim(p->>'name'), head_id = nullif(p->>'head_id', '')::uuid, phone = nullif(regexp_replace(coalesce(p->>'phone', ''), '\D', '', 'g'), ''),
     gstin = nullif(upper(trim(p->>'gstin')), ''), pan = nullif(upper(trim(p->>'pan')), ''), address = nullif(trim(p->>'address'), ''), notes = nullif(trim(p->>'notes'), ''),
     category = nullif(trim(p->>'category'), ''), services = nullif(trim(p->>'services'), ''), email = nullif(lower(trim(p->>'email')), ''), contact_name = nullif(trim(p->>'contact_name'), ''),
     bank_name = nullif(trim(p->>'bank_name'), ''), bank_ifsc = nullif(upper(trim(p->>'bank_ifsc')), ''), bank_holder = nullif(trim(p->>'bank_holder'), ''),
     bank_account = case when p ? 'bank_account' and coalesce(p->>'bank_account', '') <> '' then ba else bank_account end,       -- empty keeps the saved number
     contract_from = nullif(p->>'contract_from', '')::date, contract_to = nullif(p->>'contract_to', '')::date, amc_from = nullif(p->>'amc_from', '')::date, amc_to = nullif(p->>'amc_to', '')::date,
     amc_amount = nullif(p->>'amc_amount', '')::numeric, active = coalesce((p->>'active')::boolean, true)
   where id = vid;
  perform public.op_log_add('vendor', vid, case when p ? 'id' then 'edit' else 'add' end, trim(p->>'name'));
  return json_build_object('ok', true, 'id', vid);
end $$;
create or replace function public.op_vendor_bank(p_id uuid, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare v public.bill_vendors;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Write why you need the full account number.' using hint = 'bFields', detail = '[{"f":"reason","m":"Write why you need the full account number."}]'; end if;
  select * into v from public.bill_vendors where id = p_id;
  perform public.op_log_add('vendor', p_id, 'show_bank', trim(p_reason));
  return json_build_object('bank_account', v.bank_account);
end $$;

-- ---------- committee: purchase requests ----------
create or replace function public.op_pr_json(r public.op_pr) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(r) - 'requested_by' || jsonb_build_object('mine', r.requested_by = auth.uid(),
    'head', (select h.name from public.bill_heads h where h.id = r.head_id),
    'quotes', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'vendor_id', q.vendor_id, 'vendor', v.name, 'amount', q.amount, 'gst', q.gst, 'total', q.total, 'valid_till', q.valid_till,
                 'delivery_days', q.delivery_days, 'note', q.note, 'file_path', q.file_path, 'chosen', q.chosen) order by q.total), '[]') from public.op_quotes q join public.bill_vendors v on v.id = q.vendor_id where q.pr_id = r.id),
    'my_slot', public.op_approve_slot(r), 'bill_status', (select b.status from public.bills b where b.id = r.bill_id),
    'paid', exists (select 1 from public.bills b where b.id = r.bill_id and b.status = 'paid'),
    'waiting_for', case when r.status = 'pending' then (select coalesce(jsonb_agg(x), '[]') from jsonb_array_elements_text(r.slab->'roles') x
                     where not coalesce((r.slab->>'all')::boolean, false) and jsonb_array_length(r.approvals) < coalesce((r.slab->>'need')::int, 1)
                        or coalesce((r.slab->>'all')::boolean, false) and not exists (select 1 from jsonb_array_elements(r.approvals) a where a->>'role' = x)) end)
$$;
create or replace function public.op_pr_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; rid uuid := nullif(p->>'id', '')::uuid; r public.op_pr; it jsonb; est numeric := 0; v_items jsonb := '[]'; i int := 0;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if rid is not null then select * into r from public.op_pr where id = rid for update;
    if r.id is null then raise exception 'Not found.' using hint = 'opGone'; end if;
    if r.status <> 'draft' then raise exception 'Only a draft can be changed.' using hint = 'opLocked'; end if;
  end if;
  if length(trim(coalesce(p->>'title', ''))) < 4 then e := e || jsonb_build_object('f', 'title', 'm', 'Write what is needed (at least 4 letters).'); end if;
  if coalesce(p->>'kind', '') not in ('goods','service') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose goods or service.'); end if;
  if nullif(p->>'head_id', '') is null then e := e || jsonb_build_object('f', 'head_id', 'm', 'Choose the expense head (it decides where the bill goes).'); end if;
  for it in select * from jsonb_array_elements(coalesce(p->'items', '[]')) loop
    i := i + 1;
    if length(trim(coalesce(it->>'name', ''))) < 2 or coalesce(nullif(it->>'qty', '')::numeric, 0) <= 0 then
      e := e || jsonb_build_object('f', 'items', 'm', format('Line %s: write the item and a quantity above 0.', i)); exit;
    end if;
    v_items := v_items || jsonb_build_object('name', trim(it->>'name'), 'qty', (it->>'qty')::numeric, 'unit', coalesce(nullif(trim(it->>'unit'), ''), 'nos'), 'rate', coalesce(nullif(it->>'rate', '')::numeric, 0));
    est := est + (it->>'qty')::numeric * coalesce(nullif(it->>'rate', '')::numeric, 0);
  end loop;
  if jsonb_array_length(v_items) = 0 and not e @> '[{"f":"items"}]' then e := e || jsonb_build_object('f', 'items', 'm', 'Add at least one line.'); end if;
  if nullif(p->>'need_by', '') is not null and (p->>'need_by')::date < public.op_now()::date then e := e || jsonb_build_object('f', 'need_by', 'm', 'Needed-by date cannot be in the past.'); end if;
  perform public.op_fe(e);
  if rid is null then insert into public.op_pr (no, title, requested_by_name) values (public.op_next('PR'), trim(p->>'title'), public.op_name()) returning id into rid; end if;
  update public.op_pr set kind = p->>'kind', title = trim(p->>'title'), details = nullif(trim(p->>'details'), ''), head_id = (p->>'head_id')::uuid, items = v_items,
     est_amount = coalesce(nullif(p->>'est_amount', '')::numeric, est), need_by = nullif(p->>'need_by', '')::date, quotes_skip = nullif(trim(p->>'quotes_skip'), ''), updated_at = now()
   where id = rid returning * into r;
  perform public.op_log_add('pr', rid, case when p ? 'id' then 'edit' else 'add' end, r.no);
  return public.op_pr_json(r)::json;
end $$;
create or replace function public.op_quote_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; r public.op_pr; qid uuid := nullif(p->>'id', '')::uuid;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into r from public.op_pr where id = nullif(p->>'pr_id', '')::uuid for update;
  if r.id is null then raise exception 'Not found.' using hint = 'opGone'; end if;
  if r.status <> 'draft' then raise exception 'Quotations can be changed only while the request is a draft.' using hint = 'opLocked'; end if;
  if p ? 'delete' then delete from public.op_quotes where id = qid and pr_id = r.id; return public.op_pr_json(r)::json; end if;
  if p ? 'choose' then
    update public.op_quotes set chosen = false where pr_id = r.id;
    update public.op_quotes set chosen = true where id = qid and pr_id = r.id;
    perform public.op_log_add('pr', r.id, 'choose', (select v.name from public.op_quotes q join public.bill_vendors v on v.id = q.vendor_id where q.id = qid));
    return public.op_pr_json(r)::json;
  end if;
  if nullif(p->>'vendor_id', '') is null or not exists (select 1 from public.bill_vendors v where v.id = (p->>'vendor_id')::uuid) then e := e || jsonb_build_object('f', 'vendor_id', 'm', 'Choose the vendor (add new vendors in the Vendors tab).'); end if;
  if coalesce(nullif(p->>'amount', '')::numeric, 0) <= 0 then e := e || jsonb_build_object('f', 'amount', 'm', 'Enter the quoted amount before GST.'); end if;
  if coalesce(nullif(p->>'gst', '')::numeric, 0) < 0 then e := e || jsonb_build_object('f', 'gst', 'm', 'GST cannot be below 0.'); end if;
  if qid is null and exists (select 1 from public.op_quotes q where q.pr_id = r.id and q.vendor_id = nullif(p->>'vendor_id', '')::uuid) then e := e || jsonb_build_object('f', 'vendor_id', 'm', 'This vendor already has a quotation here – edit it instead.'); end if;
  perform public.op_fe(e);
  if qid is null then
    insert into public.op_quotes (pr_id, vendor_id, amount, gst, valid_till, delivery_days, note, file_path)
    values (r.id, (p->>'vendor_id')::uuid, (p->>'amount')::numeric, coalesce(nullif(p->>'gst', '')::numeric, 0), nullif(p->>'valid_till', '')::date, nullif(p->>'delivery_days', '')::int, nullif(trim(p->>'note'), ''), nullif(p->>'file_path', ''));
  else
    update public.op_quotes set vendor_id = (p->>'vendor_id')::uuid, amount = (p->>'amount')::numeric, gst = coalesce(nullif(p->>'gst', '')::numeric, 0), valid_till = nullif(p->>'valid_till', '')::date,
       delivery_days = nullif(p->>'delivery_days', '')::int, note = nullif(trim(p->>'note'), ''), file_path = coalesce(nullif(p->>'file_path', ''), file_path) where id = qid and pr_id = r.id;
  end if;
  return public.op_pr_json(r)::json;
end $$;

create or replace function public.op_pr_act(p_id uuid, p_action text, p jsonb default '{}') returns json language plpgsql security definer set search_path = public as $$
declare r public.op_pr; c public.op_config; e jsonb := '[]'; nq int; ch public.op_quotes; amt numeric; sl jsonb; slot text; done boolean; note text := nullif(trim(coalesce(p->>'note', '')), '');
        part uuid; bid uuid; ln jsonb; vname text; users uuid[];
begin
  select * into r from public.op_pr where id = p_id for update;
  if r.id is null then raise exception 'Not found.' using hint = 'opGone'; end if;
  select * into c from public.op_config where id = 1;
  if p_action = 'approve' or p_action = 'reject' or p_action = 'return' then
    slot := public.op_approve_slot(r);
    if slot is null then raise exception 'You cannot approve this request (it needs %, and nobody approves their own request).', (select string_agg(initcap(x), ' / ') from jsonb_array_elements_text(r.slab->'roles') x) using hint = 'opNotApprover'; end if;
  elsif not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied';
  end if;

  if p_action = 'submit' then
    if r.status <> 'draft' then raise exception 'Only a draft can be sent for approval.' using hint = 'opLocked'; end if;
    select count(*) into nq from public.op_quotes where pr_id = r.id;
    select * into ch from public.op_quotes where pr_id = r.id and chosen;
    amt := coalesce(ch.total, r.est_amount);
    if nq = 0 and length(coalesce(r.quotes_skip, '')) < 10 then e := e || jsonb_build_object('f', 'quotes', 'm', 'Attach at least one quotation or bill.'); end if;
    if amt > c.quotes_over and nq < c.quotes_need and length(coalesce(r.quotes_skip, '')) < 10 then
      e := e || jsonb_build_object('f', 'quotes', 'm', format('Above ₹%s, %s quotations are needed (you have %s). Or write the reason in "Why fewer quotations" (at least 10 letters).', to_char(c.quotes_over, 'FM99,99,99,990'), c.quotes_need, nq)); end if;
    if nq > 0 and ch.id is null then e := e || jsonb_build_object('f', 'chosen', 'm', 'Choose the quotation to go ahead with.'); end if;
    if amt <= 0 then e := e || jsonb_build_object('f', 'est_amount', 'm', 'Enter the estimated amount.'); end if;
    perform public.op_fe(e);
    sl := public.op_slab_for(amt);
    update public.op_pr set status = 'pending', slab = sl, amount = amt, approvals = '[]', reason = null, updated_at = now() where id = r.id returning * into r;
    users := public.op_role_users(array(select jsonb_array_elements_text(sl->'roles')));
    perform public.gate_push(null, null, array(select u from unnest(users) u where u <> auth.uid()), '🛒 Purchase to approve: ' || r.title, r.no || ' · ₹' || to_char(amt, 'FM99,99,99,990') || ' · requested by ' || coalesce(r.requested_by_name, ''),
            '🛒 ખરીદી મંજૂરી: ' || r.title, r.no || ' · ₹' || to_char(amt, 'FM99,99,99,990'), 'ops-pr-' || r.id, 'admin.html');
  elsif p_action = 'approve' then
    update public.op_pr set approvals = approvals || jsonb_build_array(jsonb_build_object('user_id', auth.uid(), 'name', public.op_name(), 'role', slot, 'at', now(), 'note', note)), updated_at = now()
     where id = r.id returning * into r;
    done := case when coalesce((r.slab->>'all')::boolean, false)
                 then not exists (select 1 from jsonb_array_elements_text(r.slab->'roles') x where not exists (select 1 from jsonb_array_elements(r.approvals) a where a->>'role' = x or (a->>'role' = 'super' and false)))
                 else jsonb_array_length(r.approvals) >= coalesce((r.slab->>'need')::int, 1) end;
    if done then
      update public.op_pr set status = 'approved' where id = r.id returning * into r;
      perform public.gate_push(null, null, array[r.requested_by], '✅ Purchase approved: ' || r.title, r.no || ' – you can issue the purchase order now.', '✅ ખરીદી મંજૂર: ' || r.title, r.no, 'ops-pr-' || r.id, 'admin.html');
    end if;
  elsif p_action in ('reject','return') then
    if length(coalesce(note, '')) < 5 then raise exception 'Write the reason (at least 5 letters).' using hint = 'bFields', detail = '[{"f":"note","m":"Write the reason (at least 5 letters)."}]'; end if;
    update public.op_pr set status = case when p_action = 'reject' then 'rejected' else 'draft' end, reason = note, approvals = case when p_action = 'return' then '[]'::jsonb else approvals end, updated_at = now()
     where id = r.id returning * into r;
    perform public.gate_push(null, null, array[r.requested_by], case when p_action = 'reject' then '❌ Purchase rejected: ' else '↩️ Purchase sent back: ' end || r.title, note,
            case when p_action = 'reject' then '❌ ખરીદી નામંજૂર: ' else '↩️ ખરીદી પાછી મોકલી: ' end || r.title, note, 'ops-pr-' || r.id, 'admin.html');
  elsif p_action = 'cancel' then
    if r.status not in ('draft','pending','approved','ordered','rejected') then raise exception 'This request can no longer be cancelled.' using hint = 'opLocked'; end if;
    if length(coalesce(note, '')) < 5 then raise exception 'Write the reason (at least 5 letters).' using hint = 'bFields', detail = '[{"f":"note","m":"Write the reason (at least 5 letters)."}]'; end if;
    update public.op_pr set status = 'cancelled', reason = note, updated_at = now() where id = r.id returning * into r;
  elsif p_action = 'order' then
    if r.status <> 'approved' then raise exception 'Only an approved request gets a purchase order.' using hint = 'opLocked'; end if;
    select * into ch from public.op_quotes where pr_id = r.id and chosen;
    if ch.id is null then e := e || jsonb_build_object('f', 'chosen', 'm', 'Choose the quotation first (send the request back to draft to change it).'); end if;
    if nullif(p->>'delivery_by', '') is not null and (p->>'delivery_by')::date < public.op_now()::date then e := e || jsonb_build_object('f', 'delivery_by', 'm', 'Delivery date cannot be in the past.'); end if;
    perform public.op_fe(e);
    select name into vname from public.bill_vendors where id = ch.vendor_id;
    update public.op_pr set status = 'ordered', po_date = public.op_now()::date, po_at = now(), po_terms = coalesce(nullif(trim(p->>'terms'), ''), c.po_terms),
       delivery_by = nullif(p->>'delivery_by', '')::date, po_no = public.app_take_no('PO', 'OUT', r.id, null, vname || ' · ' || r.title), updated_at = now()
     where id = r.id returning * into r;
  elsif p_action = 'receive' then
    if r.status <> 'ordered' then raise exception 'Only an ordered purchase can be received.' using hint = 'opLocked'; end if;
    if nullif(p->>'received_on', '') is null or (p->>'received_on')::date > public.op_now()::date or (p->>'received_on')::date < r.po_date then
      e := e || jsonb_build_object('f', 'received_on', 'm', 'Choose the date it was received (between the PO date and today).'); end if;
    if length(trim(coalesce(p->>'note', ''))) < 3 then e := e || jsonb_build_object('f', 'note', 'm', 'Write what was received / the work done.'); end if;
    perform public.op_fe(e);
    update public.op_pr set status = 'received', received_on = (p->>'received_on')::date, received_note = trim(p->>'note'), received_by_name = public.op_name(),
       received_photo = nullif(p->>'photo', ''), grn_no = public.app_take_no('PO', 'IN', r.id, null, coalesce(r.po_no, '') || ' · received'), updated_at = now()
     where id = r.id returning * into r;
    for ln in select * from jsonb_array_elements(coalesce(p->'stock', '[]')) loop     -- goods that go into the store
      if nullif(ln->>'item_id', '') is not null and coalesce(nullif(ln->>'qty', '')::numeric, 0) > 0 then
        perform public.op_move(jsonb_build_object('kind', 'in', 'item_id', ln->>'item_id', 'qty', ln->>'qty', 'rate', ln->>'rate', 'pr_id', r.id, 'note', coalesce(r.po_no, r.no)));
      end if;
    end loop;
  elsif p_action = 'bill' then
    if r.status <> 'received' then raise exception 'Mark it received before making the bill.' using hint = 'opLocked'; end if;
    if length(trim(coalesce(p->>'bill_no', ''))) < 1 then e := e || jsonb_build_object('f', 'bill_no', 'm', 'Write the vendor''s bill number.'); end if;
    if nullif(p->>'bill_date', '') is null or (p->>'bill_date')::date > public.op_now()::date then e := e || jsonb_build_object('f', 'bill_date', 'm', 'Choose the bill date (today or earlier).'); end if;
    perform public.op_fe(e);
    select * into ch from public.op_quotes where pr_id = r.id and chosen;
    select id into part from public.bill_particulars where head_id = r.head_id and name = 'Purchase order (as per PO)' limit 1;
    if part is null then insert into public.bill_particulars (head_id, name, unit, rate, notes, sort) values (r.head_id, 'Purchase order (as per PO)', 'PO', 0, 'Used for bills made from purchase orders: the amount is the approved PO amount.', 99) returning id into part;
    else update public.bill_particulars set active = true where id = part; end if;
    insert into public.bills (head_id, vendor_id, bill_month, bill_no, bill_date, gst_amount, notes, file_path, pr_id)
    values (r.head_id, ch.vendor_id, date_trunc('month', r.received_on)::date, trim(p->>'bill_no'), (p->>'bill_date')::date, coalesce(nullif(p->>'gst', '')::numeric, ch.gst),
            r.po_no || ' · ' || r.title, nullif(p->>'file_path', ''), r.id) returning id into bid;
    insert into public.bill_lines (bill_id, particular_id, qty, extra_amount, extra_reason, note, work_date)
    values (bid, part, 1, coalesce(nullif(p->>'amount', '')::numeric, ch.amount), 'As per ' || r.po_no, r.title, r.received_on);
    update public.op_pr set status = 'billed', bill_id = bid, updated_at = now() where id = r.id returning * into r;
  else raise exception 'Unknown action.' using hint = 'denied';
  end if;
  perform public.op_log_add('pr', r.id, p_action, coalesce(note, r.no));
  return public.op_pr_json(r)::json;
end $$;

-- ---------- committee: assets ----------
create or replace function public.op_asset_json(a public.op_assets) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(a) || jsonb_build_object('amc_vendor', (select v.name from public.bill_vendors v where v.id = a.amc_vendor_id),
    'due', (select coalesce(jsonb_agg(jsonb_build_object('k', k, 'on', d, 'days', d - public.op_now()::date) order by d), '[]') from (values ('amc', a.amc_to), ('warranty', a.warranty_until), ('licence', a.licence_until), ('service', a.next_service)) x(k, d)
             where d is not null and d - public.op_now()::date <= 30),
    'service_cost', (select coalesce(sum(s.cost), 0) from public.op_service s where s.asset_id = a.id))
$$;
create or replace function public.op_asset_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; aid uuid := nullif(p->>'id', '')::uuid; a public.op_assets; cats text[] := array(select x->>0 from public.op_config c, jsonb_array_elements(c.asset_cats) x where c.id = 1);
        pd date := nullif(p->>'purchase_date', '')::date;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then e := e || jsonb_build_object('f', 'name', 'm', 'Write the asset name.'); end if;
  if not (coalesce(p->>'category', '') = any(cats)) then e := e || jsonb_build_object('f', 'category', 'm', 'Choose the category.'); end if;
  if length(trim(coalesce(p->>'location', ''))) < 2 then e := e || jsonb_build_object('f', 'location', 'm', 'Write where it is, e.g. E block lift room.'); end if;
  if pd is not null and pd > public.op_now()::date then e := e || jsonb_build_object('f', 'purchase_date', 'm', 'Purchase date cannot be in the future.'); end if;
  if pd is not null and nullif(p->>'warranty_until', '') is not null and (p->>'warranty_until')::date < pd then e := e || jsonb_build_object('f', 'warranty_until', 'm', 'Warranty must end after the purchase date.'); end if;
  if nullif(p->>'amc_to', '') is not null and nullif(p->>'amc_from', '') is not null and (p->>'amc_to')::date < (p->>'amc_from')::date then e := e || jsonb_build_object('f', 'amc_to', 'm', 'AMC end must be after the start.'); end if;
  if nullif(p->>'amc_to', '') is not null and nullif(p->>'amc_vendor_id', '') is null then e := e || jsonb_build_object('f', 'amc_vendor_id', 'm', 'Choose the AMC vendor.'); end if;
  if coalesce(nullif(p->>'cost', '')::numeric, 0) < 0 then e := e || jsonb_build_object('f', 'cost', 'm', 'Cost cannot be below 0.'); end if;
  if coalesce(p->>'status', 'working') not in ('working','repair','standby','retired') then e := e || jsonb_build_object('f', 'status', 'm', 'Choose the status.'); end if;
  if nullif(p->>'service_every_days', '') is not null and (p->>'service_every_days')::int not between 7 and 730 then e := e || jsonb_build_object('f', 'service_every_days', 'm', 'Service every 7 to 730 days.'); end if;
  perform public.op_fe(e);
  if aid is null then insert into public.op_assets (code, name, category, location) values (public.op_next('AST'), trim(p->>'name'), p->>'category', trim(p->>'location')) returning id into aid; end if;
  update public.op_assets set name = trim(p->>'name'), category = p->>'category', block = nullif(upper(trim(p->>'block')), ''), location = trim(p->>'location'), make = nullif(trim(p->>'make'), ''),
     model = nullif(trim(p->>'model'), ''), serial_no = nullif(trim(p->>'serial_no'), ''), purchase_date = pd, cost = nullif(p->>'cost', '')::numeric, warranty_until = nullif(p->>'warranty_until', '')::date,
     amc_vendor_id = nullif(p->>'amc_vendor_id', '')::uuid, amc_from = nullif(p->>'amc_from', '')::date, amc_to = nullif(p->>'amc_to', '')::date, amc_amount = nullif(p->>'amc_amount', '')::numeric,
     licence_no = nullif(trim(p->>'licence_no'), ''), licence_until = nullif(p->>'licence_until', '')::date, service_every_days = nullif(p->>'service_every_days', '')::int,
     next_service = case when nullif(p->>'service_every_days', '') is null then null else coalesce(last_service, public.op_now()::date) + (p->>'service_every_days')::int end,
     status = coalesce(nullif(p->>'status', ''), 'working'), photo_path = coalesce(nullif(p->>'photo_path', ''), photo_path), notes = nullif(trim(p->>'notes'), ''), updated_at = now()
   where id = aid returning * into a;
  perform public.op_log_add('asset', aid, case when p ? 'id' then 'edit' else 'add' end, a.code || ' ' || a.name);
  return public.op_asset_json(a)::json;
end $$;
create or replace function public.op_service_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; a public.op_assets; d date := nullif(p->>'on_date', '')::date;
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into a from public.op_assets where id = nullif(p->>'asset_id', '')::uuid for update;
  if a.id is null then raise exception 'Not found.' using hint = 'opGone'; end if;
  if d is null or d > public.op_now()::date then e := e || jsonb_build_object('f', 'on_date', 'm', 'Choose the date (today or earlier).'); end if;
  if coalesce(p->>'kind', '') not in ('service','repair','breakdown','amc_visit','inspection','licence','other') then e := e || jsonb_build_object('f', 'kind', 'm', 'Choose what was done.'); end if;
  if length(trim(coalesce(p->>'note', ''))) < 5 then e := e || jsonb_build_object('f', 'note', 'm', 'Write what was done (at least 5 letters).'); end if;
  if coalesce(nullif(p->>'cost', '')::numeric, 0) < 0 then e := e || jsonb_build_object('f', 'cost', 'm', 'Cost cannot be below 0.'); end if;
  if p->>'kind' = 'licence' and nullif(p->>'licence_until', '') is null then e := e || jsonb_build_object('f', 'licence_until', 'm', 'Enter the new licence / certificate expiry date.'); end if;
  perform public.op_fe(e);
  insert into public.op_service (asset_id, on_date, kind, vendor_id, cost, note, down_hours, file_path, by_name)
  values (a.id, d, p->>'kind', nullif(p->>'vendor_id', '')::uuid, coalesce(nullif(p->>'cost', '')::numeric, 0), trim(p->>'note'), nullif(p->>'down_hours', '')::numeric, nullif(p->>'file_path', ''), public.op_name());
  update public.op_assets set
     last_service = case when p->>'kind' in ('service','amc_visit','inspection') then greatest(coalesce(last_service, d), d) else last_service end,
     next_service = case when service_every_days is not null and p->>'kind' in ('service','amc_visit','inspection') then greatest(coalesce(last_service, d), d) + service_every_days else next_service end,
     licence_until = case when p->>'kind' = 'licence' then (p->>'licence_until')::date else licence_until end,
     status = coalesce(nullif(p->>'new_status', ''), status), updated_at = now()
   where id = a.id returning * into a;
  perform public.op_log_add('asset', a.id, 'service', p->>'kind' || ': ' || trim(p->>'note'));
  return public.op_asset_json(a)::json;
end $$;
create or replace function public.op_asset_get(p_id uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare a public.op_assets;
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into a from public.op_assets where id = p_id or qr_token = p_id::text;
  if a.id is null then raise exception 'Not found.' using hint = 'opGone'; end if;
  return (public.op_asset_json(a) || jsonb_build_object('history', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'on_date', s.on_date, 'kind', s.kind, 'vendor', v.name, 'cost', s.cost, 'note', s.note,
            'down_hours', s.down_hours, 'file_path', s.file_path, 'by_name', s.by_name) order by s.on_date desc, s.created_at desc), '[]') from public.op_service s left join public.bill_vendors v on v.id = s.vendor_id where s.asset_id = a.id)))::json;
end $$;
create or replace function public.op_asset_by_qr(p_token text) returns json language plpgsql stable security definer set search_path = public as $$
declare aid uuid;
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select id into aid from public.op_assets where qr_token = p_token or code = p_token;
  if aid is null then raise exception 'No asset with this sticker.' using hint = 'opGone'; end if;
  return public.op_asset_get(aid);
end $$;

-- ---------- committee: store ----------
create or replace function public.op_item_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; iid uuid := nullif(p->>'id', '')::uuid; cats text[] := array(select x->>0 from public.op_config c, jsonb_array_elements(c.item_cats) x where c.id = 1); op numeric := coalesce(nullif(p->>'opening', '')::numeric, 0);
begin
  if not public.op_role('edit') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then e := e || jsonb_build_object('f', 'name', 'm', 'Write the item name.'); end if;
  if not (coalesce(p->>'category', '') = any(cats)) then e := e || jsonb_build_object('f', 'category', 'm', 'Choose the category.'); end if;
  if length(trim(coalesce(p->>'unit', ''))) < 1 then e := e || jsonb_build_object('f', 'unit', 'm', 'Write the unit, e.g. litre, kg, pc.'); end if;
  if coalesce(nullif(p->>'min_level', '')::numeric, 0) < 0 then e := e || jsonb_build_object('f', 'min_level', 'm', 'Minimum cannot be below 0.'); end if;
  if iid is null and op < 0 then e := e || jsonb_build_object('f', 'opening', 'm', 'Opening stock cannot be below 0.'); end if;
  if exists (select 1 from public.op_items i where lower(i.name) = lower(trim(p->>'name')) and i.id is distinct from iid) then e := e || jsonb_build_object('f', 'name', 'm', 'This item already exists.'); end if;
  perform public.op_fe(e);
  if iid is null then
    insert into public.op_items (code, name, category, unit) values (public.op_next('ITM'), trim(p->>'name'), p->>'category', trim(p->>'unit')) returning id into iid;
    if op > 0 then
      update public.op_items set stock = op, last_rate = nullif(p->>'rate', '')::numeric where id = iid;
      insert into public.op_moves (item_id, kind, qty, rate, stock_after, note, by_name) values (iid, 'in', op, nullif(p->>'rate', '')::numeric, op, 'Opening stock', public.op_name());
    end if;
  end if;
  update public.op_items set name = trim(p->>'name'), name_gu = nullif(trim(p->>'name_gu'), ''), category = p->>'category', unit = trim(p->>'unit'), min_level = coalesce(nullif(p->>'min_level', '')::numeric, 0),
     place = nullif(trim(p->>'place'), ''), hk_issue = coalesce((p->>'hk_issue')::boolean, false), active = coalesce((p->>'active')::boolean, true) where id = iid;
  return json_build_object('ok', true, 'id', iid);
end $$;
create or replace function public.op_stock_report(p_from date, p_to date) returns json language plpgsql stable security definer set search_path = public as $$
declare f timestamptz; t timestamptz; m0 date;
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  f := (coalesce(p_from, date_trunc('month', public.op_now())::date))::timestamp at time zone 'Asia/Kolkata';
  t := (coalesce(p_to, public.op_now()::date) + 1)::timestamp at time zone 'Asia/Kolkata';
  m0 := (date_trunc('month', public.op_now()) - interval '5 months')::date;
  return json_build_object('from', p_from, 'to', p_to,
    'items', (select coalesce(json_agg(json_build_object('id', i.id, 'code', i.code, 'name', i.name, 'unit', i.unit, 'category', i.category, 'min_level', i.min_level, 'stock', i.stock,
        'opening', i.stock - coalesce((select sum(case m.kind when 'out' then -m.qty else m.qty end) from public.op_moves m where m.item_id = i.id and m.at >= f), 0),
        'in', coalesce((select sum(m.qty) from public.op_moves m where m.item_id = i.id and m.kind = 'in' and m.at >= f and m.at < t), 0),
        'out', coalesce((select sum(m.qty) from public.op_moves m where m.item_id = i.id and m.kind = 'out' and m.at >= f and m.at < t), 0),
        'adjust', coalesce((select sum(m.qty) from public.op_moves m where m.item_id = i.id and m.kind = 'count' and m.at >= f and m.at < t), 0),
        'closing', i.stock - coalesce((select sum(case m.kind when 'out' then -m.qty else m.qty end) from public.op_moves m where m.item_id = i.id and m.at >= t), 0),
        'out_value', coalesce((select sum(m.qty * coalesce(m.rate, i.last_rate, 0)) from public.op_moves m where m.item_id = i.id and m.kind = 'out' and m.at >= f and m.at < t), 0)) order by i.category, i.name), '[]')
        from public.op_items i where i.active or exists (select 1 from public.op_moves m where m.item_id = i.id and m.at >= f)),
    'by_person', (select coalesce(json_agg(json_build_object('to', x.issued_to, 'n', x.n, 'value', x.v) order by x.v desc), '[]') from (
        select m.issued_to, count(*) n, sum(m.qty * coalesce(m.rate, i.last_rate, 0)) v from public.op_moves m join public.op_items i on i.id = m.item_id
         where m.kind = 'out' and m.at >= f and m.at < t group by m.issued_to) x),
    'monthly', (select coalesce(json_agg(json_build_object('month', g::date, 'value', coalesce((select sum(m.qty * coalesce(m.rate, i.last_rate, 0)) from public.op_moves m join public.op_items i on i.id = m.item_id
         where m.kind = 'out' and (m.at at time zone 'Asia/Kolkata')::date >= g::date and (m.at at time zone 'Asia/Kolkata')::date < (g + interval '1 month')::date), 0)) order by g), '[]')
        from generate_series(m0, date_trunc('month', public.op_now())::date, interval '1 month') g),
    'moves', (select coalesce(json_agg(json_build_object('id', m.id, 'at', m.at, 'item', i.name, 'unit', i.unit, 'kind', m.kind, 'qty', m.qty, 'rate', m.rate, 'stock_after', m.stock_after,
        'issued_to', m.issued_to, 'purpose', m.purpose, 'block', m.block, 'note', m.note, 'by_name', m.by_name) order by m.at desc), '[]')
        from public.op_moves m join public.op_items i on i.id = m.item_id where m.at >= f and m.at < t));
end $$;

-- ---------- committee: one call for the whole section ----------
create or replace function public.op_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
declare d date := public.op_now()::date; ed boolean := public.op_role('edit');
begin
  if not public.op_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'today', d, 'module_on', public.mod_on('ops'), 'can_edit', ed, 'can_super', public.is_super_admin(), 'my_roles', public.op_my_roles(),
    'cfg', (select to_jsonb(c) from public.op_config c where c.id = 1),
    'shifts', (select coalesce(json_agg(row_to_json(s) order by s.sort, s.starts), '[]') from public.op_shifts s),
    'staff', (select coalesce(json_agg(to_jsonb(s) || jsonb_build_object('login', (select g.code || ' – ' || g.name from public.guards g where g.id = s.guard_id),
                 'head', (select h.name from public.bill_heads h where h.id = s.head_id)) order by s.sort, s.name), '[]') from public.op_staff s),
    'logins', (select coalesce(json_agg(json_build_object('id', g.id, 'code', g.code, 'name', g.name, 'role', g.role) order by g.code), '[]') from public.guards g where g.active),
    'heads', (select coalesce(json_agg(json_build_object('id', h.id, 'code', h.code, 'name', h.name, 'icon', h.icon) order by h.sort), '[]') from public.bill_heads h where h.active),
    'vendors', (select coalesce(json_agg(to_jsonb(v) - 'bank_account' || jsonb_build_object('bank_last4', right(v.bank_account, 4),
                 'head', (select h.name from public.bill_heads h where h.id = v.head_id),
                 'spend', (select coalesce(sum(t.total_amount), 0) from public.bill_totals t where t.vendor_id = v.id and t.status in ('approved','paid') and t.bill_month >= (date_trunc('year', d - interval '3 months') + interval '3 months')::date),
                 'assets', (select count(*) from public.op_assets a where a.amc_vendor_id = v.id)) order by v.active desc, v.name), '[]') from public.bill_vendors v),
    'prs', (select coalesce(json_agg(public.op_pr_json(r) order by r.created_at desc), '[]') from public.op_pr r where r.status not in ('cancelled') or r.updated_at > now() - interval '60 days'),
    'assets', (select coalesce(json_agg(public.op_asset_json(a) order by a.code), '[]') from public.op_assets a),
    'items', (select coalesce(json_agg(row_to_json(i) order by i.category, i.sort, i.name), '[]') from public.op_items i),
    'kpi', json_build_object(
       'staff', (select count(*) from public.op_staff where active),
       'present', (select count(*) from public.op_att a join public.op_staff s on s.id = a.staff_id where a.day = d and a.in_at is not null),
       'expected', (select count(*) from public.op_staff s where s.active and public.op_shift_of(s.id, d) is not null),
       'late', (select count(*) from public.op_att a where a.day = d and a.late_min > 0),
       'flags', (select count(*) from public.op_att a where a.day >= d - 7 and a.flags && '{SAME_PHOTO,FAR}'),
       'to_approve', (select count(*) from public.op_pr r where public.op_approve_slot(r) is not null),
       'pending', (select count(*) from public.op_pr where status = 'pending'),
       'open_po', (select count(*) from public.op_pr where status in ('approved','ordered','received')),
       'low_stock', (select count(*) from public.op_items where active and stock < min_level),
       'due30', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.warranty_until), (a.licence_until)) x(dd) where x.dd between d and d + 30 and a.status <> 'retired'),
       'expired', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.licence_until)) x(dd) where x.dd < d and a.status <> 'retired'),
       'vendor_due', (select count(*) from public.bill_vendors v, lateral (values (v.contract_to), (v.amc_to)) x(dd) where v.active and x.dd between d - 30 and d + 30),
       'hk_today', (select h.present from public.hk_attendance_days h where h.day = d), 'hk_required', coalesce(public.setting('hk_required_staff'), '0')::int),
    'log', (select coalesce(json_agg(row_to_json(l) order by l.at desc), '[]') from (select * from public.op_log order by at desc limit 60) l));
end $$;

create or replace function public.op_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare e jsonb := '[]'; s jsonb; prev numeric := -1; i int := 0; r text;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  for s in select * from jsonb_array_elements(coalesce(p->'slabs', '[]')) loop
    i := i + 1;
    if jsonb_array_length(coalesce(s->'roles', '[]')) = 0 then e := e || jsonb_build_object('f', 'slabs', 'm', format('Slab %s: choose at least one role.', i)); exit; end if;
    for r in select jsonb_array_elements_text(s->'roles') loop
      if not exists (select 1 from public.acl_roles x where x.id = r) then e := e || jsonb_build_object('f', 'slabs', 'm', format('Slab %s: unknown role %s.', i, r)); end if;
    end loop;
    if s->>'upto' is not null and (s->>'upto')::numeric <= prev then e := e || jsonb_build_object('f', 'slabs', 'm', 'Slab limits must go up, the last one with no limit.'); exit; end if;
    if s->>'upto' is null and i < jsonb_array_length(p->'slabs') then e := e || jsonb_build_object('f', 'slabs', 'm', 'Only the last slab may have no limit.'); exit; end if;
    prev := coalesce((s->>'upto')::numeric, prev);
  end loop;
  if p ? 'slabs' and (jsonb_array_length(p->'slabs') = 0 or (p->'slabs'->-1->>'upto') is not null) then e := e || jsonb_build_object('f', 'slabs', 'm', 'The last slab must have no upper limit.'); end if;
  if coalesce(nullif(p->>'quotes_need', '')::int, 3) not between 1 and 6 then e := e || jsonb_build_object('f', 'quotes_need', 'm', '1 to 6 quotations.'); end if;
  if coalesce(nullif(p->>'quotes_over', '')::numeric, 0) < 0 then e := e || jsonb_build_object('f', 'quotes_over', 'm', 'Amount cannot be below 0.'); end if;
  if (nullif(p->>'geo_lat', '') is null) <> (nullif(p->>'geo_lng', '') is null) then e := e || jsonb_build_object('f', 'geo_lat', 'm', 'Enter both latitude and longitude, or neither.'); end if;
  if nullif(p->>'geo_lat', '') is not null and ((p->>'geo_lat')::numeric not between -90 and 90 or (p->>'geo_lng')::numeric not between -180 and 180) then e := e || jsonb_build_object('f', 'geo_lat', 'm', 'Latitude / longitude look wrong.'); end if;
  perform public.op_fe(e);
  update public.op_config set slabs = coalesce(p->'slabs', slabs), quotes_over = coalesce(nullif(p->>'quotes_over', '')::numeric, quotes_over), quotes_need = coalesce(nullif(p->>'quotes_need', '')::int, quotes_need),
     remind_days = coalesce(array(select jsonb_array_elements_text(p->'remind_days')::int), remind_days),
     geo_lat = case when p ? 'geo_lat' then nullif(p->>'geo_lat', '')::numeric else geo_lat end, geo_lng = case when p ? 'geo_lng' then nullif(p->>'geo_lng', '')::numeric else geo_lng end,
     geo_radius = coalesce(nullif(p->>'geo_radius', '')::int, geo_radius), grace_min = coalesce(nullif(p->>'grace_min', '')::int, grace_min), ot_after_min = coalesce(nullif(p->>'ot_after_min', '')::int, ot_after_min),
     photo_bits = coalesce(nullif(p->>'photo_bits', '')::int, photo_bits), hk_rate_day = case when p ? 'hk_rate_day' then nullif(p->>'hk_rate_day', '')::numeric else hk_rate_day end,
     po_terms = coalesce(nullif(trim(p->>'po_terms'), ''), po_terms), updated_at = now(), updated_by_name = public.op_name() where id = 1;
  perform public.op_log_add('settings', null, 'save', null);
  return (select row_to_json(c) from public.op_config c where c.id = 1);
end $$;

-- ---------- reminders (every 30 minutes; each one once) ----------
create or replace function public.op_tick() returns int language plpgsql security definer set search_path = public as $$
declare d date := public.op_now()::date; n int := 0; x record; k text; users uuid[]; days int;
begin
  if not public.mod_on('ops') then return 0; end if;
  users := public.op_users();
  for x in
    select 'asset' t, a.id, a.code || ' ' || a.name nm, w.k, w.dd from public.op_assets a, lateral (values ('AMC', a.amc_to), ('Warranty', a.warranty_until), ('Licence / certificate', a.licence_until), ('Service', a.next_service)) w(k, dd)
     where a.status <> 'retired' and w.dd is not null
    union all
    select 'vendor', v.id, v.name, w.k, w.dd from public.bill_vendors v, lateral (values ('Contract', v.contract_to), ('AMC', v.amc_to)) w(k, dd) where v.active and w.dd is not null
  loop
    days := x.dd - d;
    if days = any((select remind_days from public.op_config where id = 1) || 0) then
      k := x.t || ':' || x.id || ':' || x.k || ':' || x.dd || ':' || days;
      if not exists (select 1 from public.op_remind_log where key = k) then
        insert into public.op_remind_log (key) values (k);
        perform public.gate_push(null, null, users, case when days = 0 then '⛔ ' || x.k || ' ends today: ' || x.nm else '⏰ ' || x.k || ' ends in ' || days || ' days: ' || x.nm end,
                'Ends on ' || to_char(x.dd, 'DD-Mon-YYYY') || '. Renew or plan the next step.',
                case when days = 0 then '⛔ આજે પૂરું: ' else '⏰ ' || days || ' દિવસમાં પૂરું: ' end || x.nm, to_char(x.dd, 'DD-Mon-YYYY'), 'ops-due-' || x.id, 'admin.html');
        n := n + 1;
      end if;
    end if;
  end loop;
  delete from public.op_remind_log where at < now() - interval '400 days';
  return n;
end $$;
do $$ begin perform cron.schedule('op-tick', '*/30 * * * *', 'select public.op_tick()'); exception when others then null; end $$;

-- ---------- committee home ----------
do $$ begin if to_regprocedure('public.cshell_home__raw6()') is null then alter function public.cshell_home() rename to cshell_home__raw6; end if; end $$;
revoke all on function public.cshell_home__raw6() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw6()::jsonb; d date := public.op_now()::date; appr int;
begin
  select count(*) into appr from public.op_pr r where r.status = 'pending' and public.op_approve_slot(r) is not null;
  if public.op_role('view') then
    h := jsonb_set(h, '{nums}', coalesce(h->'nums', '[]') || jsonb_build_array(jsonb_build_object('key', 'ops',
      'present', (select count(*) from public.op_att a where a.day = d and a.in_at is not null), 'expected', (select count(*) from public.op_staff s where s.active and public.op_shift_of(s.id, d) is not null),
      'low', (select count(*) from public.op_items where active and stock < min_level),
      'due', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.warranty_until), (a.licence_until)) x(dd) where x.dd between d and d + 30 and a.status <> 'retired'), 'go', 'opHome')));
    if exists (select 1 from public.op_items where active and stock < min_level) then
      h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'op_stock', 'n', (select count(*) from public.op_items where active and stock < min_level), 'urgent', false, 'go', 'opStore')));
    end if;
    if exists (select 1 from public.op_assets a, lateral (values (a.amc_to), (a.licence_until)) x(dd) where x.dd < d + 8 and a.status <> 'retired') then
      h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'op_due',
        'n', (select count(*) from public.op_assets a, lateral (values (a.amc_to), (a.licence_until)) x(dd) where x.dd < d + 8 and a.status <> 'retired'), 'urgent', true, 'go', 'opAssets')));
    end if;
  end if;
  if appr > 0 then h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'op_approve', 'n', appr, 'urgent', true, 'go', 'opBuy'))); end if;
  return h::json;
end $$;

-- ---------- starting data ----------
insert into public.op_shifts (name, starts, ends, sort)
select * from (values ('Day', '08:00'::time, '20:00'::time, 1), ('Night', '20:00'::time, '08:00'::time, 2), ('General', '09:00'::time, '18:00'::time, 3)) x(n, s, e, o)
 where not exists (select 1 from public.op_shifts);
-- today's guard logins become staff rows (the committee sets agency, head and pay)
insert into public.op_staff (name, kind, guard_id, shift_id, agency)
select g.name, 'guard', g.id, (select id from public.op_shifts where name = 'Day' limit 1), g.agency from public.guards g
 where g.active and g.role in ('guard','both') and not exists (select 1 from public.op_staff s where s.guard_id = g.id);
-- the water-plant machines are already listed: they start the asset register
insert into public.op_assets (code, name, category, location, plant_equipment_id)
select 'SS/AST/' || lpad((row_number() over (order by e.sort, e.code))::text, 4, '0'), e.name, 'pump', 'Water plant', e.id from public.plant_equipment e
 where e.active and e.kind in ('borewell','pressure_pump') and not exists (select 1 from public.op_assets);
insert into public.op_seq (kind, fy, n) select 'AST', 'all', count(*) from public.op_assets having count(*) > 0 on conflict (kind, fy) do update set n = greatest(public.op_seq.n, excluded.n);
insert into public.op_items (code, name, name_gu, category, unit, min_level, hk_issue, sort)
select * from (values ('SS/ITM/0001', 'Phenyl', 'ફિનાઇલ', 'cleaning', 'litre', 10, true, 1), ('SS/ITM/0002', 'Floor cleaner', 'ફ્લોર ક્લીનર', 'cleaning', 'litre', 10, true, 2),
                      ('SS/ITM/0003', 'Garbage bags (large)', 'કચરાની થેલી (મોટી)', 'cleaning', 'pc', 100, true, 3), ('SS/ITM/0004', 'Broom', 'સાવરણી', 'cleaning', 'pc', 5, true, 4),
                      ('SS/ITM/0005', 'Mop', 'પોતું', 'cleaning', 'pc', 5, true, 5), ('SS/ITM/0006', 'LED bulb 9 W', 'LED બલ્બ 9 W', 'electrical', 'pc', 10, false, 6),
                      ('SS/ITM/0007', 'LED tube light 20 W', 'LED ટ્યુબલાઇટ 20 W', 'electrical', 'pc', 5, false, 7), ('SS/ITM/0008', 'Chlorine powder (pool)', 'ક્લોરિન પાવડર', 'chemical', 'kg', 10, false, 8)) x
 where not exists (select 1 from public.op_items);
insert into public.op_seq (kind, fy, n) select 'ITM', 'all', count(*) from public.op_items having count(*) > 0 on conflict (kind, fy) do update set n = greatest(public.op_seq.n, excluded.n);

-- ---------- access ----------
do $$ declare f text; begin
  foreach f in array array['op_staff_home()','op_checkin(jsonb)','op_move(jsonb)','op_att_day(date)','op_att_fix(jsonb)','op_att_sheet(date)','op_roster_get(date)','op_roster_save(jsonb)',
                           'op_staff_save(jsonb)','op_shift_save(jsonb)','op_vendor_save(jsonb)','op_vendor_bank(uuid,text)','op_pr_save(jsonb)','op_quote_save(jsonb)','op_pr_act(uuid,text,jsonb)',
                           'op_asset_save(jsonb)','op_service_save(jsonb)','op_asset_get(uuid)','op_asset_by_qr(text)','op_item_save(jsonb)','op_stock_report(date,date)','op_admin_home()','op_settings(jsonb)','cshell_home()'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['op_name()','op_role(text)','op_next(text)','op_log_add(text,uuid,text,text)','op_users()','op_role_users(text[])','op_my_roles(uuid)','op_slab_for(numeric)','op_approve_slot(op_pr,uuid)',
                           'op_shift_of(uuid,date)','op_shift_ts(uuid,date)','op_att_json(op_staff,date)','op_day_status(op_staff,op_att,date,uuid)','op_pr_json(op_pr)','op_asset_json(op_assets)','op_tick()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
