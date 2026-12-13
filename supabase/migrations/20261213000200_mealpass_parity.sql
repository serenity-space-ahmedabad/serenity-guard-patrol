-- Meal Pass: features carried over from the earlier stand-alone Meal Pass app
--  1. Real flats only (society_flats; configurable per society)
--  2. Payment records: cash / UPI / other (cheque, bank) / waived, note, who collected the cash, bulk mark-paid
--  3. Cancellation rules per event: paid bookings cancellable until a date (refund due → refund recorded),
--     unpaid bookings cancelled automatically N days before the first session
--  4. Audit trail: every reversal needs a reason and is logged (who, when, what)
--  5. Group pickup: one QR collects several paid passes of the same family
-- (Resident-side pass images and the committee overview are in the web app.)

-- ---------- 1. flats ----------
create table if not exists public.society_flats (
  block text not null,
  flat  text not null,
  bhk   text,
  primary key (block, flat)
);
alter table public.society_flats enable row level security;
create policy read_all on public.society_flats for select to authenticated using (true);
grant select on public.society_flats to authenticated;
-- Serenity Space: blocks A–I, floors 1–11 have flats 01–04; floor 12 has 01–02 (block F: 01–04). B–F are 2 BHK, A, G, H, I are 3 BHK.
insert into public.society_flats (block, flat, bhk)
select b, (fl * 100 + u)::text, case when b in ('B','C','D','E','F') then '2BHK' else '3BHK' end
from unnest(array['A','B','C','D','E','F','G','H','I']) b, generate_series(1, 12) fl, generate_series(1, 4) u
where fl < 12 or u <= 2 or b = 'F'
on conflict do nothing;

create or replace function public.valid_flat(p_block text, p_flat text) returns boolean
language sql stable security definer set search_path = public as $$
  select not exists (select 1 from public.society_flats)        -- no list loaded = accept any
      or exists (select 1 from public.society_flats where block = upper(trim(p_block)) and flat = trim(p_flat))
$$;
create or replace function public.flat_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (tg_op = 'INSERT' or new.block is distinct from old.block or new.flat is distinct from old.flat)
     and not public.valid_flat(new.block, new.flat) then
    raise exception 'Flat %-% does not exist in the society', new.block, new.flat using errcode = '22023';
  end if;
  return new;
end $$;
drop trigger if exists flat_guard on public.ev_profiles;
create trigger flat_guard before insert or update on public.ev_profiles for each row execute function public.flat_guard();
drop trigger if exists flat_guard on public.mp_bookings;
create trigger flat_guard before insert or update on public.mp_bookings for each row execute function public.flat_guard();
revoke all on function public.flat_guard() from public, anon, authenticated;

-- ---------- 4. audit trail ----------
create table if not exists public.mp_audit (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid default auth.uid(),
  actor_name text,
  action     text not null,
  booking_id uuid,
  pass_no    text,
  detail     text,
  reason     text
);
create index if not exists mp_audit_at on public.mp_audit (at desc);
alter table public.mp_audit enable row level security;
create policy mod_read on public.mp_audit for select to authenticated using ((select public.has_module('mealpass')));
grant select on public.mp_audit to authenticated;
create or replace function public.mp_log(p_action text, p_booking uuid, p_detail text, p_reason text) returns void
language sql security definer set search_path = public as $$
  insert into public.mp_audit (actor, actor_name, action, booking_id, pass_no, detail, reason)
  values (auth.uid(), coalesce((select name from public.admins where user_id = auth.uid()), (select name from public.ev_profiles where user_id = auth.uid()), 'system'),
          p_action, p_booking, (select pass_no from public.mp_bookings where id = p_booking), p_detail, nullif(trim(coalesce(p_reason, '')), ''))
$$;
revoke all on function public.mp_log(text, uuid, text, text) from public, anon, authenticated;

