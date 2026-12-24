-- Chairman, 24-Dec-2026: Notices & Correspondence
--  * Committee sends notices to one or more flats (templates: overdue dues, final notice, general; or custom text),
--    auto-filled with the owner name, flat, outstanding amount and dates. Own number series:
--    SS/NOTICE/OUT/2026-27/0001 for notices, SS/NOTICE/IN/2026-27/0001 for replies and letters received (4 digits).
--  * Delivery: in the app (owner, and the tenant if chosen) with a push; delivered / read tracked; hand or registered
--    post recorded with date and who delivered; printable A4 with letterhead, Chairman + Secretary + Treasurer signatures
--    and an acknowledgement slip.
--  * Inward entries (committee) and resident replies in the app each get an inward number; one thread per notice.
--  * Facility blocking from a notice: hall / area booking, EV charger registration, event meal passes, gym access.
--    Water, electricity, lift, security and garbage are never blockable. Unblock needs a reason. Everything is logged.
--  * Pilot: E-903 sees notices in the app; the module has its own on/off switch.

-- ---------- switch + numbering ----------
alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices'));
insert into public.app_modules (key, enabled) values ('notices', false) on conflict (key) do nothing;   -- deployed switched off; the super admin turns it on

alter table public.app_numbers drop constraint if exists app_numbers_kind_check;
alter table public.app_numbers add constraint app_numbers_kind_check check (kind in ('NOC','HALL','EV','NOTICE'));

-- notices use 4-digit numbers; the application forms keep 3 digits
create or replace function public.app_take_no(p_kind text, p_dir text, p_ref uuid, p_unit text, p_subject text, p_at timestamptz default now()) returns text
language plpgsql security definer set search_path = public as $$
declare f text := public.app_fy(coalesce(p_at, now())); n int; no text;
begin
  insert into public.app_numbers (kind, dir, fy, last_no) values (p_kind, p_dir, f, 1)
  on conflict (kind, dir, fy) do update set last_no = public.app_numbers.last_no + 1
  returning last_no into n;
  no := format('%s/%s/%s/%s/%s', (select prefix from public.app_config where id = 1), p_kind, p_dir, f, lpad(n::text, case when p_kind = 'NOTICE' then 4 else 3 end, '0'));
  insert into public.app_register (no, kind, dir, fy, seq, ref_id, unit, subject, at) values (no, p_kind, p_dir, f, n, p_ref, p_unit, left(p_subject, 200), coalesce(p_at, now()));
  return no;
end $$;
revoke all on function public.app_take_no(text, text, uuid, text, text, timestamptz) from public, anon, authenticated;

-- ---------- configuration ----------
create table if not exists public.notice_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default array['E-903'],
  signatories jsonb not null default '[{"role":"Chairman","role_gu":"પ્રમુખ","name":"Biren Shah"},{"role":"Secretary","role_gu":"મંત્રી","name":"Akash"},{"role":"Treasurer","role_gu":"ખજાનચી","name":"Sachin Patel"}]'::jsonb,
  templates jsonb not null default '[
   {"k":"dues","name":"Overdue dues notice","name_gu":"બાકી લેણાંની નોટિસ","subject":"Notice for overdue maintenance – Flat {flat}","subject_gu":"બાકી મેઇન્ટેનન્સ અંગે નોટિસ – ફ્લેટ {flat}",
    "body":"Dear {owner},\n\nAs per the society records, maintenance of ₹{amount} is outstanding for Flat {flat} ({days} days overdue) as on {date}.\n\nYou are requested to pay the full amount on or before {reply_by}. If you have already paid, please share the payment proof by replying to this notice in the app, quoting {out_no}.\n\nIf the dues are not cleared by the date above, the managing committee may restrict the following facilities for your flat as per the society bye-laws: {facilities}. Essential services (water, electricity, lift, security and garbage collection) are never stopped.\n\nWe request your cooperation.",
    "body_gu":"પ્રિય {owner},\n\nસોસાયટીના રેકોર્ડ મુજબ, {date} ના રોજ ફ્લેટ {flat} નું ₹{amount} મેઇન્ટેનન્સ બાકી છે ({days} દિવસથી બાકી).\n\nકૃપા કરીને પૂરી રકમ {reply_by} સુધીમાં ભરી દેશો. જો આપે ચુકવણી કરી દીધી હોય, તો એપમાં આ નોટિસનો જવાબ આપી {out_no} નો ઉલ્લેખ કરી ચુકવણીનો પુરાવો મોકલશો.\n\nઉપરની તારીખ સુધીમાં બાકી રકમ ન ભરાય, તો સોસાયટીના પેટા-નિયમો મુજબ મેનેજિંગ કમિટી આપના ફ્લેટ માટે આ સુવિધાઓ બંધ કરી શકે છે: {facilities}. પાણી, વીજળી, લિફ્ટ, સુરક્ષા અને કચરાનો નિકાલ જેવી આવશ્યક સેવાઓ ક્યારેય બંધ કરવામાં આવતી નથી.\n\nઆપના સહકારની અપેક્ષા.","facilities":["hall","evc","meal"]},
   {"k":"final","name":"Final notice","name_gu":"અંતિમ નોટિસ","subject":"FINAL NOTICE – overdue maintenance, Flat {flat}","subject_gu":"અંતિમ નોટિસ – બાકી મેઇન્ટેનન્સ, ફ્લેટ {flat}",
    "body":"Dear {owner},\n\nDespite earlier reminders, maintenance of ₹{amount} for Flat {flat} remains unpaid ({days} days overdue) as on {date}.\n\nThis is the final notice. Please clear the full dues on or before {reply_by}. After this date the managing committee will restrict the following facilities for your flat until the dues are cleared: {facilities}. Further action as per the society bye-laws and the Gujarat Co-operative Societies Act may follow.\n\nEssential services (water, electricity, lift, security and garbage collection) are not affected. If you have paid or wish to discuss, reply to this notice in the app quoting {out_no}.",
    "body_gu":"પ્રિય {owner},\n\nઅગાઉની યાદ અપાવ્યા છતાં, {date} ના રોજ ફ્લેટ {flat} નું ₹{amount} મેઇન્ટેનન્સ હજી બાકી છે ({days} દિવસથી બાકી).\n\nઆ અંતિમ નોટિસ છે. કૃપા કરીને પૂરી રકમ {reply_by} સુધીમાં ભરી દેશો. આ તારીખ પછી બાકી ભરાય ત્યાં સુધી મેનેજિંગ કમિટી આપના ફ્લેટ માટે આ સુવિધાઓ બંધ કરશે: {facilities}. સોસાયટીના પેટા-નિયમો અને ગુજરાત સહકારી મંડળી અધિનિયમ મુજબ આગળની કાર્યવાહી થઈ શકે છે.\n\nપાણી, વીજળી, લિફ્ટ, સુરક્ષા અને કચરાનો નિકાલ જેવી આવશ્યક સેવાઓ પર કોઈ અસર નહીં થાય. ચુકવણી કરી હોય અથવા ચર્ચા કરવી હોય તો {out_no} નો ઉલ્લેખ કરી એપમાં જવાબ આપશો.","facilities":["hall","evc","meal","gym"]},
   {"k":"general","name":"General notice","name_gu":"સામાન્ય નોટિસ","subject":"Notice – Flat {flat}","subject_gu":"નોટિસ – ફ્લેટ {flat}",
    "body":"Dear {owner},\n\n\n\nPlease reply by {reply_by}, quoting {out_no}.","body_gu":"પ્રિય {owner},\n\n\n\nકૃપા કરીને {out_no} નો ઉલ્લેખ કરી {reply_by} સુધીમાં જવાબ આપશો.","facilities":[]}]'::jsonb,
  updated_at timestamptz not null default now(), updated_by uuid
);
alter table public.notice_config enable row level security;
insert into public.notice_config (id) values (1) on conflict (id) do nothing;

