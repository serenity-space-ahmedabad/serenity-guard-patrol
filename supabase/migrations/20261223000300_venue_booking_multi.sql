-- Hall & area booking, round 2:
--  * one application can take more than one place (e.g. front parking for dining + back side for the stage), up to 4;
--    each place is held separately (first come, first served), the charge is per program, plus an optional
--    charge for each extra place (₹0 to start; the committee can set it);
--  * sound needs a start and an end time (end by 10:00 pm).
-- vb_bookings keeps the first place in venue_key / area_block / venue_other and all names in venue_name; vb_places has every place.

create table if not exists public.vb_places (
  booking_id uuid not null references public.vb_bookings(id) on delete cascade,
  ord int not null check (ord between 1 and 4),
  venue_key text not null, area_block text check (area_block is null or area_block ~ '^[A-I]$'),
  venue_other text check (venue_other is null or length(venue_other) <= 120),
  venue_name text not null,
  primary key (booking_id, ord)
);
alter table public.vb_places enable row level security;
create index if not exists vb_places_place on public.vb_places (venue_key, area_block);
insert into public.vb_places (booking_id, ord, venue_key, area_block, venue_other, venue_name)
  select id, 1, venue_key, area_block, venue_other, venue_name from public.vb_bookings b
   where not exists (select 1 from public.vb_places x where x.booking_id = b.id);

alter table public.vb_bookings add column if not exists sound_from time;
alter table public.vb_bookings add column if not exists places_n int not null default 1 check (places_n between 1 and 4);
alter table public.vb_bookings drop constraint if exists vb_sound_window;
alter table public.vb_bookings add constraint vb_sound_window check (sound = 'none' or sound_from is null or sound_from < sound_until);
alter table public.vb_config add column if not exists extra_place_rate numeric(10,2) not null default 0 check (extra_place_rate >= 0);
alter table public.vb_config add column if not exists max_places int not null default 4 check (max_places between 1 and 4);

-- does booking a clash with booking b at any of their places, same date and overlapping time?
create or replace function public.vb_overlap(a uuid, b uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.vb_places x join public.vb_places y on public.vb_same(x.venue_key, x.area_block, y.venue_key, y.area_block)
                  where x.booking_id = a and y.booking_id = b)
$$;
revoke all on function public.vb_overlap(uuid, uuid) from public, anon, authenticated;

create or replace function public.vb_ahead(b public.vb_bookings) returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from public.vb_bookings x
   where x.id <> b.id and x.on_date = b.on_date and public.vb_clash(x.slot, b.slot) and x.status in ('submitted','changes') and x.created_at < b.created_at
     and public.vb_overlap(x.id, b.id)
$$;
revoke all on function public.vb_ahead(public.vb_bookings) from public, anon, authenticated;

create or replace function public.vb_row(b public.vb_bookings, p_logs boolean) returns jsonb
language sql stable security definer set search_path = public as $$
  select to_jsonb(b) || jsonb_build_object('total', b.charge + b.deposit, 'ahead', public.vb_ahead(b),
    'places', (select coalesce(jsonb_agg(jsonb_build_object('venue_key', p.venue_key, 'area_block', p.area_block, 'venue_other', p.venue_other, 'venue_name', p.venue_name) order by p.ord), '[]') from public.vb_places p where p.booking_id = b.id),
    'taken', exists (select 1 from public.vb_bookings x where x.id <> b.id and x.on_date = b.on_date and public.vb_clash(x.slot, b.slot) and x.status in ('approved','completed') and public.vb_overlap(x.id, b.id)),
    'log', case when p_logs then (select coalesce(jsonb_agg(jsonb_build_object('at', l.at, 'action', l.action, 'note', l.note, 'by_name', l.by_name) order by l.at), '[]') from public.vb_log l where l.booking_id = b.id) end)
$$;
revoke all on function public.vb_row(public.vb_bookings, boolean) from public, anon, authenticated;