-- ---------- 2. payment records ----------
alter table public.mp_bookings drop constraint if exists mp_bookings_pay_mode_check;
alter table public.mp_bookings add constraint mp_bookings_pay_mode_check check (pay_mode in ('cash','upi','other','waived'));
alter table public.mp_bookings add column if not exists pay_note text;
alter table public.mp_bookings add column if not exists collected_name text;     -- who physically received the cash
alter table public.mp_bookings add column if not exists paid_by_name text;       -- committee member who marked it paid

drop function if exists public.mp_mark_paid(uuid, text, text);
create or replace function public.mp_mark_paid(p_booking uuid, p_mode text, p_ref text, p_note text default null, p_collected text default null) returns json
language plpgsql security definer set search_path = public as $$
declare me text := coalesce((select name from public.admins where user_id = auth.uid()), 'committee');
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if p_mode not in ('cash','upi','other','waived') then raise exception 'Choose cash, UPI, other or waived'; end if;
  if p_mode in ('other','waived') and nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Write a note (cheque no., bank, or reason for waiving)'; end if;
  update public.mp_bookings set status = 'paid', pay_mode = p_mode, pay_ref = nullif(trim(coalesce(p_ref, '')), ''), pay_note = nullif(trim(coalesce(p_note, '')), ''),
         collected_name = case when p_mode = 'cash' then coalesce(nullif(trim(coalesce(p_collected, '')), ''), me) end,
         paid_at = now(), paid_by = auth.uid(), paid_by_name = me
   where id = p_booking and status = 'pending';
  if not found then raise exception 'Booking is not waiting for payment'; end if;
  perform public.mp_log('paid', p_booking, p_mode || coalesce(' · ' || nullif(trim(p_ref), ''), '') || coalesce(' · collected by ' || nullif(trim(p_collected), ''), ''), p_note);
  return json_build_object('ok', true);
end $$;
create or replace function public.mp_mark_paid_bulk(p_bookings uuid[], p_mode text, p_ref text, p_note text, p_collected text) returns json
language plpgsql security definer set search_path = public as $$
declare x uuid; n int := 0;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  foreach x in array coalesce(p_bookings, '{}') loop
    if exists (select 1 from public.mp_bookings where id = x and status = 'pending') then perform public.mp_mark_paid(x, p_mode, p_ref, p_note, p_collected); n := n + 1; end if;
  end loop;
  return json_build_object('ok', true, 'count', n);
