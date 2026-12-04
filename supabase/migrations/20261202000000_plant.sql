-- Water plant rounds: borewell motors (manual) + pressure pumps (automatic) + underground tank.
-- Guard scans the QR at each place, records each machine's state and (for pumps) a 10-second sound level.
-- Committee configures machines and round times. All times are server time (IST).

create table public.plant_equipment (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  name          text not null,
  name_hi       text,
  name_gu       text,
  kind          text not null check (kind in ('borewell','pressure_pump','tank','other')),
  sound_check   boolean not null default false,   -- running: 10-sec video with sound (QR in view) to measure volume
  photo_required boolean not null default true,   -- live photo of the panel with its QR in view
  checkpoint_id uuid references public.checkpoints(id) on delete set null,  -- place (QR) where it is
  baseline_db   numeric(5,1),                     -- fixed "normal" sound level; null = learn automatically
  sort          integer not null default 0,
  active        boolean not null default true,
  notes         text,
  created_at    timestamptz not null default now()
);

insert into public.plant_equipment (code, name, name_hi, name_gu, kind, sound_check, sort) values
  ('BW1', 'Borewell Motor 1', 'बोरवेल मोटर 1', 'બોરવેલ મોટર 1', 'borewell', false, 1),
  ('BW2', 'Borewell Motor 2', 'बोरवेल मोटर 2', 'બોરવેલ મોટર 2', 'borewell', false, 2),
  ('PP1', 'Pressure Pump 1',  'प्रेशर पंप 1',  'પ્રેશર પંપ 1',  'pressure_pump', true, 3),
  ('PP2', 'Pressure Pump 2',  'प्रेशर पंप 2',  'પ્રેશર પંપ 2',  'pressure_pump', true, 4),
  ('PP3', 'Pressure Pump 3',  'प्रेशर पंप 3',  'પ્રેશર પંપ 3',  'pressure_pump', true, 5),
  ('PP4', 'Pressure Pump 4',  'प्रेशर पंप 4',  'પ્રેશર પંપ 4',  'pressure_pump', true, 6),
  ('UGT', 'Underground Tank', 'भूमिगत टंकी',   'ભૂગર્ભ ટાંકી',  'tank', false, 7);