create or replace function public.vb_res_home() returns json
language plpgsql stable security definer set search_path = public as $$
declare c public.vb_config;
begin
  if not public.vb_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into c from public.vb_config where id = 1;
  return json_build_object('pilot_ok', true, 'server_now', now(), 'today', public.vb_today(),
    'cfg', json_build_object('venues', (select coalesce(jsonb_agg(v), '[]') from jsonb_array_elements(c.venues) v where coalesce((v->>'active')::boolean, true)),
      'rate_day', c.rate_day, 'rate_night', c.rate_night, 'rate_full', c.rate_full, 'deposit', c.deposit, 'besnu_free', c.besnu_free, 'min_days', c.min_days, 'max_days', c.max_days,
      'max_guests', c.max_guests, 'sound_end', to_char(c.sound_end, 'HH24:MI'), 'slot_day', c.slot_day, 'slot_night', c.slot_night, 'slot_full', c.slot_full,
      'extra_place_rate', c.extra_place_rate, 'max_places', c.max_places,
      'policy_md', c.policy_md, 'policy_version', c.policy_version, 'policy_updated_at', c.policy_updated_at),
    'units', (select coalesce(json_agg(k order by k), '[]') from public.acc_my_units() k where k = any(c.pilot_flats)),
    -- who booked is not shown to other flats: only place, date, time and whether it is confirmed or requested
    'busy', (select coalesce(json_agg(json_build_object('venue_key', p.venue_key, 'area_block', p.area_block, 'on_date', x.on_date, 'slot', x.slot,
                       'state', case when x.status in ('approved','completed') then 'booked' else 'requested' end,
                       'mine', public.acc_unit_key(x.block, x.flat) in (select public.acc_my_units())) order by x.on_date), '[]')
               from public.vb_bookings x join public.vb_places p on p.booking_id = x.id
              where x.on_date >= public.vb_today() and x.status in ('submitted','changes','approved','completed') and p.venue_key <> 'other'),
    'mine', (select coalesce(json_agg(public.vb_row(x, true) order by x.on_date desc, x.created_at desc), '[]') from public.vb_bookings x
              where public.acc_unit_key(x.block, x.flat) in (select k from public.acc_my_units() k where k = any(c.pilot_flats))));
end $$;

