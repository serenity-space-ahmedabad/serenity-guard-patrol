-- Registration rules shown on every registration screen
--  * ev_seasons.details_by: "timings and team details will be announced by the committee by <date>"
--  * ev_seasons.reg_rules / reg_rules_gu: rules common to all categories of the event (one per line)
--  * ev_items.reg_rules / reg_rules_gu: extra rules for one category (one per line)
-- The app adds rules made from the settings (age, gender, fee, teams, one entry, cannot-also-enter, max events, closing date).
alter table public.ev_seasons add column if not exists details_by date;
alter table public.ev_seasons add column if not exists reg_rules text;
alter table public.ev_seasons add column if not exists reg_rules_gu text;
alter table public.ev_items add column if not exists reg_rules text;
alter table public.ev_items add column if not exists reg_rules_gu text;

create or replace function public.ev_catalog() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('seasons', coalesce((select json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'name_gu', s.name_gu, 'info', s.info, 'info_gu', s.info_gu, 'pay_upi', c.pay_upi, 'pay_name', c.pay_name, 'pay_note', c.pay_note,
      'open', s.reg_open and (s.reg_close_at is null or s.reg_close_at > now()), 'close_at', s.reg_close_at,
      'details_by', s.details_by, 'reg_rules', s.reg_rules, 'reg_rules_gu', s.reg_rules_gu, 'max_culture_items', s.max_culture_items,
      'groups', (select coalesce(json_agg(json_build_object('id', g.id, 'name', g.name, 'name_gu', g.name_gu, 'gender', g.gender, 'age_min', g.age_min, 'age_max', g.age_max) order by g.sort, g.name), '[]') from public.ev_groups g where g.season_id = s.id),
      'venues', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'sessions', v.sessions) order by v.sort), '[]') from public.ev_venues v where v.season_id = s.id),
      'items', (select coalesce(json_agg(json_build_object('id', i.id, 'kind', i.kind, 'game', i.game, 'name', i.name, 'icon', i.icon, 'game_gu', i.game_gu, 'name_gu', i.name_gu, 'rules_gu', i.rules_gu, 'group_ids', i.group_ids, 'team_mode', i.team_mode,
                  'team_size', i.team_size, 'group_min', i.group_min, 'group_max', i.group_max, 'gender', i.gender, 'age_min', i.age_min, 'age_max', i.age_max,
                  'fee', i.fee, 'fee_per', i.fee_per, 'max_entries', i.max_entries, 'taken', public.ev_taken(i.id), 'slot_min', i.slot_min, 'format', i.format,
                  'venue_id', i.venue_id, 'rules', i.rules, 'perf_fields', i.perf_fields,
                  'exclusive_ids', i.exclusive_ids, 'multi_entry', i.multi_entry, 'reg_rules', i.reg_rules, 'reg_rules_gu', i.reg_rules_gu) order by i.kind desc, i.sort, i.game, i.name), '[]')
                from public.ev_items i where i.season_id = s.id and i.active)) order by s.created_at)
      from public.ev_seasons s left join public.pay_config c on c.id = 1 where s.active), '[]'::json),
    'profile', (select row_to_json(p) from public.ev_profiles p where p.user_id = auth.uid()))
$$;
revoke all on function public.ev_catalog() from public, anon;
grant execute on function public.ev_catalog() to authenticated;
