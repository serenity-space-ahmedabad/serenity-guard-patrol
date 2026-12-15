-- Serenity Space – Sports Day & Cultural Night Jan 2027 set-up (committee decision, 16-Dec-2026)
-- Only runs where these rows exist (the live project); harmless elsewhere.
-- Sports Day: only box cricket, kho-kho and langdi for now. Box cricket ₹100 per person, everything else free.

-- Box cricket: 10–17 mixed, 18+ boys, 18+ girls
update public.ev_items set name = 'Juniors 10–17 (boys & girls, teams by draw)', name_gu = 'જુનિયર 10–17 (છોકરા-છોકરી સાથે, ડ્રો દ્વારા ટીમ)',
       gender = 'any', age_min = 10, age_max = 17, group_ids = '{}', fee = 100, fee_per = 'person', max_entries = 64, active = true, sort = 10,
       rules = replace(rules, ' 12 teams in 4 groups of 3 → group winners play semi-finals and final.', ''),
       rules_gu = replace(rules_gu, ' 12 ટીમ, 3-3 ના 4 ગ્રુપ → ગ્રુપ વિજેતાઓ સેમિફાઇનલ અને ફાઇનલ રમશે.', '')
 where id = 'a619df79-cce4-49e7-a1af-f1b8f12944f8';
insert into public.ev_items (season_id, kind, game, game_gu, name, name_gu, icon, team_mode, team_size, group_min, group_max, gender, age_min, age_max, fee, fee_per,
                             max_entries, format, group_size, rounds, slot_min, gap_min, venue_id, rules, rules_gu, perf_fields, sort, active, score_cfg)
select season_id, kind, game, game_gu, x.name, x.name_gu, icon, team_mode, team_size, group_min, group_max, x.gender, 18, null, 100, 'person',
       64, format, group_size, rounds, slot_min, gap_min, venue_id, rules, rules_gu, perf_fields, x.sort, true, score_cfg
  from public.ev_items, (values ('Men 18+ (teams by draw)', 'પુરુષ 18+ (ડ્રો દ્વારા ટીમ)', 'male', 11), ('Women 18+ (teams by draw)', 'મહિલા 18+ (ડ્રો દ્વારા ટીમ)', 'female', 12)) x(name, name_gu, gender, sort)
 where id = 'a619df79-cce4-49e7-a1af-f1b8f12944f8'
   and not exists (select 1 from public.ev_items o where o.season_id = ev_items.season_id and o.game = 'Box cricket' and o.name = x.name);

-- Kho-kho: boys 6–18, girls 6–18
update public.ev_items set name = 'Boys 6–18 (teams by draw)', name_gu = 'છોકરા 6–18 (ડ્રો દ્વારા ટીમ)', gender = 'male', age_min = 6, age_max = 18, group_ids = '{}', fee = 0, active = true, sort = 30
 where id = 'fc049dd2-c2c9-4d0e-8159-4f39460bcce2';
update public.ev_items set name = 'Girls 6–18 (teams by draw)', name_gu = 'છોકરી 6–18 (ડ્રો દ્વારા ટીમ)', gender = 'female', age_min = 6, age_max = 18, group_ids = '{}', fee = 0, active = true, sort = 31,
       rules = (select rules from public.ev_items where id = 'fc049dd2-c2c9-4d0e-8159-4f39460bcce2')
 where id = 'd5c359f7-4b1d-482c-8aef-a67a63a0d792';

-- Langdi: boys 6–18, girls 6–18
update public.ev_items set name = 'Boys 6–18 (teams by draw)', name_gu = 'છોકરા 6–18 (ડ્રો દ્વારા ટીમ)', gender = 'male', age_min = 6, age_max = 18, group_ids = '{}', fee = 0, active = true, sort = 35
 where id = '2a8e3feb-43d6-46d1-9ca0-ac7712a6654f';
insert into public.ev_items (season_id, kind, game, game_gu, name, name_gu, icon, team_mode, team_size, group_min, group_max, gender, age_min, age_max, fee, fee_per,
                             max_entries, format, group_size, rounds, slot_min, gap_min, venue_id, rules, rules_gu, perf_fields, sort, active, score_cfg)
select season_id, kind, game, game_gu, 'Girls 6–18 (teams by draw)', 'છોકરી 6–18 (ડ્રો દ્વારા ટીમ)', icon, team_mode, team_size, group_min, group_max, 'female', 6, 18, 0, fee_per,
       max_entries, format, group_size, rounds, slot_min, gap_min, venue_id, rules, rules_gu, perf_fields, 36, true, score_cfg
  from public.ev_items where id = '2a8e3feb-43d6-46d1-9ca0-ac7712a6654f'
   and not exists (select 1 from public.ev_items o where o.season_id = ev_items.season_id and o.game = 'Langdi' and o.name = 'Girls 6–18 (teams by draw)');

-- other sports switched off for now (kept, can be switched on again from Games & venues)
update public.ev_items set active = false
 where season_id = '00226304-cef4-4c17-bb14-02dcaf7a2e29' and game not in ('Box cricket', 'Kho-kho', 'Langdi');
-- everything except box cricket is free
update public.ev_items set fee = 0
 where season_id in ('00226304-cef4-4c17-bb14-02dcaf7a2e29', '8bc19aa2-19f8-4307-9ec1-68c032c194f5') and game <> 'Box cricket';

-- Cultural night: max 2 different cultural events per person; group dance and solo dance exclude each other
update public.ev_seasons set max_culture_items = 2 where id = '8bc19aa2-19f8-4307-9ec1-68c032c194f5';
update public.ev_items set exclusive_ids = array['0d983a3f-4c08-4d9f-b344-c962f2639a41']::uuid[] where id = '9779f047-a1dc-43b5-ba95-1c5d5274c768';
update public.ev_items set exclusive_ids = array['9779f047-a1dc-43b5-ba95-1c5d5274c768']::uuid[] where id = '0d983a3f-4c08-4d9f-b344-c962f2639a41';