-- Round times (2 in the day, 2 at night by default; committee can change)
create table public.plant_schedule (
  id         uuid primary key default gen_random_uuid(),
  label      text not null,
  start_time time not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
insert into public.plant_schedule (label, start_time) values
  ('Morning round', '09:00'), ('Afternoon round', '15:00'), ('Night round', '21:00'), ('Late night round', '01:00');

create table public.plant_checks (
  id           uuid primary key default gen_random_uuid(),
  check_date   date not null,
  schedule_id  uuid references public.plant_schedule(id) on delete set null,   -- null = extra check
  slot_time    time,
  guard_id     uuid references public.guards(id) on delete set null,
  code         text not null,                 -- one-time code burned into the photos
  started_at   timestamptz not null default now(),
  finished_at  timestamptz,
  status       text not null default 'open' check (status in ('open','done')),
  flags        text[] not null default '{}',
  note         text,
  reviewed_by  uuid references auth.users(id) on delete set null,
  reviewed_at  timestamptz,
  review_note  text
);
create index on public.plant_checks (check_date);
create unique index plant_checks_one_per_slot on public.plant_checks (check_date, schedule_id) where schedule_id is not null;

create table public.plant_check_places (
  id            uuid primary key default gen_random_uuid(),
  check_id      uuid not null references public.plant_checks(id) on delete cascade,
  checkpoint_id uuid not null references public.checkpoints(id) on delete cascade,
  scanned_at    timestamptz not null default now(),
  photo_path    text,
  no_qr_reason  text,
  flags         text[] not null default '{}',
  unique (check_id, checkpoint_id)
);

create table public.plant_check_items (
  id           uuid primary key default gen_random_uuid(),
  check_id     uuid not null references public.plant_checks(id) on delete cascade,
  equipment_id uuid not null references public.plant_equipment(id) on delete cascade,
  state        text not null check (state in ('RUNNING','OFF','FAULT','FULL','OVERFLOW','HALF','LOW')),
  action       text check (action in ('TURNED_ON','TURNED_OFF')),
  noise        text check (noise in ('NORMAL','SOME','LOUD')),
  sound_db     numeric(5,1),
  sound_peak   numeric(5,1),
  baseline_db  numeric(5,1),
  audio_path   text,                          -- 10-sec video with sound (pumps)
  photo_path   text,                          -- live photo of the panel (QR in view)
  qr_ok        boolean not null default false, -- the machine's QR was read by the camera
  note         text,
  flags        text[] not null default '{}',
  saved_at     timestamptz not null default now(),
  unique (check_id, equipment_id)
);
create index on public.plant_check_items (equipment_id, saved_at);

insert into public.app_settings (key, value, note) values
  ('plant_window_minutes',     '60',    'Water plant round: minutes allowed after the round time (later = LATE)'),
  ('plant_sound_seconds',      '10',    'Seconds of sound to record near each running pressure pump'),
  ('plant_sound_alert_db',     '6',     'Flag a pump when its sound is this many dB above its normal level'),
  ('plant_pumps_running',      '2',     'How many pressure pumps normally run at one time'),
  ('plant_borewell_day_start', '05:00', 'Borewell motors are expected ON from this time …'),
  ('plant_borewell_day_end',   '23:59', '… until this time (OFF is normal outside it, e.g. at night when the tank is full)'),
  ('plant_reminders',          'off',   'on = phone alert to guards when a water plant round starts')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.plant_now() returns table (today date, nowt time, tz text)
language sql stable security definer set search_path = public as $$
  select (now() at time zone coalesce(public.setting('timezone'), 'Asia/Kolkata'))::date,
         (now() at time zone coalesce(public.setting('timezone'), 'Asia/Kolkata'))::time,
         coalesce(public.setting('timezone'), 'Asia/Kolkata')
$$;

-- normal sound level of a machine: fixed value, or median of its last 10 normal recordings (needs 3)
create or replace function public.plant_baseline(p_eq uuid) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select baseline_db from public.plant_equipment where id = p_eq),
    (select case when count(*) >= 3 then percentile_cont(0.5) within group (order by sound_db)::numeric(5,1) end
       from (select sound_db from public.plant_check_items
              where equipment_id = p_eq and sound_db is not null and state = 'RUNNING'
                and not (flags && array['SOUND_HIGH','NOISE_LOUD']) and coalesce(noise,'NORMAL') = 'NORMAL'
              order by saved_at desc limit 10) x))
$$;

-- ---------------------------------------------------------------------
-- Guard: today's rounds and machines
-- ---------------------------------------------------------------------
create or replace function public.plant_today() returns json
language plpgsql security definer set search_path = public as $$
declare
  n record; win int := coalesce(public.setting('plant_window_minutes'), '60')::int;
