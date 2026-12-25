-- Chairman, 25-Dec-2026 — Phase 7: Polls, elections, meetings and committee tasks.
-- Decisions: who votes is a setting on each poll (one vote per flat by the owner / one per flat by any member / every app user), plus blocks, owners or owners + tenants,
-- committee only, single / multi choice, anonymous or named, live or after-close results, window, changing a vote; elections use a secret ballot in the app
-- (only "voted" is recorded, never the choice; confirmed with a fresh sign-in; results hidden until the election officer declares them); meetings with notice,
-- agenda, RSVP, attendance and quorum, minutes with decisions and action points; committee task board with spending approval above a set amount (₹5,000).
-- Pilot: E-903 only (residents' app); committee-only polls, meetings and tasks are used in the admin app.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs','helpdesk','mpay','amen','gov'));
insert into public.app_modules (key, enabled) values ('gov', false) on conflict (key) do nothing;

create table if not exists public.gv_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}', pilot_all boolean not null default false,
  spend_limit numeric(12,2) not null default 5000 check (spend_limit >= 0), spend_approvers text[] not null default '{chairman,treasurer}', spend_need int not null default 1 check (spend_need between 1 and 5),
  election_reauth_min int not null default 15 check (election_reauth_min between 0 and 120),     -- 0 = no fresh sign-in needed
  task_remind_days int not null default 1 check (task_remind_days between 0 and 14),
  updated_at timestamptz, updated_by_name text
);
alter table public.gv_config enable row level security;
insert into public.gv_config (id) values (1) on conflict (id) do nothing;

-- ---------- polls & elections ----------
create table if not exists public.gv_polls (
  id uuid primary key default gen_random_uuid(), no text not null,
  kind text not null default 'poll' check (kind in ('poll','election')),
  title text not null, title_gu text, body text, body_gu text,
  voter text not null default 'flat_owner' check (voter in ('flat_owner','flat_any','member')),
  tenants boolean not null default false, blocks text[] not null default '{}', committee_only boolean not null default false,
  max_choices int not null default 1 check (max_choices between 1 and 20), anonymous boolean not null default true,
  results text not null default 'after' check (results in ('live','after')), results_to text not null default 'all' check (results_to in ('all','committee')),
  can_change boolean not null default false, opens_at timestamptz, closes_at timestamptz,
  nominations boolean not null default false, nom_until timestamptz, officer_name text,
  status text not null default 'draft' check (status in ('draft','nominations','open','closed','declared','cancelled')),
  declared_at timestamptz, declared_by_name text, result_note text,
  created_by_name text, created_at timestamptz not null default now(), updated_at timestamptz
);
alter table public.gv_polls enable row level security;
create table if not exists public.gv_posts (id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.gv_polls(id) on delete cascade, name text not null, seats int not null default 1 check (seats between 1 and 20), sort int not null default 0);
alter table public.gv_posts enable row level security;
create table if not exists public.gv_options (
  id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.gv_polls(id) on delete cascade, post_id uuid references public.gv_posts(id) on delete cascade,
  label text not null, label_gu text, person_id uuid references public.res_people(id), unit text, statement text,
  status text not null default 'approved' check (status in ('pending','approved','rejected','withdrawn')), reason text, sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.gv_options enable row level security;
-- who has voted (never the choice for a secret ballot)
create table if not exists public.gv_ballots (
  id uuid primary key default gen_random_uuid(), poll_id uuid not null references public.gv_polls(id) on delete cascade, voter_key text not null, by_user uuid default auth.uid(), by_name text,
  choices uuid[],                                            -- null for a secret ballot
  voted_at timestamptz not null default now(), unique (poll_id, voter_key)
);
alter table public.gv_ballots enable row level security;
create table if not exists public.gv_tally (option_id uuid primary key references public.gv_options(id) on delete cascade, poll_id uuid not null, n int not null default 0);
alter table public.gv_tally enable row level security;
create table if not exists public.gv_seq (kind text, fy text, n int not null default 0, primary key (kind, fy));
alter table public.gv_seq enable row level security;
create table if not exists public.gv_log (id bigint generated always as identity primary key, at timestamptz not null default now(), by_name text, obj text, obj_id uuid, action text not null, note text);
alter table public.gv_log enable row level security;

-- ---------- meetings ----------
create table if not exists public.gv_meetings (
  id uuid primary key default gen_random_uuid(), no text not null, kind text not null default 'committee' check (kind in ('committee','agm','sgm','block')),
  title text not null, title_gu text, at timestamptz not null, venue text not null, agenda jsonb not null default '[]',
  audience text not null default 'committee' check (audience in ('committee','all','blocks')), blocks text[] not null default '{}',
  quorum_kind text not null default 'count' check (quorum_kind in ('count','pct')), quorum_n numeric(8,2) not null default 0,
  status text not null default 'draft' check (status in ('draft','notified','held','cancelled')), cancelled_reason text,
  minutes text, decisions jsonb not null default '[]', actions jsonb not null default '[]',
  minutes_status text not null default 'none' check (minutes_status in ('none','draft','approved','published')), minutes_by_name text, approved_by_name text, published_at timestamptz,
  created_by_name text, created_at timestamptz not null default now(), notified_at timestamptz, reminded boolean not null default false
);
alter table public.gv_meetings enable row level security;
create table if not exists public.gv_rsvp (meeting_id uuid not null references public.gv_meetings(id) on delete cascade, user_id uuid not null, unit text, name text, answer text not null check (answer in ('yes','no','maybe')), at timestamptz not null default now(), primary key (meeting_id, user_id));
alter table public.gv_rsvp enable row level security;
create table if not exists public.gv_attendance (
  id uuid primary key default gen_random_uuid(), meeting_id uuid not null references public.gv_meetings(id) on delete cascade, name text not null, unit text, user_id uuid, role text, proxy_for text,
  marked_by_name text, at timestamptz not null default now()
);
alter table public.gv_attendance enable row level security;

-- ---------- committee tasks ----------
create table if not exists public.gv_tasks (
  id uuid primary key default gen_random_uuid(), no text not null, title text not null, body text, block text, area text,
  priority text not null default 'medium' check (priority in ('low','medium','high','urgent')), due_on date,
  owner_user uuid, owner_name text, helpers jsonb not null default '[]',
  status text not null default 'new' check (status in ('new','assigned','in_progress','waiting','done','verified','cancelled')),
  amount numeric(12,2) not null default 0 check (amount >= 0), approval text not null default 'none' check (approval in ('none','pending','approved','rejected')), approvals jsonb not null default '[]',
  source_kind text check (source_kind in ('meeting','helpdesk','manual')), source_id uuid, source_label text,
  created_by_name text, created_at timestamptz not null default now(), updated_at timestamptz, done_at timestamptz, verified_by_name text, reminded_on date
);
alter table public.gv_tasks enable row level security;
create index if not exists gv_tasks_owner on public.gv_tasks (owner_user, status);
create table if not exists public.gv_task_log (id bigint generated always as identity primary key, task_id uuid not null references public.gv_tasks(id) on delete cascade, at timestamptz not null default now(), by_name text, action text not null, from_status text, to_status text, note text);
alter table public.gv_task_log enable row level security;

-- ---------- helpers ----------
create or replace function public.gv_name() returns text language sql stable security definer set search_path = public as $$ select coalesce(public.res_my_name(), 'Committee') $$;
create or replace function public.gv_next(p_kind text) returns text language plpgsql security definer set search_path = public as $$
declare f text := public.hd_fy(now()); n int;
begin insert into public.gv_seq as s (kind, fy, n) values (p_kind, f, 1) on conflict on constraint gv_seq_pkey do update set n = s.n + 1 returning s.n into n;
  return 'SS/' || p_kind || '/' || f || '/' || lpad(n::text, 4, '0'); end $$;
create or replace function public.gv_is_committee(p_user uuid default auth.uid()) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_super_admin() and p_user = auth.uid() or exists (select 1 from public.acl_assign a where a.user_id = p_user and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
$$;
create or replace function public.gv_role(p_level text) returns boolean language sql stable security definer set search_path = public as $$
  select case p_level
    when 'admin' then public.is_super_admin() or exists (select 1 from public.acl_assign a where a.user_id = auth.uid() and a.role_id in ('chairman','secretary') and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
    else public.gv_is_committee() end
$$;
create or replace function public.gv_committee_list() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(distinct jsonb_build_object('user_id', a.user_id, 'name', coalesce((select r.name from public.res_people r where r.user_id = a.user_id and r.status = 'active' order by r.is_primary desc limit 1), (select ad.name from public.admins ad where ad.user_id = a.user_id), 'Member'),
         'role', a.role_id, 'block', a.block)), '[]')
    from public.acl_assign a where a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
$$;
create or replace function public.gv_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('gov') and ((select pilot_all from public.gv_config where id = 1)
      or exists (select 1 from public.shell_my_units() m, public.gv_config c where c.id = 1 and m.unit = any(c.pilot_flats))
      or (public.pilot_committee() and public.gv_is_committee()))
$$;
create or replace function public.gv_log_add(p_obj text, p_id uuid, p_action text, p_note text) returns void language sql security definer set search_path = public as $$
  insert into public.gv_log (by_name, obj, obj_id, action, note) values (public.gv_name(), p_obj, p_id, p_action, left(p_note, 500))
$$;
-- the voter keys this signed-in user may use for a poll (one per flat, or the person)
create or replace function public.gv_side_ok(p_role text, p_family_of text, p_voter text, p_tenants boolean) returns boolean language sql immutable as $$
  select case when p_voter = 'flat_owner' then p_role = 'owner'
              else (p_role = 'owner' or (p_role = 'family' and coalesce(p_family_of, 'owner') = 'owner')) or (p_tenants and (p_role = 'tenant' or p_family_of = 'tenant')) end
$$;
create or replace function public.gv_voter_keys(p public.gv_polls) returns table (voter_key text, unit text) language sql stable security definer set search_path = public as $$
  select distinct case when p.voter = 'member' then 'user:' || auth.uid() else 'flat:' || r.block || '-' || r.flat end, r.block || '-' || r.flat
    from public.res_people r
   where r.user_id = auth.uid() and r.status = 'active'
     and (p.committee_only = false or public.gv_is_committee())
     and (cardinality(p.blocks) = 0 or r.block = any(p.blocks))
     and public.gv_side_ok(r.role, r.family_of, p.voter, p.tenants)
  union
  select 'user:' || auth.uid(), null where p.committee_only and p.voter = 'member' and public.gv_is_committee()
     and not exists (select 1 from public.res_people r where r.user_id = auth.uid() and r.status = 'active')
$$;
create or replace function public.gv_eligible_count(p public.gv_polls) returns int language sql stable security definer set search_path = public as $$
  select (case when p.voter = 'member' then count(distinct r.user_id) else count(distinct r.block || '-' || r.flat) end)::int
    from public.res_people r where r.status = 'active' and r.user_id is not null and (cardinality(p.blocks) = 0 or r.block = any(p.blocks))
     and public.gv_side_ok(r.role, r.family_of, p.voter, p.tenants) and (not p.committee_only or public.gv_is_committee(r.user_id))
$$;
create or replace function public.gv_results_visible(p public.gv_polls) returns boolean language sql stable security definer set search_path = public as $$
  select case when p.kind = 'election' then p.status = 'declared'
              when p.results_to = 'committee' and not public.gv_role('view') then false
              when p.results = 'live' then p.status in ('open','closed','declared')
              else p.status in ('closed','declared') end
$$;
create or replace function public.gv_results(p public.gv_polls) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('ballots', (select count(*) from public.gv_ballots b where b.poll_id = p.id), 'eligible', public.gv_eligible_count(p),
    'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'post_id', o.post_id, 'label', o.label, 'unit', o.unit, 'n', coalesce(t.n, 0)) order by o.sort, o.label), '[]')
                from public.gv_options o left join public.gv_tally t on t.option_id = o.id where o.poll_id = p.id and o.status = 'approved'))
$$;
create or replace function public.gv_fresh_auth(p_min int) returns boolean language plpgsql stable security definer set search_path = public as $$
declare a jsonb := auth.jwt()->'amr'; t bigint;
begin
  if p_min = 0 then return true; end if;
  if a is null or jsonb_typeof(a) <> 'array' then return false; end if;
  select max((x->>'timestamp')::bigint) into t from jsonb_array_elements(a) x;
  return t is not null and to_timestamp(t) > now() - make_interval(mins => p_min);
end $$;
create or replace function public.gv_poll_json(p public.gv_polls) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', p.id, 'no', p.no, 'kind', p.kind, 'title', p.title, 'title_gu', p.title_gu, 'body', p.body, 'body_gu', p.body_gu, 'voter', p.voter, 'tenants', p.tenants, 'blocks', p.blocks,
    'committee_only', p.committee_only, 'max_choices', p.max_choices, 'anonymous', p.anonymous or p.kind = 'election', 'results_mode', p.results, 'results_to', p.results_to, 'can_change', p.can_change and p.kind = 'poll',
    'opens_at', p.opens_at, 'closes_at', p.closes_at, 'nominations', p.nominations, 'nom_until', p.nom_until, 'status', p.status, 'officer', p.officer_name, 'declared_at', p.declared_at, 'note', p.result_note,
    'posts', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'seats', s.seats) order by s.sort, s.name), '[]') from public.gv_posts s where s.poll_id = p.id),
    'options', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'post_id', o.post_id, 'label', o.label, 'label_gu', o.label_gu, 'unit', o.unit, 'statement', o.statement) order by o.sort, o.label), '[]')
                from public.gv_options o where o.poll_id = p.id and o.status = 'approved'),
    'my', (select coalesce(jsonb_agg(jsonb_build_object('key', k.voter_key, 'unit', k.unit, 'voted', b.id is not null, 'choices', case when p.kind = 'election' then null else b.choices end, 'at', b.voted_at)), '[]')
           from public.gv_voter_keys(p) k left join public.gv_ballots b on b.poll_id = p.id and b.voter_key = k.voter_key),
    'my_noms', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'post_id', o.post_id, 'status', o.status, 'reason', o.reason)), '[]') from public.gv_options o join public.res_people r on r.id = o.person_id and r.user_id = auth.uid() where o.poll_id = p.id),
    'results', case when public.gv_results_visible(p) then public.gv_results(p) end)
