-- =====================================================================
-- Meal Pass (moved from the separate serenity-meal-pass app into Serenity Society Management)
-- Residents (same login as Events) book food passes for society events, pay by UPI (12-digit
-- reference, committee confirms within 48 h) and get one QR pass per person.
-- Committee (module 'mealpass'): events & sessions, bookings, desk bookings, payments,
-- counter scanner, printed passes, caterer reports.
-- Also: one society-level UPI setting (pay_config) used by Events and Meal Pass.
-- =====================================================================

-- ---------- society UPI setting (single row) ----------
create table if not exists public.pay_config (
  id       int primary key default 1 check (id = 1),
  pay_upi  text check (pay_upi is null or pay_upi ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,32}$'),
  pay_name text check (pay_name is null or (length(pay_name) <= 60 and pay_name !~ '[<>"''`\\]')),
  pay_note text check (pay_note is null or length(pay_note) <= 120)
);
insert into public.pay_config (id, pay_upi, pay_name, pay_note)
select 1, s.pay_upi, s.pay_name, s.pay_note from public.ev_seasons s where s.pay_upi is not null order by s.created_at limit 1
on conflict (id) do nothing;
insert into public.pay_config (id) values (1) on conflict (id) do nothing;
alter table public.pay_config enable row level security;
create policy read_all on public.pay_config for select to authenticated using (true);
create policy mod_write on public.pay_config for update to authenticated
  using ((select public.has_module('events')) or (select public.has_module('mealpass')))
  with check ((select public.has_module('events')) or (select public.has_module('mealpass')));
grant select, update on public.pay_config to authenticated;

create or replace function public.pay_config_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.pay_upi is distinct from old.pay_upi or new.pay_name is distinct from old.pay_name) then
    if auth.uid() is not null and not public.is_super_admin() then
      raise exception 'Only the super admin can change the UPI payment details';
    end if;
    insert into public.ev_pay_cfg_log (season_id, old_upi, new_upi, old_name, new_name, changed_by)
    values (null, old.pay_upi, new.pay_upi, old.pay_name, new.pay_name, auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists pay_config_guard on public.pay_config;
create trigger pay_config_guard before update on public.pay_config for each row execute function public.pay_config_guard();
revoke all on function public.pay_config_guard() from public, anon, authenticated;
-- the change log is now readable by both modules
drop policy if exists mod_read on public.ev_pay_cfg_log;
create policy mod_read on public.ev_pay_cfg_log for select to authenticated
  using ((select public.has_module('events')) or (select public.has_module('mealpass')));

-- Events now read UPI from pay_config (season columns kept for history only)
create or replace function public.ev_catalog() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('seasons', coalesce((select json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'info', s.info, 'pay_upi', c.pay_upi, 'pay_name', c.pay_name, 'pay_note', c.pay_note,
      'open', s.reg_open and (s.reg_close_at is null or s.reg_close_at > now()), 'close_at', s.reg_close_at,
      'venues', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'sessions', v.sessions) order by v.sort), '[]') from public.ev_venues v where v.season_id = s.id),
      'items', (select coalesce(json_agg(json_build_object('id', i.id, 'kind', i.kind, 'game', i.game, 'name', i.name, 'icon', i.icon, 'team_mode', i.team_mode,
                  'team_size', i.team_size, 'group_min', i.group_min, 'group_max', i.group_max, 'gender', i.gender, 'age_min', i.age_min, 'age_max', i.age_max,
                  'fee', i.fee, 'fee_per', i.fee_per, 'max_entries', i.max_entries, 'taken', public.ev_taken(i.id), 'slot_min', i.slot_min, 'format', i.format,
                  'venue_id', i.venue_id, 'rules', i.rules, 'perf_fields', i.perf_fields) order by i.kind desc, i.sort, i.game, i.name), '[]')
                from public.ev_items i where i.season_id = s.id and i.active)) order by s.created_at)
      from public.ev_seasons s left join public.pay_config c on c.id = 1 where s.active), '[]'::json),
    'profile', (select row_to_json(p) from public.ev_profiles p where p.user_id = auth.uid()))
