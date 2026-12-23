-- Applications (chairman, 23-Dec-2026): NOC, Hall booking and EV charging under one "Applications" module.
--  * Every application gets an INWARD number when the resident submits it, and an OUTWARD number when the committee
--    issues its letter (approval / NOC, or a rejection letter). One series per form type, restarting every April:
--      SS/NOC/IN/2026-27/001 · SS/NOC/OUT/2026-27/001 · SS/HALL/IN/… · SS/EV/IN/…
--  * Inward-outward register for the committee.
--  * NOC for sale / rent / transfer of a flat or shop: dues check from the maintenance upload, documents, joint
--    declarations (Ashant Dhara, use of the unit, society rules, dues), transfer fee and 90-day validity.
--  * Pilot: NOC is visible only to committee-verified pilot flats (E-903), like Gate, Accounts, EV and Hall booking.

-- ---------- 1. letterhead + numbering ----------
create table if not exists public.app_config (
  id int primary key default 1 check (id = 1),
  society_name text not null default 'Serenity Space Co-operative Housing Service Society Ltd.',
  society_name_gu text not null default 'સેરેનિટી સ્પેસ કો-ઓપરેટિવ હાઉસિંગ સર્વિસ સોસાયટી લિ.',
  society_name_hi text not null default 'सेरेनिटी स्पेस को-ऑपरेटिव हाउसिंग सर्विस सोसाइटी लि.',
  reg_no text not null default 'REG/AHD/SA(HAA) 12213/2019',
  address text not null default 'Jagatpur, Gota, Ahmedabad',
  prefix text not null default 'SS' check (prefix ~ '^[A-Z0-9]{1,6}$'),
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.app_config enable row level security;
insert into public.app_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.app_numbers (
  kind text not null check (kind in ('NOC','HALL','EV')),
  dir text not null check (dir in ('IN','OUT')),
  fy text not null check (fy ~ '^[0-9]{4}-[0-9]{2}$'),
  last_no int not null default 0,
  primary key (kind, dir, fy)
);
alter table public.app_numbers enable row level security;

create table if not exists public.app_register (
  id bigint generated always as identity primary key,
  no text not null unique,
  kind text not null, dir text not null, fy text not null, seq int not null,
  ref_id uuid not null, unit text, subject text,
  at timestamptz not null default now(), by uuid default auth.uid()
);
alter table public.app_register enable row level security;
create index if not exists app_register_ref on public.app_register (ref_id);

-- financial year of a moment, in India time: April to March
create or replace function public.app_fy(p_at timestamptz) returns text language sql stable set search_path = public as $$
  select case when extract(month from d) >= 4 then extract(year from d)::int else extract(year from d)::int - 1 end || '-' ||
         lpad(((case when extract(month from d) >= 4 then extract(year from d)::int else extract(year from d)::int - 1 end + 1) % 100)::text, 2, '0')
    from (select (p_at at time zone 'Asia/Kolkata')::date d) x
$$;

-- next number in a series (row lock on the counter keeps numbers unique and without gaps under concurrent submits)
create or replace function public.app_take_no(p_kind text, p_dir text, p_ref uuid, p_unit text, p_subject text, p_at timestamptz default now()) returns text
language plpgsql security definer set search_path = public as $$
declare f text := public.app_fy(coalesce(p_at, now())); n int; no text;
begin
  insert into public.app_numbers (kind, dir, fy, last_no) values (p_kind, p_dir, f, 1)
  on conflict (kind, dir, fy) do update set last_no = public.app_numbers.last_no + 1
  returning last_no into n;
  no := format('%s/%s/%s/%s/%s', (select prefix from public.app_config where id = 1), p_kind, p_dir, f, lpad(n::text, 3, '0'));
  insert into public.app_register (no, kind, dir, fy, seq, ref_id, unit, subject, at) values (no, p_kind, p_dir, f, n, p_ref, p_unit, left(p_subject, 200), coalesce(p_at, now()));
  return no;
end $$;
revoke all on function public.app_take_no(text, text, uuid, text, text, timestamptz) from public, anon, authenticated;

-- ---------- 2. NOC ----------
create table if not exists public.noc_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default array['E-903'],
  validity_days int not null default 90 check (validity_days between 15 and 365),
  default_transfer_fee numeric(10,2) not null default 0 check (default_transfer_fee >= 0),
  max_docs int not null default 10 check (max_docs between 3 and 20),
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.noc_config enable row level security;
insert into public.noc_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.noc_applications (
  id uuid primary key default gen_random_uuid(),
  app_no bigint generated always as identity,
  inward_no text unique, outward_no text unique,
  user_id uuid references auth.users(id) on delete set null,
  block text not null, flat text not null,
  txn_type text not null check (txn_type in ('sale','rent','gift','other')),
  txn_other text check (txn_other is null or length(txn_other) <= 120),
  unit_use text not null default 'residence' check (unit_use in ('residence','business')),
  business text check (business is null or length(business) <= 200),
  -- owner / applicant (existing member)
  owner_name text not null check (length(trim(owner_name)) between 3 and 100),
  owner_mobile text not null check (owner_mobile ~ '^[6-9][0-9]{9}$'),
  owner_email text check (owner_email is null or owner_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  co_owners text check (co_owners is null or length(co_owners) <= 200),
  share_cert_no text check (share_cert_no is null or length(share_cert_no) <= 40),
  owner_new_address text check (owner_new_address is null or length(owner_new_address) <= 300),
  -- incoming party (purchaser / tenant)
  in_name text not null check (length(trim(in_name)) between 3 and 100),
  in_mobile text not null check (in_mobile ~ '^[6-9][0-9]{9}$'),
  in_email text check (in_email is null or in_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  in_address text not null check (length(trim(in_address)) between 5 and 300),
  in_occupation text not null check (length(trim(in_occupation)) between 2 and 100),
  in_workplace text check (in_workplace is null or length(in_workplace) <= 150),
  in_native text check (in_native is null or length(in_native) <= 100),
  in_religion text check (in_religion is null or length(in_religion) <= 40),
  coming_as text check (coming_as is null or coming_as in ('family','bachelor','live_in','other')),
  coming_other text check (coming_other is null or length(coming_other) <= 120),
  adults int check (adults is null or adults between 1 and 20),
  children int check (children is null or children between 0 and 20),
  members text check (members is null or length(members) <= 500),
  rent_from date, rent_to date, deal_date date,
  ashant text not null check (ashant in ('na','obtained','applied')),
  ashant_note text check (ashant_note is null or length(ashant_note) <= 200),
  docs jsonb not null default '[]' check (jsonb_typeof(docs) = 'array'),
  declared_at timestamptz not null,
  -- maintenance dues for the unit when the resident applied (latest MyGate upload)
  dues_out numeric(12,2), dues_month date, dues_days int,
  status text not null default 'submitted' check (status in ('submitted','changes','approved','rejected','withdrawn')),
  committee_note text,
  transfer_fee numeric(10,2) check (transfer_fee is null or transfer_fee >= 0), fee_ref text check (fee_ref is null or length(fee_ref) <= 60),
  dues_at_issue numeric(12,2), dues_note text check (dues_note is null or length(dues_note) <= 200),
  issued_on date, valid_until date,
  decided_by uuid, decided_by_name text, decided_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (txn_type <> 'rent' or (rent_from is not null and rent_to is not null and rent_to > rent_from)),
  check (unit_use = 'business' or coming_as is not null)
);
alter table public.noc_applications enable row level security;   -- all access through the functions below
create index if not exists noc_applications_unit on public.noc_applications (block, flat);

create table if not exists public.noc_log (
  id bigint generated always as identity primary key,
  noc_id uuid not null references public.noc_applications(id) on delete cascade,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  action text not null, note text
);
alter table public.noc_log enable row level security;

-- ---------- 3. inward / outward numbers on Hall, EV and NOC ----------
alter table public.vb_bookings add column if not exists inward_no text unique;
alter table public.vb_bookings add column if not exists outward_no text unique;
alter table public.evc_chargers add column if not exists inward_no text unique;
alter table public.evc_chargers add column if not exists outward_no text unique;

create or replace function public.app_number_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text := tg_argv[0]; unit text := public.acc_unit_key(new.block, new.flat); subj text;
begin
  -- separate statements: NEW has different columns in each table
  if k = 'HALL' then subj := 'Hall booking ' || to_char(new.on_date, 'DD-Mon-YYYY') || ' ' || new.slot;
  elsif k = 'EV' then subj := 'EV charger ' || new.vehicle_model;
  else subj := 'NOC ' || new.txn_type || ' – ' || new.in_name; end if;
  if tg_op = 'INSERT' then
    if new.inward_no is null then new.inward_no := public.app_take_no(k, 'IN', new.id, unit, subj, new.created_at); end if;
  elsif new.status in ('approved','rejected') and old.status is distinct from new.status and new.outward_no is null then
    new.outward_no := public.app_take_no(k, 'OUT', new.id, unit, subj || ' – ' || new.status, now());
  end if;
  return new;
end $$;
revoke all on function public.app_number_trg() from public, anon, authenticated;

drop trigger if exists app_no on public.vb_bookings;
create trigger app_no before insert or update of status on public.vb_bookings for each row execute function public.app_number_trg('HALL');
drop trigger if exists app_no on public.evc_chargers;
create trigger app_no before insert or update of status on public.evc_chargers for each row execute function public.app_number_trg('EV');
drop trigger if exists app_no on public.noc_applications;
create trigger app_no before insert or update of status on public.noc_applications for each row execute function public.app_number_trg('NOC');

-- numbers for applications made before today, in the order they came in (approved / rejected also get their outward number)
do $$ declare r record; begin
  for r in select id, block, flat, on_date, slot, status, created_at, coalesce(decided_at, updated_at) dat from public.vb_bookings where inward_no is null order by created_at, id loop
    update public.vb_bookings set inward_no = public.app_take_no('HALL', 'IN', r.id, public.acc_unit_key(r.block, r.flat), 'Hall booking ' || to_char(r.on_date, 'DD-Mon-YYYY') || ' ' || r.slot, r.created_at) where id = r.id;
  end loop;
  for r in select id, block, flat, on_date, slot, status, created_at, coalesce(decided_at, updated_at) dat from public.vb_bookings where outward_no is null and status in ('approved','rejected','completed','cancelled') and decided_at is not null order by decided_at, id loop
    update public.vb_bookings set outward_no = public.app_take_no('HALL', 'OUT', r.id, public.acc_unit_key(r.block, r.flat), 'Hall booking ' || to_char(r.on_date, 'DD-Mon-YYYY') || ' ' || r.slot || ' – decided', r.dat) where id = r.id;
  end loop;
  for r in select id, block, flat, vehicle_model, status, created_at, coalesce(decided_at, updated_at) dat from public.evc_chargers where inward_no is null order by created_at, id loop
    update public.evc_chargers set inward_no = public.app_take_no('EV', 'IN', r.id, public.acc_unit_key(r.block, r.flat), 'EV charger ' || r.vehicle_model, r.created_at) where id = r.id;
  end loop;
  for r in select id, block, flat, vehicle_model, status, created_at, coalesce(decided_at, updated_at) dat from public.evc_chargers where outward_no is null and status in ('approved','rejected') order by coalesce(decided_at, updated_at), id loop
    update public.evc_chargers set outward_no = public.app_take_no('EV', 'OUT', r.id, public.acc_unit_key(r.block, r.flat), 'EV charger ' || r.vehicle_model || ' – ' || r.status, r.dat) where id = r.id;
  end loop;
end $$;

-- ---------- 4. NOC functions ----------
create or replace function public.noc_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.unit_pilot_ok((select pilot_flats from public.noc_config where id = 1))
$$;
revoke all on function public.noc_pilot() from public, anon, authenticated;

-- latest maintenance position of a unit from the MyGate upload (outstanding, month, overdue days)
create or replace function public.noc_unit_dues(p_unit text) returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce((select jsonb_build_object('found', true, 'out', r.outstanding, 'month', u.month, 'days', r.overdue_days)
                     from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
                    where public.acc_unit_key(r.block, r.flat) = p_unit and u.kind = 'snapshot'
                    order by u.month desc, u.created_at desc limit 1), jsonb_build_object('found', false))
$$;
revoke all on function public.noc_unit_dues(text) from public, anon, authenticated;

create or replace function public.noc_row(a public.noc_applications, p_logs boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(a) || jsonb_build_object('dues_now', public.noc_unit_dues(public.acc_unit_key(a.block, a.flat)),
    'log', case when p_logs then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action, 'note', l.note, 'by_name', l.by_name) order by l.at), '[]') from public.noc_log l where l.noc_id = a.id) end)