$$;

-- ---------- residents ----------
create or replace function public.gv_res_home() returns json language plpgsql stable security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if not public.gv_pilot() then return json_build_object('pilot_ok', false); end if;
  return json_build_object('pilot_ok', true, 'server_now', now(), 'reauth_min', (select election_reauth_min from public.gv_config where id = 1),
    'polls', (select coalesce(json_agg(public.gv_poll_json(p) order by p.status in ('open','nominations') desc, coalesce(p.closes_at, p.created_at) desc), '[]') from public.gv_polls p
              where p.status <> 'draft' and p.status <> 'cancelled' and (exists (select 1 from public.gv_voter_keys(p)) or (p.status = 'declared' and not p.committee_only)) and p.created_at > now() - interval '400 days'),
    'meetings', (select coalesce(json_agg(json_build_object('id', m.id, 'no', m.no, 'kind', m.kind, 'title', m.title, 'title_gu', m.title_gu, 'at', m.at, 'venue', m.venue, 'agenda', m.agenda, 'status', m.status, 'reason', m.cancelled_reason,
                   'rsvp', (select answer from public.gv_rsvp r where r.meeting_id = m.id and r.user_id = me),
                   'minutes', case when m.minutes_status = 'published' then jsonb_build_object('text', m.minutes, 'decisions', m.decisions, 'published_at', m.published_at) end) order by m.at desc), '[]')
                 from public.gv_meetings m where m.status <> 'draft' and m.at > now() - interval '400 days'
                   and (m.audience = 'all' or (m.audience = 'blocks' and exists (select 1 from public.shell_my_units() u where u.block = any(m.blocks))) or (m.audience = 'committee' and public.gv_is_committee()))));
end $$;