$$;

-- ---------- meal pass tables ----------
create table public.mp_events (
  id          uuid primary key default gen_random_uuid(),
  code        text not null check (code ~ '^[A-Z0-9]{2,8}$'),
  name        text not null,
  name_gu     text,
  icon        text not null default '🍽️',
  venue       text,
  notes       text,
  kind        text not null default 'single' check (kind in ('single','multi')),   -- single sitting / choose sessions
  capacity    int  not null default 0 check (capacity >= 0),                       -- persons, 0 = no limit
  open_date   date not null,
  close_date  date not null,
  published   boolean not null default false,
  adult_rate  numeric(10,2) not null default 0 check (adult_rate >= 0),
  child_rate  numeric(10,2) not null default 0 check (child_rate >= 0),
  child_note  text default 'below 10 years',
  pkg_adult   numeric(10,2) not null default 0,       -- all-sessions package (multi), 0 = none
  pkg_child   numeric(10,2) not null default 0,
  late_from   date,                                   -- rate increases from this date
  late_extra  numeric(10,2) not null default 0,       -- per person per session
  cost        numeric(10,2) not null default 0,       -- actual cost per head per session (for reports)
  created_at  timestamptz not null default now(),
  check (close_date >= open_date)
);
create table public.mp_sessions (
  id       uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.mp_events(id) on delete cascade,
  label    text,
  date     date not null,
  meal     text not null default 'Lunch' check (meal in ('Snacks','Breakfast','Lunch','Dinner','Hi-Tea')),
  time_text text,
  sort     int not null default 0
);
create index on public.mp_sessions (event_id);

create table public.mp_bookings (
  id          uuid primary key default gen_random_uuid(),
  event_id    uuid not null references public.mp_events(id) on delete restrict,
  user_id     uuid references auth.users(id) on delete set null,       -- null = desk booking without account
  pass_no     text not null unique,                                     -- shown on the pass
  token       text not null unique default replace(gen_random_uuid()::text, '-', ''),   -- secret in the QR
  block       text not null check (block ~ '^[A-I]$'),
  flat        text not null check (flat ~ '^[0-9]{1,4}$'),
  name        text not null,
  mobile      text,
  adults      int not null check (adults between 0 and 20),
  children    int not null check (children between 0 and 20),
  amount      numeric(10,2) not null,
  late_fee    numeric(10,2) not null default 0,
  is_package  boolean not null default false,
  status      text not null default 'pending' check (status in ('pending','paid','cancelled')),
  pay_mode    text check (pay_mode in ('cash','upi','waived')),
  pay_ref     text,
  paid_at     timestamptz,
  paid_by     uuid,
  by_committee boolean not null default false,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  cancelled_at timestamptz,
  cancel_note text,
  check (adults + children >= 1)
);
create index on public.mp_bookings (event_id);
create index on public.mp_bookings (user_id);
create table public.mp_booking_sessions (
  booking_id uuid not null references public.mp_bookings(id) on delete cascade,
  session_id uuid not null references public.mp_sessions(id) on delete restrict,
  primary key (booking_id, session_id)
);
create index on public.mp_booking_sessions (session_id);
create table public.mp_checkins (
  booking_id uuid not null references public.mp_bookings(id) on delete cascade,
  session_id uuid not null references public.mp_sessions(id) on delete cascade,
  person_no  int not null check (person_no between 1 and 40),
  given_at   timestamptz not null default now(),
  given_by   uuid default auth.uid(),
  primary key (booking_id, session_id, person_no)
);
create table public.mp_payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade default auth.uid(),
  booking_ids  uuid[] not null,
  amount       numeric(10,2) not null,
  ref          text not null,
  proof_path   text,
  status       text not null default 'submitted' check (status in ('submitted','confirmed','rejected')),
  note         text,
  submitted_at timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid
);
create index on public.mp_payments (user_id);
create index on public.mp_payments (status, submitted_at);
create index on public.mp_payments using gin (booking_ids);
create unique index mp_payments_ref_once on public.mp_payments (ref) where status <> 'rejected';