-- the facilities that can be restricted; water, electricity, lift, security and garbage are not in this list on purpose
create or replace function public.notice_fac_name(k text, lang text default 'en') returns text language sql immutable as $$
  select case lang when 'gu' then case k when 'hall' then 'હૉલ / કોમન એરિયા બુકિંગ' when 'evc' then 'EV ચાર્જર નોંધણી' when 'meal' then 'કાર્યક્રમના મીલ પાસ' when 'gym' then 'જિમ' else k end
         else case k when 'hall' then 'Hall / common-area booking' when 'evc' then 'EV charger registration' when 'meal' then 'Event meal passes' when 'gym' then 'Gym access' else k end end
$$;

-- ---------- tables ----------
create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  out_no text not null unique,
  block text not null, flat text not null,
  owner_name text, to_tenant boolean not null default false,
  template text, lang text not null default 'en' check (lang in ('en','gu')),
  subject text not null check (length(subject) between 5 and 200),
  body text not null check (length(body) between 20 and 8000),
  reply_by date, amount_due numeric(12,2), days_due int,
  facilities text[] not null default '{}' check (facilities <@ array['hall','evc','meal','gym']),
  files jsonb not null default '[]',
  status text not null default 'sent' check (status in ('sent','replied','closed')),
  created_by uuid default auth.uid(), created_by_name text, created_at timestamptz not null default now(),
  closed_at timestamptz, closed_by_name text, close_note text
);
alter table public.notices enable row level security;
create index if not exists notices_unit on public.notices (block, flat, created_at desc);

create table if not exists public.notice_recipients (
  notice_id uuid not null references public.notices(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('owner','tenant')), name text,
  delivered_at timestamptz, read_at timestamptz,
  primary key (notice_id, user_id)
);
alter table public.notice_recipients enable row level security;

create table if not exists public.notice_deliveries (
  id bigint generated always as identity primary key,
  notice_id uuid not null references public.notices(id) on delete cascade,
  mode text not null check (mode in ('app','hand','post')),
  on_date date not null, by_name text not null, ref text, note text,
  created_at timestamptz not null default now(), created_by uuid default auth.uid()
);
alter table public.notice_deliveries enable row level security;

create table if not exists public.notice_inward (
  id uuid primary key default gen_random_uuid(),
  in_no text not null unique,
  notice_id uuid references public.notices(id) on delete set null,
  block text not null, flat text not null,
  received_on date not null, from_name text not null,
  mode text not null check (mode in ('app','hand','post','email','other')),
  kind text not null check (kind in ('reply','objection','payment_proof','letter','other')),
  summary text not null check (length(summary) between 3 and 2000),
  files jsonb not null default '[]',
  by_user uuid default auth.uid(), by_name text, created_at timestamptz not null default now()
);
alter table public.notice_inward enable row level security;
create index if not exists notice_inward_unit on public.notice_inward (block, flat, created_at desc);

create table if not exists public.facility_blocks (
  id uuid primary key default gen_random_uuid(),
  block text not null, flat text not null,
  facility text not null check (facility in ('hall','evc','meal','gym')),
  notice_id uuid references public.notices(id) on delete set null, out_no text,
  reason text not null check (length(reason) >= 5), since date not null,
  active boolean not null default true,
  created_by_name text, created_at timestamptz not null default now(),
  lifted_at timestamptz, lifted_by_name text, lift_reason text, lift_in_no text
);
alter table public.facility_blocks enable row level security;
create unique index if not exists facility_blocks_one on public.facility_blocks (block, flat, facility) where active;

create table if not exists public.notice_log (
  id bigint generated always as identity primary key,
  notice_id uuid, block text, flat text,
  at timestamptz not null default now(), by uuid default auth.uid(), by_name text, action text not null, note text
);
alter table public.notice_log enable row level security;

-- ---------- helpers ----------

-- units the caller belongs to: verified owner units, plus approved gate memberships (owner / tenant)
create or replace function public.notice_my_units() returns table (unit text, role text) language sql stable security definer set search_path = public as $$
  select k, 'owner' from public.acc_my_units() k
  union
  select public.acc_unit_key(m.block, m.flat), m.role from public.gate_members m where m.user_id = auth.uid() and m.status = 'approved' and m.role in ('owner','tenant')