create or replace function public.gv_vote(p_poll uuid, p_choices uuid[], p_unit text) returns json language plpgsql security definer set search_path = public as $$
declare p public.gv_polls; k record; c uuid; bad int; prev uuid[]; s record; cfg public.gv_config;
begin
  select * into p from public.gv_polls where id = p_poll for update;
  if p.id is null or p.status <> 'open' then raise exception 'This poll is not open for voting.' using hint = 'gvClosed'; end if;
  if p.opens_at is not null and p.opens_at > now() then raise exception 'Voting opens at %.', to_char(p.opens_at at time zone 'Asia/Kolkata', 'DD Mon HH12:MI am') using hint = 'gvClosed'; end if;
  if p.closes_at is not null and p.closes_at < now() then raise exception 'Voting closed at %.', to_char(p.closes_at at time zone 'Asia/Kolkata', 'DD Mon HH12:MI am') using hint = 'gvClosed'; end if;
  if not (public.gv_pilot() or (p.committee_only and public.gv_is_committee())) then raise exception 'Voting in the app is being tested with a few flats right now.' using hint = 'gvPilot'; end if;
  select * into k from public.gv_voter_keys(p) x where p_unit is null or x.unit = upper(p_unit) or x.unit is null order by (x.unit = upper(p_unit)) desc nulls last limit 1;
  if k.voter_key is null then
    raise exception '%', case p.voter when 'flat_owner' then 'Only the owner of the flat can vote in this poll.' when 'flat_any' then 'Your flat is not eligible for this poll.' else 'You are not eligible for this poll.' end using hint = 'gvNotEligible'; end if;
  select * into cfg from public.gv_config where id = 1;
  if p.kind = 'election' and not public.gv_fresh_auth(cfg.election_reauth_min) then
    raise exception 'For a secret ballot please confirm it is you: enter your password again, then vote within % minutes.', cfg.election_reauth_min using hint = 'gvReauth'; end if;
  p_choices := array(select distinct x from unnest(coalesce(p_choices, '{}')) x);
  if cardinality(p_choices) = 0 then raise exception 'Choose an option.' using hint = 'bFields', detail = '[{"f":"choices","m":"Choose an option."}]'; end if;
  select count(*) into bad from unnest(p_choices) x where not exists (select 1 from public.gv_options o where o.id = x and o.poll_id = p.id and o.status = 'approved');
  if bad > 0 then raise exception 'One of the choices is not on the ballot.' using hint = 'bFields', detail = '[{"f":"choices","m":"Choose from the list."}]'; end if;
  if p.kind = 'election' then
    for s in select g.id, g.name, g.seats, (select count(*) from unnest(p_choices) x join public.gv_options o on o.id = x where o.post_id = g.id) n from public.gv_posts g where g.poll_id = p.id loop
      if s.n > s.seats then raise exception 'For % choose up to %.', s.name, s.seats using hint = 'bFields', detail = jsonb_build_array(jsonb_build_object('f', 'choices', 'm', format('For %s choose up to %s.', s.name, s.seats)))::text; end if;
    end loop;
  elsif cardinality(p_choices) > p.max_choices then raise exception 'Choose up to %.', p.max_choices using hint = 'bFields', detail = jsonb_build_array(jsonb_build_object('f', 'choices', 'm', format('Choose up to %s.', p.max_choices)))::text; end if;
  select choices into prev from public.gv_ballots where poll_id = p.id and voter_key = k.voter_key;
  if found then
    if not (p.can_change and p.kind = 'poll') then raise exception 'Your vote is already recorded%.', case when k.unit is not null and p.voter <> 'member' then ' for ' || k.unit else '' end using hint = 'gvVoted'; end if;
    update public.gv_tally set n = n - 1 where option_id = any(prev);
    update public.gv_ballots set choices = p_choices, voted_at = now(), by_user = auth.uid(), by_name = public.gv_name() where poll_id = p.id and voter_key = k.voter_key;
  else
    insert into public.gv_ballots (poll_id, voter_key, by_name, choices) values (p.id, k.voter_key, public.gv_name(), case when p.kind = 'election' then null else p_choices end);
  end if;
  foreach c in array p_choices loop
    insert into public.gv_tally as t (option_id, poll_id, n) values (c, p.id, 1) on conflict (option_id) do update set n = t.n + 1;
  end loop;
  return json_build_object('ok', true, 'changed', prev is not null, 'unit', k.unit);
end $$;

create or replace function public.gv_nominate(p_poll uuid, p_post uuid, p_statement text, p_unit text) returns json language plpgsql security definer set search_path = public as $$
declare p public.gv_polls; r public.res_people; o public.gv_options;
begin
  select * into p from public.gv_polls where id = p_poll;
  if p.id is null or p.kind <> 'election' or p.status <> 'nominations' or (p.nom_until is not null and p.nom_until < now()) then raise exception 'Nominations are not open.' using hint = 'gvClosed'; end if;
  if not public.gv_pilot() then raise exception 'Not available yet.' using hint = 'gvPilot'; end if;
  select * into r from public.res_people x where x.user_id = auth.uid() and x.status = 'active' and x.role = 'owner' and (p_unit is null or x.block || '-' || x.flat = upper(p_unit))
     and (cardinality(p.blocks) = 0 or x.block = any(p.blocks)) limit 1;
  if r.id is null then raise exception 'Only a flat owner (in the blocks of this election) can stand.' using hint = 'gvNotEligible'; end if;
  if not exists (select 1 from public.gv_posts where id = p_post and poll_id = p.id) then raise exception 'Choose the post.' using hint = 'bFields', detail = '[{"f":"post","m":"Choose the post."}]'; end if;
  if exists (select 1 from public.gv_options where poll_id = p.id and person_id = r.id and status in ('pending','approved')) then raise exception 'You have already filed a nomination in this election.' using hint = 'gvVoted'; end if;
  if length(trim(coalesce(p_statement, ''))) > 500 then raise exception 'Keep the statement within 500 letters.' using hint = 'bFields', detail = '[{"f":"statement","m":"Up to 500 letters."}]'; end if;
  insert into public.gv_options (poll_id, post_id, label, person_id, unit, statement, status) values (p.id, p_post, r.name, r.id, r.block || '-' || r.flat, nullif(trim(p_statement), ''), 'pending') returning * into o;
  perform public.gv_log_add('poll', p.id, 'nomination', r.name || ' ' || r.block || '-' || r.flat);
  return json_build_object('id', o.id, 'status', 'pending');
end $$;

create or replace function public.gv_rsvp_set(p_meeting uuid, p_answer text) returns json language plpgsql security definer set search_path = public as $$
declare m public.gv_meetings; u record;
begin
  select * into m from public.gv_meetings where id = p_meeting;
  if m.id is null or m.status <> 'notified' or m.at < now() then raise exception 'RSVP is closed for this meeting.' using hint = 'gvClosed'; end if;
  if coalesce(p_answer, '') not in ('yes','no','maybe') then raise exception 'Choose yes, no or maybe.' using hint = 'bFields', detail = '[{"f":"answer","m":"Choose yes, no or maybe."}]'; end if;
  if not (m.audience = 'all' and public.gv_pilot() or m.audience = 'blocks' and public.gv_pilot() and exists (select 1 from public.shell_my_units() x where x.block = any(m.blocks)) or public.gv_is_committee()) then
    raise exception 'This meeting is not for you.' using hint = 'denied'; end if;
  select x.unit into u from public.shell_my_units() x limit 1;
  insert into public.gv_rsvp (meeting_id, user_id, unit, name, answer) values (m.id, auth.uid(), u.unit, public.gv_name(), p_answer)
  on conflict (meeting_id, user_id) do update set answer = excluded.answer, at = now();
  return json_build_object('answer', p_answer);
end $$;