alter table public.mp_events enable row level security;
alter table public.mp_sessions enable row level security;
alter table public.mp_bookings enable row level security;
alter table public.mp_booking_sessions enable row level security;
alter table public.mp_checkins enable row level security;
alter table public.mp_payments enable row level security;
create policy mod_all on public.mp_events for all using ((select public.has_module('mealpass'))) with check ((select public.has_module('mealpass')));
create policy mod_all on public.mp_sessions for all using ((select public.has_module('mealpass'))) with check ((select public.has_module('mealpass')));
create policy mod_all on public.mp_bookings for all using ((select public.has_module('mealpass'))) with check ((select public.has_module('mealpass')));
create policy mod_all on public.mp_booking_sessions for all using ((select public.has_module('mealpass'))) with check ((select public.has_module('mealpass')));
create policy mod_all on public.mp_checkins for all using ((select public.has_module('mealpass'))) with check ((select public.has_module('mealpass')));
create policy own_read on public.mp_payments for select to authenticated using (user_id = (select auth.uid()) or (select public.has_module('mealpass')));
create policy mod_all on public.mp_payments for all using ((select public.has_module('mealpass'))) with check ((select public.has_module('mealpass')));
grant select, insert, update, delete on public.mp_events, public.mp_sessions, public.mp_bookings, public.mp_booking_sessions, public.mp_checkins, public.mp_payments to authenticated;

-- payment screenshots: same private bucket as events, read also by meal pass committee
drop policy if exists ev_pay_read on storage.objects;
create policy ev_pay_read on storage.objects for select to authenticated
  using (bucket_id = 'ev-pay' and ((storage.foldername(name))[1] = (select auth.uid())::text
         or (select public.has_module('events')) or (select public.has_module('mealpass'))));

-- one UPI reference can pay only once across all modules
create or replace function public.pay_ref_used(p_ref text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.ev_payments where ref = p_ref and status <> 'rejected')
      or exists (select 1 from public.mp_payments where ref = p_ref and status <> 'rejected')
$$;

-- ---------- pricing ----------
create or replace function public.mp_price(p_event uuid, p_sessions int, p_adults int, p_children int, p_on date default (now() at time zone 'Asia/Kolkata')::date)
returns table(amount numeric, late_fee numeric, is_package boolean)
language plpgsql stable security definer set search_path = public as $$
declare e public.mp_events; total int; base numeric; late numeric := 0; pkg boolean := false;
begin
  select * into e from public.mp_events where id = p_event;
  if e.id is null then raise exception 'Event not found'; end if;
  select count(*) into total from public.mp_sessions where event_id = p_event;
  if e.kind = 'multi' and p_sessions = total and e.pkg_adult > 0 then
    pkg := true;
    base := p_adults * e.pkg_adult + p_children * (case when e.pkg_child > 0 then e.pkg_child else e.child_rate * p_sessions end);
  else
    base := p_sessions * (p_adults * e.adult_rate + p_children * e.child_rate);
  end if;
  if e.late_from is not null and e.late_extra > 0 and p_on >= e.late_from then
    late := e.late_extra * (p_adults + p_children) * p_sessions;
  end if;
  return query select base + late, late, pkg;
end $$;