$$;
revoke all on function public.notice_my_units() from public, anon, authenticated;
-- pilot: any of my flats (owner or tenant) is in the pilot list
create or replace function public.notice_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('notices') and exists (select 1 from public.notice_my_units() m where m.unit = any(coalesce((select pilot_flats from public.notice_config where id = 1), '{}')))
$$;
revoke all on function public.notice_pilot() from public, anon, authenticated;

-- latest dues for a flat from the maintenance statement uploads
create or replace function public.notice_dues(p_block text, p_flat text) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('name', (array_agg(r.name order by u.month desc, u.created_at desc))[1],
                            'out', (array_agg(r.outstanding order by u.month desc, u.created_at desc))[1],
                            'days', (array_agg(r.overdue_days order by u.month desc, u.created_at desc))[1],
                            'month', max(u.month))
    from public.acc_maint_rows r join public.acc_maint_uploads u on u.id = r.upload_id and not u.replaced
   where upper(trim(r.block)) = upper(trim(p_block)) and ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0') = ltrim(trim(p_flat), '0')
$$;
revoke all on function public.notice_dues(text, text) from public, anon, authenticated;

create or replace function public.notice_owner_name(p_block text, p_flat text) returns text language sql stable security definer set search_path = public as $$
  select coalesce(nullif(trim(public.notice_dues(p_block, p_flat)->>'name'), ''),
                  (select m.name from public.gate_members m where m.block = p_block and m.flat = p_flat and m.status = 'approved' and m.role = 'owner' order by m.decided_at nulls last limit 1),
                  (select p.name from public.acc_unit_users u join public.ev_profiles p on p.user_id = u.user_id where u.block = p_block and u.flat = p_flat limit 1),
                  'Member')
$$;
revoke all on function public.notice_owner_name(text, text) from public, anon, authenticated;

create or replace function public.notice_files_ok(p_files jsonb) returns boolean language sql stable security definer set search_path = public as $$
  select jsonb_typeof(coalesce(p_files, '[]')) = 'array' and jsonb_array_length(coalesce(p_files, '[]')) <= 5
     and not exists (select 1 from jsonb_array_elements(coalesce(p_files, '[]')) f
                      where not exists (select 1 from storage.objects o where o.bucket_id = 'notices' and o.name = f->>'path'))
$$;
revoke all on function public.notice_files_ok(jsonb) from public, anon, authenticated;

-- is this flat blocked from a facility? (used by hall, EV, meal pass and, later, the gym door)
create or replace function public.facility_block_of(p_block text, p_flat text, p_facility text) returns public.facility_blocks
language sql stable security definer set search_path = public as $$
  select * from public.facility_blocks b
   where b.active and b.facility = p_facility and public.acc_unit_key(b.block, b.flat) = public.acc_unit_key(p_block, p_flat) and b.since <= (now() at time zone 'Asia/Kolkata')::date
     and public.mod_on('notices') limit 1
$$;
revoke all on function public.facility_block_of(text, text, text) from public, anon, authenticated;
create or replace function public.facility_check(p_block text, p_flat text, p_facility text) returns void language plpgsql stable security definer set search_path = public as $$
declare b public.facility_blocks := public.facility_block_of(p_block, p_flat, p_facility);
begin
  if b.id is not null then
    raise exception '% is on hold for flat %-% by the managing committee under notice % (since %). Please clear the matter with the committee; it is restored once resolved.',
      public.notice_fac_name(p_facility), upper(p_block), p_flat, b.out_no, to_char(b.since, 'DD-Mon-YYYY')
      using hint = 'facBlocked|' || public.notice_fac_name(p_facility) || '|' || upper(p_block) || '-' || p_flat || '|' || b.out_no || '|' || to_char(b.since, 'DD-Mon-YYYY') || '|' || public.notice_fac_name(p_facility, 'gu');
  end if;
end $$;
revoke all on function public.facility_check(text, text, text) from public, anon, authenticated;
-- for the gym door app (same project): true when the flat may use the gym
create or replace function public.gym_flat_allowed(p_block text, p_flat text) returns boolean language sql stable security definer set search_path = public as $$
  select public.facility_block_of(p_block, p_flat, 'gym') is null
$$;
revoke all on function public.gym_flat_allowed(text, text) from public, anon;
grant execute on function public.gym_flat_allowed(text, text) to authenticated, service_role;

-- fill the placeholders of a template for one flat
create or replace function public.notice_fill(p_text text, p_vals jsonb) returns text language sql immutable as $$
  -- when overdue days are not known, drop the bracket that mentions them, e.g. " ({days} days overdue)"
  select replace(replace(replace(replace(replace(replace(replace(replace(case when nullif(p_vals->>'days', '') is null then regexp_replace(coalesce(p_text, ''), '\s*\(\{days\}[^)]*\)', '', 'g') else coalesce(p_text, '') end,
           '{owner}', coalesce(p_vals->>'owner', '')), '{flat}', coalesce(p_vals->>'flat', '')), '{amount}', coalesce(p_vals->>'amount', '–')),
           '{days}', coalesce(p_vals->>'days', '–')), '{reply_by}', coalesce(p_vals->>'reply_by', '–')), '{date}', coalesce(p_vals->>'date', '')),
           '{facilities}', coalesce(p_vals->>'facilities', '–')), '{out_no}', coalesce(p_vals->>'out_no', ''))
$$;