end $$;
drop function if exists public.mp_undo_paid(uuid);
create or replace function public.mp_undo_paid(p_booking uuid, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
declare b public.mp_bookings;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then raise exception 'A reason is needed'; end if;
  if exists (select 1 from public.mp_checkins where booking_id = p_booking) then raise exception 'Food is already given on this pass'; end if;
  select * into b from public.mp_bookings where id = p_booking and status = 'paid';
  if b.id is null then raise exception 'Booking is not paid'; end if;
  update public.mp_bookings set status = 'pending', pay_mode = null, pay_ref = null, pay_note = null, collected_name = null, paid_at = null, paid_by = null, paid_by_name = null where id = b.id;
  perform public.mp_log('undo_paid', b.id, b.pay_mode || ' ₹' || b.amount, p_reason);
  return json_build_object('ok', true);
end $$;

-- ---------- 3. cancellation rules ----------
alter table public.mp_events add column if not exists cancel_paid text not null default 'no';
alter table public.mp_events drop constraint if exists mp_events_cancel_paid_chk;
alter table public.mp_events add constraint mp_events_cancel_paid_chk check (cancel_paid in ('no','until'));
alter table public.mp_events add column if not exists cancel_until date;
alter table public.mp_events add column if not exists unpaid_cancel_days int check (unpaid_cancel_days is null or unpaid_cancel_days between 0 and 60);
alter table public.mp_bookings add column if not exists cancelled_by uuid;
alter table public.mp_bookings add column if not exists refund_status text check (refund_status in ('due','paid','none'));
alter table public.mp_bookings add column if not exists refund_note text;
alter table public.mp_bookings add column if not exists refund_by_name text;
alter table public.mp_bookings add column if not exists refund_at timestamptz;

create or replace function public.mp_cancel(p_booking uuid, p_note text default null) returns json
language plpgsql security definer set search_path = public as $$
declare b public.mp_bookings; e public.mp_events; staff boolean := public.has_module('mealpass'); today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  select * into b from public.mp_bookings where id = p_booking for update;
  if b.id is null or (not staff and b.user_id is distinct from auth.uid()) then raise exception 'Booking not found'; end if;
  select * into e from public.mp_events where id = b.event_id;
  if b.status = 'cancelled' then raise exception 'Already cancelled'; end if;
  if exists (select 1 from public.mp_checkins where booking_id = b.id) then raise exception 'Food is already given on this pass'; end if;
  if b.user_id = auth.uid() and not (staff and nullif(trim(coalesce(p_note, '')), '') is not null and p_note <> 'resident') then
    -- resident's own cancellation
    if b.status = 'paid' and not (e.cancel_paid = 'until' and today <= e.cancel_until) then raise exception 'Paid bookings for this event cannot be cancelled now – please contact the committee'; end if;
    if exists (select 1 from public.mp_payments y where y.status = 'submitted' and b.id = any(y.booking_ids)) then
      raise exception 'Your payment is being checked – please contact the committee to cancel'; end if;
  elsif not staff then raise exception 'Not allowed';
  elsif nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'A reason is needed';
  end if;
  update public.mp_bookings set status = 'cancelled', cancelled_at = now(), cancelled_by = auth.uid(),
         cancel_note = coalesce(nullif(trim(coalesce(p_note, '')), ''), 'resident'),
         refund_status = case when b.status = 'paid' and b.amount > 0 and b.pay_mode <> 'waived' then 'due' end
   where id = b.id;
  perform public.mp_log('cancel', b.id, b.status || ' ₹' || b.amount, coalesce(p_note, 'resident'));
  return json_build_object('ok', true, 'refund_due', b.status = 'paid' and b.amount > 0 and b.pay_mode is distinct from 'waived');
end $$;
create or replace function public.mp_record_refund(p_booking uuid, p_paid boolean, p_note text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Write how the money was returned (or why not)'; end if;
  update public.mp_bookings set refund_status = case when p_paid then 'paid' else 'none' end, refund_note = trim(p_note), refund_at = now(),
         refund_by_name = coalesce((select name from public.admins where user_id = auth.uid()), 'committee')
   where id = p_booking and refund_status = 'due';
  if not found then raise exception 'No refund is due on this booking'; end if;
  perform public.mp_log(case when p_paid then 'refund_paid' else 'refund_none' end, p_booking, null, p_note);
  return json_build_object('ok', true);
end $$;
create or replace function public.mp_restore(p_booking uuid, p_reason text) returns json
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if nullif(trim(coalesce(p_reason, '')), '') is null then raise exception 'A reason is needed'; end if;
  update public.mp_bookings set status = case when paid_at is not null and refund_status is distinct from 'paid' then 'paid' else 'pending' end,
         cancelled_at = null, cancelled_by = null, cancel_note = null, refund_status = null
   where id = p_booking and status = 'cancelled';
  if not found then raise exception 'Booking is not cancelled'; end if;
  perform public.mp_log('restore', p_booking, null, p_reason);
  return json_build_object('ok', true);
end $$;
-- daily: cancel unpaid bookings N days before the first session (UPI payments waiting for checking are kept)
create or replace function public.mp_auto_cancel() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  with c as (
    update public.mp_bookings b set status = 'cancelled', cancelled_at = now(), cancel_note = 'auto: not paid in time'
      from public.mp_events e
     where e.id = b.event_id and b.status = 'pending' and e.unpaid_cancel_days is not null
       and (now() at time zone 'Asia/Kolkata')::date >= (select min(s.date) from public.mp_sessions s where s.event_id = e.id) - e.unpaid_cancel_days
       and not exists (select 1 from public.mp_payments y where y.status = 'submitted' and b.id = any(y.booking_ids))
    returning b.id)
  select count(*) into n from c;
  insert into public.mp_audit (actor_name, action, detail) select 'system', 'auto_cancel', n || ' unpaid bookings' where n > 0;
  return n;
end $$;
revoke all on function public.mp_auto_cancel() from public, anon, authenticated;
select cron.schedule('mealpass-auto-cancel', '35 18 * * *', $$ select public.mp_auto_cancel() $$);   -- 00:05 India time

-- ---------- give / un-give with reasons; group pickup ----------
drop function if exists public.mp_give(uuid, uuid, int[], boolean);
create or replace function public.mp_give(p_booking uuid, p_session uuid, p_persons int[], p_given boolean, p_reason text default null, p_scanned boolean default false) returns json
language plpgsql security definer set search_path = public as $$
declare b public.mp_bookings; n int;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  select * into b from public.mp_bookings where id = p_booking;
  if b.id is null then raise exception 'Booking not found'; end if;
  if not p_scanned and nullif(trim(coalesce(p_reason, '')), '') is null then raise exception 'A reason is needed when the pass is not scanned'; end if;
  if p_given then
    if b.status <> 'paid' then raise exception 'Payment not confirmed'; end if;
    if not exists (select 1 from public.mp_booking_sessions where booking_id = b.id and session_id = p_session) then raise exception 'This pass is not for this session'; end if;
    insert into public.mp_checkins (booking_id, session_id, person_no)
      select b.id, p_session, p from unnest(p_persons) p where p between 1 and b.adults + b.children on conflict do nothing;
    get diagnostics n = row_count;
    if not p_scanned then perform public.mp_log('given_without_qr', b.id, 'persons ' || array_to_string(p_persons, ','), p_reason); end if;
  else
    if nullif(trim(coalesce(p_reason, '')), '') is null then raise exception 'A reason is needed to undo'; end if;
    delete from public.mp_checkins where booking_id = b.id and session_id = p_session and person_no = any(p_persons);
    get diagnostics n = row_count;
    perform public.mp_log('not_given', b.id, 'persons ' || array_to_string(p_persons, ','), p_reason);
  end if;
  return json_build_object('ok', true, 'count', n);
end $$;
-- group QR:  SSMG:<token>,<token>,…  → all persons of each paid booking for this session
create or replace function public.mp_scan_group(p_code text, p_session uuid) returns json
language plpgsql security definer set search_path = public as $$
declare tok text; b public.mp_bookings; res jsonb := '[]'::jsonb; n int; st text;
begin
  if not public.has_module('mealpass') then raise exception 'Not allowed'; end if;
  if coalesce(p_code, '') !~ '^SSMG:[0-9a-f]{32}(,[0-9a-f]{32}){0,11}$' then return json_build_object('result', 'not_found'); end if;
  foreach tok in array string_to_array(substr(p_code, 6), ',') loop
    select * into b from public.mp_bookings where token = tok;
    if b.id is null then continue; end if;
    if b.status <> 'paid' then st := case when b.status = 'cancelled' then 'cancelled' else 'unpaid' end; n := 0;
    elsif not exists (select 1 from public.mp_booking_sessions where booking_id = b.id and session_id = p_session) then st := 'wrong_session'; n := 0;
    else
      insert into public.mp_checkins (booking_id, session_id, person_no)
        select b.id, p_session, p from generate_series(1, b.adults + b.children) p on conflict do nothing;
      get diagnostics n = row_count; st := case when n > 0 then 'given' else 'already_given' end;
    end if;
    res := res || jsonb_build_object('pass_no', b.pass_no, 'name', b.name, 'flat', b.block || '-' || b.flat, 'persons', b.adults + b.children, 'given_now', n, 'result', st);
  end loop;
  return json_build_object('result', 'group', 'passes', res, 'dishes', (select coalesce(sum((x->>'given_now')::int), 0) from jsonb_array_elements(res) x));
end $$;

revoke execute on function public.mp_mark_paid(uuid, text, text, text, text), public.mp_mark_paid_bulk(uuid[], text, text, text, text), public.mp_undo_paid(uuid, text),
  public.mp_cancel(uuid, text), public.mp_record_refund(uuid, boolean, text), public.mp_restore(uuid, text),
  public.mp_give(uuid, uuid, int[], boolean, text, boolean), public.mp_scan_group(text, uuid), public.valid_flat(text, text) from public, anon;
grant execute on function public.mp_mark_paid(uuid, text, text, text, text), public.mp_mark_paid_bulk(uuid[], text, text, text, text), public.mp_undo_paid(uuid, text),
  public.mp_cancel(uuid, text), public.mp_record_refund(uuid, boolean, text), public.mp_restore(uuid, text),
  public.mp_give(uuid, uuid, int[], boolean, text, boolean), public.mp_scan_group(text, uuid), public.valid_flat(text, text) to authenticated;

-- residents see cancellation rules and refund state
create or replace function public.mp_catalog() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', e.id, 'code', e.code, 'name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'venue_gu', e.venue_gu, 'notes', e.notes, 'notes_gu', e.notes_gu,
      'kind', e.kind, 'capacity', e.capacity, 'open_date', e.open_date, 'close_date', e.close_date,
      'open', (now() at time zone 'Asia/Kolkata')::date between e.open_date and e.close_date,
      'adult_rate', e.adult_rate, 'child_rate', e.child_rate, 'child_note', e.child_note, 'pkg_adult', e.pkg_adult, 'pkg_child', e.pkg_child,
      'late_from', e.late_from, 'late_extra', e.late_extra, 'cancel_paid', e.cancel_paid, 'cancel_until', e.cancel_until, 'unpaid_cancel_days', e.unpaid_cancel_days,
      'booked', (select coalesce(sum(b.adults + b.children), 0) from public.mp_bookings b where b.event_id = e.id and b.status <> 'cancelled'),
      'sessions', (select coalesce(json_agg(json_build_object('id', s.id, 'label', s.label, 'label_gu', s.label_gu, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s where s.event_id = e.id))
    order by e.open_date, e.created_at), '[]'::json)
  from public.mp_events e
  where e.published and e.close_date >= (now() at time zone 'Asia/Kolkata')::date - 7
$$;
create or replace function public.mp_my() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', b.id, 'event_id', b.event_id, 'pass_no', b.pass_no,
      'token', case when b.status = 'paid' then b.token end, 'name', b.name, 'block', b.block, 'flat', b.flat,
      'adults', b.adults, 'children', b.children, 'amount', b.amount, 'late_fee', b.late_fee, 'is_package', b.is_package,
      'status', b.status, 'pay_mode', b.pay_mode, 'created_at', b.created_at, 'cancel_note', b.cancel_note, 'refund_status', b.refund_status,
      'event', (select json_build_object('name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'venue_gu', e.venue_gu, 'close_date', e.close_date,
                 'cancel_paid', e.cancel_paid, 'cancel_until', e.cancel_until) from public.mp_events e where e.id = b.event_id),
      'sessions', (select coalesce(json_agg(json_build_object('id', s.id, 'label', s.label, 'label_gu', s.label_gu, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s join public.mp_booking_sessions x on x.session_id = s.id and x.booking_id = b.id),
      'given', (select coalesce(json_agg(json_build_object('session_id', c.session_id, 'person_no', c.person_no)), '[]') from public.mp_checkins c where c.booking_id = b.id),
      'pay', (select json_build_object('id', y.id, 'status', y.status, 'ref', y.ref, 'note', y.note, 'submitted_at', y.submitted_at)
              from public.mp_payments y where b.id = any(y.booking_ids) order by y.submitted_at desc limit 1))
    order by b.created_at desc), '[]'::json)
  from public.mp_bookings b where b.user_id = auth.uid()
$$;
revoke execute on function public.mp_catalog(), public.mp_my() from public, anon;
grant execute on function public.mp_catalog(), public.mp_my() to authenticated;