$$;
revoke all on function public.noc_row(public.noc_applications, boolean) from public, anon, authenticated;

create or replace function public.app_letterhead() returns json language sql stable security definer set search_path = public as $$
  select json_build_object('name', society_name, 'name_gu', society_name_gu, 'name_hi', society_name_hi, 'reg_no', reg_no, 'address', address, 'prefix', prefix) from public.app_config where id = 1
$$;

create or replace function public.noc_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.noc_config;
begin
  if not public.noc_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into c from public.noc_config where id = 1;
  return json_build_object('pilot_ok', true, 'server_now', now(), 'today', (now() at time zone 'Asia/Kolkata')::date, 'letterhead', public.app_letterhead(),
    'cfg', json_build_object('validity_days', c.validity_days, 'max_docs', c.max_docs),
    'me', (select json_build_object('name', p.name, 'mobile', p.mobile) from public.ev_profiles p where p.user_id = auth.uid()),
    'units', (select coalesce(json_agg(json_build_object('unit', k, 'dues', public.noc_unit_dues(k)) order by k), '[]') from public.acc_my_units() k where k = any(c.pilot_flats)),
    'mine', (select coalesce(json_agg(public.noc_row(x, true) order by x.created_at desc), '[]') from public.noc_applications x
              where public.acc_unit_key(x.block, x.flat) in (select k from public.acc_my_units() k where k = any(c.pilot_flats))));