-- one notice with its thread (committee: everything; resident: no committee notes on delivery)
create or replace function public.notice_row(n public.notices, p_admin boolean) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(n) || jsonb_build_object('unit', public.acc_unit_key(n.block, n.flat),
    'recipients', (select coalesce(jsonb_agg(jsonb_build_object('role', r.role, 'name', r.name, 'delivered_at', r.delivered_at, 'read_at', r.read_at) order by r.role), '[]') from public.notice_recipients r where r.notice_id = n.id),
    'deliveries', (select coalesce(jsonb_agg(jsonb_build_object('mode', d.mode, 'on_date', d.on_date, 'by_name', d.by_name, 'ref', d.ref, 'note', case when p_admin then d.note end, 'at', d.created_at) order by d.created_at), '[]') from public.notice_deliveries d where d.notice_id = n.id),
    'inward', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'in_no', i.in_no, 'received_on', i.received_on, 'from_name', i.from_name, 'mode', i.mode, 'kind', i.kind, 'summary', i.summary, 'files', i.files, 'at', i.created_at) order by i.created_at), '[]') from public.notice_inward i where i.notice_id = n.id),
    'blocks', (select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'facility', b.facility, 'since', b.since, 'active', b.active, 'reason', b.reason, 'lifted_at', b.lifted_at, 'lift_reason', b.lift_reason, 'lift_in_no', b.lift_in_no, 'created_by_name', b.created_by_name, 'lifted_by_name', b.lifted_by_name) order by b.created_at), '[]') from public.facility_blocks b where b.notice_id = n.id),
    'read', exists (select 1 from public.notice_recipients r where r.notice_id = n.id and r.read_at is not null),
    'delivered', exists (select 1 from public.notice_recipients r where r.notice_id = n.id and r.delivered_at is not null) or exists (select 1 from public.notice_deliveries d where d.notice_id = n.id),
    'replies', (select count(*) from public.notice_inward i where i.notice_id = n.id),
    'log', case when p_admin then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'by_name', l.by_name, 'action', l.action, 'note', l.note) order by l.at), '[]') from public.notice_log l where l.notice_id = n.id) end)
$$;
revoke all on function public.notice_row(public.notices, boolean) from public, anon, authenticated;

-- ---------- committee ----------
create or replace function public.notice_flat_info(p_units text[]) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(json_build_object('unit', u, 'owner', public.notice_owner_name(split_part(u, '-', 1), split_part(u, '-', 2)),
      'dues', public.notice_dues(split_part(u, '-', 1), split_part(u, '-', 2)),
      'owners', (select count(distinct x.user_id) from (select user_id from public.acc_unit_users a where public.acc_unit_key(a.block, a.flat) = u
                                                         union select user_id from public.gate_members m where public.acc_unit_key(m.block, m.flat) = u and m.status = 'approved' and m.role = 'owner') x),
      'tenants', (select count(*) from public.gate_members m where public.acc_unit_key(m.block, m.flat) = u and m.status = 'approved' and m.role = 'tenant'),
      'in_app', u = any(coalesce((select pilot_flats from public.notice_config where id = 1), '{}')),
      'blocks', (select coalesce(json_agg(b.facility), '[]') from public.facility_blocks b where b.active and public.acc_unit_key(b.block, b.flat) = u))), '[]')
    from unnest(p_units) u);
end $$;

