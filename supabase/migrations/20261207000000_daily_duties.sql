-- Daily duties: timed jobs every shift (lights, clubhouse, handover, overflow check, vehicle list …).
-- The phone rings at the duty time and again if it is not ticked; the guard taps "Done".
-- The committee sets the list (time + text in English / Hindi / Gujarati) and sees done / late / missed.
-- Each duty happens once a day at its time (server time, IST). Shifts only decide what the guard sees now.

create table public.duty_tasks (
  id         uuid primary key default gen_random_uuid(),
  due_time   time not null,
  title      text not null,
  title_hi   text,
  title_gu   text,
  icon       text not null default '✅',
  notify     boolean not null default true,
  sort       integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.duty_logs (
  id        uuid primary key default gen_random_uuid(),
  task_id   uuid not null references public.duty_tasks(id) on delete cascade,
  due_at    timestamptz not null,
  done_at   timestamptz not null default now(),
  guard_id  uuid references public.guards(id) on delete set null,
  late      boolean not null default false,
  unique (task_id, due_at)
);
create index on public.duty_logs (due_at);

insert into public.app_settings (key, value, note) values
  ('duty_shift_starts',   '08:00,20:00', 'Guard shifts start at these times (24-hour, comma separated). The app shows the duties of the current shift.'),
  ('duty_early_minutes',  '30',          'A duty can be ticked this many minutes before its time'),
  ('duty_late_minutes',   '30',          'A duty ticked later than this many minutes after its time is LATE; the phone rings again at this point'),
  ('duty_reminders',      'on',          'on = phone alert to guards at each duty time, and again if not done')
on conflict (key) do nothing;

-- the evening solar reading starts at 6:30 pm
update public.app_settings set value = '18:30' where key = 'solar_window_start';

insert into public.duty_tasks (due_time, icon, sort, title, title_hi, title_gu) values
  ('08:00', '🤝', 1,  'Take charge from night guard. Sign registers. Log in to app.', 'रात वाले गार्ड से चार्ज लें। रजिस्टर में साइन करें। ऐप में लॉग-इन करें।', 'રાતના ગાર્ડ પાસેથી ચાર્જ લો. રજિસ્ટરમાં સહી કરો. એપમાં લોગ-ઇન કરો.'),
  ('12:30', '🏋️', 2,  'Close the clubhouse', 'क्लब हाउस बंद करें', 'ક્લબ હાઉસ બંધ કરો'),
  ('17:00', '🏋️', 3,  'Open the clubhouse (gym)', 'क्लब हाउस (जिम) खोलें', 'ક્લબ હાઉસ (જિમ) ખોલો'),
  ('18:00', '💡', 4,  'Switch ON road and block lights', 'रोड और ब्लॉक की लाइट चालू करें', 'રોડ અને બ્લોકની લાઇટ ચાલુ કરો'),
  ('19:50', '🚗', 5,  'Send committee the list of vehicles without sticker / RFID', 'बिना स्टिकर / RFID वाहनों की सूची कमेटी को भेजें', 'સ્ટીકર / RFID વગરના વાહનોની યાદી કમિટીને મોકલો'),
  ('20:00', '🤝', 6,  'Take charge from day guard. Sign registers. Log in to app.', 'दिन वाले गार्ड से चार्ज लें। रजिस्टर में साइन करें। ऐप में लॉग-इन करें।', 'દિવસના ગાર્ડ પાસેથી ચાર્જ લો. રજિસ્ટરમાં સહી કરો. એપમાં લોગ-ઇન કરો.'),
  ('20:00', '🏋️', 7,  'Close the clubhouse', 'क्लब हाउस बंद करें', 'ક્લબ હાઉસ બંધ કરો'),
  ('00:00', '🚫', 8,  'No delivery entry from now till 6 AM', 'अब से सुबह 6 बजे तक डिलीवरी वालों की एंट्री नहीं', 'હવેથી સવારે 6 સુધી ડિલિવરીવાળાને એન્ટ્રી નહીં'),
  ('03:00', '💧', 9,  'Check motor room wall for overflow. Water flowing → switch both motors OFF', 'मोटर रूम की दीवार पर ओवरफ्लो देखें। पानी बहे → दोनों मोटर बंद करें', 'મોટર રૂમની દીવાલ પર ઓવરફ્લો જુઓ. પાણી વહે → બંને મોટર બંધ કરો'),
  ('05:30', '💧', 10, 'Motor room round: if motors were switched OFF, switch both ON', 'मोटर रूम राउंड: मोटर बंद की थी तो दोनों चालू करें', 'મોટર રૂમ રાઉન્ડ: મોટર બંધ કરી હોય તો બંને ચાલુ કરો'),
  ('05:30', '🏋️', 11, 'Open the clubhouse (gym)', 'क्लब हाउस (जिम) खोलें', 'ક્લબ હાઉસ (જિમ) ખોલો'),
  ('07:00', '💡', 12, 'Switch OFF road and block lights', 'रोड और ब्लॉक की लाइट बंद करें', 'રોડ અને બ્લોકની લાઇટ બંધ કરો'),
  ('07:50', '🚗', 13, 'Send committee the list of vehicles without sticker / RFID', 'बिना स्टिकर / RFID वाहनों की सूची कमेटी को भेजें', 'સ્ટીકર / RFID વગરના વાહનોની યાદી કમિટીને મોકલો');

-- ---------------------------------------------------------------------
-- Current shift: latest shift start ≤ now, until the next start
-- ---------------------------------------------------------------------
create or replace function public.duty_shift(p_at timestamptz default now())
returns table (s_start timestamptz, s_end timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  tz  text := coalesce(public.setting('timezone'), 'Asia/Kolkata');
  loc timestamp := p_at at time zone tz;
  c   timestamp; best timestamp; nxt timestamp;
begin
  for c in
    select dd + st
      from unnest(array[loc::date - 1, loc::date, loc::date + 1]) dd
      cross join (select x::time st from unnest(string_to_array(replace(coalesce(public.setting('duty_shift_starts'), '08:00,20:00'), ' ', ''), ',')) x where x <> '') s
     order by 1
  loop
    if c <= loc then best := c; elsif nxt is null then nxt := c; end if;
  end loop;
  return query select best at time zone tz, nxt at time zone tz;
end $$;

-- duties of the current shift, each with its exact due time
create or replace function public.duty_shift_items()
returns table (task public.duty_tasks, due_at timestamptz)
language sql stable security definer set search_path = public as $$
  with s as (select * from public.duty_shift()),
       z as (select coalesce(public.setting('timezone'), 'Asia/Kolkata') tz)
  select t, x.d
    from public.duty_tasks t, s, z,
         lateral (select (((s.s_start at time zone z.tz)::date + t.due_time) at time zone z.tz) d0) a,
         lateral (select case when a.d0 < s.s_start then a.d0 + interval '1 day' else a.d0 end d) x
   where t.active and x.d < s.s_end
$$;

-- ---------------------------------------------------------------------
-- Guard: this shift's duty list
-- ---------------------------------------------------------------------
create or replace function public.duty_today() returns json
language plpgsql security definer set search_path = public as $$
declare
  s record;
  v_early int := coalesce(public.setting('duty_early_minutes'), '30')::int;
  v_lmin  int := coalesce(public.setting('duty_late_minutes'), '30')::int;
  tz    text := coalesce(public.setting('timezone'), 'Asia/Kolkata');
begin
  if not public.is_active_guard() and not public.is_admin() then raise exception 'Not allowed'; end if;
  select * into s from public.duty_shift();
  return json_build_object(
    'server_now', now(), 'shift_start', s.s_start, 'shift_end', s.s_end, 'early_minutes', v_early, 'late_minutes', v_lmin,
    'tasks', coalesce((select json_agg(json_build_object(
        'id', (i.task).id, 'title', (i.task).title, 'title_hi', (i.task).title_hi, 'title_gu', (i.task).title_gu,
        'icon', (i.task).icon, 'time', to_char(i.due_at at time zone tz, 'HH24:MI'), 'due_at', i.due_at,
        'done_at', l.done_at, 'late', l.late, 'by', g.name,
        'state', case when l.id is not null then 'done'
                      when now() < i.due_at - make_interval(mins => v_early) then 'upcoming'
                      when now() <= i.due_at + make_interval(mins => v_lmin) then 'due'
                      else 'late' end)
        order by i.due_at, (i.task).sort)
      from public.duty_shift_items() i
      left join public.duty_logs l on l.task_id = (i.task).id and l.due_at = i.due_at
      left join public.guards g on g.id = l.guard_id), '[]'::json));
end $$;

create or replace function public.duty_done(p_task_id uuid, p_due_at timestamptz) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_early int := coalesce(public.setting('duty_early_minutes'), '30')::int;
  v_lmin  int := coalesce(public.setting('duty_late_minutes'), '30')::int;
  v_late boolean;
begin
  if not public.is_active_guard() then raise exception 'Not an active guard'; end if;
  if not exists (select 1 from public.duty_shift_items() i where (i.task).id = p_task_id and i.due_at = p_due_at) then
    raise exception 'This duty is not in the current shift';
  end if;
  if now() < p_due_at - make_interval(mins => v_early) then raise exception 'Too early – this duty is at a later time'; end if;
  v_late := now() > p_due_at + make_interval(mins => v_lmin);
  insert into public.duty_logs (task_id, due_at, guard_id, late) values (p_task_id, p_due_at, auth.uid(), v_late)
  on conflict (task_id, due_at) do nothing;
  return json_build_object('ok', true, 'late', v_late, 'server_time', now());
end $$;

-- ---------------------------------------------------------------------
-- Security
-- ---------------------------------------------------------------------
alter table public.duty_tasks enable row level security;
alter table public.duty_logs  enable row level security;
create policy mod_all  on public.duty_tasks for all    using (public.has_module('patrol')) with check (public.has_module('patrol'));
create policy mod_all  on public.duty_logs  for all    using (public.has_module('patrol')) with check (public.has_module('patrol'));

revoke all on function public.duty_shift(timestamptz) from public, anon, authenticated;
revoke all on function public.duty_shift_items() from public, anon, authenticated;
revoke all on function public.duty_today() from public, anon;
revoke all on function public.duty_done(uuid, timestamptz) from public, anon;
grant execute on function public.duty_today(), public.duty_done(uuid, timestamptz) to authenticated;

-- ---------------------------------------------------------------------
-- Per-minute alert job: adds duty alerts ('duty' at the time, 'duty_late' when not done in time)
-- ---------------------------------------------------------------------
create or replace function public.patrol_notify_tick() returns void
language plpgsql security definer set search_path = public as $$
declare
  r        record;
  v_url    text;
  v_secret text;
  tz       text := coalesce(public.setting('timezone'), 'Asia/Kolkata');
  today    date := (now() at time zone tz)::date;
  nowt     time := (now() at time zone tz)::time;
  ws       time := coalesce(public.setting('solar_window_start'), '17:30')::time;
  we       time := coalesce(public.setting('solar_window_end'), '21:30')::time;
  s_done   int; s_total int;
  ps       record;
  hk_dl    time := coalesce(public.setting('hk_photo_deadline'), '10:00')::time;
  hk_ws    time := coalesce(public.setting('hk_work_start'), '09:00')::time;
  hk_we    time := coalesce(public.setting('hk_work_end'), '16:00')::time;
  pend     int;
  d_late   int := coalesce(public.setting('duty_late_minutes'), '30')::int;
  dt       record;
begin
  select value into v_url    from public.app_secrets where key = 'notify_url';
  select value into v_secret from public.app_secrets where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;

  -- Patrol rounds
  for r in select id from public.rounds
            where notified_start_at is null
              and due_start <= now() and due_start > now() - interval '10 minutes' loop
    update public.rounds set notified_start_at = now() where id = r.id;
    perform net.http_post(url := v_url,
      body := jsonb_build_object('round_id', r.id, 'kind', 'start'),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
  end loop;

  for r in select rs.id from public.round_status rs join public.rounds ro on ro.id = rs.id
            where ro.notified_remind_at is null and rs.total > 0 and rs.done < rs.total
              and now() >= rs.due_end - interval '15 minutes' and now() < rs.due_end loop
    update public.rounds set notified_remind_at = now() where id = r.id;
    perform net.http_post(url := v_url,
      body := jsonb_build_object('round_id', r.id, 'kind', 'remind'),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
  end loop;

  -- Solar readings
  if coalesce(public.setting('solar_reminders'), 'off') = 'on' and nowt >= ws then
    select count(*) filter (where t.id is not null), count(*) into s_done, s_total
      from public.solar_blocks b left join public.solar_readings t on t.block = b.block and t.reading_date = today
     where b.active;
    if s_total > 0 and s_done < s_total then
      if nowt < ws + interval '20 minutes' then
        insert into public.solar_notify_log (day, kind) values (today, 'solar') on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'solar', 'done', s_done, 'total', s_total),
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
        end if;
      end if;
      if nowt >= we - interval '30 minutes' and nowt < we then
        insert into public.solar_notify_log (day, kind) values (today, 'solar_remind') on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'solar_remind', 'done', s_done, 'total', s_total),
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
        end if;
      end if;
    end if;
  end if;

  -- water plant round reminders (once per round per day)
  if coalesce(public.setting('plant_reminders'), 'off') = 'on' then
    for ps in select id, label from public.plant_schedule
               where active and nowt >= start_time and nowt < start_time + interval '10 minutes'
                 and not exists (select 1 from public.plant_checks c where c.schedule_id = plant_schedule.id and c.check_date = today) loop
      insert into public.solar_notify_log (day, kind) values (today, 'plant:' || ps.id) on conflict do nothing;
      if found then
        perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'plant', 'label', ps.label),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
      end if;
    end loop;
  end if;

  -- daily duties: ring at the duty time, and again when it becomes late without a tick
  if coalesce(public.setting('duty_reminders'), 'off') = 'on' then
    for dt in
      select t.id, x.due_at from public.duty_tasks t
       cross join lateral (select ((d + t.due_time) at time zone tz) due_at from unnest(array[today - 1, today]) d) x
       where t.active and t.notify
         and x.due_at <= now() and x.due_at > now() - make_interval(mins => d_late + 10)
         and not exists (select 1 from public.duty_logs l where l.task_id = t.id and l.due_at = x.due_at)
    loop
      if now() < dt.due_at + interval '10 minutes' then
        insert into public.solar_notify_log (day, kind) values ((dt.due_at at time zone tz)::date, 'duty:' || dt.id) on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'duty', 'task_id', dt.id),
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
        end if;
      elsif now() >= dt.due_at + make_interval(mins => d_late) then
        insert into public.solar_notify_log (day, kind) values ((dt.due_at at time zone tz)::date, 'dutyl:' || dt.id) on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'duty_late', 'task_id', dt.id),
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
        end if;
      end if;
    end loop;
  end if;

  -- housekeeping: attendance photo reminder 30 min before the deadline, pending tasks after start and 1 hour before end
  if coalesce(public.setting('hk_reminders'), 'off') = 'on' then
    if nowt >= hk_dl - interval '30 minutes' and nowt < hk_dl
       and not exists (select 1 from public.hk_attendance_days where day = today and taken_at is not null) then
      insert into public.solar_notify_log (day, kind) values (today, 'hk_att') on conflict do nothing;
      if found then
        perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'hk_att', 'label', to_char(hk_dl, 'HH24:MI')),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
      end if;
    end if;
    if (nowt >= hk_ws + interval '30 minutes' and nowt < hk_ws + interval '40 minutes')
       or (nowt >= hk_we - interval '60 minutes' and nowt < hk_we - interval '50 minutes') then
      select count(*) into pend
        from public.hk_tasks t cross join lateral public.hk_period(t.frequency, today) p
        cross join lateral unnest(case when t.per_block then string_to_array(replace(coalesce(public.setting('society_blocks'), ''), ' ', ''), ',') else array[''] end) b(blk)
       where t.active and not exists (select 1 from public.hk_task_logs l where l.task_id = t.id and l.block = b.blk and l.period_start = p.pstart and l.status = 'DONE');
      if pend > 0 then
        insert into public.solar_notify_log (day, kind) values (today, 'hk_tasks' || case when nowt < hk_we - interval '60 minutes' then '1' else '2' end) on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'hk_tasks', 'done', 0, 'total', pend),
            headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
        end if;
      end if;
    end if;
  end if;
end $$;
revoke all on function public.patrol_notify_tick() from public, anon, authenticated;
