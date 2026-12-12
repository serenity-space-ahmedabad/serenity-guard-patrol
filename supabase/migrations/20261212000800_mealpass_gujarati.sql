-- Gujarati text for meal pass events (venue, note, session labels)
alter table public.mp_events add column if not exists venue_gu text;
alter table public.mp_events add column if not exists notes_gu text;
alter table public.mp_sessions add column if not exists label_gu text;

create or replace function public.mp_catalog() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', e.id, 'code', e.code, 'name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'venue_gu', e.venue_gu, 'notes', e.notes, 'notes_gu', e.notes_gu,
      'kind', e.kind, 'capacity', e.capacity, 'open_date', e.open_date, 'close_date', e.close_date,
      'open', (now() at time zone 'Asia/Kolkata')::date between e.open_date and e.close_date,
      'adult_rate', e.adult_rate, 'child_rate', e.child_rate, 'child_note', e.child_note, 'pkg_adult', e.pkg_adult, 'pkg_child', e.pkg_child,
      'late_from', e.late_from, 'late_extra', e.late_extra,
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
      'status', b.status, 'pay_mode', b.pay_mode, 'created_at', b.created_at, 'cancel_note', b.cancel_note,
      'event', (select json_build_object('name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'venue_gu', e.venue_gu, 'close_date', e.close_date) from public.mp_events e where e.id = b.event_id),
      'sessions', (select coalesce(json_agg(json_build_object('id', s.id, 'label', s.label, 'label_gu', s.label_gu, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s join public.mp_booking_sessions x on x.session_id = s.id and x.booking_id = b.id),
      'given', (select coalesce(json_agg(json_build_object('session_id', c.session_id, 'person_no', c.person_no)), '[]') from public.mp_checkins c where c.booking_id = b.id),
      'pay', (select json_build_object('id', y.id, 'status', y.status, 'ref', y.ref, 'note', y.note, 'submitted_at', y.submitted_at)
              from public.mp_payments y where b.id = any(y.booking_ids) order by y.submitted_at desc limit 1))
    order by b.created_at desc), '[]'::json)
  from public.mp_bookings b where b.user_id = auth.uid()
$$;

create or replace function public.mp_public_pass(p_token text) returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('pass_no', b.pass_no, 'name', b.name, 'flat', b.block || '-' || b.flat, 'adults', b.adults, 'children', b.children,
      'status', b.status, 'event', json_build_object('name', e.name, 'name_gu', e.name_gu, 'icon', e.icon, 'venue', e.venue, 'venue_gu', e.venue_gu),
      'sessions', (select coalesce(json_agg(json_build_object('label', s.label, 'label_gu', s.label_gu, 'date', s.date, 'meal', s.meal, 'time_text', s.time_text) order by s.date, s.sort), '[]')
                   from public.mp_sessions s join public.mp_booking_sessions x on x.session_id = s.id and x.booking_id = b.id))
  from public.mp_bookings b join public.mp_events e on e.id = b.event_id
  where length(coalesce(p_token, '')) = 32 and b.token = p_token and b.status = 'paid'
$$;
revoke execute on function public.mp_catalog(), public.mp_my() from public, anon;
grant execute on function public.mp_catalog(), public.mp_my() to authenticated;
revoke execute on function public.mp_public_pass(text) from public;
grant execute on function public.mp_public_pass(text) to anon, authenticated;
update public.mp_events set venue_gu = 'સોસાયટી ગાર્ડન', notes_gu = 'નમૂનાનો કાર્યક્રમ – મેનુ, દર અને તારીખ બદલીને પ્રકાશિત કરો.' where code = 'RD27' and venue_gu is null;
update public.mp_sessions set label_gu = 'બપોરનું ભોજન' where label = 'Lunch' and label_gu is null;