create or replace function public.notice_send(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare cfg public.notice_config; u text; b text; f text; d jsonb; n public.notices; vno text; vals jsonb; res jsonb := '[]'; facs text[]; subj text; vbody text;
        rb date := nullif(p->>'reply_by', '')::date; today date := (now() at time zone 'Asia/Kolkata')::date; lang text := coalesce(nullif(p->>'lang', ''), 'en'); users uuid[]; me text := public.evc_my_name();
begin
  if not public.has_module('notices') then raise exception 'Only the committee can send notices.' using hint = 'denied'; end if;
  select * into cfg from public.notice_config where id = 1;
  if jsonb_typeof(p->'units') <> 'array' or jsonb_array_length(p->'units') = 0 then raise exception 'Please choose at least one flat.' using hint = 'ntUnits'; end if;
  if jsonb_array_length(p->'units') > 100 then raise exception 'Please send to at most 100 flats at a time.' using hint = 'ntUnits'; end if;
  if lang not in ('en','gu') then raise exception 'Please choose English or Gujarati.' using hint = 'ntLang'; end if;
  if length(trim(coalesce(p->>'subject', ''))) < 5 then raise exception 'Please write a subject (at least 5 letters).' using hint = 'ntSubject'; end if;
  if length(trim(coalesce(p->>'body', ''))) < 20 then raise exception 'Please write the notice text (at least 20 letters).' using hint = 'ntBody'; end if;
  if rb is not null and rb < today then raise exception 'The reply / pay-by date cannot be in the past.' using hint = 'ntReplyBy'; end if;
  facs := array(select x from jsonb_array_elements_text(coalesce(p->'facilities', '[]')) with ordinality t(x, o) group by x order by min(o));
  if not facs <@ array['hall','evc','meal','gym'] then raise exception 'Only hall booking, EV charging, meal passes and gym can be restricted. Water, electricity, lift, security and garbage are never stopped.' using hint = 'ntFac'; end if;
  if not public.notice_files_ok(p->'files') then raise exception 'An attachment did not upload. Please attach it again (up to 5 files).' using hint = 'ntFiles'; end if;
  if coalesce((p->>'block_now')::boolean, false) and coalesce(array_length(facs, 1), 0) = 0 then raise exception 'Choose the facilities to put on hold, or untick “Put on hold now”.' using hint = 'ntFac'; end if;
  for u in select distinct upper(trim(x)) from jsonb_array_elements_text(p->'units') x loop
    b := split_part(u, '-', 1); f := split_part(u, '-', 2);
    if not public.valid_flat(b, f) then raise exception 'Flat % is not a flat of the society. Please check the number.', u using hint = 'ntUnits'; end if;
  end loop;
  for u in select distinct upper(trim(x)) from jsonb_array_elements_text(p->'units') x order by 1 loop
    b := split_part(u, '-', 1); f := split_part(u, '-', 2); d := public.notice_dues(b, f);
    insert into public.notices (out_no, block, flat, owner_name, to_tenant, template, lang, subject, body, reply_by, amount_due, days_due, facilities, files, created_by_name)
    values ('pending-' || gen_random_uuid(), b, f, public.notice_owner_name(b, f), coalesce((p->>'to_tenant')::boolean, false), nullif(p->>'template', ''), lang,
            'xxxxx', repeat('x', 20), rb, nullif(d->>'out', '')::numeric, nullif(d->>'days', '')::int, facs, coalesce(p->'files', '[]'), me) returning * into n;
    vno := public.app_take_no('NOTICE', 'OUT', n.id, u, trim(p->>'subject'));
    vals := jsonb_build_object('owner', n.owner_name, 'flat', u, 'amount', case when n.amount_due is not null then to_char(n.amount_due, 'FM99,99,99,990') end, 'days', n.days_due::text,
              'reply_by', to_char(rb, 'DD-Mon-YYYY'), 'date', to_char(today, 'DD-Mon-YYYY'), 'out_no', vno,
              'facilities', coalesce(nullif(array_to_string(array(select public.notice_fac_name(x, lang) from unnest(facs) x), ', '), ''), '–'));
    subj := left(public.notice_fill(trim(p->>'subject'), vals), 200); vbody := left(public.notice_fill(trim(p->>'body'), vals), 8000);
    update public.notices set out_no = vno, subject = subj, body = vbody where id = n.id;
    update public.app_register g set subject = left(subj, 200) where g.no = vno;
    -- recipients: verified owners and approved owner members; tenants if chosen
    insert into public.notice_recipients (notice_id, user_id, role, name)
    select n.id, x.user_id, x.role, x.name from (
      select a.user_id, 'owner' role, coalesce((select pr.name from public.ev_profiles pr where pr.user_id = a.user_id), '') name from public.acc_unit_users a where a.block = b and a.flat = f
      union select m.user_id, 'owner', m.name from public.gate_members m where m.block = b and m.flat = f and m.status = 'approved' and m.role = 'owner'
      union select m.user_id, 'tenant', m.name from public.gate_members m where m.block = b and m.flat = f and m.status = 'approved' and m.role = 'tenant' and n.to_tenant) x
    on conflict (notice_id, user_id) do nothing;
    insert into public.notice_deliveries (notice_id, mode, on_date, by_name, note) select n.id, 'app', today, me, 'Sent in the app' where exists (select 1 from public.notice_recipients r where r.notice_id = n.id);
    insert into public.notice_log (notice_id, block, flat, by_name, action, note) values (n.id, b, f, me, 'sent', vno);
    if coalesce((p->>'block_now')::boolean, false) then
      perform public.notice_block_apply(n.id, facs, coalesce(nullif(p->>'block_since', '')::date, today), 'As per notice ' || vno);
    end if;
    users := array(select user_id from public.notice_recipients where notice_id = n.id);
    if u = any(coalesce(cfg.pilot_flats, '{}')) and coalesce(cardinality(users), 0) > 0 then
      perform public.gate_push(b, f, users, '📨 Notice from the committee', subj || ' (' || vno || ')', '📨 કમિટી તરફથી નોટિસ', subj || ' (' || vno || ')', 'notice-' || n.id, 'events.html?app=notices', false);
    end if;
    res := res || jsonb_build_object('unit', u, 'id', n.id, 'out_no', vno, 'recipients', coalesce(cardinality(users), 0));
  end loop;
  return res::json;
end $$;

create or replace function public.notice_block_apply(p_notice uuid, p_facs text[], p_since date, p_reason text) returns int language plpgsql security definer set search_path = public as $$
declare n public.notices; x text; c int := 0; me text := public.evc_my_name();
begin
  if not public.has_module('notices') then raise exception 'Only the committee can put facilities on hold.' using hint = 'denied'; end if;
  select * into n from public.notices where id = p_notice;
  if n.id is null then raise exception 'Notice not found.' using hint = 'denied'; end if;
  if coalesce(array_length(p_facs, 1), 0) = 0 then raise exception 'Please choose at least one facility.' using hint = 'ntFac'; end if;
  if not p_facs <@ array['hall','evc','meal','gym'] then raise exception 'Only hall booking, EV charging, meal passes and gym can be restricted. Water, electricity, lift, security and garbage are never stopped.' using hint = 'ntFac'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason (at least 5 letters).' using hint = 'ntReason'; end if;
  if p_since is null then raise exception 'Please choose the start date.' using hint = 'ntSince'; end if;
  foreach x in array p_facs loop
    if not exists (select 1 from public.facility_blocks b where b.active and b.block = n.block and b.flat = n.flat and b.facility = x) then
      insert into public.facility_blocks (block, flat, facility, notice_id, out_no, reason, since, created_by_name) values (n.block, n.flat, x, n.id, n.out_no, trim(p_reason), p_since, me);
      insert into public.notice_log (notice_id, block, flat, by_name, action, note) values (n.id, n.block, n.flat, me, 'on hold: ' || public.notice_fac_name(x), 'from ' || to_char(p_since, 'DD-Mon-YYYY') || ' – ' || trim(p_reason));
      c := c + 1;
    end if;
  end loop;
  return c;
end $$;
revoke all on function public.notice_block_apply(uuid, text[], date, text) from public, anon;
grant execute on function public.notice_block_apply(uuid, text[], date, text) to authenticated;

create or replace function public.notice_unblock(p_block_id uuid, p_reason text, p_in_no text) returns void language plpgsql security definer set search_path = public as $$
declare b public.facility_blocks; me text := public.evc_my_name();
begin
  if not public.has_module('notices') then raise exception 'Only the committee can restore facilities.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Please write the reason for restoring (at least 5 letters), e.g. dues cleared.' using hint = 'ntReason'; end if;
  if nullif(trim(p_in_no), '') is not null and not exists (select 1 from public.notice_inward where in_no = trim(p_in_no)) then
    raise exception 'Inward number % was not found. Leave it empty or pick it from the list.', trim(p_in_no) using hint = 'ntInNo'; end if;
  update public.facility_blocks set active = false, lifted_at = now(), lifted_by_name = me, lift_reason = trim(p_reason), lift_in_no = nullif(trim(p_in_no), '')
   where id = p_block_id and active returning * into b;
  if b.id is null then raise exception 'This hold is already lifted.' using hint = 'ntGone'; end if;
  insert into public.notice_log (notice_id, block, flat, by_name, action, note) values (b.notice_id, b.block, b.flat, me, 'restored: ' || public.notice_fac_name(b.facility), trim(p_reason) || coalesce(' · ' || b.lift_in_no, ''));
end $$;

create or replace function public.notice_delivery_add(p jsonb) returns void language plpgsql security definer set search_path = public as $$
declare n public.notices; dt date := nullif(p->>'on_date', '')::date;
begin
  if not public.has_module('notices') then raise exception 'Only the committee can record delivery.' using hint = 'denied'; end if;
  select * into n from public.notices where id = (p->>'notice_id')::uuid;
  if n.id is null then raise exception 'Notice not found.' using hint = 'denied'; end if;
  if coalesce(p->>'mode', '') not in ('hand','post') then raise exception 'Choose hand delivery or registered post.' using hint = 'ntMode'; end if;
  if dt is null or dt > (now() at time zone 'Asia/Kolkata')::date or dt < (n.created_at at time zone 'Asia/Kolkata')::date then
    raise exception 'The delivery date must be between the notice date and today.' using hint = 'ntDate'; end if;
  if length(trim(coalesce(p->>'by_name', ''))) < 2 then raise exception 'Please write who delivered it.' using hint = 'ntBy'; end if;
  if p->>'mode' = 'post' and length(trim(coalesce(p->>'ref', ''))) < 4 then raise exception 'Please enter the registered post receipt number.' using hint = 'ntRef'; end if;
  insert into public.notice_deliveries (notice_id, mode, on_date, by_name, ref, note) values (n.id, p->>'mode', dt, trim(p->>'by_name'), nullif(trim(p->>'ref'), ''), nullif(trim(p->>'note'), ''));
  insert into public.notice_log (notice_id, block, flat, by_name, action, note) values (n.id, n.block, n.flat, public.evc_my_name(), 'delivered: ' || (p->>'mode'), to_char(dt, 'DD-Mon-YYYY') || ' by ' || trim(p->>'by_name'));
end $$;

-- inward: by the committee (any letter, reply, proof) or by a resident reply in the app
create or replace function public.notice_inward_core(p jsonb, p_mode text, p_from text) returns json language plpgsql security definer set search_path = public as $$
declare n public.notices; b text := upper(trim(coalesce(p->>'block', ''))); f text := trim(coalesce(p->>'flat', '')); i public.notice_inward; vno text; dt date := coalesce(nullif(p->>'received_on', '')::date, (now() at time zone 'Asia/Kolkata')::date);
begin
  if nullif(p->>'notice_id', '') is not null then
    select * into n from public.notices where id = (p->>'notice_id')::uuid;
    if n.id is null then raise exception 'Notice not found.' using hint = 'denied'; end if;
    b := n.block; f := n.flat;
  end if;
  if not public.valid_flat(b, f) then raise exception 'Please choose the flat this letter is from.' using hint = 'ntUnits'; end if;
  if dt > (now() at time zone 'Asia/Kolkata')::date then raise exception 'The received date cannot be in the future.' using hint = 'ntDate'; end if;
  if length(trim(coalesce(p_from, ''))) < 2 then raise exception 'Please write who it is from.' using hint = 'ntFrom'; end if;
  if coalesce(p->>'kind', '') not in ('reply','objection','payment_proof','letter','other') then raise exception 'Please choose what it is (reply, objection, payment proof, letter or other).' using hint = 'ntKind'; end if;
  if length(trim(coalesce(p->>'summary', ''))) < 3 then raise exception 'Please write a short summary (at least 3 letters).' using hint = 'ntSummary'; end if;
  if not public.notice_files_ok(p->'files') then raise exception 'An attachment did not upload. Please attach it again (up to 5 files).' using hint = 'ntFiles'; end if;
  insert into public.notice_inward (in_no, notice_id, block, flat, received_on, from_name, mode, kind, summary, files, by_name)
  values ('pending-' || gen_random_uuid(), n.id, b, f, dt, trim(p_from), p_mode, p->>'kind', left(trim(p->>'summary'), 2000), coalesce(p->'files', '[]'), public.evc_my_name()) returning * into i;
  vno := public.app_take_no('NOTICE', 'IN', i.id, b || '-' || f, coalesce(n.out_no || ' · ', '') || left(trim(p->>'summary'), 150));
  update public.notice_inward set in_no = vno where id = i.id;
  if n.id is not null and n.status = 'sent' and p->>'kind' in ('reply','objection','payment_proof') then update public.notices set status = 'replied' where id = n.id; end if;
  insert into public.notice_log (notice_id, block, flat, by_name, action, note) values (n.id, b, f, public.evc_my_name(), 'inward ' || (p->>'kind'), vno);
  return json_build_object('id', i.id, 'in_no', vno);
end $$;
revoke all on function public.notice_inward_core(jsonb, text, text) from public, anon, authenticated;

create or replace function public.notice_inward_add(p jsonb) returns json language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('notices') then raise exception 'Only the committee can add inward entries.' using hint = 'denied'; end if;
  if coalesce(p->>'mode', '') not in ('hand','post','email','other') then raise exception 'Please choose how it was received.' using hint = 'ntMode'; end if;
  return public.notice_inward_core(p, p->>'mode', p->>'from_name');
end $$;

create or replace function public.notice_close(p_id uuid, p_note text) returns void language plpgsql security definer set search_path = public as $$
declare n public.notices;
begin
  if not public.has_module('notices') then raise exception 'Only the committee can close a notice.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Please write why it is closed (at least 5 letters).' using hint = 'ntReason'; end if;
  update public.notices set status = 'closed', closed_at = now(), closed_by_name = public.evc_my_name(), close_note = trim(p_note) where id = p_id and status <> 'closed' returning * into n;
  if n.id is null then raise exception 'This notice is already closed.' using hint = 'ntGone'; end if;
  insert into public.notice_log (notice_id, block, flat, by_name, action, note) values (n.id, n.block, n.flat, public.evc_my_name(), 'closed', trim(p_note));
end $$;

create or replace function public.notice_admin_home(p_fy text default null) returns json language plpgsql stable security definer set search_path = public as $$
declare f text := coalesce(nullif(p_fy, ''), public.app_fy(now()));
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'fy', f, 'module_on', public.mod_on('notices'),
    'fys', (select coalesce(json_agg(distinct fy order by fy desc), '[]') from public.app_register where kind = 'NOTICE'),
    'cfg', (select json_build_object('pilot_flats', c.pilot_flats, 'signatories', c.signatories, 'templates', c.templates) from public.notice_config c where id = 1),
    'notices', (select coalesce(json_agg(public.notice_row(n, true) order by n.created_at desc), '[]') from public.notices n where public.app_fy(n.created_at) = f),
    'inward', (select coalesce(json_agg(jsonb_build_object('id', i.id, 'in_no', i.in_no, 'notice_id', i.notice_id, 'out_no', (select out_no from public.notices x where x.id = i.notice_id),
                 'unit', public.acc_unit_key(i.block, i.flat), 'received_on', i.received_on, 'from_name', i.from_name, 'mode', i.mode, 'kind', i.kind, 'summary', i.summary, 'files', i.files, 'by_name', i.by_name, 'at', i.created_at) order by i.created_at desc), '[]')
                from public.notice_inward i where public.app_fy(i.created_at) = f),
    'blocks', (select coalesce(json_agg(jsonb_build_object('id', b.id, 'unit', public.acc_unit_key(b.block, b.flat), 'block', b.block, 'flat', b.flat, 'facility', b.facility, 'since', b.since, 'out_no', b.out_no, 'notice_id', b.notice_id,
                 'reason', b.reason, 'by', b.created_by_name, 'owner', public.notice_owner_name(b.block, b.flat), 'due', public.notice_dues(b.block, b.flat)->'out') order by b.block, b.flat, b.facility), '[]')
               from public.facility_blocks b where b.active),
    'blocks_past', (select coalesce(json_agg(jsonb_build_object('id', b.id, 'unit', public.acc_unit_key(b.block, b.flat), 'facility', b.facility, 'since', b.since, 'out_no', b.out_no, 'lifted_at', b.lifted_at, 'lifted_by_name', b.lifted_by_name, 'lift_reason', b.lift_reason, 'lift_in_no', b.lift_in_no) order by b.lifted_at desc), '[]')
               from (select * from public.facility_blocks b where not b.active order by lifted_at desc limit 200) b));