begin
  if not public.is_active_guard() and not public.is_admin() then raise exception 'Not allowed'; end if;
  select * into n from public.plant_now();
  return json_build_object(
    'server_now', now(), 'date', n.today, 'window_minutes', win,
    'sound_seconds', coalesce(public.setting('plant_sound_seconds'), '10')::int,
    'alert_db', coalesce(public.setting('plant_sound_alert_db'), '6')::numeric,
    'pumps_running', coalesce(public.setting('plant_pumps_running'), '2')::int,
    'slots', coalesce((select json_agg(json_build_object(
        'schedule_id', s.id, 'label', s.label, 'time', to_char(s.start_time, 'HH24:MI'),
        'check_id', c.id, 'done', c.status = 'done', 'finished_at', c.finished_at, 'flags', c.flags,
        'state', case when c.status = 'done' then 'done'
                      when c.id is not null then 'open'
                      when n.nowt < s.start_time then 'upcoming'
                      when n.nowt <= s.start_time + make_interval(mins => win) then 'due'
                      else 'late' end) order by s.start_time)
      from public.plant_schedule s
      left join public.plant_checks c on c.schedule_id = s.id and c.check_date = n.today
      where s.active), '[]'::json),
    'open_check', (select json_build_object('id', c.id, 'code', c.code, 'schedule_id', c.schedule_id, 'started_at', c.started_at,
                      'places', coalesce((select json_agg(p.checkpoint_id) from public.plant_check_places p where p.check_id = c.id), '[]'::json),
                      'items', coalesce((select json_object_agg(i.equipment_id, json_build_object('state', i.state, 'action', i.action, 'noise', i.noise, 'sound_db', i.sound_db))
                                           from public.plant_check_items i where i.check_id = c.id), '{}'::json))
                     from public.plant_checks c where c.status = 'open' and c.guard_id = auth.uid() and c.started_at > now() - interval '3 hours'
                     order by c.started_at desc limit 1),
    'places', coalesce((select json_agg(json_build_object('checkpoint_id', cp.id, 'name', cp.name, 'area', cp.area) order by cp.name)
                          from public.checkpoints cp where cp.id in (select checkpoint_id from public.plant_equipment where active)), '[]'::json),
    'equipment', coalesce((select json_agg(json_build_object(
        'id', e.id, 'code', e.code, 'name', e.name, 'name_hi', e.name_hi, 'name_gu', e.name_gu, 'kind', e.kind,
        'sound_check', e.sound_check, 'photo_required', e.photo_required, 'checkpoint_id', e.checkpoint_id, 'baseline_db', public.plant_baseline(e.id),
        'last', (select json_build_object('state', i.state, 'at', i.saved_at, 'sound_db', i.sound_db) from public.plant_check_items i
                  where i.equipment_id = e.id order by i.saved_at desc limit 1)) order by e.sort, e.code)
      from public.plant_equipment e where e.active), '[]'::json)
  );
end $$;

create or replace function public.plant_start_check(p_schedule_id uuid) returns json
language plpgsql security definer set search_path = public as $$
declare n record; c public.plant_checks; s public.plant_schedule;
begin
  if not public.is_active_guard() then raise exception 'Not an active guard'; end if;
  select * into n from public.plant_now();
  if p_schedule_id is not null then
    select * into s from public.plant_schedule where id = p_schedule_id and active;
    if s.id is null then raise exception 'Unknown round'; end if;
    if n.nowt < s.start_time - interval '15 minutes' then raise exception 'This round starts at %', to_char(s.start_time, 'HH24:MI'); end if;
    select * into c from public.plant_checks where check_date = n.today and schedule_id = s.id;
    if c.id is not null then
      if c.status = 'done' then raise exception 'This round is already done'; end if;
      update public.plant_checks set guard_id = auth.uid() where id = c.id returning * into c;   -- another guard continues it
      return json_build_object('id', c.id, 'code', c.code, 'resumed', true, 'server_now', now());
    end if;
  end if;
  insert into public.plant_checks (check_date, schedule_id, slot_time, guard_id, code)
  values (n.today, s.id, s.start_time, auth.uid(), lpad((floor(random() * 10000))::int::text, 4, '0'))
  returning * into c;
  return json_build_object('id', c.id, 'code', c.code, 'resumed', false, 'server_now', now());
end $$;

-- QR (or "QR not working" with a reason) at one place of the round
create or replace function public.plant_scan_place(p_check_id uuid, p_qr text, p_checkpoint_id uuid, p_photo_path text, p_no_qr_reason text)
returns json language plpgsql security definer set search_path = public as $$
declare
  c public.plant_checks; cp public.checkpoints; old_cp uuid; tok text; v_flags text[] := '{}'; photo_ok boolean := false; target uuid;