-- ---------- committee: polls ----------
create or replace function public.gv_poll_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; x public.gv_polls; o jsonb; s jsonb; pid uuid := nullif(p->>'id', '')::uuid; v_kind text := coalesce(p->>'kind', 'poll'); sid uuid; i int := 0;
begin
  if not public.gv_role('admin') then raise exception 'Only the Chairman, Secretary or super admin can set up polls and elections.' using hint = 'denied'; end if;
  if pid is not null then select * into x from public.gv_polls where id = pid; if x.status <> 'draft' then raise exception 'Only a draft can be edited. Cancel and make a new one.' using hint = 'gvLocked'; end if; end if;
  if v_kind not in ('poll','election') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose poll or election.')); end if;
  if length(trim(coalesce(p->>'title', ''))) < 5 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'title', 'm', 'Write the question or title (at least 5 letters).')); end if;
  if coalesce(p->>'voter', '') not in ('flat_owner','flat_any','member') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'voter', 'm', 'Choose who votes.')); end if;
  if (p->>'closes_at') is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'closes_at', 'm', 'Choose when voting closes.'));
  elsif (p->>'closes_at')::timestamptz <= greatest(now(), coalesce((p->>'opens_at')::timestamptz, now())) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'closes_at', 'm', 'Closing must be after opening and in the future.')); end if;
  if v_kind = 'poll' then
    if jsonb_array_length(coalesce(p->'options', '[]')) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'options', 'm', 'Add at least 2 options.')); end if;
    if coalesce((p->>'max_choices')::int, 1) not between 1 and greatest(1, jsonb_array_length(coalesce(p->'options', '[]'))) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'max_choices', 'm', 'Between 1 and the number of options.')); end if;
  else
    if jsonb_array_length(coalesce(p->'posts', '[]')) < 1 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'posts', 'm', 'Add at least one post, e.g. Block E representative (2 seats).')); end if;
    if not coalesce((p->>'nominations')::boolean, false) and jsonb_array_length(coalesce(p->'options', '[]')) < 1 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'options', 'm', 'Add candidates, or turn on nominations.')); end if;
    if coalesce((p->>'nominations')::boolean, false) and ((p->>'nom_until') is null or (p->>'nom_until')::timestamptz <= now() or (p->>'nom_until')::timestamptz >= coalesce((p->>'opens_at')::timestamptz, (p->>'closes_at')::timestamptz)) then
      bad := bad || jsonb_build_array(jsonb_build_object('f', 'nom_until', 'm', 'Nominations must end before voting opens.')); end if;
    if length(trim(coalesce(p->>'officer_name', ''))) < 3 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'officer_name', 'm', 'Write the election officer''s name.')); end if;
    if (p->>'opens_at') is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'opens_at', 'm', 'Choose when voting opens.')); end if;
  end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(p->'blocks', '[]')) b where b !~ '^[A-I]$|^SHOP$') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'blocks', 'm', 'Blocks A to I.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  if pid is null then
    insert into public.gv_polls (no, kind, title, created_by_name) values (public.gv_next(case when v_kind = 'election' then 'EL' else 'PL' end), v_kind, trim(p->>'title'), public.gv_name()) returning id into pid;
  end if;
  update public.gv_polls set kind = v_kind, title = trim(p->>'title'), title_gu = nullif(trim(p->>'title_gu'), ''), body = nullif(trim(p->>'body'), ''), body_gu = nullif(trim(p->>'body_gu'), ''),
         voter = p->>'voter', tenants = coalesce((p->>'tenants')::boolean, false), blocks = array(select jsonb_array_elements_text(coalesce(p->'blocks', '[]'))), committee_only = coalesce((p->>'committee_only')::boolean, false),
         max_choices = coalesce((p->>'max_choices')::int, 1), anonymous = v_kind = 'election' or coalesce((p->>'anonymous')::boolean, true),
         results = case when v_kind = 'election' then 'after' else coalesce(p->>'results', 'after') end, results_to = coalesce(p->>'results_to', 'all'),
         can_change = v_kind = 'poll' and coalesce((p->>'can_change')::boolean, false), opens_at = (p->>'opens_at')::timestamptz, closes_at = (p->>'closes_at')::timestamptz,
         nominations = v_kind = 'election' and coalesce((p->>'nominations')::boolean, false), nom_until = case when v_kind = 'election' then (p->>'nom_until')::timestamptz end, officer_name = nullif(trim(p->>'officer_name'), ''), updated_at = now()
   where id = pid;
  delete from public.gv_options where poll_id = pid and person_id is null; delete from public.gv_posts where poll_id = pid;
  for s in select * from jsonb_array_elements(coalesce(p->'posts', '[]')) loop
    i := i + 1; insert into public.gv_posts (poll_id, name, seats, sort) values (pid, trim(s->>'name'), greatest(1, coalesce((s->>'seats')::int, 1)), i) returning id into sid;
    for o in select * from jsonb_array_elements(coalesce(s->'candidates', '[]')) loop
      insert into public.gv_options (poll_id, post_id, label, unit, statement, sort) values (pid, sid, trim(o->>'label'), nullif(upper(trim(o->>'unit')), ''), nullif(trim(o->>'statement'), ''), i);
    end loop;
  end loop;
  i := 0;
  for o in select * from jsonb_array_elements(coalesce(p->'options', '[]')) loop
    i := i + 1; insert into public.gv_options (poll_id, label, label_gu, sort) values (pid, trim(coalesce(o->>'label', o #>> '{}')), nullif(trim(o->>'label_gu'), ''), i);
  end loop;
  perform public.gv_log_add('poll', pid, 'saved', trim(p->>'title'));
  return json_build_object('id', pid, 'no', (select no from public.gv_polls where id = pid));
end $$;

create or replace function public.gv_poll_act(p_id uuid, p_action text, p_note text, p_option uuid default null) returns json language plpgsql security definer set search_path = public as $$
declare p public.gv_polls; o public.gv_options; aud uuid[];
begin
  if not public.gv_role('admin') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into p from public.gv_polls where id = p_id for update;
  if p.id is null then raise exception 'Not found.' using hint = 'gvGone'; end if;
  if p_action = 'publish' and p.status = 'draft' then
    update public.gv_polls set status = case when p.nominations then 'nominations' else 'open' end where id = p_id;
    aud := array(select distinct r.user_id from public.res_people r where r.status = 'active' and r.user_id is not null and (cardinality(p.blocks) = 0 or r.block = any(p.blocks))
                  and (not p.committee_only or public.gv_is_committee(r.user_id)) and (public.gv_is_committee(r.user_id) or (select pilot_all from public.gv_config where id = 1)
                       or r.block || '-' || r.flat = any(coalesce((select pilot_flats from public.gv_config where id = 1), '{}'::text[]))));
    perform public.gate_push(null, null, aud, case when p.kind = 'election' then '🗳️ Election: ' else '📊 Poll: ' end || p.title,
            case when p.nominations then 'Nominations open till ' || to_char(p.nom_until at time zone 'Asia/Kolkata', 'DD Mon HH12:MI am') else 'Vote by ' || to_char(p.closes_at at time zone 'Asia/Kolkata', 'DD Mon HH12:MI am') end,
            case when p.kind = 'election' then '🗳️ ચૂંટણી: ' else '📊 મતદાન: ' end || coalesce(p.title_gu, p.title), 'એપમાં મત આપો', 'gv-' || p.id, 'events.html?app=gov');
  elsif p_action = 'open' and p.status = 'nominations' then
    if not exists (select 1 from public.gv_options where poll_id = p_id and status = 'approved') then raise exception 'Approve at least one candidate first.' using hint = 'gvEmpty'; end if;
    update public.gv_polls set status = 'open' where id = p_id;
  elsif p_action = 'close' and p.status = 'open' then update public.gv_polls set status = 'closed', closes_at = least(coalesce(closes_at, now()), now()) where id = p_id;
  elsif p_action = 'declare' and p.status = 'closed' then
    update public.gv_polls set status = 'declared', declared_at = now(), declared_by_name = public.gv_name(), result_note = nullif(trim(p_note), '') where id = p_id;
  elsif p_action = 'cancel' and p.status in ('draft','nominations','open') then
    if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Write the reason.' using hint = 'gvReason'; end if;
    update public.gv_polls set status = 'cancelled', result_note = trim(p_note) where id = p_id;
  elsif p_action in ('nom_approve','nom_reject') then
    select * into o from public.gv_options where id = p_option and poll_id = p_id for update;
    if o.id is null or o.status <> 'pending' then raise exception 'Nomination not found.' using hint = 'gvGone'; end if;
    if p_action = 'nom_reject' and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Write the reason.' using hint = 'gvReason'; end if;
    update public.gv_options set status = case when p_action = 'nom_approve' then 'approved' else 'rejected' end, reason = nullif(trim(p_note), '') where id = o.id;
  else raise exception 'This step is not possible now (status %).', p.status using hint = 'gvState'; end if;
  perform public.gv_log_add('poll', p_id, p_action, coalesce(p_note, ''));
  return json_build_object('status', (select status from public.gv_polls where id = p_id));
end $$;

create or replace function public.gv_poll_report(p_id uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare p public.gv_polls;
begin
  if not public.gv_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into p from public.gv_polls where id = p_id;
  if p.id is null then raise exception 'Not found.' using hint = 'gvGone'; end if;
  return json_build_object('poll', public.gv_poll_json(p),
    'results', case when p.kind = 'election' and p.status not in ('closed','declared') then null when p.kind = 'election' and p.status = 'closed' and not public.gv_role('admin') then null else public.gv_results(p) end,
    'turnout', json_build_object('ballots', (select count(*) from public.gv_ballots where poll_id = p.id), 'eligible', public.gv_eligible_count(p)),
    -- who voted: for a secret ballot only the flat / member and time, never the choice
    'voters', (select coalesce(json_agg(json_build_object('key', replace(replace(b.voter_key, 'flat:', ''), 'user:', ''), 'by', b.by_name, 'at', b.voted_at,
                 'choices', case when p.anonymous or p.kind = 'election' then null else (select string_agg(o.label, ', ') from public.gv_options o where o.id = any(b.choices)) end) order by b.voted_at), '[]')
               from public.gv_ballots b where b.poll_id = p.id),
    'nominations', (select coalesce(json_agg(json_build_object('id', o.id, 'post', (select name from public.gv_posts s where s.id = o.post_id), 'label', o.label, 'unit', o.unit, 'statement', o.statement, 'status', o.status, 'reason', o.reason, 'at', o.created_at) order by o.created_at), '[]')
                    from public.gv_options o where o.poll_id = p.id and o.person_id is not null),
    'log', (select coalesce(json_agg(row_to_json(l) order by l.at), '[]') from public.gv_log l where l.obj = 'poll' and l.obj_id = p.id));
end $$;

-- ---------- committee: meetings ----------
create or replace function public.gv_meeting_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; mid uuid := nullif(p->>'id', '')::uuid; m public.gv_meetings;
begin
  if not public.gv_role('admin') then raise exception 'Only the Chairman, Secretary or super admin can call meetings.' using hint = 'denied'; end if;
  if mid is not null then select * into m from public.gv_meetings where id = mid; if m.status not in ('draft','notified') then raise exception 'This meeting can no longer be changed.' using hint = 'gvLocked'; end if; end if;
  if coalesce(p->>'kind', '') not in ('committee','agm','sgm','block') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose the type of meeting.')); end if;
  if length(trim(coalesce(p->>'title', ''))) < 5 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'title', 'm', 'Write the title.')); end if;
  if (p->>'at') is null or (p->>'at')::timestamptz < now() then bad := bad || jsonb_build_array(jsonb_build_object('f', 'at', 'm', 'Choose a future date and time.')); end if;
  if length(trim(coalesce(p->>'venue', ''))) < 3 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'venue', 'm', 'Write the venue.')); end if;
  if jsonb_array_length(coalesce(p->'agenda', '[]')) = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'agenda', 'm', 'Add at least one agenda item.')); end if;
  if coalesce(p->>'audience', '') = 'blocks' and jsonb_array_length(coalesce(p->'blocks', '[]')) = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'blocks', 'm', 'Choose the blocks.')); end if;
  if coalesce((p->>'quorum_n')::numeric, -1) < 0 or (p->>'quorum_kind' = 'pct' and (p->>'quorum_n')::numeric > 100) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'quorum_n', 'm', 'Quorum: a number of people, or 0–100%.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  if mid is null then insert into public.gv_meetings (no, title, at, venue, created_by_name) values (public.gv_next('MT'), trim(p->>'title'), (p->>'at')::timestamptz, trim(p->>'venue'), public.gv_name()) returning id into mid; end if;
  update public.gv_meetings set kind = p->>'kind', title = trim(p->>'title'), title_gu = nullif(trim(p->>'title_gu'), ''), at = (p->>'at')::timestamptz, venue = trim(p->>'venue'),
         agenda = (select coalesce(jsonb_agg(trim(x)), '[]') from jsonb_array_elements_text(p->'agenda') x where trim(x) <> ''),
         audience = coalesce(p->>'audience', case when p->>'kind' = 'committee' then 'committee' else 'all' end), blocks = array(select jsonb_array_elements_text(coalesce(p->'blocks', '[]'))),
         quorum_kind = coalesce(p->>'quorum_kind', 'count'), quorum_n = coalesce((p->>'quorum_n')::numeric, 0) where id = mid;
  perform public.gv_log_add('meeting', mid, 'saved', trim(p->>'title'));
  return json_build_object('id', mid, 'no', (select no from public.gv_meetings where id = mid));