end $$;

-- flat history: every notice thread and inward entry for one flat, all years
create or replace function public.notice_flat_history(p_unit text) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('unit', upper(p_unit), 'owner', public.notice_owner_name(split_part(upper(p_unit), '-', 1), split_part(p_unit, '-', 2)),
    'notices', (select coalesce(json_agg(public.notice_row(n, true) order by n.created_at desc), '[]') from public.notices n where public.acc_unit_key(n.block, n.flat) = upper(p_unit)),
    'inward_other', (select coalesce(json_agg(jsonb_build_object('in_no', i.in_no, 'received_on', i.received_on, 'from_name', i.from_name, 'mode', i.mode, 'kind', i.kind, 'summary', i.summary, 'files', i.files) order by i.created_at desc), '[]')
                      from public.notice_inward i where i.notice_id is null and public.acc_unit_key(i.block, i.flat) = upper(p_unit)));
end $$;

create or replace function public.notice_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare c public.notice_config;
begin
  if not public.has_module('notices') then raise exception 'Only the committee can change these settings.' using hint = 'denied'; end if;
  if p ? 'signatories' and (jsonb_typeof(p->'signatories') <> 'array' or jsonb_array_length(p->'signatories') not between 1 and 4
      or exists (select 1 from jsonb_array_elements(p->'signatories') s where length(trim(coalesce(s->>'role', ''))) < 2 or length(trim(coalesce(s->>'name', ''))) < 2)) then
    raise exception 'Each signatory needs a role and a name (1 to 4 signatories).' using hint = 'ntSign'; end if;
  update public.notice_config set signatories = coalesce(p->'signatories', signatories), updated_at = now(), updated_by = auth.uid() where id = 1 returning * into c;
  return json_build_object('signatories', c.signatories);
