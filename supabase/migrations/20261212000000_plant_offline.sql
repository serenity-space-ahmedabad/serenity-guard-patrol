-- Water plant round, offline-friendly:
--  * the whole round is done on the phone (works without network in the basement) and sent as ONE bundle
--    when the phone is back online; media files are uploaded first, then plant_submit_round() saves everything.
--  * QR is optional: a live photo is enough (QR read in the photo is recorded as a bonus).
--  * pressure pumps: only running / off for each pump + ONE sound recording for the pump room.

alter table public.plant_checks add column if not exists client_id uuid;
alter table public.plant_checks add column if not exists synced_at timestamptz;
create unique index if not exists plant_checks_client_id on public.plant_checks (client_id) where client_id is not null;

insert into public.app_settings (key, value, note) values
  ('plant_offline_hours', '12', 'A water plant round saved on the phone without network is accepted if it reaches the server within this many hours')
on conflict (key) do nothing;
update public.app_settings set note = 'Seconds of sound to record once in the pressure pump room' where key = 'plant_sound_seconds';
update public.app_settings set note = 'Flag the pumps when the pump room sound is this many dB above normal' where key = 'plant_sound_alert_db';

-- normal pump-room sound: median of the last 10 normal recordings of any pump (one recording covers all pumps)
create or replace function public.plant_pump_baseline() returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select min(baseline_db) from public.plant_equipment where kind = 'pressure_pump' and active and baseline_db is not null),
    (select case when count(*) >= 3 then percentile_cont(0.5) within group (order by sound_db)::numeric(5,1) end
       from (select distinct on (i.check_id) i.sound_db from public.plant_check_items i join public.plant_equipment e on e.id = i.equipment_id
              where e.kind = 'pressure_pump' and i.sound_db is not null and not (i.flags && array['SOUND_HIGH','NOISE_LOUD'])
              order by i.check_id, i.saved_at desc) x
       ))
$$;