end $$;
create or replace function public.gv_meeting_users(m public.gv_meetings) returns uuid[] language sql stable security definer set search_path = public as $$
  select case when m.audience = 'committee' then array(select distinct (x->>'user_id')::uuid from jsonb_array_elements(public.gv_committee_list()) x)
    else array(select distinct r.user_id from public.res_people r where r.status = 'active' and r.user_id is not null and (m.audience = 'all' or r.block = any(m.blocks))
               and (public.gv_is_committee(r.user_id) or (select pilot_all from public.gv_config where id = 1) or r.block || '-' || r.flat = any(coalesce((select pilot_flats from public.gv_config where id = 1), '{}'::text[])))) end
$$;
create or replace function public.gv_meeting_act(p_id uuid, p_action text, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare m public.gv_meetings;
begin
  if not public.gv_role('admin') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into m from public.gv_meetings where id = p_id for update;
  if m.id is null then raise exception 'Not found.' using hint = 'gvGone'; end if;
  if p_action = 'notify' and m.status in ('draft','notified') then
    update public.gv_meetings set status = 'notified', notified_at = now() where id = p_id;
    perform public.gate_push(null, null, public.gv_meeting_users(m), '📅 Meeting: ' || m.title, to_char(m.at at time zone 'Asia/Kolkata', 'Dy DD Mon, HH12:MI am') || ' · ' || m.venue || '. Please RSVP in the app.',
            '📅 મીટિંગ: ' || coalesce(m.title_gu, m.title), to_char(m.at at time zone 'Asia/Kolkata', 'DD Mon HH12:MI am') || ' · ' || m.venue, 'gv-m-' || m.id, case when m.audience = 'committee' then 'admin.html' else 'events.html?app=gov' end);
  elsif p_action = 'held' and m.status = 'notified' then update public.gv_meetings set status = 'held' where id = p_id;
  elsif p_action = 'cancel' and m.status in ('draft','notified') then
    if length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Write the reason.' using hint = 'gvReason'; end if;
    update public.gv_meetings set status = 'cancelled', cancelled_reason = trim(p_note) where id = p_id;
    if m.status = 'notified' then perform public.gate_push(null, null, public.gv_meeting_users(m), '❌ Meeting cancelled: ' || m.title, trim(p_note), '❌ મીટિંગ રદ', trim(p_note), 'gv-m-' || m.id, 'events.html?app=gov'); end if;
  else raise exception 'This step is not possible now (status %).', m.status using hint = 'gvState'; end if;
  perform public.gv_log_add('meeting', p_id, p_action, coalesce(p_note, ''));
  return json_build_object('status', (select status from public.gv_meetings where id = p_id));
end $$;
create or replace function public.gv_attendance_save(p_id uuid, p_list jsonb) returns json language plpgsql security definer set search_path = public as $$
declare m public.gv_meetings; x jsonb; n int := 0;
begin
  if not public.gv_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into m from public.gv_meetings where id = p_id;
  if m.id is null or m.status not in ('notified','held') then raise exception 'Attendance is for a called or held meeting.' using hint = 'gvState'; end if;
  delete from public.gv_attendance where meeting_id = p_id;
  for x in select * from jsonb_array_elements(coalesce(p_list, '[]')) loop
    continue when length(trim(coalesce(x->>'name', ''))) < 2;
    insert into public.gv_attendance (meeting_id, name, unit, user_id, role, proxy_for, marked_by_name)
    values (p_id, trim(x->>'name'), nullif(upper(trim(x->>'unit')), ''), nullif(x->>'user_id', '')::uuid, nullif(x->>'role', ''), nullif(trim(x->>'proxy_for'), ''), public.gv_name());
    n := n + 1;
  end loop;
  return public.gv_quorum(p_id);
end $$;
create or replace function public.gv_quorum(p_id uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare m public.gv_meetings; present int; base int; need numeric;
begin
  select * into m from public.gv_meetings where id = p_id;
  select count(*) into present from public.gv_attendance where meeting_id = p_id;
  base := case when m.audience = 'committee' then jsonb_array_length(public.gv_committee_list()) when m.audience = 'blocks' then (select count(*) from public.society_flats where block = any(m.blocks)) else (select count(*) from public.society_flats) end;
  need := case when m.quorum_kind = 'pct' then ceil(base * m.quorum_n / 100) else m.quorum_n end;
  return json_build_object('present', present, 'base', base, 'need', need, 'met', present >= need);
end $$;
create or replace function public.gv_minutes_save(p_id uuid, p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare m public.gv_meetings; bad jsonb := '[]'; a jsonb;
begin
  if not public.gv_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into m from public.gv_meetings where id = p_id for update;
  if m.id is null or m.status not in ('notified','held') then raise exception 'Minutes are written for a held meeting.' using hint = 'gvState'; end if;
  if m.minutes_status = 'published' then raise exception 'Published minutes cannot be changed.' using hint = 'gvLocked'; end if;
  if length(trim(coalesce(p->>'minutes', ''))) < 20 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'minutes', 'm', 'Write the minutes (at least 20 letters).')); end if;
  for a in select * from jsonb_array_elements(coalesce(p->'actions', '[]')) loop
    if length(trim(coalesce(a->>'title', ''))) < 3 or (a->>'owner_user') is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'actions', 'm', 'Each action point needs a title and an owner.')); exit; end if;
  end loop;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  update public.gv_meetings set status = 'held', minutes = trim(p->>'minutes'), decisions = coalesce(p->'decisions', '[]'), actions = coalesce(p->'actions', '[]'), minutes_status = 'draft', minutes_by_name = public.gv_name() where id = p_id;
  return json_build_object('minutes_status', 'draft');