end $$;

-- ---------- residents ----------
create or replace function public.notice_res_home() returns json language plpgsql security definer set search_path = public as $$
declare u text[];
begin
  if not public.notice_pilot() then return json_build_object('pilot_ok', false); end if;
  -- the app was opened: notices addressed to me count as delivered
  update public.notice_recipients set delivered_at = now() where user_id = auth.uid() and delivered_at is null;
  u := array(select m.unit from public.notice_my_units() m);
  return json_build_object('pilot_ok', true, 'units', u, 'signatories', (select signatories from public.notice_config where id = 1),
    'notices', (select coalesce(json_agg(public.notice_row(n, false) || jsonb_build_object('my_read', (select r.read_at from public.notice_recipients r where r.notice_id = n.id and r.user_id = auth.uid())) order by n.created_at desc), '[]')
                  from public.notices n
                 where exists (select 1 from public.notice_recipients r where r.notice_id = n.id and r.user_id = auth.uid())
                    or exists (select 1 from public.acc_my_units() k where k = public.acc_unit_key(n.block, n.flat))),
    'blocks', (select coalesce(json_agg(json_build_object('facility', b.facility, 'name', public.notice_fac_name(b.facility), 'name_gu', public.notice_fac_name(b.facility, 'gu'), 'since', b.since, 'out_no', b.out_no, 'unit', public.acc_unit_key(b.block, b.flat))), '[]')
                 from public.facility_blocks b where b.active and public.acc_unit_key(b.block, b.flat) = any(u)));
end $$;