end $$;

-- a resident's NOC application: new, or edited and resubmitted while it waits or after it was sent back
create or replace function public.noc_submit(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.noc_config; r public.noc_applications; unit text; shop boolean; dues jsonb; dl jsonb;
  tx text := p->>'txn_type'; ca text := nullif(p->>'coming_as', ''); om text := regexp_replace(coalesce(p->>'owner_mobile', ''), '^(\+?91)|[^0-9]', '', 'g');
  im text := regexp_replace(coalesce(p->>'in_mobile', ''), '^(\+?91)|[^0-9]', '', 'g'); rf date := nullif(p->>'rent_from', '')::date; rt date := nullif(p->>'rent_to', '')::date;
  ad int := nullif(p->>'adults', '')::int; ch int := nullif(p->>'children', '')::int; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.noc_pilot() then raise exception 'NOC applications are being tested with a few flats right now.' using hint = 'denied'; end if;
  select * into c from public.noc_config where id = 1;
  unit := public.acc_unit_key(p->>'block', p->>'flat');
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(c.pilot_flats)) then
    raise exception 'You can apply only for your own flat or shop, as verified by the committee.' using hint = 'nocUnit'; end if;
  shop := split_part(unit, '-', 1) !~ '^[A-I]$';
  if coalesce((p->>'declared')::boolean, false) is not true then raise exception 'Please read and accept the declarations.' using hint = 'nocDecl'; end if;
  if coalesce(tx, '') not in ('sale','rent','gift','other') then raise exception 'Please choose the type of transaction.' using hint = 'nocMissing'; end if;
  if tx = 'other' and length(trim(coalesce(p->>'txn_other', ''))) < 3 then raise exception 'Please describe the transaction.' using hint = 'nocMissing'; end if;
  if length(trim(coalesce(p->>'owner_name', ''))) < 3 then raise exception 'Please enter the owner''s full name.' using hint = 'nocMissing'; end if;
  if om !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter the owner''s 10-digit mobile number.' using hint = 'nocMobile'; end if;
  if length(trim(coalesce(p->>'in_name', ''))) < 3 then raise exception 'Please enter the full name of the purchaser / tenant.' using hint = 'nocMissing'; end if;
  if im !~ '^[6-9][0-9]{9}$' then raise exception 'Please enter the 10-digit mobile number of the purchaser / tenant.' using hint = 'nocMobile'; end if;
  if length(trim(coalesce(p->>'in_address', ''))) < 5 then raise exception 'Please enter the present address of the purchaser / tenant.' using hint = 'nocMissing'; end if;
  if length(trim(coalesce(p->>'in_occupation', ''))) < 2 then raise exception 'Please enter the occupation of the purchaser / tenant.' using hint = 'nocMissing'; end if;
  if nullif(trim(p->>'owner_email'), '') is not null and trim(p->>'owner_email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please check the owner''s email address.' using hint = 'nocEmail'; end if;
  if nullif(trim(p->>'in_email'), '') is not null and trim(p->>'in_email') !~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Please check the email address of the purchaser / tenant.' using hint = 'nocEmail'; end if;
  if shop then
    if length(trim(coalesce(p->>'business', ''))) < 3 then raise exception 'Please write the business that will be run in the shop.' using hint = 'nocMissing'; end if;
  else
    if ca is null or ca not in ('family','bachelor','live_in','other') then raise exception 'Please choose how the purchaser / tenant is coming (family, bachelor …).' using hint = 'nocMissing'; end if;
    if ca = 'other' and length(trim(coalesce(p->>'coming_other', ''))) < 3 then raise exception 'Please describe who will stay in the flat.' using hint = 'nocMissing'; end if;
    if tx = 'rent' and ca = 'bachelor' then raise exception 'As per society rule 1.4, a flat can be let only to a joint or nuclear family – not to bachelors.' using hint = 'nocBachelor'; end if;
    if ad is null or ad not between 1 and 20 then raise exception 'Please enter the number of adults who will stay (1 to 20).' using hint = 'nocMissing'; end if;
    if ch is not null and ch not between 0 and 20 then raise exception 'Please check the number of children.' using hint = 'nocMissing'; end if;
  end if;
  if tx = 'rent' then
    if rf is null or rt is null then raise exception 'Please enter the tenancy period (from and to).' using hint = 'nocRent'; end if;
    if rt <= rf then raise exception 'The tenancy must end after it starts.' using hint = 'nocRent'; end if;
    if rf < today - 31 then raise exception 'The tenancy start date is more than a month ago. Please apply before letting out the flat.' using hint = 'nocRent'; end if;
    if rt > rf + interval '5 years' then raise exception 'Please check the tenancy period (at most 5 years).' using hint = 'nocRent'; end if;
  end if;
  if coalesce(p->>'ashant', '') not in ('na','obtained','applied') then raise exception 'Please answer the Ashant Dhara question.' using hint = 'nocMissing'; end if;
  -- documents: each must be in the resident's own folder; the ID of the incoming party is always needed, and the deed or the rent agreement
  select coalesce(jsonb_agg(jsonb_build_object('k', d->>'k', 'path', d->>'path', 'name', left(coalesce(d->>'name', ''), 80))), '[]') into dl
    from jsonb_array_elements(coalesce(p->'docs', '[]')) d
   where d->>'path' like auth.uid()::text || '/%' and d->>'k' in ('deed','rent','id_owner','id_in','share','receipt','ashant','police','photo','other');
  if jsonb_array_length(dl) > c.max_docs then raise exception 'Please attach at most % documents.', c.max_docs using hint = 'nocDocs'; end if;
  if not exists (select 1 from jsonb_array_elements(dl) d where d->>'k' = 'id_in') then raise exception 'Please attach the ID proof of the purchaser / tenant.' using hint = 'nocDocs'; end if;
  if tx = 'rent' and not exists (select 1 from jsonb_array_elements(dl) d where d->>'k' = 'rent') then raise exception 'Please attach the rent agreement (a draft is fine).' using hint = 'nocDocs'; end if;
  if tx in ('sale','gift') and not exists (select 1 from jsonb_array_elements(dl) d where d->>'k' = 'deed') then raise exception 'Please attach the sale deed or agreement to sell (a draft is fine).' using hint = 'nocDocs'; end if;
  if p->>'ashant' = 'obtained' and not exists (select 1 from jsonb_array_elements(dl) d where d->>'k' = 'ashant') then raise exception 'Please attach the Ashant Dhara (Collector) permission.' using hint = 'nocDocs'; end if;
  perform pg_advisory_xact_lock(hashtext('noc' || unit));
  if nullif(p->>'id', '') is not null then
    select * into r from public.noc_applications where id = (p->>'id')::uuid for update;
    if r.id is null or public.acc_unit_key(r.block, r.flat) <> unit then raise exception 'Application not found.' using hint = 'denied'; end if;
    if r.status not in ('submitted','changes') then raise exception 'This application has already been decided and cannot be edited.' using hint = 'nocState'; end if;
  elsif exists (select 1 from public.noc_applications where public.acc_unit_key(block, flat) = unit and status in ('submitted','changes')) then
    raise exception 'An NOC application for % is already waiting. Please edit that one, or withdraw it first.', unit using hint = 'nocOpen';
  end if;
  dues := public.noc_unit_dues(unit);
  if r.id is null then
    insert into public.noc_applications (user_id, block, flat, txn_type, txn_other, unit_use, business, owner_name, owner_mobile, owner_email, co_owners, share_cert_no, owner_new_address,
       in_name, in_mobile, in_email, in_address, in_occupation, in_workplace, in_native, in_religion, coming_as, coming_other, adults, children, members, rent_from, rent_to, deal_date,
       ashant, ashant_note, docs, declared_at, dues_out, dues_month, dues_days)
    values (auth.uid(), split_part(unit, '-', 1), split_part(unit, '-', 2), tx, nullif(trim(p->>'txn_other'), ''), case when shop then 'business' else 'residence' end, case when shop then trim(p->>'business') end,
       trim(p->>'owner_name'), om, nullif(lower(trim(p->>'owner_email')), ''), nullif(trim(p->>'co_owners'), ''), nullif(trim(p->>'share_cert_no'), ''), nullif(trim(p->>'owner_new_address'), ''),
       trim(p->>'in_name'), im, nullif(lower(trim(p->>'in_email')), ''), trim(p->>'in_address'), trim(p->>'in_occupation'), nullif(trim(p->>'in_workplace'), ''), nullif(trim(p->>'in_native'), ''),
       nullif(trim(p->>'in_religion'), ''), case when shop then null else ca end, case when ca = 'other' then trim(p->>'coming_other') end, case when shop then null else ad end, case when shop then null else coalesce(ch, 0) end,
       nullif(trim(p->>'members'), ''), case when tx = 'rent' then rf end, case when tx = 'rent' then rt end, case when tx <> 'rent' then nullif(p->>'deal_date', '')::date end,
       p->>'ashant', nullif(trim(p->>'ashant_note'), ''), dl, now(), (dues->>'out')::numeric, (dues->>'month')::date, (dues->>'days')::int)
    returning * into r;
    insert into public.noc_log (noc_id, by_name, action) values (r.id, public.evc_my_name(), 'submitted');
  else
    update public.noc_applications set txn_type = tx, txn_other = nullif(trim(p->>'txn_other'), ''), business = case when shop then trim(p->>'business') end,
       owner_name = trim(p->>'owner_name'), owner_mobile = om, owner_email = nullif(lower(trim(p->>'owner_email')), ''), co_owners = nullif(trim(p->>'co_owners'), ''),
       share_cert_no = nullif(trim(p->>'share_cert_no'), ''), owner_new_address = nullif(trim(p->>'owner_new_address'), ''),
       in_name = trim(p->>'in_name'), in_mobile = im, in_email = nullif(lower(trim(p->>'in_email')), ''), in_address = trim(p->>'in_address'), in_occupation = trim(p->>'in_occupation'),
       in_workplace = nullif(trim(p->>'in_workplace'), ''), in_native = nullif(trim(p->>'in_native'), ''), in_religion = nullif(trim(p->>'in_religion'), ''),
       coming_as = case when shop then null else ca end, coming_other = case when ca = 'other' then trim(p->>'coming_other') end, adults = case when shop then null else ad end,
       children = case when shop then null else coalesce(ch, 0) end, members = nullif(trim(p->>'members'), ''),
       rent_from = case when tx = 'rent' then rf end, rent_to = case when tx = 'rent' then rt end, deal_date = case when tx <> 'rent' then nullif(p->>'deal_date', '')::date end,
       ashant = p->>'ashant', ashant_note = nullif(trim(p->>'ashant_note'), ''), docs = dl, declared_at = now(),
       dues_out = (dues->>'out')::numeric, dues_month = (dues->>'month')::date, dues_days = (dues->>'days')::int, status = 'submitted', updated_at = now()
     where id = r.id returning * into r;
    insert into public.noc_log (noc_id, by_name, action) values (r.id, public.evc_my_name(), 'resubmitted');
  end if;
  return json_build_object('id', r.id, 'app_no', r.app_no, 'inward_no', r.inward_no, 'status', r.status);
end $$;

create or replace function public.noc_withdraw(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r public.noc_applications;
begin
  if not public.noc_pilot() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into r from public.noc_applications where id = p_id for update;
  if r.id is null or public.acc_unit_key(r.block, r.flat) not in (select public.acc_my_units()) then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status not in ('submitted','changes') then raise exception 'Only an application waiting for a decision can be withdrawn.' using hint = 'nocState'; end if;
  update public.noc_applications set status = 'withdrawn', updated_at = now() where id = r.id;
  insert into public.noc_log (noc_id, by_name, action) values (r.id, public.evc_my_name(), 'withdrawn');
end $$;

-- committee
create or replace function public.noc_admin_home() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('noc') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'today', (now() at time zone 'Asia/Kolkata')::date, 'letterhead', public.app_letterhead(),
    'cfg', (select row_to_json(c) from public.noc_config c where id = 1),
    'apps', (select coalesce(json_agg(public.noc_row(x, true) order by x.created_at desc), '[]') from public.noc_applications x));
end $$;

-- approve (= issue the NOC), reject, or send back. Issuing needs the transfer fee (0 is allowed) and clear dues,
-- or the treasurer's confirmation that the dues were paid after the last maintenance upload.
create or replace function public.noc_decide(p_id uuid, p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare r public.noc_applications; c public.noc_config; d text := p->>'decision'; note text := nullif(trim(p->>'note'), ''); dues jsonb; fee numeric; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if not public.has_module('noc') then raise exception 'Only the committee can decide.' using hint = 'denied'; end if;
  if coalesce(d, '') not in ('approved','rejected','changes') then raise exception 'Choose issue NOC, reject or send back.' using hint = 'denied'; end if;
  if d <> 'approved' and note is null then raise exception 'Please write what the resident should know or change.' using hint = 'nocNote'; end if;
  select * into c from public.noc_config where id = 1;
  select * into r from public.noc_applications where id = p_id for update;
  if r.id is null then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status <> 'submitted' then raise exception 'Only a submitted application can be decided (this one is %).', r.status using hint = 'nocState'; end if;
  if d = 'approved' then
    if nullif(p->>'transfer_fee', '') is null then raise exception 'Please enter the transfer fee (0 if none).' using hint = 'nocFee'; end if;
    fee := (p->>'transfer_fee')::numeric;
    if fee < 0 or fee <> round(fee, 2) then raise exception 'The transfer fee must be zero or more, in rupees and paise.' using hint = 'nocFee'; end if;
    if fee > 0 and length(trim(coalesce(p->>'fee_ref', ''))) < 3 then raise exception 'Please enter the receipt number or UPI reference of the transfer fee.' using hint = 'nocFee'; end if;
    dues := public.noc_unit_dues(public.acc_unit_key(r.block, r.flat));
    if (coalesce((dues->>'found')::boolean, false) is not true or coalesce((dues->>'out')::numeric, 0) > 0)
       and (coalesce((p->>'dues_ok')::boolean, false) is not true or length(trim(coalesce(p->>'dues_note', ''))) < 5) then
      raise exception '%', case when coalesce((dues->>'found')::boolean, false) then format('Maintenance of ₹%s is pending for this unit as per the last upload. Issue the NOC only after the dues are cleared, and write the treasurer''s confirmation.', dues->>'out')
                                else 'No maintenance record was found for this unit. Write the treasurer''s confirmation that all dues are clear.' end using hint = 'nocDues';
    end if;
    update public.noc_applications set status = 'approved', committee_note = note, transfer_fee = fee, fee_ref = nullif(trim(p->>'fee_ref'), ''),
           dues_at_issue = coalesce((dues->>'out')::numeric, 0), dues_note = nullif(trim(p->>'dues_note'), ''),
           issued_on = today, valid_until = today + c.validity_days, decided_by = auth.uid(), decided_by_name = public.evc_my_name(), decided_at = now(), updated_at = now()
     where id = r.id returning * into r;
  else
    update public.noc_applications set status = d, committee_note = note, decided_by = auth.uid(), decided_by_name = public.evc_my_name(), decided_at = now(), updated_at = now()
     where id = r.id returning * into r;
  end if;
  insert into public.noc_log (noc_id, by_name, action, note) values (r.id, public.evc_my_name(), d, note);
  return json_build_object('status', r.status, 'outward_no', r.outward_no, 'valid_until', r.valid_until);
end $$;

create or replace function public.noc_settings(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.noc_config;
begin
  if not public.has_module('noc') then raise exception 'Only the committee can change NOC settings.' using hint = 'denied'; end if;
  if p ? 'validity_days' and ((p->>'validity_days')::int not between 15 and 365) then raise exception 'Validity must be 15 to 365 days.' using hint = 'nocSet'; end if;
  if p ? 'default_transfer_fee' and ((p->>'default_transfer_fee')::numeric < 0) then raise exception 'The transfer fee must be zero or more.' using hint = 'nocSet'; end if;
  if p ? 'max_docs' and ((p->>'max_docs')::int not between 3 and 20) then raise exception 'Documents per application must be 3 to 20.' using hint = 'nocSet'; end if;
  update public.noc_config set validity_days = coalesce((p->>'validity_days')::int, validity_days),
         default_transfer_fee = coalesce((p->>'default_transfer_fee')::numeric, default_transfer_fee), max_docs = coalesce((p->>'max_docs')::int, max_docs),
         updated_at = now(), updated_by = auth.uid() where id = 1 returning * into c;
  return row_to_json(c);
end $$;

-- inward / outward register: the committee sees the series of the modules it may view
create or replace function public.app_register_list(p_fy text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.can_view('noc') or public.can_view('venue') or public.can_view('evc')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('fy', p_fy, 'fys', (select coalesce(json_agg(distinct fy order by fy desc), '[]') from public.app_register),
    'rows', (select coalesce(json_agg(json_build_object('no', g.no, 'kind', g.kind, 'dir', g.dir, 'seq', g.seq, 'unit', g.unit, 'subject', g.subject, 'at', g.at, 'ref_id', g.ref_id,
               'status', coalesce(n.status, v.status, e.status)) order by g.kind, g.dir, g.seq), '[]')
      from public.app_register g
      left join public.noc_applications n on g.kind = 'NOC' and n.id = g.ref_id
      left join public.vb_bookings v on g.kind = 'HALL' and v.id = g.ref_id
      left join public.evc_chargers e on g.kind = 'EV' and e.id = g.ref_id
     where g.fy = p_fy and ((g.kind = 'NOC' and public.can_view('noc')) or (g.kind = 'HALL' and public.can_view('venue')) or (g.kind = 'EV' and public.can_view('evc')))));
end $$;

do $$ declare f text; begin
  foreach f in array array['noc_res_home()','noc_submit(jsonb)','noc_withdraw(uuid)','noc_admin_home()','noc_decide(uuid,jsonb)','noc_settings(jsonb)','app_register_list(text)','app_letterhead()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- documents: private bucket; residents write only in their own folder; the committee and the same unit read
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('noc', 'noc', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
create or replace function public.noc_doc_ok(p_name text, p_write boolean) returns boolean
language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) = auth.uid()::text and public.noc_pilot()
              else split_part(p_name, '/', 1) = auth.uid()::text or public.can_view('noc')
                   or exists (select 1 from public.noc_applications a, jsonb_array_elements(a.docs) d
                               where d->>'path' = p_name and public.acc_unit_key(a.block, a.flat) in (select public.acc_my_units())) end
$$;
revoke all on function public.noc_doc_ok(text, boolean) from public, anon;
grant execute on function public.noc_doc_ok(text, boolean) to authenticated;
drop policy if exists noc_insert on storage.objects;
drop policy if exists noc_read on storage.objects;
create policy noc_insert on storage.objects for insert to authenticated with check (bucket_id = 'noc' and public.noc_doc_ok(name, true));
create policy noc_read on storage.objects for select to authenticated using (bucket_id = 'noc' and public.noc_doc_ok(name, false));
