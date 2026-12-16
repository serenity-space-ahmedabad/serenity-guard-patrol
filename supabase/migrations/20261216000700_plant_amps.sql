-- Water plant: ampere (current) reading + photo of the ampere meter for machines that need it (borewell motors).
--  * plant_equipment.amp_check: when the machine is RUNNING the guard enters the ampere reading and photographs the meter
--  * amp_expected / amp_tol_pct: normal current and allowed difference (%) – outside it the round is flagged AMP_HIGH / AMP_LOW
--  * a missing reading or photo never blocks an offline round; it is flagged NO_AMPS / NO_AMP_PHOTO
alter table public.plant_equipment add column if not exists amp_check boolean not null default false;
alter table public.plant_equipment add column if not exists amp_expected numeric(6,1);
alter table public.plant_equipment add column if not exists amp_tol_pct numeric(5,1) not null default 25;
alter table public.plant_check_items add column if not exists amps numeric(6,1);
alter table public.plant_check_items add column if not exists amp_photo_path text;

do $mig$
declare d text;
begin
  -- plant_submit_round: read, check and save the ampere reading + meter photo
  d := pg_get_functiondef('public.plant_submit_round(jsonb)'::regprocedure);
  if position('amp_photo_path' in d) = 0 then
    d := replace(d, $a$snd_ok boolean := false; has_pumps boolean;$a$, $a$snd_ok boolean := false; has_pumps boolean; v_amps numeric; ok_amp boolean;$a$);
    d := replace(d, $a$      if v_state = 'OVERFLOW' then$a$, $a$      v_amps := null; ok_amp := false;
      if e.amp_check and v_state = 'RUNNING' then
        v_amps := case when coalesce(it->>'amps', '') ~ '^\d{1,3}(\.\d+)?$' then (it->>'amps')::numeric end;
        if it->>'amp_photo_path' is not null then
          select exists (select 1 from storage.objects o where o.bucket_id = 'patrol-media' and o.name = it->>'amp_photo_path'
                           and o.name like (auth.uid()::text || '/plant/%') and o.created_at >= v_start - interval '5 minutes') into ok_amp;
        end if;
        if v_amps is null then v_flags := v_flags || 'NO_AMPS'::text;
        elsif e.amp_expected is not null and v_amps > e.amp_expected * (1 + e.amp_tol_pct / 100.0) then v_flags := v_flags || 'AMP_HIGH'::text;
        elsif e.amp_expected is not null and v_amps < e.amp_expected * (1 - e.amp_tol_pct / 100.0) then v_flags := v_flags || 'AMP_LOW'::text;
        end if;
        if not ok_amp then v_flags := v_flags || 'NO_AMP_PHOTO'::text; end if;
      end if;
      if v_state = 'OVERFLOW' then$a$);
    d := replace(d, $a$(check_id, equipment_id, state, action, photo_path, qr_ok, note, flags, saved_at)$a$,
                    $a$(check_id, equipment_id, state, action, photo_path, qr_ok, note, flags, amps, amp_photo_path, saved_at)$a$);
    d := replace(d, $a$v_qr_ok, nullif(trim(it->>'note'), ''), v_flags,$a$,
                    $a$v_qr_ok, nullif(trim(it->>'note'), ''), v_flags, v_amps, case when ok_amp then it->>'amp_photo_path' end,$a$);
    if (length(d) - length(replace(d, 'amp_photo_path', ''))) / length('amp_photo_path') < 4 then raise exception 'plant_submit_round text not found'; end if;
    execute d;
  end if;

  -- plant_today: the guard app needs to know which machines need the ampere reading
  d := pg_get_functiondef('public.plant_today()'::regprocedure);
  if position('amp_check' in d) = 0 then
    d := replace(d, $a$'photo_required', e.photo_required,$a$, $a$'photo_required', e.photo_required, 'amp_check', e.amp_check, 'amp_expected', e.amp_expected, 'amp_tol_pct', e.amp_tol_pct,$a$);
    if position('amp_check' in d) = 0 then raise exception 'plant_today text not found'; end if;
    execute d;
  end if;
end $mig$;

-- Serenity Space: both borewell motors normally draw about 20 A
update public.plant_equipment set amp_check = true, amp_expected = 20 where kind = 'borewell' and code in ('BW1', 'BW2');