-- apply, or edit and resubmit an application sent back for changes. p.places = [{venue_key, area_block, venue_other}] (1 to max_places)
create or replace function public.vb_submit(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.vb_config; r public.vb_bookings; e public.vb_bookings; unit text; d date; today date := public.vb_today(); pr numeric[]; sf time; su time; g int; ref text; n int; vmax int;
        pl jsonb; v jsonb; ab text; i int := 0; names text[] := '{}'; keys text[] := '{}'; pls jsonb := '[]'; vn text; held text;
begin
  if not public.vb_pilot() then raise exception 'Hall booking is being tested with a few flats right now.' using hint = 'denied'; end if;
  select * into c from public.vb_config where id = 1;
  unit := public.acc_unit_key(p->>'block', p->>'flat');
  if unit is null or unit not in (select k from public.acc_my_units() k where k = any(c.pilot_flats)) then
    raise exception 'You can book only for your own flat, as verified by the committee.' using hint = 'vbUnit'; end if;
  if coalesce((p->>'undertaking')::boolean, false) is not true then raise exception 'Please read the rules and accept the undertaking.' using hint = 'vbUnd'; end if;
  if (p->>'policy_version')::int is distinct from c.policy_version then raise exception 'The booking rules were updated. Please read the latest rules and accept again.' using hint = 'vbPolicy'; end if;
  if coalesce(p->>'occupant', '') not in ('owner','tenant') or coalesce(p->>'slot', '') not in ('day','night','full')
     or coalesce(p->>'occasion', '') not in ('birthday','anniversary','wedding','religious','gettogether','besnu','besnu_food','meeting','other')
     or coalesce(p->>'food', '') not in ('none','packed','caterer','cook') or coalesce(p->>'sound', '') not in ('none','speaker','dj') then
    raise exception 'Please answer every question in the form.' using hint = 'vbMissing'; end if;

  -- places (older app versions send one place as venue_key / area_block / venue_other)
  if jsonb_typeof(p->'places') = 'array' and jsonb_array_length(p->'places') > 0 then pl := p->'places';
  else pl := jsonb_build_array(jsonb_build_object('venue_key', p->>'venue_key', 'area_block', p->>'area_block', 'venue_other', p->>'venue_other')); end if;
  if jsonb_array_length(pl) > c.max_places then raise exception 'You can choose at most % places in one application.', c.max_places using hint = 'vbVenue'; end if;
  vmax := c.max_guests;
  for v in select * from jsonb_array_elements(pl) loop
    i := i + 1;
    if v->>'venue_key' = 'other' then
      if length(trim(coalesce(v->>'venue_other', ''))) < 3 then raise exception 'Place %: please describe the place you want to use.', i using hint = 'vbVenue'; end if;
      ab := null; vn := 'Other: ' || trim(v->>'venue_other');
      pls := pls || jsonb_build_object('k', 'other', 'ab', null, 'other', trim(v->>'venue_other'), 'name', vn);
    else
      select x into v from jsonb_array_elements(c.venues) x where x->>'k' = v->>'venue_key' and coalesce((x->>'active')::boolean, true);
      if v is null then raise exception 'Place %: please choose a place.', i using hint = 'vbVenue'; end if;
      ab := nullif(upper(trim(coalesce(pl->(i - 1)->>'area_block', ''))), '');
      if jsonb_typeof(v->'blocks') = 'array' and jsonb_array_length(v->'blocks') > 0 then
        if ab is null or not (v->'blocks') ? ab then raise exception 'Place %: please choose which block''s % you want (%).', i, lower(v->>'name'), (select string_agg(x, ', ') from jsonb_array_elements_text(v->'blocks') x) using hint = 'vbBlock'; end if;
      else ab := null; end if;
      vn := (v->>'name') || case when ab is not null then ' – ' || ab || ' block' else '' end;
      vmax := least(vmax, coalesce(nullif(v->>'max_guests', '')::int, c.max_guests));
      if (v->>'k') || '|' || coalesce(ab, '') = any(keys) then raise exception 'Place %: % is chosen twice.', i, vn using hint = 'vbVenue'; end if;
      keys := keys || ((v->>'k') || '|' || coalesce(ab, ''));
      pls := pls || jsonb_build_object('k', v->>'k', 'ab', ab, 'other', null, 'name', vn);
    end if;
    names := names || vn;
  end loop;

  d := nullif(p->>'on_date', '')::date;
  if d is null then raise exception 'Please choose the date of the program.' using hint = 'vbDate'; end if;
  if d < today then raise exception 'The date has already passed.' using hint = 'vbDate'; end if;
  if p->>'occasion' <> 'besnu' and d < today + c.min_days then raise exception 'Please apply at least % days before the program (besnu can be booked any time).', c.min_days using hint = 'vbDate'; end if;
  if d > today + c.max_days then raise exception 'Bookings open % days ahead.', c.max_days using hint = 'vbDate'; end if;
  g := nullif(p->>'guests', '')::int;
  if g is null or g < 1 then raise exception 'Please enter the expected number of guests.' using hint = 'vbGuests'; end if;
  if g > vmax then raise exception 'At most % people are allowed for this place.', vmax using hint = 'vbGuests'; end if;
  if p->>'food' = 'cook' and length(trim(coalesce(p->>'cook_area', ''))) < 3 then raise exception 'Please write where the caterer will cook (kitchen area).' using hint = 'vbCook'; end if;
  if p->>'occasion' = 'besnu' and p->>'food' <> 'none' then raise exception 'A besnu with food is booked as "Besnu with food".' using hint = 'vbBesnu'; end if;
  if p->>'occasion' = 'other' and length(trim(coalesce(p->>'occasion_note', ''))) < 3 then raise exception 'Please write what the program is.' using hint = 'vbOcc'; end if;
  sf := nullif(p->>'sound_from', '')::time; su := nullif(p->>'sound_until', '')::time;
  if p->>'sound' <> 'none' then
    if sf is null or su is null then raise exception 'Please give the sound start and end time.' using hint = 'vbSound'; end if;
    if su > c.sound_end then raise exception 'As per the police notification, sound is not allowed after %.', to_char(c.sound_end, 'HH12:MI am') using hint = 'vbSound'; end if;
    if sf < time '06:00' then raise exception 'Sound can start from 6:00 am.' using hint = 'vbSound'; end if;
    if sf >= su then raise exception 'The sound end time must be after the start time.' using hint = 'vbSound'; end if;
  else sf := null; su := null; end if;
  pr := public.vb_price(c, p->>'slot', p->>'occasion');
  if pr[1] > 0 then pr[1] := pr[1] + c.extra_place_rate * (jsonb_array_length(pls) - 1); end if;
  ref := nullif(regexp_replace(coalesce(p->>'pay_ref', ''), '\s', '', 'g'), '');
  if pr[1] + pr[2] > 0 then
    if coalesce(p->>'pay_mode', '') not in ('upi','office') then raise exception 'Please pay the charge and deposit with the application.' using hint = 'vbPay'; end if;
    if p->>'pay_mode' = 'upi' and (ref is null or ref !~ '^[0-9]{12}$') then raise exception 'Please enter the 12-digit UPI reference (UTR) of your payment.' using hint = 'vbPay'; end if;
  end if;
  if p->>'pay_mode' <> 'upi' or pr[1] + pr[2] = 0 then ref := null; end if;

  -- one lock per place and date, in a fixed order
  for v in select x from jsonb_array_elements(pls) x where x->>'k' <> 'other' order by x->>'k', x->>'ab' loop
    perform pg_advisory_xact_lock(hashtext('vb' || (v->>'k') || coalesce(v->>'ab', '') || d::text));
  end loop;
  if nullif(p->>'id', '') is not null then
    select * into r from public.vb_bookings where id = (p->>'id')::uuid for update;
    if r.id is null or public.acc_unit_key(r.block, r.flat) <> unit then raise exception 'Application not found.' using hint = 'denied'; end if;
    if r.status not in ('submitted','changes') then raise exception 'This application has already been decided and cannot be edited.' using hint = 'vbState'; end if;
  end if;
  if ref is not null and exists (select 1 from public.vb_bookings x where x.pay_ref = ref and x.status not in ('withdrawn','rejected') and x.id is distinct from r.id) then
    raise exception 'This UPI reference is already used for another application.' using hint = 'vbPay'; end if;
  -- first come, first served: every place must be free at that time
  for v in select x from jsonb_array_elements(pls) x where x->>'k' <> 'other' loop
    select x.* into e from public.vb_bookings x join public.vb_places q on q.booking_id = x.id
     where public.vb_same(q.venue_key, q.area_block, v->>'k', v->>'ab') and x.on_date = d and public.vb_clash(x.slot, p->>'slot')
       and x.status in ('submitted','changes','approved','completed') and x.id is distinct from r.id order by x.created_at limit 1;
    if e.id is not null then
      raise exception '% is already % for % on %. Please choose another time on that date, another date, or another place.', v->>'name',
        case when e.status in ('approved','completed') then 'booked' else 'applied for (waiting for the committee)' end,
        case e.slot when 'day' then 'the day program' when 'night' then 'the night program' else 'the full day and night' end, to_char(d, 'DD-Mon-YYYY') using hint = 'vbTaken'; end if;
  end loop;
  if exists (select 1 from public.vb_bookings x where public.acc_unit_key(x.block, x.flat) = unit and x.on_date = d and public.vb_clash(x.slot, p->>'slot')
             and x.status in ('submitted','changes','approved') and x.id is distinct from r.id) then
    raise exception 'Your flat already has an application for that date and time. Add the extra place to that application instead.' using hint = 'vbDup'; end if;
  select count(*) into n from public.vb_bookings x where public.acc_unit_key(x.block, x.flat) = unit and x.status in ('submitted','changes','approved') and x.on_date >= today and x.id is distinct from r.id;
  if n >= c.active_per_flat then raise exception 'A flat can have at most % open bookings at a time.', c.active_per_flat using hint = 'vbLimit'; end if;

  if r.id is null then
    insert into public.vb_bookings (user_id, block, flat, applicant_name, mobile, occupant, venue_key, venue_name, venue_other, area_block, places_n, cook_area, on_date, slot, occasion, occasion_note, guests, food,
                                    sound, sound_from, sound_until, tent, extra_power, charge, deposit, pay_mode, pay_ref, undertaking_at, policy_version)
    values (auth.uid(), split_part(unit, '-', 1), split_part(unit, '-', 2), (select name from public.ev_profiles where user_id = auth.uid()), (select mobile from public.ev_profiles where user_id = auth.uid()),
            p->>'occupant', pls->0->>'k', array_to_string(names, ' + '), pls->0->>'other', pls->0->>'ab', jsonb_array_length(pls), case when p->>'food' = 'cook' then trim(p->>'cook_area') end,
            d, p->>'slot', p->>'occasion', nullif(trim(p->>'occasion_note'), ''), g, p->>'food', p->>'sound', sf, su,
            coalesce((p->>'tent')::boolean, false), coalesce((p->>'extra_power')::boolean, false), pr[1], pr[2],
            case when pr[1] + pr[2] = 0 then 'none' else p->>'pay_mode' end, ref, now(), c.policy_version)
    returning * into r;
    insert into public.vb_log (booking_id, by_name, action) values (r.id, public.evc_my_name(), 'submitted');
  else
    update public.vb_bookings set occupant = p->>'occupant', venue_key = pls->0->>'k', venue_name = array_to_string(names, ' + '), venue_other = pls->0->>'other', area_block = pls->0->>'ab',
           places_n = jsonb_array_length(pls), cook_area = case when p->>'food' = 'cook' then trim(p->>'cook_area') end, on_date = d,
           slot = p->>'slot', occasion = p->>'occasion', occasion_note = nullif(trim(p->>'occasion_note'), ''), guests = g, food = p->>'food', sound = p->>'sound', sound_from = sf, sound_until = su,
           tent = coalesce((p->>'tent')::boolean, false), extra_power = coalesce((p->>'extra_power')::boolean, false), charge = pr[1], deposit = pr[2],
           pay_mode = case when pr[1] + pr[2] = 0 then 'none' else p->>'pay_mode' end, pay_ref = ref, undertaking_at = now(), policy_version = c.policy_version,
           status = 'submitted', updated_at = now()
     where id = r.id returning * into r;
    delete from public.vb_places where booking_id = r.id;
    insert into public.vb_log (booking_id, by_name, action) values (r.id, public.evc_my_name(), 'resubmitted');
  end if;
  insert into public.vb_places (booking_id, ord, venue_key, area_block, venue_other, venue_name)
    select r.id, o, x->>'k', x->>'ab', x->>'other', x->>'name' from jsonb_array_elements(pls) with ordinality t(x, o);
  return json_build_object('id', r.id, 'app_no', r.app_no, 'status', r.status, 'ahead', public.vb_ahead(r), 'total', r.charge + r.deposit);
end $$;

create or replace function public.vb_decide(p_id uuid, p_decision text, p_note text, p_pay_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r public.vb_bookings; e public.vb_bookings; q record;
begin
  if not public.has_module('venue') then raise exception 'Only the committee can decide.' using hint = 'denied'; end if;
  if p_decision not in ('approved','rejected','changes') then raise exception 'Choose approve, send back or reject.' using hint = 'denied'; end if;
  if p_decision <> 'approved' and nullif(trim(p_note), '') is null then raise exception 'Please write what the resident should know or change.' using hint = 'vbNote'; end if;
  select * into r from public.vb_bookings where id = p_id for update;
  if r.id is null then raise exception 'Application not found.' using hint = 'denied'; end if;
  if r.status <> 'submitted' then raise exception 'Only a waiting application can be decided (this one is %).', r.status using hint = 'vbState'; end if;
  if p_decision = 'approved' then
    for q in select venue_key, area_block from public.vb_places where booking_id = r.id and venue_key <> 'other' order by venue_key, area_block loop
      perform pg_advisory_xact_lock(hashtext('vb' || q.venue_key || coalesce(q.area_block, '') || r.on_date::text));
    end loop;
    if r.charge + r.deposit > 0 and coalesce(p_pay_ok, false) is not true then raise exception 'Please confirm that the charge and deposit reached the society account before approving.' using hint = 'vbPayOk'; end if;
    if exists (select 1 from public.vb_bookings x where x.id <> r.id and x.on_date = r.on_date and public.vb_clash(x.slot, r.slot) and x.status in ('approved','completed') and public.vb_overlap(x.id, r.id)) then
      raise exception 'A place in this application is already approved for someone else at that time.' using hint = 'vbTaken'; end if;
    select * into e from public.vb_bookings x where x.id <> r.id and x.on_date = r.on_date and public.vb_clash(x.slot, r.slot)
       and x.status in ('submitted','changes') and x.created_at < r.created_at and public.vb_overlap(x.id, r.id) order by x.created_at limit 1;
    if e.id is not null then raise exception 'First come, first served: application #% (flat %-%) for the same place and time came earlier. Decide that one first.', e.app_no, e.block, e.flat using hint = 'vbQueue'; end if;
  end if;
  update public.vb_bookings set status = p_decision, committee_note = nullif(trim(p_note), ''), decided_by = auth.uid(), decided_at = now(), updated_at = now(),
         pay_ok = case when p_decision = 'approved' then charge + deposit > 0 else pay_ok end,
         refund_due = case when p_decision = 'rejected' and pay_mode <> 'none' then charge + deposit else refund_due end
   where id = r.id;
  insert into public.vb_log (booking_id, by_name, action, note) values (r.id, public.evc_my_name(), p_decision, nullif(trim(p_note), ''));
end $$;

-- settings: also the charge for each extra place and the most places per application
create or replace function public.vb_settings(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare c public.vb_config; ks text[];
begin
  if not public.has_module('venue') then raise exception 'Only the committee can change booking settings.' using hint = 'denied'; end if;
  select * into c from public.vb_config where id = 1 for update;
  if exists (select 1 from unnest(array['rate_day','rate_night','rate_full','deposit','extra_place_rate']) k where p ? k and ((p->>k)::numeric < 0 or (p->>k)::numeric <> round((p->>k)::numeric, 2))) then
    raise exception 'Charges and deposit must be zero or more, in rupees and paise.' using hint = 'vbSet'; end if;
  if p ? 'min_days' and (p->>'min_days')::int not between 0 and 60 then raise exception 'Minimum days before must be 0 to 60.' using hint = 'vbSet'; end if;
  if p ? 'max_days' and (p->>'max_days')::int not between 7 and 400 then raise exception 'Booking window must be 7 to 400 days.' using hint = 'vbSet'; end if;
  if p ? 'max_guests' and (p->>'max_guests')::int not between 10 and 2000 then raise exception 'Maximum guests must be 10 to 2000.' using hint = 'vbSet'; end if;
  if p ? 'active_per_flat' and (p->>'active_per_flat')::int not between 1 and 10 then raise exception 'Open bookings per flat must be 1 to 10.' using hint = 'vbSet'; end if;
  if p ? 'max_places' and (p->>'max_places')::int not between 1 and 4 then raise exception 'Places per application must be 1 to 4.' using hint = 'vbSet'; end if;
  if p ? 'venues' then
    if jsonb_typeof(p->'venues') <> 'array' or jsonb_array_length(p->'venues') < 1 then raise exception 'Keep at least one place.' using hint = 'vbSet'; end if;
    select array_agg(x->>'k') into ks from jsonb_array_elements(p->'venues') x;
    if exists (select 1 from jsonb_array_elements(p->'venues') x where coalesce(x->>'k', '') !~ '^[a-z0-9_]{2,20}$' or x->>'k' = 'other' or length(trim(coalesce(x->>'name', ''))) < 3
               or coalesce(x->>'kind', '') not in ('hall','open')
               or (x ? 'blocks' and (jsonb_typeof(x->'blocks') <> 'array' or exists (select 1 from jsonb_array_elements_text(x->'blocks') b where b !~ '^[A-I]$'))) or (x ? 'max_guests' and nullif(x->>'max_guests', '') is not null and (x->>'max_guests')::int not between 10 and 2000))
       or cardinality(ks) <> (select count(distinct k) from unnest(ks) k) then raise exception 'Each place needs a short unique code, a name and a type.' using hint = 'vbSet'; end if;
  end if;
  if p ? 'policy_md' and length(trim(p->>'policy_md')) < 50 then raise exception 'The rules text looks empty.' using hint = 'vbSet'; end if;
  update public.vb_config set
    venues = coalesce(p->'venues', venues),
    rate_day = coalesce((p->>'rate_day')::numeric, rate_day), rate_night = coalesce((p->>'rate_night')::numeric, rate_night), rate_full = coalesce((p->>'rate_full')::numeric, rate_full),
    deposit = coalesce((p->>'deposit')::numeric, deposit), besnu_free = coalesce((p->>'besnu_free')::boolean, besnu_free),
    extra_place_rate = coalesce((p->>'extra_place_rate')::numeric, extra_place_rate), max_places = coalesce((p->>'max_places')::int, max_places),
    min_days = coalesce((p->>'min_days')::int, min_days), max_days = coalesce((p->>'max_days')::int, max_days), max_guests = coalesce((p->>'max_guests')::int, max_guests),
    active_per_flat = coalesce((p->>'active_per_flat')::int, active_per_flat), sound_end = coalesce(nullif(p->>'sound_end', '')::time, sound_end),
    slot_day = coalesce(nullif(trim(p->>'slot_day'), ''), slot_day), slot_night = coalesce(nullif(trim(p->>'slot_night'), ''), slot_night), slot_full = coalesce(nullif(trim(p->>'slot_full'), ''), slot_full),
    policy_md = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then p->>'policy_md' else policy_md end,
    policy_version = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then policy_version + 1 else policy_version end,
    policy_updated_at = case when p ? 'policy_md' and p->>'policy_md' is distinct from policy_md then now() else policy_updated_at end,
    updated_at = now(), updated_by = auth.uid()
  where id = 1 returning * into c;
  return json_build_object('policy_version', c.policy_version);
end $$;

-- rules text: several places in one application, sound start and end time
update public.vb_config set
  policy_md = replace(replace(replace(policy_md,
    '| Any other common place | Please describe it in the application; the committee decides if it is suitable |',
    '| Any other common place | Please describe it in the application; the committee decides if it is suitable |' || chr(10) || chr(10) ||
    'One application can include **up to 4 places** for the same program (for example a parking area for dining and the back side of a block for the stage). Each place is checked and held separately. The charge is per program; the committee may set a charge for each extra place.'),
    '- State in the application whether you will use sound (speaker or DJ / band) and **until what time**.',
    '- State in the application whether you will use sound (speaker or DJ / band) and the **start and end time** of the sound.'),
    '- સાઉન્ડ વાપરવાના હો તો તેનો સમય અરજીમાં લખવો.',
    '- સાઉન્ડ વાપરવાના હો તો તે ક્યારે શરૂ થશે અને ક્યારે બંધ થશે તે સમય અરજીમાં લખવો.'),
  policy_version = policy_version + 1, policy_updated_at = now()
 where id = 1 and policy_md not like '%up to 4 places%';