end $$;
create or replace function public.gv_minutes_act(p_id uuid, p_action text) returns json language plpgsql security definer set search_path = public as $$
declare m public.gv_meetings; a jsonb; n int := 0;
begin
  if not public.gv_role('admin') then raise exception 'Only the Chairman, Secretary or super admin can approve and publish minutes.' using hint = 'denied'; end if;
  select * into m from public.gv_meetings where id = p_id for update;
  if p_action = 'approve' and m.minutes_status = 'draft' then update public.gv_meetings set minutes_status = 'approved', approved_by_name = public.gv_name() where id = p_id;
  elsif p_action = 'publish' and m.minutes_status = 'approved' then
    update public.gv_meetings set minutes_status = 'published', published_at = now() where id = p_id;
    -- every action point becomes a committee task linked to the meeting
    for a in select * from jsonb_array_elements(m.actions) loop
      perform public.gv_task_new(jsonb_build_object('title', a->>'title', 'body', a->>'body', 'owner_user', a->>'owner_user', 'due_on', a->>'due_on', 'priority', coalesce(a->>'priority', 'medium'),
              'source_kind', 'meeting', 'source_id', m.id, 'source_label', m.no || ' ' || m.title));
      n := n + 1;
    end loop;
    if m.audience <> 'committee' then perform public.gate_push(null, null, public.gv_meeting_users(m), '📝 Minutes published: ' || m.title, 'Read the minutes and decisions in the app.', '📝 મિનિટ્સ પ્રકાશિત', 'એપમાં વાંચો', 'gv-m-' || m.id, 'events.html?app=gov'); end if;
  else raise exception 'This step is not possible now (minutes %).', m.minutes_status using hint = 'gvState'; end if;
  perform public.gv_log_add('meeting', p_id, 'minutes ' || p_action, n || ' tasks');
  return json_build_object('minutes_status', (select minutes_status from public.gv_meetings where id = p_id), 'tasks', n);
end $$;

-- ---------- committee: tasks ----------
create or replace function public.gv_task_new(p jsonb) returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid; on_ text; cfg public.gv_config; amt numeric := coalesce((p->>'amount')::numeric, 0); owner uuid := nullif(p->>'owner_user', '')::uuid;
begin
  select * into cfg from public.gv_config where id = 1;
  select x->>'name' into on_ from jsonb_array_elements(public.gv_committee_list()) x where (x->>'user_id')::uuid = owner limit 1;
  insert into public.gv_tasks (no, title, body, block, area, priority, due_on, owner_user, owner_name, helpers, status, amount, approval, source_kind, source_id, source_label, created_by_name)
  values (public.gv_next('TK'), trim(p->>'title'), nullif(trim(p->>'body'), ''), nullif(p->>'block', ''), nullif(trim(p->>'area'), ''), coalesce(p->>'priority', 'medium'), nullif(p->>'due_on', '')::date,
          owner, on_, coalesce(p->'helpers', '[]'), case when owner is null then 'new' else 'assigned' end, amt, case when amt > cfg.spend_limit then 'pending' else 'none' end,
          coalesce(p->>'source_kind', 'manual'), nullif(p->>'source_id', '')::uuid, nullif(p->>'source_label', ''), public.gv_name()) returning id into t;
  insert into public.gv_task_log (task_id, by_name, action, to_status, note) values (t, public.gv_name(), 'created', case when owner is null then 'new' else 'assigned' end, nullif(p->>'source_label', ''));
  if owner is not null then perform public.gate_push(null, null, array[owner], '📋 Task for you: ' || trim(p->>'title'), coalesce('Due ' || to_char(nullif(p->>'due_on', '')::date, 'DD Mon'), 'No due date'), '📋 આપના માટે કામ', trim(p->>'title'), 'gv-t-' || t, 'admin.html'); end if;
  if amt > cfg.spend_limit then
    perform public.gate_push(null, null, array(select distinct a.user_id from public.acl_assign a where a.role_id = any(cfg.spend_approvers) and a.revoked_at is null), '💰 Spending to approve ₹' || to_char(amt, 'FM99,99,999'), trim(p->>'title'), '💰 ખર્ચ મંજૂરી', trim(p->>'title'), 'gv-t-' || t, 'admin.html');
  end if;
  return t;
end $$;
revoke all on function public.gv_task_new(jsonb) from public, anon, authenticated;
create or replace function public.gv_task_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; tid uuid := nullif(p->>'id', '')::uuid; t public.gv_tasks; cfg public.gv_config; amt numeric := coalesce((p->>'amount')::numeric, 0); owner uuid := nullif(p->>'owner_user', '')::uuid; on_ text;
begin
  if not public.gv_role('view') then raise exception 'Only committee members can manage tasks.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'title', ''))) < 3 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'title', 'm', 'Write what needs to be done.')); end if;
  if coalesce(p->>'priority', 'medium') not in ('low','medium','high','urgent') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'priority', 'm', 'Choose the priority.')); end if;
  if owner is not null and not exists (select 1 from jsonb_array_elements(public.gv_committee_list()) x where (x->>'user_id')::uuid = owner) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'owner_user', 'm', 'Choose a committee member.')); end if;
  if nullif(p->>'due_on', '') is not null and (p->>'due_on')::date < current_date and tid is null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'due_on', 'm', 'Due date cannot be in the past.')); end if;
  if amt < 0 or amt > 100000000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Enter the expected spending (0 if none).')); end if;
  if nullif(p->>'block', '') is not null and p->>'block' !~ '^[A-I]$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'block', 'm', 'Block A to I.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  if tid is null then tid := public.gv_task_new(p); return json_build_object('id', tid, 'no', (select no from public.gv_tasks where id = tid)); end if;
  select * into t from public.gv_tasks where id = tid for update; select * into cfg from public.gv_config where id = 1;
  if t.id is null or t.status in ('verified','cancelled') then raise exception 'This task is closed.' using hint = 'gvLocked'; end if;
  select x->>'name' into on_ from jsonb_array_elements(public.gv_committee_list()) x where (x->>'user_id')::uuid = owner limit 1;
  update public.gv_tasks set title = trim(p->>'title'), body = nullif(trim(p->>'body'), ''), block = nullif(p->>'block', ''), area = nullif(trim(p->>'area'), ''), priority = coalesce(p->>'priority', 'medium'),
         due_on = nullif(p->>'due_on', '')::date, owner_user = owner, owner_name = on_, helpers = coalesce(p->'helpers', helpers),
         status = case when t.status = 'new' and owner is not null then 'assigned' else t.status end, amount = amt,
         approval = case when amt > cfg.spend_limit and amt > t.amount then 'pending' when amt <= cfg.spend_limit then 'none' else t.approval end,
         approvals = case when amt > t.amount and amt > cfg.spend_limit then '[]' else t.approvals end, updated_at = now() where id = tid;
  insert into public.gv_task_log (task_id, by_name, action, note) values (tid, public.gv_name(), 'edited', case when amt <> t.amount then format('spending ₹%s → ₹%s', t.amount, amt) end);
  if owner is distinct from t.owner_user and owner is not null then perform public.gate_push(null, null, array[owner], '📋 Task for you: ' || trim(p->>'title'), t.no, '📋 આપના માટે કામ', trim(p->>'title'), 'gv-t-' || tid, 'admin.html'); end if;
  return json_build_object('id', tid, 'no', t.no);
