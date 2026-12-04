-- Per-minute alert job: patrol rounds, solar, water plant, and housekeeping reminders.
--   'solar'        at the start of the reading window, if readings are pending
--   'solar_remind' 30 minutes before the window ends, if still pending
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