begin
  select * into c from public.plant_checks where id = p_check_id and guard_id = auth.uid() and status = 'open';
  if c.id is null then raise exception 'Round not open'; end if;
  if p_photo_path is not null then
    select exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = p_photo_path
                     and o.name like (auth.uid()::text || '/plant/%') and o.created_at > now() - interval '30 minutes') into photo_ok;
  end if;
  if p_qr is not null then
    tok := case when p_qr like 'SSP1:%' then substr(p_qr, 6) end;
    select * into cp from public.checkpoints where qr_token = tok and active;
    if cp.id is null then
      select checkpoint_id into old_cp from public.checkpoint_old_tokens where token = tok;
      if old_cp is not null then raise exception 'OLD_QR: this QR sticker has been replaced. Scan the new QR on the wall.'; end if;
      raise exception 'This QR is not a water plant place';
    end if;
    if not exists (select 1 from public.plant_equipment where checkpoint_id = cp.id and active) then
      raise exception 'Wrong place: % is not part of the water plant round', cp.name;
    end if;
    target := cp.id;
  else
    -- QR not working: needs a reason and a photo of the place; the guard picks the place
    if nullif(trim(p_no_qr_reason), '') is null or not photo_ok then raise exception 'Photo and reason are needed when the QR does not work'; end if;
    target := p_checkpoint_id;
    if not exists (select 1 from public.plant_equipment where checkpoint_id = target and active) then raise exception 'Choose the place'; end if;
    v_flags := v_flags || 'NO_QR'::text;
  end if;
  if not photo_ok then v_flags := v_flags || 'NO_PHOTO'::text; end if;
  insert into public.plant_check_places (check_id, checkpoint_id, photo_path, no_qr_reason, flags)
  values (c.id, target, case when photo_ok then p_photo_path end, case when p_qr is null then nullif(trim(p_no_qr_reason), '') end, v_flags)
  on conflict (check_id, checkpoint_id) do update set scanned_at = now(),
     photo_path = coalesce(excluded.photo_path, plant_check_places.photo_path), no_qr_reason = excluded.no_qr_reason, flags = excluded.flags;
  return json_build_object('ok', true, 'checkpoint_id', target, 'flags', v_flags, 'server_time', now());
end $$;

create or replace function public.plant_save_item(
  p_check_id uuid, p_equipment_id uuid, p_state text, p_action text, p_noise text,
  p_sound_db numeric, p_sound_peak numeric, p_audio_path text, p_photo_path text, p_qr text, p_note text
) returns json language plpgsql security definer set search_path = public as $$
declare
  c public.plant_checks; e public.plant_equipment; n record; v_flags text[] := '{}'; base numeric;
  audio_ok boolean := false; photo_ok boolean := false; qr_cp uuid; old_cp uuid; tok text; v_qr_ok boolean := false;
  alert numeric := coalesce(public.setting('plant_sound_alert_db'), '6')::numeric;
  ds time := coalesce(public.setting('plant_borewell_day_start'), '05:00')::time;
  de time := coalesce(public.setting('plant_borewell_day_end'), '23:59')::time;