-- ---------- resident catalogue ----------
create or replace function public.mp_catalog() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', e.id, 'code', e.code, 'name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'notes', e.notes,
      'kind', e.kind, 'capacity', e.capacity, 'open_date', e.open_date, 'close_date', e.close_date,
      'open', (now() at time zone 'Asia/Kolkata')::date between e.open_date and e.close_date,
      'adult_rate', e.adult_rate, 'child_rate', e.child_rate, 'child_note', e.child_note, 'pkg_adult', e.pkg_adult, 'pkg_child', e.pkg_child,
      'late_from', e.late_from, 'late_extra', e.late_extra,
      'booked', (select coalesce(sum(b.adults + b.children), 0) from public.mp_bookings b where b.event_id = e.id and b.status <> 'cancelled'),
      'sessions', (select coalesce(json_agg(json_build_object('id', s.id, 'label', s.label, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s where s.event_id = e.id))
    order by e.open_date, e.created_at), '[]'::json)
  from public.mp_events e
  where e.published and e.close_date >= (now() at time zone 'Asia/Kolkata')::date - 7
$$;

-- ---------- booking ----------
create or replace function public.mp_book(p_event uuid, p_sessions uuid[], p_adults int, p_children int, p_name text, p_mobile text,
  p_block text default null, p_flat text default null)