end $$;
create or replace function public.gv_task_move(p_id uuid, p_status text, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare t public.gv_tasks; ok boolean;
begin
  if not public.gv_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into t from public.gv_tasks where id = p_id for update;
  if t.id is null then raise exception 'Task not found.' using hint = 'gvGone'; end if;
  ok := case p_status
    when 'in_progress' then t.status in ('new','assigned','waiting','done')
    when 'waiting' then t.status in ('assigned','in_progress')
    when 'done' then t.status in ('assigned','in_progress','waiting')
    when 'verified' then t.status = 'done'
    when 'assigned' then t.status in ('done','verified') -- reopen
    when 'cancelled' then t.status not in ('verified','cancelled') else false end;
  if not ok then raise exception 'A % task cannot be moved to %.', t.status, p_status using hint = 'gvState'; end if;
  if p_status in ('waiting','cancelled','assigned') and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Write a short note (what are we waiting for / why).' using hint = 'gvReason'; end if;
  if p_status = 'in_progress' and t.approval = 'pending' then raise exception 'Spending of ₹% needs approval before work starts.', t.amount using hint = 'gvApproval'; end if;
  if p_status = 'in_progress' and t.approval = 'rejected' then raise exception 'The spending was not approved. Change the amount or cancel the task.' using hint = 'gvApproval'; end if;
  if p_status = 'verified' and t.owner_user = auth.uid() and not public.is_super_admin() then raise exception 'Another committee member must verify your work.' using hint = 'gvSelf'; end if;
  update public.gv_tasks set status = p_status, updated_at = now(), done_at = case when p_status = 'done' then now() when p_status = 'assigned' then null else done_at end,
         verified_by_name = case when p_status = 'verified' then public.gv_name() else verified_by_name end where id = p_id;
  insert into public.gv_task_log (task_id, by_name, action, from_status, to_status, note) values (p_id, public.gv_name(), 'moved', t.status, p_status, nullif(trim(p_note), ''));
  if p_status = 'assigned' and t.owner_user is not null then perform public.gate_push(null, null, array[t.owner_user], '↩️ Task reopened: ' || t.title, trim(p_note), '↩️ કામ ફરી ખોલ્યું', t.title, 'gv-t-' || t.id, 'admin.html'); end if;
  return json_build_object('status', p_status);
end $$;
create or replace function public.gv_task_approve(p_id uuid, p_ok boolean, p_note text) returns json language plpgsql security definer set search_path = public as $$
declare t public.gv_tasks; cfg public.gv_config; myrole text; n int;
begin
  select * into cfg from public.gv_config where id = 1;
  select a.role_id into myrole from public.acl_assign a where a.user_id = auth.uid() and a.role_id = any(cfg.spend_approvers) and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()) limit 1;
  if myrole is null and not public.is_super_admin() then raise exception 'Only % can approve spending.', array_to_string(cfg.spend_approvers, ' / ') using hint = 'denied'; end if;
  select * into t from public.gv_tasks where id = p_id for update;
  if t.id is null or t.approval <> 'pending' then raise exception 'Nothing to approve.' using hint = 'gvGone'; end if;
  if exists (select 1 from jsonb_array_elements(t.approvals) x where x->>'user_id' = auth.uid()::text) then raise exception 'You have already given your decision.' using hint = 'gvVoted'; end if;
  if not p_ok and length(trim(coalesce(p_note, ''))) < 5 then raise exception 'Write the reason.' using hint = 'gvReason'; end if;
  update public.gv_tasks set approvals = approvals || jsonb_build_array(jsonb_build_object('user_id', auth.uid(), 'name', public.gv_name(), 'role', coalesce(myrole, 'super'), 'ok', p_ok, 'note', nullif(trim(p_note), ''), 'at', now())) where id = p_id
   returning (select count(*) from jsonb_array_elements(approvals) x where (x->>'ok')::boolean) into n;
  update public.gv_tasks set approval = case when not p_ok then 'rejected' when n >= cfg.spend_need then 'approved' else 'pending' end where id = p_id;
  insert into public.gv_task_log (task_id, by_name, action, note) values (p_id, public.gv_name(), case when p_ok then 'spending approved' else 'spending rejected' end, format('₹%s %s', t.amount, coalesce(p_note, '')));
  if t.owner_user is not null then perform public.gate_push(null, null, array[t.owner_user], case when p_ok then '✅ Spending approved' else '❌ Spending not approved' end, t.title || ' · ₹' || to_char(t.amount, 'FM99,99,999'), case when p_ok then '✅ ખર્ચ મંજૂર' else '❌ ખર્ચ નામંજૂર' end, t.title, 'gv-t-' || t.id, 'admin.html'); end if;
  return json_build_object('approval', (select approval from public.gv_tasks where id = p_id));
end $$;
create or replace function public.gv_task_comment(p_id uuid, p_note text) returns json language plpgsql security definer set search_path = public as $$
begin
  if not public.gv_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if length(trim(coalesce(p_note, ''))) < 2 then raise exception 'Write a comment.' using hint = 'bFields', detail = '[{"f":"note","m":"Write a comment."}]'; end if;
  insert into public.gv_task_log (task_id, by_name, action, note) values (p_id, public.gv_name(), 'comment', trim(p_note));
  return json_build_object('ok', true);
end $$;

create or replace function public.gv_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.gv_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(), 'module_on', public.mod_on('gov'), 'can_admin', public.gv_role('admin'), 'me', auth.uid(), 'cfg', (select row_to_json(c) from public.gv_config c where c.id = 1),
    'committee', public.gv_committee_list(),
    'can_approve', public.is_super_admin() or exists (select 1 from public.acl_assign a, public.gv_config c where c.id = 1 and a.user_id = auth.uid() and a.role_id = any(c.spend_approvers) and a.revoked_at is null),
    'polls', (select coalesce(json_agg(public.gv_poll_json(p) || jsonb_build_object('turnout', jsonb_build_object('ballots', (select count(*) from public.gv_ballots b where b.poll_id = p.id), 'eligible', public.gv_eligible_count(p)),
                  'pending_noms', (select count(*) from public.gv_options o where o.poll_id = p.id and o.status = 'pending'), 'created_by', p.created_by_name) order by p.created_at desc), '[]') from public.gv_polls p),
    'meetings', (select coalesce(json_agg(to_jsonb(m) || jsonb_build_object('quorum', public.gv_quorum(m.id),
                  'rsvp', (select jsonb_build_object('yes', count(*) filter (where answer = 'yes'), 'no', count(*) filter (where answer = 'no'), 'maybe', count(*) filter (where answer = 'maybe'),
                           'list', coalesce(jsonb_agg(jsonb_build_object('name', r.name, 'unit', r.unit, 'answer', r.answer)), '[]')) from public.gv_rsvp r where r.meeting_id = m.id),
                  'attendance', (select coalesce(jsonb_agg(to_jsonb(x) order by x.name), '[]') from public.gv_attendance x where x.meeting_id = m.id)) order by m.at desc), '[]') from public.gv_meetings m),
    'tasks', (select coalesce(json_agg(to_jsonb(t) || jsonb_build_object('overdue', t.due_on < current_date and t.status not in ('done','verified','cancelled'),
                  'log', (select coalesce(jsonb_agg(to_jsonb(l) order by l.at), '[]') from public.gv_task_log l where l.task_id = t.id)) order by t.status in ('verified','cancelled'), t.due_on nulls last, t.created_at desc), '[]') from public.gv_tasks t),
    'my_polls', (select coalesce(json_agg(public.gv_poll_json(p)), '[]') from public.gv_polls p where p.committee_only and p.status = 'open'));