begin
  select * into c from public.plant_checks where id = p_check_id and guard_id = auth.uid() and status = 'open';
  if c.id is null then raise exception 'Round not open'; end if;
  select * into e from public.plant_equipment where id = p_equipment_id and active;
  if e.id is null then raise exception 'Unknown machine'; end if;
  if e.kind = 'tank' and p_state not in ('FULL','OVERFLOW','HALF','LOW') then raise exception 'Choose the tank level'; end if;
  if e.kind <> 'tank' and p_state not in ('RUNNING','OFF','FAULT') then raise exception 'Choose running / off / fault'; end if;
  if p_action is not null and e.kind <> 'borewell' then raise exception 'Only borewell motors are switched by hand'; end if;
  if p_state = 'FAULT' and nullif(trim(p_note), '') is null then raise exception 'Say what the fault is'; end if;
  select * into n from public.plant_now();

  -- media must be fresh files from this guard's camera (no gallery / old photos)
  if p_photo_path is not null then
    select exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = p_photo_path
                     and o.name like (auth.uid()::text || '/plant/%') and o.created_at > now() - interval '30 minutes') into photo_ok;
  end if;
  if p_audio_path is not null then
    select exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = p_audio_path
                     and o.name like (auth.uid()::text || '/plant/%') and o.created_at > now() - interval '30 minutes') into audio_ok;
  end if;
  if e.sound_check and p_state = 'RUNNING' and (p_sound_db is null or not audio_ok) then
    raise exception 'Record the 10-second video with sound of this pump';
  end if;
  if e.photo_required and not photo_ok then raise exception 'Take the photo of this machine panel'; end if;

  -- the QR on the panel must be the machine's own place
  if p_qr is not null then
    tok := case when p_qr like 'SSP1:%' then substr(p_qr, 6) end;
    select id into qr_cp from public.checkpoints where qr_token = tok and active;
    if qr_cp is null then
      select checkpoint_id into old_cp from public.checkpoint_old_tokens where token = tok;
      if old_cp is not null then raise exception 'OLD_QR: this QR sticker has been replaced. Use the new QR.'; end if;
      raise exception 'This QR is not ours';
    end if;
    if e.checkpoint_id is not null and qr_cp <> e.checkpoint_id then
      raise exception 'Wrong QR: this QR belongs to another place';
    end if;
    v_qr_ok := true;
    insert into public.plant_check_places (check_id, checkpoint_id, photo_path, flags)
    values (c.id, qr_cp, case when photo_ok then p_photo_path end, '{}') on conflict (check_id, checkpoint_id) do nothing;
  elsif e.checkpoint_id is not null
        and not exists (select 1 from public.plant_check_places where check_id = c.id and checkpoint_id = e.checkpoint_id) then
    v_flags := v_flags || 'NO_QR'::text;        -- QR not seen at this machine (photo still live)
  end if;

  base := public.plant_baseline(e.id);
  if p_state = 'FAULT' then v_flags := v_flags || 'FAULT'::text; end if;
  if p_state = 'OVERFLOW' then v_flags := v_flags || 'TANK_OVERFLOW'::text; end if;
  if p_state = 'LOW' then v_flags := v_flags || 'TANK_LOW'::text; end if;
  if p_noise = 'LOUD' then v_flags := v_flags || 'NOISE_LOUD'::text; elsif p_noise = 'SOME' then v_flags := v_flags || 'NOISE_SOME'::text; end if;
  if p_sound_db is not null and base is not null and p_sound_db > base + alert then v_flags := v_flags || 'SOUND_HIGH'::text; end if;
  if e.kind = 'borewell' and p_state = 'OFF' and n.nowt between ds and de and coalesce(p_action, '') <> 'TURNED_OFF' then
    v_flags := v_flags || 'BOREWELL_OFF_DAY'::text;
  end if;
  if p_action is not null then v_flags := v_flags || p_action; end if;

  insert into public.plant_check_items (check_id, equipment_id, state, action, noise, sound_db, sound_peak, baseline_db, audio_path, photo_path, qr_ok, note, flags)
  values (c.id, e.id, p_state, p_action, case when e.sound_check and p_state = 'RUNNING' then coalesce(p_noise, 'NORMAL') end,
          p_sound_db, p_sound_peak, base, case when audio_ok then p_audio_path end, case when photo_ok then p_photo_path end, v_qr_ok,
          nullif(trim(p_note), ''), v_flags)
  on conflict (check_id, equipment_id) do update set state = excluded.state, action = excluded.action, noise = excluded.noise,
     sound_db = excluded.sound_db, sound_peak = excluded.sound_peak, baseline_db = excluded.baseline_db,
     audio_path = coalesce(excluded.audio_path, plant_check_items.audio_path), photo_path = coalesce(excluded.photo_path, plant_check_items.photo_path),
     qr_ok = excluded.qr_ok or plant_check_items.qr_ok, note = excluded.note, flags = excluded.flags, saved_at = now();
  return json_build_object('ok', true, 'flags', v_flags, 'baseline_db', base, 'qr_ok', v_qr_ok);
