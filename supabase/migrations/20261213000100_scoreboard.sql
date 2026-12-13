-- Live scoreboards for every game
-- * ev_items.score_cfg: scoring set-up chosen by the committee (national-standard template, numbers,
--   optional rules on/off, formulas) – the scoring engine lives in web/scoring.js
-- * ev_fixtures.live: ball-by-ball / point-by-point state; status scheduled → live → done
-- * module "scoring": volunteers who may only enter scores
alter table public.ev_items add column if not exists score_cfg jsonb not null default '{}'::jsonb;
alter table public.ev_fixtures add column if not exists live jsonb not null default '{}'::jsonb;
alter table public.ev_fixtures add column if not exists status text not null default 'scheduled';
alter table public.ev_fixtures drop constraint if exists ev_fixtures_status_chk;
alter table public.ev_fixtures add constraint ev_fixtures_status_chk check (status in ('scheduled','live','done'));
alter table public.ev_fixtures add column if not exists score_by uuid;
alter table public.ev_fixtures add column if not exists score_at timestamptz;
update public.ev_fixtures set status = 'done' where winner is not null and status = 'scheduled';
create index if not exists ev_fixtures_status on public.ev_fixtures (status);

create or replace function public.ev_can_score() returns boolean
language sql stable security definer set search_path = public as $$
  select public.has_module('events') or public.has_module('scoring')
$$;

-- save the live state of one match (scorers and events committee)
create or replace function public.ev_save_score(p_fixture uuid, p_live jsonb, p_status text, p_score text, p_winner text)
returns json language plpgsql security definer set search_path = public as $$
declare f public.ev_fixtures;
begin
  if not public.ev_can_score() then raise exception 'Not allowed'; end if;
  if p_status not in ('scheduled','live','done') then raise exception 'Wrong status'; end if;
  if p_winner is not null and p_winner not in ('A','B','D') then raise exception 'Wrong winner'; end if;
  if length(coalesce(p_live::text, '')) > 200000 then raise exception 'Score data too large'; end if;
  select * into f from public.ev_fixtures where id = p_fixture for update;
  if f.id is null then raise exception 'Match not found'; end if;
  if f.status = 'done' and not public.has_module('events') then raise exception 'This match is finished – only the events committee can reopen it'; end if;
  update public.ev_fixtures set live = coalesce(p_live, '{}'::jsonb), status = p_status, score = left(nullif(trim(coalesce(p_score, '')), ''), 200),
         winner = case when p_status = 'done' then p_winner else null end, score_by = auth.uid(), score_at = now()
   where id = f.id;
  return json_build_object('ok', true, 'score_at', now());
end $$;

-- everything the residents' scoreboard and the scorers need (active events only)
create or replace function public.ev_scoreboard() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', f.id, 'item_id', i.id, 'season_id', i.season_id, 'game', i.game, 'name', i.name, 'game_gu', i.game_gu, 'name_gu', i.name_gu,
      'icon', i.icon, 'kind', i.kind, 'format', i.format, 'score_cfg', i.score_cfg, 'label', f.label, 'round', f.round, 'seq', f.seq,
      'a', public.ev_ref_name(f.a_ref), 'b', public.ev_ref_name(f.b_ref), 'has_b', f.b_ref is not null,
      'status', f.status, 'winner', f.winner, 'score', f.score, 'score_at', f.score_at, 'starts_at', f.starts_at, 'venue', v.name, 'lane', f.lane,
      'live', case when i.kind = 'culture' and coalesce(i.score_cfg->'o'->>'public_marks', 'false') <> 'true' and not public.ev_can_score() then '{}'::jsonb else f.live end)
    order by f.starts_at nulls last, i.sort, f.round, f.seq), '[]'::json)
  from public.ev_fixtures f join public.ev_items i on i.id = f.item_id join public.ev_seasons s on s.id = i.season_id
  left join public.ev_venues v on v.id = f.venue_id
  where s.active and i.active and f.round > 0
$$;
revoke execute on function public.ev_can_score(), public.ev_save_score(uuid, jsonb, text, text, text), public.ev_scoreboard() from public, anon;
grant execute on function public.ev_can_score(), public.ev_save_score(uuid, jsonb, text, text, text), public.ev_scoreboard() to authenticated;

-- standard scoring set-up for the existing games (committee can change everything in the app)
update public.ev_items set score_cfg = jsonb_build_object('preset', case
    when kind = 'culture' then 'culture' when game ilike '%badminton%' then 'badminton' when game ilike '%table tennis%' then 'tabletennis'
    when game ilike '%cricket%' then 'boxcricket' when game ilike '%kho%' then 'khokho' when game ilike '%langdi%' then 'langdi'
    when game ilike '%carrom%' then 'carrom' when game ilike '%chess%' then 'chess' else 'simple' end)
 where score_cfg = '{}'::jsonb;