end $$;

create or replace function public.gv_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; x text;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  if p ? 'spend_limit' and coalesce((p->>'spend_limit')::numeric, -1) < 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'spend_limit', 'm', 'Enter the amount (0 = every spend needs approval).')); end if;
  if p ? 'spend_approvers' then
    if jsonb_array_length(p->'spend_approvers') = 0 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'spend_approvers', 'm', 'Choose at least one approver role.')); end if;
    select y into x from jsonb_array_elements_text(p->'spend_approvers') y where not exists (select 1 from public.acl_roles r where r.id = y) limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'spend_approvers', 'm', format('Unknown role %s.', x))); end if;
  end if;
  if p ? 'spend_need' and coalesce((p->>'spend_need')::int, 0) not between 1 and greatest(1, jsonb_array_length(coalesce(p->'spend_approvers', '["x"]'))) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'spend_need', 'm', 'Between 1 and the number of approver roles.')); end if;
  if p ? 'pilot_flats' then select y into x from jsonb_array_elements_text(p->'pilot_flats') y where not public.res_unit_ok((public.res_split(upper(y)))[1], (public.res_split(upper(y)))[2]) limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'pilot_flats', 'm', format('Flat %s is not in the society list.', x))); end if; end if;
  if p ? 'election_reauth_min' and coalesce((p->>'election_reauth_min')::int, -1) not between 0 and 120 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'election_reauth_min', 'm', '0 to 120 minutes.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  update public.gv_config set spend_limit = coalesce((p->>'spend_limit')::numeric, spend_limit), spend_approvers = case when p ? 'spend_approvers' then array(select jsonb_array_elements_text(p->'spend_approvers')) else spend_approvers end,
         spend_need = coalesce((p->>'spend_need')::int, spend_need), election_reauth_min = coalesce((p->>'election_reauth_min')::int, election_reauth_min), task_remind_days = coalesce((p->>'task_remind_days')::int, task_remind_days),
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(y)) from jsonb_array_elements_text(p->'pilot_flats') y) else pilot_flats end, pilot_all = coalesce((p->>'pilot_all')::boolean, pilot_all),
         updated_at = now(), updated_by_name = public.gv_name() where id = 1;
  return json_build_object('ok', true);
end $$;

-- ---------- schedule: open / close polls, meeting reminders, task reminders ----------
create or replace function public.gv_tick() returns int language plpgsql security definer set search_path = public as $$
declare n int := 0; r record; cfg public.gv_config;
begin
  if not public.mod_on('gov') then return 0; end if;
  select * into cfg from public.gv_config where id = 1;
  update public.gv_polls set status = 'closed' where status = 'open' and closes_at < now();
  update public.gv_polls set status = 'open' where status = 'nominations' and nom_until < now() and exists (select 1 from public.gv_options o where o.poll_id = gv_polls.id and o.status = 'approved');
  for r in select * from public.gv_meetings where status = 'notified' and not reminded and at between now() and now() + interval '24 hours' loop
    perform public.gate_push(null, null, public.gv_meeting_users(r), '⏰ Meeting tomorrow: ' || r.title, to_char(r.at at time zone 'Asia/Kolkata', 'Dy HH12:MI am') || ' · ' || r.venue, '⏰ આવતીકાલે મીટિંગ', r.venue, 'gv-m-' || r.id, 'events.html?app=gov');
    update public.gv_meetings set reminded = true where id = r.id; n := n + 1;
  end loop;
  for r in select * from public.gv_tasks where owner_user is not null and status not in ('done','verified','cancelled') and due_on is not null and (reminded_on is null or reminded_on < current_date)
             and (due_on = current_date + cfg.task_remind_days or due_on < current_date) loop
    perform public.gate_push(null, null, array[r.owner_user], case when r.due_on < current_date then '⏰ Task overdue: ' else '⏰ Task due soon: ' end || r.title, r.no || ' · due ' || to_char(r.due_on, 'DD Mon'), '⏰ કામ બાકી', r.title, 'gv-t-' || r.id, 'admin.html');
    update public.gv_tasks set reminded_on = current_date where id = r.id; n := n + 1;
  end loop;
  return n;
end $$;
do $$ begin perform cron.schedule('gv-tick', '*/15 * * * *', 'select public.gv_tick()'); exception when others then null; end $$;

-- ---------- committee home ----------
do $$ begin if to_regprocedure('public.cshell_home__raw5()') is null then alter function public.cshell_home() rename to cshell_home__raw5; end if; end $$;
revoke all on function public.cshell_home__raw5() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw5()::jsonb; adm boolean := public.gv_role('admin'); mine int; appr boolean;
begin
  if public.gv_role('view') then
    select count(*) into mine from public.gv_tasks where owner_user = auth.uid() and status not in ('done','verified','cancelled');
    appr := public.is_super_admin() or exists (select 1 from public.acl_assign a, public.gv_config c where c.id = 1 and a.user_id = auth.uid() and a.role_id = any(c.spend_approvers) and a.revoked_at is null);
    if adm or mine > 0 or appr then
      h := jsonb_set(h, '{nums}', coalesce(h->'nums', '[]') || jsonb_build_array(jsonb_build_object('key', 'gov',
        'open', (select count(*) from public.gv_tasks where status not in ('done','verified','cancelled')), 'overdue', (select count(*) from public.gv_tasks where due_on < current_date and status not in ('done','verified','cancelled')),
        'mine', mine, 'polls', (select count(*) from public.gv_polls where status in ('open','nominations')), 'go', 'gvTasks')));
    end if;
    if mine > 0 then h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'gv_mine', 'n', mine,
        'urgent', exists (select 1 from public.gv_tasks where owner_user = auth.uid() and due_on < current_date and status not in ('done','verified','cancelled')), 'go', 'gvTasks'))); end if;
    if appr then h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'gv_approve',
        'n', (select count(*) from public.gv_tasks where approval = 'pending' and not approvals @> jsonb_build_array(jsonb_build_object('user_id', auth.uid()))), 'urgent', true, 'go', 'gvTasks'))); end if;
    if adm then h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(jsonb_build_object('key', 'gv_noms', 'n', (select count(*) from public.gv_options where status = 'pending'), 'urgent', false, 'go', 'gvPolls'))); end if;
  end if;
  return h::json;
end $$;

do $$ declare f text; begin
  foreach f in array array['gv_res_home()','gv_vote(uuid,uuid[],text)','gv_nominate(uuid,uuid,text,text)','gv_rsvp_set(uuid,text)','gv_poll_save(jsonb)','gv_poll_act(uuid,text,text,uuid)','gv_poll_report(uuid)',
                           'gv_meeting_save(jsonb)','gv_meeting_act(uuid,text,text)','gv_attendance_save(uuid,jsonb)','gv_quorum(uuid)','gv_minutes_save(uuid,jsonb)','gv_minutes_act(uuid,text)',
                           'gv_task_save(jsonb)','gv_task_move(uuid,text,text)','gv_task_approve(uuid,boolean,text)','gv_task_comment(uuid,text)','gv_admin_home()','gv_settings(jsonb)','cshell_home()'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['gv_name()','gv_next(text)','gv_is_committee(uuid)','gv_role(text)','gv_committee_list()','gv_pilot()','gv_log_add(text,uuid,text,text)','gv_voter_keys(gv_polls)','gv_side_ok(text,text,text,boolean)','gv_eligible_count(gv_polls)',
                           'gv_results_visible(gv_polls)','gv_results(gv_polls)','gv_fresh_auth(int)','gv_poll_json(gv_polls)','gv_meeting_users(gv_meetings)','gv_tick()'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