create or replace function public.notice_res_read(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  update public.notice_recipients set read_at = coalesce(read_at, now()), delivered_at = coalesce(delivered_at, now()) where notice_id = p_id and user_id = auth.uid();
  if found then insert into public.notice_log (notice_id, by_name, action) values (p_id, public.evc_my_name(), 'read'); end if;
end $$;

create or replace function public.notice_res_reply(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare n public.notices;
begin
  if not public.notice_pilot() then raise exception 'Notices are being tested with a few flats right now.' using hint = 'denied'; end if;
  select * into n from public.notices where id = (p->>'notice_id')::uuid;
  if n.id is null or not (exists (select 1 from public.notice_recipients r where r.notice_id = n.id and r.user_id = auth.uid())
                          or exists (select 1 from public.acc_my_units() k where k = public.acc_unit_key(n.block, n.flat))) then
    raise exception 'You can reply only to notices for your own flat.' using hint = 'denied'; end if;
  if n.status = 'closed' then raise exception 'This notice is closed. Please contact the committee.' using hint = 'ntClosed'; end if;
  if coalesce(p->>'kind', '') not in ('reply','objection','payment_proof') then raise exception 'Please choose: reply, objection or payment proof.' using hint = 'ntKind'; end if;
  if p->>'kind' = 'payment_proof' and jsonb_array_length(coalesce(p->'files', '[]')) = 0 then raise exception 'Please attach the payment receipt or screenshot.' using hint = 'ntFiles'; end if;
  update public.notice_recipients set read_at = coalesce(read_at, now()) where notice_id = n.id and user_id = auth.uid();
  return public.notice_inward_core(jsonb_build_object('notice_id', n.id, 'kind', p->>'kind', 'summary', p->>'summary', 'files', coalesce(p->'files', '[]')), 'app', public.evc_my_name());
end $$;

-- ---------- attachments (private store) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('notices', 'notices', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
create or replace function public.notice_file_ok(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) = auth.uid()::text and (public.has_module('notices') or public.notice_pilot())
              else split_part(p_name, '/', 1) = auth.uid()::text or public.can_view('notices')
                   or exists (select 1 from public.notices n, jsonb_array_elements(n.files) x where x->>'path' = p_name
                               and (exists (select 1 from public.notice_recipients r where r.notice_id = n.id and r.user_id = auth.uid()) or public.acc_unit_key(n.block, n.flat) in (select public.acc_my_units())))
                   or exists (select 1 from public.notice_inward i, jsonb_array_elements(i.files) x where x->>'path' = p_name and public.acc_unit_key(i.block, i.flat) in (select public.acc_my_units())) end
$$;
revoke all on function public.notice_file_ok(text, boolean) from public, anon;
grant execute on function public.notice_file_ok(text, boolean) to authenticated;
drop policy if exists notices_insert on storage.objects;
drop policy if exists notices_read on storage.objects;
create policy notices_insert on storage.objects for insert to authenticated with check (bucket_id = 'notices' and public.notice_file_ok(name, true));
create policy notices_read on storage.objects for select to authenticated using (bucket_id = 'notices' and public.notice_file_ok(name, false));

-- ---------- facilities on hold: hall, EV, meal pass ----------
do $$ begin
  if not exists (select 1 from pg_proc where proname = 'vb_submit_core') then alter function public.vb_submit(jsonb) rename to vb_submit_core; end if;
  if not exists (select 1 from pg_proc where proname = 'evc_submit_core') then alter function public.evc_submit(jsonb) rename to evc_submit_core; end if;
  if not exists (select 1 from pg_proc where proname = 'mp_book_core') then alter function public.mp_book(uuid, uuid[], int, int, text, text, text, text) rename to mp_book_core; end if;
end $$;
revoke all on function public.vb_submit_core(jsonb) from public, anon, authenticated;
revoke all on function public.evc_submit_core(jsonb) from public, anon, authenticated;
revoke all on function public.mp_book_core(uuid, uuid[], int, int, text, text, text, text) from public, anon, authenticated;

create or replace function public.vb_submit(p jsonb) returns json language plpgsql security definer set search_path = public as $$
begin
  perform public.facility_check(p->>'block', p->>'flat', 'hall');
  return public.vb_submit_core(p);
end $$;
create or replace function public.evc_submit(p jsonb) returns json language plpgsql security definer set search_path = public as $$
begin
  perform public.facility_check(p->>'block', p->>'flat', 'evc');
  return public.evc_submit_core(p);
end $$;
create or replace function public.mp_book(p_event uuid, p_sessions uuid[], p_adults int, p_children int, p_name text, p_mobile text, p_block text default null, p_flat text default null)
returns json language plpgsql security definer set search_path = public as $$
declare b text := p_block; f text := p_flat;
begin
  if b is null or f is null then select pr.block, pr.flat into b, f from public.ev_profiles pr where pr.user_id = auth.uid(); end if;
  if b is not null and f is not null and not public.has_module('mealpass') then perform public.facility_check(b, f, 'meal'); end if;
  return public.mp_book_core(p_event, p_sessions, p_adults, p_children, p_name, p_mobile, p_block, p_flat);
end $$;

-- register list: add the notice series for those who may view notices
create or replace function public.app_register_list(p_fy text) returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.can_view('noc') or public.can_view('venue') or public.can_view('evc') or public.can_view('notices')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('fy', p_fy, 'fys', (select coalesce(json_agg(distinct fy order by fy desc), '[]') from public.app_register),
    'rows', (select coalesce(json_agg(json_build_object('no', g.no, 'kind', g.kind, 'dir', g.dir, 'seq', g.seq, 'unit', g.unit, 'subject', g.subject, 'at', g.at, 'ref_id', g.ref_id,
               'status', coalesce(n.status, v.status, e.status, nt.status, case when ni.id is not null then ni.kind end)) order by g.kind, g.dir, g.seq), '[]')
      from public.app_register g
      left join public.noc_applications n on g.kind = 'NOC' and n.id = g.ref_id
      left join public.vb_bookings v on g.kind = 'HALL' and v.id = g.ref_id
      left join public.evc_chargers e on g.kind = 'EV' and e.id = g.ref_id
      left join public.notices nt on g.kind = 'NOTICE' and g.dir = 'OUT' and nt.id = g.ref_id
      left join public.notice_inward ni on g.kind = 'NOTICE' and g.dir = 'IN' and ni.id = g.ref_id
     where g.fy = p_fy and ((g.kind = 'NOC' and public.can_view('noc')) or (g.kind = 'HALL' and public.can_view('venue')) or (g.kind = 'EV' and public.can_view('evc'))
                            or (g.kind = 'NOTICE' and public.can_view('notices')))));
end $$;

do $$ declare f text; begin
  foreach f in array array['notice_flat_info(text[])','notice_send(jsonb)','notice_unblock(uuid,text,text)','notice_delivery_add(jsonb)','notice_inward_add(jsonb)','notice_close(uuid,text)',
                           'notice_admin_home(text)','notice_flat_history(text)','notice_settings(jsonb)','notice_res_home()','notice_res_read(uuid)','notice_res_reply(jsonb)',
                           'vb_submit(jsonb)','evc_submit(jsonb)','mp_book(uuid,uuid[],int,int,text,text,text,text)','app_register_list(text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