end $$;

create or replace function public.plant_finish_check(p_check_id uuid, p_note text) returns json
language plpgsql security definer set search_path = public as $$
declare
  c public.plant_checks; missing int; running int; expect int := coalesce(public.setting('plant_pumps_running'), '2')::int;
  win int := coalesce(public.setting('plant_window_minutes'), '60')::int; v_flags text[] := '{}'; item_flags text[];
begin
  select * into c from public.plant_checks where id = p_check_id and guard_id = auth.uid() and status = 'open' for update;
  if c.id is null then raise exception 'Round not open'; end if;
  select count(*) into missing from public.plant_equipment e where e.active
     and not exists (select 1 from public.plant_check_items i where i.check_id = c.id and i.equipment_id = e.id);
  if missing > 0 then raise exception '% machine(s) not checked yet', missing; end if;
  select count(*) into running from public.plant_check_items i join public.plant_equipment e on e.id = i.equipment_id
   where i.check_id = c.id and e.kind = 'pressure_pump' and i.state = 'RUNNING';
  if exists (select 1 from public.plant_equipment where kind = 'pressure_pump' and active) and running <> expect then
    v_flags := v_flags || ('PUMPS_RUNNING_' || running)::text;
  end if;
  if c.slot_time is not null and (now() at time zone coalesce(public.setting('timezone'), 'Asia/Kolkata'))
       > (c.check_date + c.slot_time + make_interval(mins => win)) then
    v_flags := v_flags || 'LATE'::text;
  end if;
  select coalesce(array_agg(distinct f), '{}') into item_flags
    from (select unnest(flags) f from public.plant_check_items where check_id = c.id
          union all select unnest(flags) from public.plant_check_places where check_id = c.id) x
   where f not in ('TURNED_ON','TURNED_OFF');
  update public.plant_checks set status = 'done', finished_at = now(), flags = v_flags || item_flags, note = nullif(trim(p_note), '')
   where id = c.id returning * into c;
  return json_build_object('ok', true, 'flags', c.flags, 'running_pumps', running, 'server_time', now());
end $$;

-- ---------------------------------------------------------------------
-- Security
-- ---------------------------------------------------------------------
alter table public.plant_equipment    enable row level security;
alter table public.plant_schedule     enable row level security;
alter table public.plant_checks       enable row level security;
alter table public.plant_check_places enable row level security;
alter table public.plant_check_items  enable row level security;
create policy admin_all on public.plant_equipment    for all using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.plant_schedule     for all using (public.is_admin()) with check (public.is_admin());
create policy admin_all on public.plant_checks       for all using (public.is_admin()) with check (public.is_admin());
create policy admin_read on public.plant_check_places for select using (public.is_admin());
create policy admin_read on public.plant_check_items  for select using (public.is_admin());

revoke all on function public.plant_now() from public, anon, authenticated;
revoke all on function public.plant_baseline(uuid) from public, anon, authenticated;
revoke all on function public.plant_today() from public, anon;
revoke all on function public.plant_start_check(uuid) from public, anon;
revoke all on function public.plant_scan_place(uuid, text, uuid, text, text) from public, anon;
revoke all on function public.plant_save_item(uuid, uuid, text, text, text, numeric, numeric, text, text, text, text) from public, anon;
revoke all on function public.plant_finish_check(uuid, text) from public, anon;
grant execute on function public.plant_today(), public.plant_start_check(uuid), public.plant_scan_place(uuid, text, uuid, text, text),
  public.plant_save_item(uuid, uuid, text, text, text, numeric, numeric, text, text, text, text), public.plant_finish_check(uuid, text) to authenticated;