create or replace function public.plant_submit_round(p jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  tz    text := coalesce(public.setting('timezone'), 'Asia/Kolkata');
  hrs   int  := coalesce(public.setting('plant_offline_hours'), '12')::int;
  win   int  := coalesce(public.setting('plant_window_minutes'), '60')::int;
  alert numeric := coalesce(public.setting('plant_sound_alert_db'), '6')::numeric;
  expect int := coalesce(public.setting('plant_pumps_running'), '2')::int;
  ds time := coalesce(public.setting('plant_borewell_day_start'), '05:00')::time;
  de time := coalesce(public.setting('plant_borewell_day_end'), '23:59')::time;
  v_cid uuid := (p->>'client_id')::uuid;
  v_start timestamptz; v_end timestamptz; v_date date; s public.plant_schedule; c public.plant_checks;
  e public.plant_equipment; it jsonb; v_state text; v_flags text[]; all_flags text[] := '{}'; chk_flags text[] := '{}';
  ok_media boolean; tok text; qr_cp uuid; v_qr_ok boolean; base numeric; running int := 0; pumps jsonb := p->'pumps';
  snd numeric; snd_peak numeric; snd_path text; snd_ok boolean := false; has_pumps boolean;
begin
  if not public.is_active_guard() then raise exception 'Not an active guard'; end if;
  if v_cid is null then raise exception 'Missing round id'; end if;
  select * into c from public.plant_checks where client_id = v_cid;
  if c.id is not null then   -- already received (phone retried after a lost reply)
    return json_build_object('ok', true, 'id', c.id, 'flags', c.flags, 'duplicate', true, 'server_time', now());
  end if;

  -- times come from the phone's server-synced clock; accept them only inside a sane range
  v_start := (p->>'started_at')::timestamptz; v_end := (p->>'finished_at')::timestamptz;
  if v_start is null or v_start > now() + interval '2 minutes' or v_start < now() - make_interval(hours => hrs) then
    raise exception 'This round is too old to upload (more than % hours)', hrs;
  end if;
  if v_end is null or v_end < v_start or v_end > now() + interval '2 minutes' then v_end := least(now(), v_start + interval '2 hours'); end if;
  v_date := (v_start at time zone tz)::date;

  -- which round slot (a slot already done → saved as an extra check)
  if p->>'schedule_id' is not null then
    select * into s from public.plant_schedule where id = (p->>'schedule_id')::uuid and active;
    if s.id is not null and (v_start at time zone tz)::time < s.start_time - interval '15 minutes' then s := null; end if;
    if s.id is not null and exists (select 1 from public.plant_checks where check_date = v_date and schedule_id = s.id) then s := null; end if;
  end if;

  insert into public.plant_checks (check_date, schedule_id, slot_time, guard_id, code, started_at, client_id, synced_at)
  values (v_date, s.id, s.start_time, auth.uid(), coalesce(nullif(p->>'code', ''), lpad((floor(random() * 10000))::int::text, 4, '0')),
          v_start, v_cid, now())
  returning * into c;

  -- one sound recording for the pump room
  snd := nullif(pumps->>'sound_db', '')::numeric; snd_peak := nullif(pumps->>'sound_peak', '')::numeric; snd_path := nullif(pumps->>'audio_path', '');
  if snd_path is not null then
    select exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = snd_path
                     and o.name like (auth.uid()::text || '/plant/%') and o.created_at >= v_start - interval '5 minutes') into snd_ok;
  end if;
  has_pumps := exists (select 1 from public.plant_equipment where kind = 'pressure_pump' and active);
  base := public.plant_pump_baseline();

  for e in select * from public.plant_equipment where active order by sort, code loop
    v_flags := '{}'; v_qr_ok := false; ok_media := false;
    if e.kind = 'pressure_pump' then
      v_state := pumps->'states'->>(e.id::text);
      if v_state is null or v_state not in ('RUNNING','OFF','FAULT') then raise exception 'Mark every pressure pump as running or off'; end if;
      if v_state = 'RUNNING' then running := running + 1; end if;
      if v_state = 'FAULT' then v_flags := v_flags || 'FAULT'::text; end if;
      if v_state = 'RUNNING' and snd is not null and base is not null and snd > base + alert then v_flags := v_flags || 'SOUND_HIGH'::text; end if;
      insert into public.plant_check_items (check_id, equipment_id, state, sound_db, sound_peak, baseline_db, audio_path, flags, saved_at)
      values (c.id, e.id, v_state, case when v_state = 'RUNNING' then snd end, case when v_state = 'RUNNING' then snd_peak end, base,
              case when snd_ok and v_state = 'RUNNING' then snd_path end, v_flags, coalesce(nullif(pumps->>'taken_at', '')::timestamptz, v_end));
    else
      select x into it from jsonb_array_elements(coalesce(p->'items', '[]'::jsonb)) x where x->>'equipment_id' = e.id::text limit 1;
      if it is null then raise exception 'Machine not checked: %', e.name; end if;
      v_state := it->>'state';
      if e.kind = 'tank' and v_state not in ('FULL','OVERFLOW','HALF','LOW') then raise exception 'Choose the tank level'; end if;
      if e.kind <> 'tank' and v_state not in ('RUNNING','OFF','FAULT') then raise exception 'Choose running / off / fault for %', e.name; end if;
      if it->>'photo_path' is not null then
        select exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = it->>'photo_path'
                         and o.name like (auth.uid()::text || '/plant/%') and o.created_at >= v_start - interval '5 minutes') into ok_media;
      end if;
      if e.photo_required and not ok_media then v_flags := v_flags || 'NO_PHOTO'::text; end if;
      -- QR is optional; if one was read in the photo it must be this machine's own place
      if it->>'qr' is not null then
        tok := case when it->>'qr' like 'SSP1:%' then substr(it->>'qr', 6) end;
        select id into qr_cp from public.checkpoints where qr_token = tok and active;
        if qr_cp is not null and (e.checkpoint_id is null or qr_cp = e.checkpoint_id) then v_qr_ok := true;
        elsif qr_cp is not null then v_flags := v_flags || 'WRONG_QR'::text; end if;
      end if;
      if v_state = 'FAULT' then v_flags := v_flags || 'FAULT'::text; end if;
      if v_state = 'OVERFLOW' then v_flags := v_flags || 'TANK_OVERFLOW'::text; end if;
      if v_state = 'LOW' then v_flags := v_flags || 'TANK_LOW'::text; end if;
      if e.kind = 'borewell' and v_state = 'OFF' and ((coalesce(nullif(it->>'taken_at', '')::timestamptz, v_end)) at time zone tz)::time between ds and de
         and coalesce(it->>'action', '') <> 'TURNED_OFF' then v_flags := v_flags || 'BOREWELL_OFF_DAY'::text; end if;
      if e.kind = 'borewell' and it->>'action' in ('TURNED_ON','TURNED_OFF') then v_flags := v_flags || (it->>'action'); end if;
      insert into public.plant_check_items (check_id, equipment_id, state, action, photo_path, qr_ok, note, flags, saved_at)
      values (c.id, e.id, v_state, case when e.kind = 'borewell' and it->>'action' in ('TURNED_ON','TURNED_OFF') then it->>'action' end,
              case when ok_media then it->>'photo_path' end, v_qr_ok, nullif(trim(it->>'note'), ''), v_flags,
              coalesce(nullif(it->>'taken_at', '')::timestamptz, v_end));
      if v_state = 'FAULT' and nullif(trim(it->>'note'), '') is null then raise exception 'Say what the fault is (%)', e.name; end if;
    end if;
    all_flags := all_flags || v_flags;
  end loop;

  if has_pumps and running > 0 and not snd_ok then chk_flags := chk_flags || 'NO_SOUND'::text; end if;
  if has_pumps and running <> expect then chk_flags := chk_flags || ('PUMPS_RUNNING_' || running)::text; end if;
  if s.id is not null and (v_end at time zone tz) > (v_date + s.start_time + make_interval(mins => win)) then chk_flags := chk_flags || 'LATE'::text; end if;
  select coalesce(array_agg(distinct f), '{}') into all_flags from unnest(all_flags || chk_flags) f where f not in ('TURNED_ON','TURNED_OFF');

  update public.plant_checks set status = 'done', finished_at = v_end, flags = all_flags, note = nullif(trim(p->>'note'), '')
   where id = c.id returning * into c;
  return json_build_object('ok', true, 'id', c.id, 'flags', c.flags, 'running_pumps', running, 'server_time', now());
end $$;

-- the app shows the pump-room normal level
create or replace function public.plant_pump_info() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('baseline_db', public.plant_pump_baseline())
$$;

revoke all on function public.plant_pump_baseline() from public, anon, authenticated;
revoke all on function public.plant_submit_round(jsonb), public.plant_pump_info() from public, anon;
grant execute on function public.plant_submit_round(jsonb), public.plant_pump_info() to authenticated;

-- plant_today also gives the pump-room normal sound level
do $mig$
declare d text;
begin
  d := pg_get_functiondef('public.plant_today()'::regprocedure);
  if position('pump_baseline' in d) = 0 then
    d := replace(d, $a$'pumps_running', coalesce(public.setting('plant_pumps_running'), '2')::int,$a$,
                    $a$'pumps_running', coalesce(public.setting('plant_pumps_running'), '2')::int, 'pump_baseline', public.plant_pump_baseline(),$a$);
    if position('pump_baseline' in d) = 0 then raise exception 'plant_today text not found'; end if;
    execute d;
  end if;
end $mig$;
