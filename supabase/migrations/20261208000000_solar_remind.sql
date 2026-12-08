-- Solar reading: guards may read any time from 17:30; reminder only at 18:30 if not complete.
insert into public.app_settings (key, value, note) values
  ('solar_remind_at', '18:30', 'Remind guards at this time if solar readings are not complete')
on conflict (key) do nothing;
update public.app_settings set value = '17:30', note = 'Guards can take solar readings from this time (evening)' where key = 'solar_window_start';

do $mig$
declare d text;
begin
  -- solar_today: tell the app when the reminder time is and whether it has passed
  d := pg_get_functiondef('public.solar_today()'::regprocedure);
  if position('remind_at' in d) = 0 then
    d := replace(d, $a$  we    time := coalesce(public.setting('solar_window_end'), '21:30')::time;$a$,
                    $a$  we    time := coalesce(public.setting('solar_window_end'), '21:30')::time;
  ra    time := coalesce(public.setting('solar_remind_at'), '18:30')::time;$a$);
    d := replace(d, $a$'open', nowt >= ws, 'late', nowt > we,$a$,
                    $a$'open', nowt >= ws, 'late', nowt > we, 'due', nowt >= ra, 'remind_at', to_char(ra, 'HH24:MI'),$a$);
    execute d;
  end if;

  -- notify tick: no ring when the window opens; ring at the reminder time if readings are pending
  d := pg_get_functiondef('public.patrol_notify_tick()'::regprocedure);
  if position('solar_remind_at' in d) = 0 then
    d := replace(d, $a$  we       time := coalesce(public.setting('solar_window_end'), '21:30')::time;$a$,
                    $a$  we       time := coalesce(public.setting('solar_window_end'), '21:30')::time;
  ra       time := coalesce(public.setting('solar_remind_at'), '18:30')::time;$a$);
    d := replace(d, $a$      if nowt < ws + interval '20 minutes' then
        insert into public.solar_notify_log (day, kind) values (today, 'solar') on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'solar', 'done', s_done, 'total', s_total),$a$,
                    $a$      if nowt >= ra and nowt < ra + interval '20 minutes' then
        insert into public.solar_notify_log (day, kind) values (today, 'solar_ra') on conflict do nothing;
        if found then
          perform net.http_post(url := v_url, body := jsonb_build_object('kind', 'solar_remind', 'done', s_done, 'total', s_total),$a$);
    if position('solar_ra' in d) = 0 then raise exception 'notify tick text not found'; end if;
    execute d;
  end if;
end $mig$;