returns json
language plpgsql security definer set search_path = public as $$
declare staff boolean := public.has_module('mealpass'); me public.ev_profiles; e public.mp_events; b public.mp_bookings;
  blk text; fno text; owner uuid; n_sess int; used int; pr record; tries int := 0; chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; r text; i int;
  today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  select * into me from public.ev_profiles where user_id = auth.uid();
  select * into e from public.mp_events where id = p_event for update;
  if e.id is null then raise exception 'Event not found'; end if;
  if staff and p_block is not null then
    blk := upper(trim(p_block)); fno := trim(p_flat);
    select user_id into owner from public.ev_profiles where block = blk and flat = fno and regexp_replace(coalesce(mobile,''), '\D', '', 'g') like '%' || right(regexp_replace(coalesce(p_mobile,''), '\D', '', 'g'), 10) limit 1;
  else
    if not e.published or today < e.open_date or today > e.close_date then raise exception 'Booking for this event is not open now'; end if;
    if me.user_id is null then raise exception 'Please fill in your details (block and flat) first'; end if;
    blk := me.block; fno := me.flat; owner := auth.uid();
  end if;
  if blk !~ '^[A-I]$' or fno !~ '^[0-9]{1,4}$' then raise exception 'Enter a valid block and flat'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Enter the name for the pass'; end if;
  if regexp_replace(coalesce(p_mobile, ''), '\D', '', 'g') !~ '[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit mobile number'; end if;
  if coalesce(p_adults, 0) < 0 or coalesce(p_children, 0) < 0 or coalesce(p_adults, 0) + coalesce(p_children, 0) < 1 then raise exception 'Add at least one person'; end if;
  if p_adults > 20 or p_children > 20 then raise exception 'Maximum 20 adults and 20 children in one booking'; end if;
  select count(*) into n_sess from public.mp_sessions where event_id = p_event and id = any(p_sessions);
  if n_sess = 0 or n_sess <> coalesce(array_length(p_sessions, 1), 0) then raise exception 'Choose at least one valid session'; end if;
  if e.kind = 'single' and n_sess <> (select count(*) from public.mp_sessions where event_id = p_event) then raise exception 'This event has a single sitting'; end if;
  if e.capacity > 0 and not staff then
    select coalesce(sum(adults + children), 0) into used from public.mp_bookings where event_id = p_event and status <> 'cancelled';
    if used + p_adults + p_children > e.capacity then raise exception 'Sorry, only % places are left', greatest(e.capacity - used, 0); end if;
  end if;
  if not staff and (select count(*) from public.mp_bookings where user_id = auth.uid() and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many bookings today – please contact the committee'; end if;
  select * into pr from public.mp_price(p_event, n_sess, p_adults, p_children);
  loop
    r := ''; for i in 1..5 loop r := r || substr(chars, 1 + floor(random() * length(chars))::int, 1); end loop;
    begin
      insert into public.mp_bookings (event_id, user_id, pass_no, block, flat, name, mobile, adults, children, amount, late_fee, is_package, status, pay_mode, paid_at, by_committee)
      values (p_event, owner, e.code || '-' || blk || fno || '-' || r, blk, fno, trim(p_name), right(regexp_replace(p_mobile, '\D', '', 'g'), 10), p_adults, p_children,
              pr.amount, pr.late_fee, pr.is_package, case when pr.amount = 0 then 'paid' else 'pending' end,
              case when pr.amount = 0 then 'waived' end, case when pr.amount = 0 then now() end, staff and p_block is not null)
      returning * into b;
      exit;
    exception when unique_violation then tries := tries + 1; if tries > 5 then raise; end if;
    end;
  end loop;
  insert into public.mp_booking_sessions (booking_id, session_id) select b.id, unnest(p_sessions);
  return json_build_object('ok', true, 'id', b.id, 'pass_no', b.pass_no, 'amount', b.amount, 'status', b.status);
end $$;

create or replace function public.mp_cancel(p_booking uuid, p_note text default null) returns json
language plpgsql security definer set search_path = public as $$
declare b public.mp_bookings; staff boolean := public.has_module('mealpass');
begin
  select * into b from public.mp_bookings where id = p_booking for update;
  if b.id is null or (not staff and b.user_id is distinct from auth.uid()) then raise exception 'Booking not found'; end if;
  if b.status = 'cancelled' then raise exception 'Already cancelled'; end if;
  if not staff and b.status <> 'pending' then raise exception 'Paid bookings can be cancelled only by the committee'; end if;
  if not staff and exists (select 1 from public.mp_payments y where y.status = 'submitted' and b.id = any(y.booking_ids)) then
    raise exception 'Your payment is being checked – please contact the committee to cancel'; end if;
  update public.mp_bookings set status = 'cancelled', cancelled_at = now(), cancel_note = coalesce(nullif(trim(p_note), ''), case when staff then 'committee' else 'resident' end) where id = b.id;
  return json_build_object('ok', true);
end $$;

-- committee: cash / UPI / waived
create or replace function public.mp_mark_paid(p_booking uuid, p_mode text, p_ref text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if p_mode not in ('cash','upi','waived') then raise exception 'Choose cash, UPI or waived'; end if;
  update public.mp_bookings set status = 'paid', pay_mode = p_mode, pay_ref = nullif(trim(coalesce(p_ref, '')), ''), paid_at = now(), paid_by = auth.uid()
   where id = p_booking and status = 'pending';
  if not found then raise exception 'Booking is not waiting for payment'; end if;
  return json_build_object('ok', true);
end $$;
create or replace function public.mp_undo_paid(p_booking uuid) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if exists (select 1 from public.mp_checkins where booking_id = p_booking) then raise exception 'Food is already given on this pass'; end if;
  update public.mp_bookings set status = 'pending', pay_mode = null, pay_ref = null, paid_at = null, paid_by = null where id = p_booking and status = 'paid';
  return json_build_object('ok', true);
end $$;

-- ---------- UPI payment (same rules as Events) ----------
create or replace function public.mp_pay_submit(p_bookings uuid[], p_ref text, p_proof text) returns json
language plpgsql security definer set search_path = public as $$
declare n int; amt numeric; pid uuid; v_ref text := regexp_replace(coalesce(p_ref, ''), '\s', '', 'g'); v_proof text := nullif(trim(coalesce(p_proof, '')), '');
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if coalesce(array_length(p_bookings, 1), 0) = 0 then raise exception 'Nothing to pay'; end if;
  if v_ref = '' then raise exception 'Please enter the 12-digit UPI reference number'; end if;
  if v_ref !~ '^[0-9]{12}$' then raise exception 'The UPI reference number must be exactly 12 digits'; end if;
  if v_proof is not null and (split_part(v_proof, '/', 1) <> auth.uid()::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'ev-pay' and o.name = v_proof)) then
    raise exception 'Screenshot upload not found – please attach it again'; end if;
  if (select count(*) from public.mp_payments where user_id = auth.uid() and submitted_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many payment submissions today – please contact the committee'; end if;
  if public.pay_ref_used(v_ref) then raise exception 'This UPI reference number is already used for another payment'; end if;
  select count(*), sum(amount) into n, amt from public.mp_bookings
   where id = any(p_bookings) and user_id = auth.uid() and status = 'pending' and amount > 0;
  if n <> array_length(p_bookings, 1) then raise exception 'Some of these bookings are not yours or are already paid / cancelled'; end if;
  if exists (select 1 from public.mp_payments y where y.status = 'submitted' and y.booking_ids && p_bookings) then
    raise exception 'A payment for these bookings is already waiting for confirmation'; end if;
  insert into public.mp_payments (user_id, booking_ids, amount, ref, proof_path) values (auth.uid(), p_bookings, amt, v_ref, v_proof) returning id into pid;
  return json_build_object('ok', true, 'id', pid, 'amount', amt);
end $$;
create or replace function public.mp_pay_decide(p_pay uuid, p_ok boolean, p_note text) returns json
language plpgsql security definer set search_path = public as $$
declare y public.mp_payments;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  select * into y from public.mp_payments where id = p_pay for update;
  if y.id is null or y.status <> 'submitted' then raise exception 'Payment not found or already decided'; end if;
  if not p_ok and nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Please write the reason for rejecting'; end if;
  update public.mp_payments set status = case when p_ok then 'confirmed' else 'rejected' end, note = nullif(trim(coalesce(p_note, '')), ''),
         decided_at = now(), decided_by = auth.uid() where id = y.id;
  if p_ok then
    update public.mp_bookings set status = 'paid', pay_mode = 'upi', pay_ref = y.ref, paid_at = now(), paid_by = auth.uid()
     where id = any(y.booking_ids) and status = 'pending';
  end if;
  return json_build_object('ok', true);
end $$;
-- the Events UPI check now also looks at meal pass references
create or replace function public.ev_pay_submit(p_regs uuid[], p_ref text, p_proof text) returns json
language plpgsql security definer set search_path = public as $$
declare n int; amt numeric; sid uuid; pid uuid; v_ref text := regexp_replace(coalesce(p_ref, ''), '\s', '', 'g'); v_proof text := nullif(trim(coalesce(p_proof, '')), '');
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if coalesce(array_length(p_regs, 1), 0) = 0 then raise exception 'Nothing to pay'; end if;
  if v_ref = '' then raise exception 'Please enter the 12-digit UPI reference number'; end if;
  if v_ref !~ '^[0-9]{12}$' then raise exception 'The UPI reference number must be exactly 12 digits'; end if;
  if v_proof is not null and (split_part(v_proof, '/', 1) <> auth.uid()::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'ev-pay' and o.name = v_proof)) then
    raise exception 'Screenshot upload not found – please attach it again'; end if;
  if (select count(*) from public.ev_payments where user_id = auth.uid() and submitted_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many payment submissions today – please contact the committee'; end if;
  if public.pay_ref_used(v_ref) then raise exception 'This UPI reference number is already used for another payment'; end if;
  select count(*), sum(r.fee_due), min(i.season_id::text)::uuid into n, amt, sid
    from public.ev_regs r join public.ev_items i on i.id = r.item_id
   where r.id = any(p_regs) and r.user_id = auth.uid() and r.status = 'confirmed' and not r.paid and r.fee_due > 0;
  if n <> array_length(p_regs, 1) then raise exception 'Some of these entries are not yours, are already paid, or are on the waitlist'; end if;
  if exists (select 1 from public.ev_payments y where y.status = 'submitted' and y.reg_ids && p_regs) then
    raise exception 'A payment for these entries is already waiting for confirmation'; end if;
  insert into public.ev_payments (user_id, season_id, reg_ids, amount, ref, proof_path)
  values (auth.uid(), sid, p_regs, amt, v_ref, v_proof) returning id into pid;
  return json_build_object('ok', true, 'id', pid, 'amount', amt);
end $$;

-- ---------- resident: my bookings (QR token only once paid) ----------
create or replace function public.mp_my() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', b.id, 'event_id', b.event_id, 'pass_no', b.pass_no,
      'token', case when b.status = 'paid' then b.token end, 'name', b.name, 'block', b.block, 'flat', b.flat,
      'adults', b.adults, 'children', b.children, 'amount', b.amount, 'late_fee', b.late_fee, 'is_package', b.is_package,
      'status', b.status, 'pay_mode', b.pay_mode, 'created_at', b.created_at, 'cancel_note', b.cancel_note,
      'event', (select json_build_object('name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'close_date', e.close_date) from public.mp_events e where e.id = b.event_id),
      'sessions', (select coalesce(json_agg(json_build_object('id', s.id, 'label', s.label, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s join public.mp_booking_sessions x on x.session_id = s.id and x.booking_id = b.id),
      'given', (select coalesce(json_agg(json_build_object('session_id', c.session_id, 'person_no', c.person_no)), '[]') from public.mp_checkins c where c.booking_id = b.id),
      'pay', (select json_build_object('id', y.id, 'status', y.status, 'ref', y.ref, 'note', y.note, 'submitted_at', y.submitted_at)
              from public.mp_payments y where b.id = any(y.booking_ids) order by y.submitted_at desc limit 1))
    order by b.created_at desc), '[]'::json)
  from public.mp_bookings b where b.user_id = auth.uid()
$$;

-- ---------- public pass page (WhatsApp link; only what is printed on the pass) ----------
create or replace function public.mp_public_pass(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('pass_no', b.pass_no, 'name', b.name, 'flat', b.block || '-' || b.flat, 'adults', b.adults, 'children', b.children,
      'status', b.status, 'event', json_build_object('name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue),
      'sessions', (select coalesce(json_agg(json_build_object('label', s.label, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s join public.mp_booking_sessions x on x.session_id = s.id and x.booking_id = b.id))
  from public.mp_bookings b join public.mp_events e on e.id = b.event_id
  where length(coalesce(p_token, '')) = 32 and b.token = p_token and b.status = 'paid'
$$;

-- ---------- counter ----------
-- QR text: SSMP:<token>:<person no>   (person 0 = whole booking)
create or replace function public.mp_scan(p_code text, p_session uuid) returns json
language plpgsql security definer set search_path = public as $$
declare m text[]; b public.mp_bookings; person int := 0; res text; s public.mp_sessions;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  m := regexp_match(coalesce(p_code, ''), 'SSMP:([0-9a-f]{32}):([0-9]{1,2})');
  if m is not null then select * into b from public.mp_bookings where token = m[1]; person := m[2]::int;
  else select * into b from public.mp_bookings where pass_no = upper(trim(coalesce(p_code, ''))); end if;
  if b.id is null then return json_build_object('result', 'not_found'); end if;
  if person > b.adults + b.children then return json_build_object('result', 'not_found'); end if;
  select * into s from public.mp_sessions where id = p_session;
  if b.status = 'cancelled' then res := 'cancelled';
  elsif b.status <> 'paid' then res := 'unpaid';
  elsif s.id is null or not exists (select 1 from public.mp_booking_sessions where booking_id = b.id and session_id = p_session) then res := 'wrong_session';
  elsif person = 0 then res := 'booking';
  else
    insert into public.mp_checkins (booking_id, session_id, person_no) values (b.id, p_session, person) on conflict do nothing;
    if found then res := 'given'; else res := 'already_given'; end if;
  end if;
  return json_build_object('result', res, 'person', person, 'booking_id', b.id, 'pass_no', b.pass_no, 'name', b.name, 'flat', b.block || '-' || b.flat,
    'adults', b.adults, 'children', b.children, 'status', b.status,
    'event', (select e.name from public.mp_events e where e.id = b.event_id),
    'sessions', (select coalesce(json_agg(json_build_object('id', x.id, 'label', coalesce(x.label, x.meal), 'date', x.date) order by x.date, x.sort), '[]')
                 from public.mp_sessions x join public.mp_booking_sessions y on y.session_id = x.id and y.booking_id = b.id),
    'given', (select coalesce(json_agg(json_build_object('person_no', c.person_no, 'given_at', c.given_at) order by c.person_no), '[]')
              from public.mp_checkins c where c.booking_id = b.id and c.session_id = p_session));
end $$;
create or replace function public.mp_give(p_booking uuid, p_session uuid, p_persons int[], p_given boolean) returns json
language plpgsql security definer set search_path = public as $$
declare b public.mp_bookings;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  select * into b from public.mp_bookings where id = p_booking;
  if b.id is null then raise exception 'Booking not found'; end if;
  if p_given then
    if b.status <> 'paid' then raise exception 'Payment not confirmed'; end if;
    if not exists (select 1 from public.mp_booking_sessions where booking_id = b.id and session_id = p_session) then raise exception 'This pass is not for this session'; end if;
    insert into public.mp_checkins (booking_id, session_id, person_no)
      select b.id, p_session, p from unnest(p_persons) p where p between 1 and b.adults + b.children on conflict do nothing;
  else
    delete from public.mp_checkins where booking_id = b.id and session_id = p_session and person_no = any(p_persons);
  end if;
  return json_build_object('ok', true);
end $$;

revoke execute on function public.mp_price(uuid, int, int, int, date), public.mp_catalog(), public.mp_book(uuid, uuid[], int, int, text, text, text, text),
  public.mp_cancel(uuid, text), public.mp_mark_paid(uuid, text, text), public.mp_undo_paid(uuid), public.mp_pay_submit(uuid[], text, text),
  public.mp_pay_decide(uuid, boolean, text), public.mp_my(), public.mp_scan(text, uuid), public.mp_give(uuid, uuid, int[], boolean),
  public.pay_ref_used(text), public.ev_pay_submit(uuid[], text, text) from public, anon;
grant execute on function public.mp_price(uuid, int, int, int, date), public.mp_catalog(), public.mp_book(uuid, uuid[], int, int, text, text, text, text),
  public.mp_cancel(uuid, text), public.mp_mark_paid(uuid, text, text), public.mp_undo_paid(uuid), public.mp_pay_submit(uuid[], text, text),
  public.mp_pay_decide(uuid, boolean, text), public.mp_my(), public.mp_scan(text, uuid), public.mp_give(uuid, uuid, int[], boolean),
  public.ev_pay_submit(uuid[], text, text) to authenticated;
revoke execute on function public.pay_ref_used(text) from authenticated;
revoke execute on function public.mp_public_pass(text) from public;
grant execute on function public.mp_public_pass(text) to anon, authenticated;

-- ---------- sample event (unpublished; committee edits and publishes) ----------
with e as (
  insert into public.mp_events (code, name, name_gu, icon, venue, notes, kind, capacity, open_date, close_date, published, adult_rate, child_rate, child_note)
  values ('RD27', 'Republic Day Lunch 2027', 'પ્રજાસત્તાક દિન ભોજન 2027', '🍛', 'Society garden', 'Sample event – edit the menu, rates and dates, then publish.',
          'single', 400, '2026-12-20', '2027-01-22', false, 150, 80, 'below 10 years')
  returning id)
insert into public.mp_sessions (event_id, label, date, meal, time_text, sort)
select id, 'Lunch', '2027-01-26', 'Lunch', '12:30 – 2:30 pm', 1 from e;
