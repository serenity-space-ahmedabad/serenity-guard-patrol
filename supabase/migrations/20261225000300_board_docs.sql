-- Chairman, 25-Dec-2026 — Phase 2: notice board (communications), groups, email copies, documents library, committee home counts.
-- Builds on the live Notices & Correspondence module (outward numbers, holds, registers stay as they are).
-- Pilot: E-903 + committee, switches "Notice board" (board) and "Documents" (docs) start OFF.
-- Email: Resend (free plan). The key is stored by the super admin as the Supabase secret RESEND_API_KEY; the edge function send-email reads it.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs'));
insert into public.app_modules (key, enabled) values ('board', false), ('docs', false) on conflict (key) do nothing;

-- ---------- settings ----------
create table if not exists public.board_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}',
  pilot_all boolean not null default false,
  senders jsonb not null default '[]',              -- [{email, name}]
  default_sender text,
  email_from text not null default 'Serenity Space <onboarding@resend.dev>',
  updated_at timestamptz, updated_by_name text
);
alter table public.board_config enable row level security;
insert into public.board_config (id, senders, default_sender)
select 1, coalesce((select jsonb_agg(jsonb_build_object('email', u.email, 'name', public.acl_user_name(u.id))) from auth.users u
                     where u.id in (select a.user_id from public.acl_assign a join public.acl_roles r on r.id = a.role_id where r.is_super and a.revoked_at is null) and u.email is not null), '[]'),
       (select u.email from auth.users u where u.id in (select a.user_id from public.acl_assign a join public.acl_roles r on r.id = a.role_id where r.is_super and a.revoked_at is null) and u.email is not null limit 1)
on conflict (id) do nothing;

create table if not exists public.docs_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}',
  pilot_all boolean not null default false,
  max_mb int not null default 10 check (max_mb between 1 and 50),
  personal_max int not null default 20 check (personal_max between 1 and 200),
  updated_at timestamptz, updated_by_name text
);
alter table public.docs_config enable row level security;
insert into public.docs_config (id) values (1) on conflict (id) do nothing;

-- ---------- groups (used for notices and email) ----------
create table if not exists public.comm_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 2 and 60),
  name_gu text,
  kind text not null default 'resident' check (kind in ('resident','admin')),
  blocks text[] not null default '{}', units text[] not null default '{}',
  roles text[] not null default '{}' check (roles <@ array['owner','tenant','family']),
  user_ids uuid[] not null default '{}', emails text[] not null default '{}',
  note text, active boolean not null default true,
  created_by_name text, created_at timestamptz not null default now(), updated_at timestamptz, updated_by_name text
);
alter table public.comm_groups enable row level security;
create unique index if not exists comm_groups_name on public.comm_groups (lower(name)) where active;

-- ---------- notice board ----------
create table if not exists public.board_posts (
  id uuid primary key default gen_random_uuid(),
  category text not null check (category in ('general','maintenance','shutdown','events','rules','emergency')),
  title_en text not null check (length(trim(title_en)) between 3 and 150), title_gu text,
  body_en text not null check (length(trim(body_en)) between 5 and 6000), body_gu text,
  pinned boolean not null default false,
  target jsonb not null default '{"all":true}', target_text text,
  files jsonb not null default '[]',
  publish_at timestamptz, expires_on date,
  status text not null default 'draft' check (status in ('draft','scheduled','published','archived')),
  numbered boolean not null default false, out_no text,
  email boolean not null default false, sender text,
  recipients int not null default 0, emails int not null default 0,
  copied_from uuid,
  created_by uuid default auth.uid(), created_by_name text, created_at timestamptz not null default now(),
  updated_at timestamptz, updated_by_name text, published_at timestamptz, archived_at timestamptz, archived_by_name text
);
alter table public.board_posts enable row level security;
create index if not exists board_posts_status on public.board_posts (status, publish_at);

create table if not exists public.board_recipients (
  post_id uuid not null references public.board_posts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  block text, flat text, name text, via text,
  sent_at timestamptz not null default now(), delivered_at timestamptz, read_at timestamptz,
  primary key (post_id, user_id)
);
alter table public.board_recipients enable row level security;
create index if not exists board_recipients_user on public.board_recipients (user_id, post_id);

create table if not exists public.board_log (
  id bigint generated always as identity primary key,
  post_id uuid, at timestamptz not null default now(), by uuid default auth.uid(), by_name text, action text not null, note text
);
alter table public.board_log enable row level security;

create table if not exists public.email_outbox (
  id bigint generated always as identity primary key,
  post_id uuid references public.board_posts(id) on delete set null,
  to_email text not null, to_name text, reply_to text, subject text not null, html text not null,
  status text not null default 'queued' check (status in ('queued','sent','failed','waiting')),
  error text, tries int not null default 0, created_at timestamptz not null default now(), sent_at timestamptz
);
alter table public.email_outbox enable row level security;
create index if not exists email_outbox_q on public.email_outbox (status, id);

-- ---------- documents ----------
create table if not exists public.doc_items (
  id uuid primary key default gen_random_uuid(),
  level text not null check (level in ('society','block','flat','personal')),
  block text, flat text, owner uuid references auth.users(id) on delete cascade,
  category text not null, title text not null check (length(trim(title)) between 3 and 120), title_gu text,
  cur_ver int not null default 0, archived boolean not null default false,
  created_by uuid default auth.uid(), created_by_name text, created_at timestamptz not null default now(), updated_at timestamptz,
  check ((level = 'society' and block is null and flat is null and owner is null)
      or (level = 'block' and block is not null and flat is null and owner is null)
      or (level = 'flat' and block is not null and flat is not null and owner is null)
      or (level = 'personal' and owner is not null))
);
alter table public.doc_items enable row level security;
create table if not exists public.doc_versions (
  doc_id uuid not null references public.doc_items(id) on delete cascade,
  ver int not null, path text not null unique, file_name text not null, mime text, size bigint, note text,
  confirmed boolean not null default false,
  by uuid default auth.uid(), by_name text, at timestamptz not null default now(),
  primary key (doc_id, ver)
);
alter table public.doc_versions enable row level security;
create table if not exists public.doc_downloads (
  id bigint generated always as identity primary key,
  doc_id uuid not null references public.doc_items(id) on delete cascade, ver int not null, path text not null,
  user_id uuid not null default auth.uid(), by_name text, at timestamptz not null default now()
);
alter table public.doc_downloads enable row level security;
create index if not exists doc_downloads_doc on public.doc_downloads (doc_id, at desc);
create index if not exists doc_downloads_me on public.doc_downloads (user_id, path, at desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('board', 'board', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('docs', 'docs', false, 10485760, array['image/jpeg','image/png','application/pdf']) on conflict (id) do nothing;

-- ---------- helpers ----------
create or replace function public.board_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('board') and ((select pilot_all from public.board_config where id = 1) or public.can_view('notices')
    or exists (select 1 from public.shell_my_units() m, public.board_config c where c.id = 1 and m.unit = any(c.pilot_flats)))
$$;
create or replace function public.docs_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('docs') and ((select pilot_all from public.docs_config where id = 1) or public.can_view('notices')
    or exists (select 1 from public.shell_my_units() m, public.docs_config c where c.id = 1 and m.unit = any(c.pilot_flats)))
$$;
revoke all on function public.board_pilot() from public, anon, authenticated;
revoke all on function public.docs_pilot() from public, anon, authenticated;

-- emergency notices behave like gate alerts: never muted by the per-module switch
create or replace function public.notif_module(p_tag text) returns text language sql immutable as $$
  select case when p_tag like 'gate%' then 'gate' when p_tag = 'board-emergency' then 'emergency' when p_tag like 'board-%' then 'notices'
              when p_tag like 'res-%' or p_tag like 'tenancy-%' then 'residents' when p_tag like 'notice-%' then 'notices'
              when p_tag like 'staff-%' then 'staff' when p_tag like 'acl-%' then 'roles' else 'other' end
$$;
create or replace function public.notif_targets(p_users uuid[], p_mod text) returns uuid[] language sql stable security definer set search_path = public as $$
  select case when p_mod in ('gate','emergency') then p_users
              else array(select u from unnest(p_users) u where not exists (select 1 from public.notif_prefs p where p.user_id = u and p.module = p_mod and not p.push)) end
$$;
revoke all on function public.notif_targets(uuid[], text) from public, anon, authenticated;

-- who a target reaches: residents (active, role known, on a pilot flat unless open to all) + committee + group members
create or replace function public.comm_resolve(p jsonb) returns table (user_id uuid, block text, flat text, name text, email text, via text)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
declare allp boolean := (select pilot_all from public.board_config where id = 1); pil text[] := (select pilot_flats from public.board_config where id = 1);
        roles text[] := coalesce((select array_agg(x) from jsonb_array_elements_text(coalesce(p->'roles', '[]')) x), '{}');
begin
  return query
  with res as (
    select distinct on (r.user_id) r.user_id, r.block, r.flat, r.name, r.role, public.acc_unit_key(r.block, r.flat) unit
      from public.res_people r where r.status = 'active' and r.user_id is not null and r.role is not null
       and (allp or public.acc_unit_key(r.block, r.flat) = any(pil))
     order by r.user_id, (r.role = 'owner') desc, r.is_primary desc),
  grp as (select g.* from public.comm_groups g where g.active and g.id::text in (select jsonb_array_elements_text(coalesce(p->'groups', '[]')))),
  picked as (
    select x.user_id, x.block, x.flat, x.name, 'all'::text via from res x where coalesce((p->>'all')::boolean, false) and (cardinality(roles) = 0 or x.role = any(roles))
    union all select x.user_id, x.block, x.flat, x.name, 'block ' || x.block from res x
       where x.block in (select jsonb_array_elements_text(coalesce(p->'blocks', '[]'))) and (cardinality(roles) = 0 or x.role = any(roles))
    union all select x.user_id, x.block, x.flat, x.name, 'flat' from res x
       where x.unit in (select upper(jsonb_array_elements_text(coalesce(p->'units', '[]')))) and (cardinality(roles) = 0 or x.role = any(roles))
    union all select x.user_id, x.block, x.flat, x.name, 'role' from res x
       where cardinality(roles) > 0 and not coalesce((p->>'all')::boolean, false) and jsonb_array_length(coalesce(p->'blocks', '[]')) = 0
         and jsonb_array_length(coalesce(p->'units', '[]')) = 0 and jsonb_array_length(coalesce(p->'groups', '[]')) = 0 and x.role = any(roles)
    union all select a.user_id, e.block, e.flat, public.acl_user_name(a.user_id), 'committee' from (select distinct user_id from public.acl_assign
       where revoked_at is null and start_on <= public.acl_today() and (end_on is null or end_on >= public.acl_today())) a
       left join public.ev_profiles e on e.user_id = a.user_id where coalesce((p->>'committee')::boolean, false)
    union all select x.user_id, x.block, x.flat, x.name, 'group ' || g.name from grp g join res x
       on g.kind = 'resident' and (cardinality(g.blocks) + cardinality(g.units) > 0 or cardinality(g.roles) > 0)
      and (cardinality(g.blocks) + cardinality(g.units) = 0 or x.block = any(g.blocks) or x.unit = any(g.units))
      and (cardinality(g.roles) = 0 or x.role = any(g.roles))
    union all select u, e.block, e.flat, coalesce(e.name, public.acl_user_name(u)), 'group ' || g.name from grp g, unnest(g.user_ids) u left join public.ev_profiles e on e.user_id = u)
  select distinct on (k.user_id) k.user_id, k.block, k.flat, k.name, au.email::text, k.via
    from picked k join auth.users au on au.id = k.user_id where k.user_id is not null
   order by k.user_id, k.via;
end $$;
revoke all on function public.comm_resolve(jsonb) from public, anon, authenticated;

-- extra email-only addresses from groups (people without the app)
create or replace function public.comm_group_emails(p jsonb) returns table (email text) language sql stable security definer set search_path = public as $$
  select distinct lower(trim(e)) from public.comm_groups g, unnest(g.emails) e
   where g.active and g.id::text in (select jsonb_array_elements_text(coalesce(p->'groups', '[]'))) and trim(e) ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'
$$;
revoke all on function public.comm_group_emails(jsonb) from public, anon, authenticated;

create or replace function public.comm_target_text(p jsonb) returns text language sql stable security definer set search_path = public as $$
  select nullif(concat_ws(' · ',
    case when coalesce((p->>'all')::boolean, false) then 'All flats' end,
    case when jsonb_array_length(coalesce(p->'blocks', '[]')) > 0 then 'Blocks ' || (select string_agg(x, ', ' order by x) from jsonb_array_elements_text(p->'blocks') x) end,
    case when jsonb_array_length(coalesce(p->'units', '[]')) > 0 then (select string_agg(upper(x), ', ') from jsonb_array_elements_text(p->'units') x) end,
    case when jsonb_array_length(coalesce(p->'roles', '[]')) > 0 then (select string_agg(initcap(x) || 's', ' + ') from jsonb_array_elements_text(p->'roles') x) || ' only' end,
    case when coalesce((p->>'committee')::boolean, false) then 'Committee' end,
    case when jsonb_array_length(coalesce(p->'groups', '[]')) > 0 then 'Groups: ' || (select string_agg(g.name, ', ') from public.comm_groups g where g.id::text in (select jsonb_array_elements_text(p->'groups'))) end), '')
$$;
revoke all on function public.comm_target_text(jsonb) from public, anon, authenticated;

create or replace function public.comm_preview(p jsonb) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select json_build_object('people', count(*), 'flats', count(distinct public.acc_unit_key(block, flat)) filter (where block is not null),
            'emails', count(email) + (select count(*) from public.comm_group_emails(p) e where e.email not in (select lower(email) from public.comm_resolve(p) where email is not null)),
            'text', public.comm_target_text(p)) from public.comm_resolve(p));
end $$;

-- ---------- notice board: attachments ----------
create or replace function public.board_file_ok(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) = auth.uid()::text and public.has_permission('notices', 'edit', null)
              else public.can_view('notices') or split_part(p_name, '/', 1) = auth.uid()::text
                   or exists (select 1 from public.board_posts b join public.board_recipients r on r.post_id = b.id and r.user_id = auth.uid(), jsonb_array_elements(b.files) f
                               where f->>'path' = p_name and b.status in ('published','archived')) end
$$;
revoke all on function public.board_file_ok(text, boolean) from public, anon;
grant execute on function public.board_file_ok(text, boolean) to authenticated;
drop policy if exists board_insert on storage.objects;
drop policy if exists board_read on storage.objects;
create policy board_insert on storage.objects for insert to authenticated with check (bucket_id = 'board' and public.board_file_ok(name, true));
create policy board_read on storage.objects for select to authenticated using (bucket_id = 'board' and public.board_file_ok(name, false));

-- ---------- notice board: publish (internal) ----------
create or replace function public.board_email_html(b public.board_posts) returns text language sql stable security definer set search_path = public as $$
  select format('<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto;color:#111"><div style="background:#1f3864;color:#fff;padding:12px 16px;font-weight:700">%s</div>'
    || '<div style="padding:16px"><div style="font-size:12px;color:#555">%s%s</div><h2 style="margin:8px 0">%s</h2><div style="white-space:pre-wrap;line-height:1.5">%s</div>%s'
    || '<p style="font-size:12px;color:#666;margin-top:24px">Open the society app to see attachments and to mark it read.</p></div></div>',
    coalesce((select society_name from public.app_config where id = 1), 'Serenity Space'),
    initcap(replace(b.category, 'shutdown', 'Water / power shutdown')), coalesce(' · ' || b.out_no, ''),
    replace(replace(b.title_en, '<', '&lt;'), '>', '&gt;'), replace(replace(b.body_en, '<', '&lt;'), '>', '&gt;'),
    case when coalesce(b.body_gu, '') <> '' then '<hr style="margin:16px 0"><h3 style="margin:8px 0">' || replace(replace(coalesce(b.title_gu, ''), '<', '&lt;'), '>', '&gt;') || '</h3><div style="white-space:pre-wrap;line-height:1.5">'
      || replace(replace(b.body_gu, '<', '&lt;'), '>', '&gt;') || '</div>' else '' end)
$$;
revoke all on function public.board_email_html(public.board_posts) from public, anon, authenticated;

create or replace function public.board_email_kick() returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  if not exists (select 1 from public.email_outbox where status = 'queued') then return; end if;
  select replace(value, '/notify', '/send-email') into v_url from public.app_secrets where key = 'notify_url';
  select value into v_secret from public.app_secrets where key = 'notify_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(url := v_url, body := '{"kind":"email"}'::jsonb, headers := jsonb_build_object('Content-Type', 'application/json', 'x-patrol-secret', v_secret));
exception when others then null;
end $$;
revoke all on function public.board_email_kick() from public, anon, authenticated;

create or replace function public.board_publish_core(p_id uuid, p_by text) returns int language plpgsql security definer set search_path = public as $$
declare b public.board_posts; n int; users uuid[]; em int := 0; snd text;
begin
  select * into b from public.board_posts where id = p_id for update;
  if b.id is null or b.status not in ('draft','scheduled') then return 0; end if;
  insert into public.board_recipients (post_id, user_id, block, flat, name, via)
  select p_id, r.user_id, r.block, r.flat, r.name, r.via from public.comm_resolve(b.target) r on conflict do nothing;
  select count(*), array_agg(user_id) into n, users from public.board_recipients where post_id = p_id;
  update public.board_posts set status = 'published', published_at = now(), publish_at = coalesce(publish_at, now()), recipients = n,
         target_text = public.comm_target_text(b.target),
         out_no = case when numbered and out_no is null then public.app_take_no('NOTICE', 'OUT', p_id, null, b.title_en) else out_no end
   where id = p_id returning * into b;
  if b.email then
    snd := coalesce(nullif(b.sender, ''), (select default_sender from public.board_config where id = 1));
    insert into public.email_outbox (post_id, to_email, to_name, reply_to, subject, html)
    select p_id, e.email, e.name, snd, (case when b.category = 'emergency' then '🚨 ' else '' end) || b.title_en || coalesce(' – ' || b.out_no, ''), public.board_email_html(b)
      from (select r.email, r.name from public.comm_resolve(b.target) r where r.email is not null
            union select g.email, null from public.comm_group_emails(b.target) g) e;
    get diagnostics em = row_count;
    update public.board_posts set emails = em where id = p_id;
    perform public.board_email_kick();
  end if;
  insert into public.board_log (post_id, by_name, action, note) values (p_id, p_by, 'Published', format('%s people%s%s', n, case when em > 0 then format(', %s emails', em) else '' end, coalesce(', ' || b.out_no, '')));
  if coalesce(cardinality(users), 0) > 0 then
    perform public.gate_push(null, null, users,
      (case when b.category = 'emergency' then '🚨 ' else '📌 ' end) || b.title_en, left(b.body_en, 140),
      (case when b.category = 'emergency' then '🚨 ' else '📌 ' end) || coalesce(nullif(b.title_gu, ''), b.title_en), left(coalesce(nullif(b.body_gu, ''), b.body_en), 140),
      case when b.category = 'emergency' then 'board-emergency' else 'board-' || b.category end, 'events.html?board=' || p_id, false);
  end if;
  return n;
end $$;
revoke all on function public.board_publish_core(uuid, text) from public, anon, authenticated;

-- every 5 minutes: scheduled notices go out; notices past their expiry date move to the archive
create or replace function public.board_tick() returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  for r in select id from public.board_posts where status = 'scheduled' and publish_at <= now() order by publish_at limit 50 loop
    perform public.board_publish_core(r.id, 'Scheduled'); n := n + 1;
  end loop;
  update public.board_posts set status = 'archived', archived_at = now(), archived_by_name = 'Expiry date' where status = 'published' and expires_on is not null and expires_on < today;
  perform public.board_email_kick();
  return n;
end $$;
revoke all on function public.board_tick() from public, anon, authenticated;
do $$ begin perform cron.schedule('board-tick', '*/5 * * * *', 'select public.board_tick()'); exception when others then null; end $$;

-- ---------- notice board: committee ----------
create or replace function public.board_row(b public.board_posts) returns jsonb language sql stable security definer set search_path = public as $$
  select to_jsonb(b) || jsonb_build_object(
    'delivered', (select count(*) from public.board_recipients r where r.post_id = b.id and r.delivered_at is not null),
    'read', (select count(*) from public.board_recipients r where r.post_id = b.id and r.read_at is not null),
    'emailed', (select count(*) from public.email_outbox e where e.post_id = b.id and e.status = 'sent'),
    'email_failed', (select count(*) from public.email_outbox e where e.post_id = b.id and e.status in ('failed','waiting')))
$$;
revoke all on function public.board_row(public.board_posts) from public, anon, authenticated;

create or replace function public.board_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('server_now', now(),
    'posts', (select coalesce(jsonb_agg(public.board_row(b) order by coalesce(b.published_at, b.publish_at, b.created_at) desc), '[]') from public.board_posts b),
    'groups', (select coalesce(jsonb_agg(to_jsonb(g) || jsonb_build_object('reach', (select count(*) from public.comm_resolve(jsonb_build_object('groups', jsonb_build_array(g.id)))))
                 order by g.kind, g.name), '[]') from public.comm_groups g where g.active),
    'cfg', (select jsonb_build_object('senders', senders, 'default_sender', default_sender, 'email_from', email_from, 'pilot_flats', pilot_flats, 'pilot_all', pilot_all,
                 'docs_pilot_flats', (select d.pilot_flats from public.docs_config d where d.id = 1), 'docs_pilot_all', (select d.pilot_all from public.docs_config d where d.id = 1))
              from public.board_config where id = 1),
    'signatories', (select signatories from public.notice_config where id = 1),
    'blocks', (select coalesce(json_agg(distinct block order by block), '[]') from public.society_flats where block <> 'SHOP'),
    'email_queue', (select json_build_object('queued', count(*) filter (where status = 'queued'), 'failed', count(*) filter (where status = 'failed'), 'waiting', count(*) filter (where status = 'waiting')) from public.email_outbox),
    'can_edit', public.has_permission('notices', 'edit', null), 'is_super', public.is_super_admin());
end $$;

create or replace function public.board_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare me text := public.acl_user_name(auth.uid()); b public.board_posts; t jsonb := coalesce(p->'target', '{}'); act text := coalesce(p->>'action', 'draft');
        pub timestamptz := nullif(p->>'publish_at', '')::timestamptz; exp date := nullif(p->>'expires_on', '')::date; reach int; bad jsonb := '[]';
        today date := (now() at time zone 'Asia/Kolkata')::date; snd text := nullif(trim(coalesce(p->>'sender', '')), ''); f jsonb := coalesce(p->'files', '[]');
begin
  if not public.has_permission('notices', 'edit', null) then raise exception 'Only committee members who can change Notices can create or edit notices.' using hint = 'denied'; end if;
  if act not in ('draft','schedule','publish') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if coalesce(p->>'id', '') <> '' then
    select * into b from public.board_posts where id = (p->>'id')::uuid;
    if b.id is null then raise exception 'This notice no longer exists – refresh the list.' using hint = 'bGone'; end if;
    if b.status = 'archived' then raise exception 'Archived notices cannot be edited. Use Copy to send it again.' using hint = 'bGone'; end if;
  end if;
  -- check every field first
  if length(trim(coalesce(p->>'title_en', ''))) < 3 then bad := bad || '{"f":"title_en","m":"Write a title in English (at least 3 letters)."}'; end if;
  if length(trim(coalesce(p->>'title_en', ''))) > 150 then bad := bad || '{"f":"title_en","m":"Keep the title under 150 letters."}'; end if;
  if length(trim(coalesce(p->>'body_en', ''))) < 5 then bad := bad || '{"f":"body_en","m":"Write the notice text in English."}'; end if;
  if length(coalesce(p->>'body_en', '')) > 6000 or length(coalesce(p->>'body_gu', '')) > 6000 then bad := bad || '{"f":"body_en","m":"The text is too long (6,000 letters at most)."}'; end if;
  if coalesce(p->>'category', '') not in ('general','maintenance','shutdown','events','rules','emergency') then bad := bad || '{"f":"category","m":"Choose a category."}'; end if;
  if b.id is null or b.status in ('draft','scheduled') then
    if not (coalesce((t->>'all')::boolean, false) or coalesce((t->>'committee')::boolean, false) or jsonb_array_length(coalesce(t->'blocks', '[]')) > 0
            or jsonb_array_length(coalesce(t->'units', '[]')) > 0 or jsonb_array_length(coalesce(t->'groups', '[]')) > 0 or jsonb_array_length(coalesce(t->'roles', '[]')) > 0) then
      bad := bad || '{"f":"target","m":"Choose who receives it: all flats, blocks, flats, owners / tenants, committee or a group."}';
    elsif exists (select 1 from jsonb_array_elements_text(coalesce(t->'units', '[]')) u where not public.res_unit_ok((public.res_split(upper(u)))[1], (public.res_split(upper(u)))[2])) then
      bad := bad || jsonb_build_object('f', 'target', 'm', format('Flat %s is not in the society list. Write it like E-903.', (select u from jsonb_array_elements_text(t->'units') u where not public.res_unit_ok((public.res_split(upper(u)))[1], (public.res_split(upper(u)))[2]) limit 1)));
    elsif act <> 'draft' then
      select count(*) into reach from public.comm_resolve(t);
      if reach = 0 then bad := bad || '{"f":"target","m":"Nobody receives this yet – the chosen flats have no residents on the app (or are outside the pilot). Choose others or save as draft."}'; end if;
    end if;
  end if;
  if act = 'schedule' and (pub is null or pub < now() + interval '4 minutes') then bad := bad || '{"f":"publish_at","m":"Choose a date and time at least 5 minutes from now, or send now."}'; end if;
  if exp is not null and exp < coalesce((pub at time zone 'Asia/Kolkata')::date, today) then bad := bad || '{"f":"expires_on","m":"The expiry date must be on or after the day it is sent."}'; end if;
  if jsonb_array_length(f) > 3 then bad := bad || '{"f":"files","m":"Attach at most 3 files (image or PDF)."}'; end if;
  if exists (select 1 from jsonb_array_elements(f) x where split_part(x->>'path', '/', 1) <> auth.uid()::text and not exists (select 1 from jsonb_array_elements(b.files) y where y->>'path' = x->>'path')) then
    bad := bad || '{"f":"files","m":"Attach the file again – the upload was not found."}'; end if;
  if coalesce((p->>'email')::boolean, false) and snd is not null and not exists (select 1 from public.board_config c, jsonb_array_elements(c.senders) s where c.id = 1 and lower(s->>'email') = lower(snd)) then
    bad := bad || '{"f":"sender","m":"Choose a sender from the list (the super admin adds senders in Settings)."}'; end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;

  if b.id is null then
    insert into public.board_posts (category, title_en, title_gu, body_en, body_gu, pinned, target, target_text, files, publish_at, expires_on, status, numbered, email, sender, copied_from, created_by_name)
    values (p->>'category', trim(p->>'title_en'), nullif(trim(coalesce(p->>'title_gu', '')), ''), trim(p->>'body_en'), nullif(trim(coalesce(p->>'body_gu', '')), ''),
            coalesce((p->>'pinned')::boolean, false), t, public.comm_target_text(t), f, case when act = 'schedule' then pub end, exp,
            case act when 'schedule' then 'scheduled' else 'draft' end, coalesce((p->>'numbered')::boolean, false), coalesce((p->>'email')::boolean, false), snd,
            nullif(p->>'copied_from', '')::uuid, me) returning * into b;
    if act <> 'publish' then insert into public.board_log (post_id, by_name, action, note) values (b.id, me, case act when 'schedule' then 'Scheduled' else 'Draft saved' end, b.target_text); end if;
  elsif b.status in ('draft','scheduled') then
    update public.board_posts set category = p->>'category', title_en = trim(p->>'title_en'), title_gu = nullif(trim(coalesce(p->>'title_gu', '')), ''), body_en = trim(p->>'body_en'),
           body_gu = nullif(trim(coalesce(p->>'body_gu', '')), ''), pinned = coalesce((p->>'pinned')::boolean, false), target = t, target_text = public.comm_target_text(t), files = f,
           publish_at = case when act = 'schedule' then pub end, expires_on = exp, status = case act when 'schedule' then 'scheduled' else 'draft' end,
           numbered = coalesce((p->>'numbered')::boolean, false), email = coalesce((p->>'email')::boolean, false), sender = snd, updated_at = now(), updated_by_name = me
     where id = b.id returning * into b;
    if act <> 'publish' then insert into public.board_log (post_id, by_name, action) values (b.id, me, case act when 'schedule' then 'Scheduled' else 'Edited' end); end if;
  else
    -- already sent: text, category, pin and expiry can be corrected; recipients stay as they were
    update public.board_posts set category = p->>'category', title_en = trim(p->>'title_en'), title_gu = nullif(trim(coalesce(p->>'title_gu', '')), ''), body_en = trim(p->>'body_en'),
           body_gu = nullif(trim(coalesce(p->>'body_gu', '')), ''), pinned = coalesce((p->>'pinned')::boolean, false), files = f, expires_on = exp, updated_at = now(), updated_by_name = me
     where id = b.id returning * into b;
    insert into public.board_log (post_id, by_name, action, note) values (b.id, me, 'Edited after sending', 'Recipients unchanged');
  end if;
  if act = 'publish' then perform public.board_publish_core(b.id, me); end if;
  return (select public.board_row(x) from public.board_posts x where x.id = b.id);
end $$;

create or replace function public.board_archive(p_id uuid, p_archive boolean default true) returns json language plpgsql security definer set search_path = public as $$
declare me text := public.acl_user_name(auth.uid()); b public.board_posts;
begin
  if not public.has_permission('notices', 'edit', null) then raise exception 'Only committee members who can change Notices can archive.' using hint = 'denied'; end if;
  select * into b from public.board_posts where id = p_id; if b.id is null then raise exception 'This notice no longer exists – refresh the list.' using hint = 'bGone'; end if;
  if p_archive then
    if b.status = 'archived' then return public.board_row(b); end if;
    update public.board_posts set status = case when b.status = 'published' then 'archived' else 'archived' end, archived_at = now(), archived_by_name = me, pinned = false where id = p_id returning * into b;
  else
    if b.status <> 'archived' then return public.board_row(b); end if;
    update public.board_posts set status = case when b.published_at is not null then 'published' else 'draft' end, archived_at = null, archived_by_name = null,
           expires_on = case when expires_on < (now() at time zone 'Asia/Kolkata')::date then null else expires_on end where id = p_id returning * into b;
  end if;
  insert into public.board_log (post_id, by_name, action) values (p_id, me, case when p_archive then 'Archived' else 'Back from archive' end);
  return public.board_row(b);
end $$;

create or replace function public.board_report(p_id uuid) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('post', (select public.board_row(b) from public.board_posts b where b.id = p_id),
    'people', (select coalesce(json_agg(json_build_object('unit', case when r.block is not null then public.acc_unit_key(r.block, r.flat) end, 'name', r.name, 'via', r.via,
                 'sent_at', r.sent_at, 'delivered_at', r.delivered_at, 'read_at', r.read_at) order by r.block nulls last, r.flat, r.name), '[]') from public.board_recipients r where r.post_id = p_id),
    'emails', (select coalesce(json_agg(json_build_object('to', regexp_replace(e.to_email, '^(.).*(@.*)$', '\1•••\2'), 'status', e.status, 'error', e.error, 'sent_at', e.sent_at) order by e.id), '[]') from public.email_outbox e where e.post_id = p_id),
    'log', (select coalesce(json_agg(json_build_object('at', l.at, 'by_name', l.by_name, 'action', l.action, 'note', l.note) order by l.at), '[]') from public.board_log l where l.post_id = p_id));
end $$;

create or replace function public.comm_group_save(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare me text := public.acl_user_name(auth.uid()); g public.comm_groups; bad jsonb := '[]'; em text;
begin
  if not public.has_permission('notices', 'edit', null) then raise exception 'Only committee members who can change Notices can manage groups.' using hint = 'denied'; end if;
  if length(trim(coalesce(p->>'name', ''))) < 2 then bad := bad || '{"f":"name","m":"Give the group a name (e.g. Block E, Tenants, Gym members)."}'; end if;
  if exists (select 1 from public.comm_groups x where x.active and lower(x.name) = lower(trim(coalesce(p->>'name', ''))) and x.id::text is distinct from nullif(p->>'id', '')) then
    bad := bad || '{"f":"name","m":"A group with this name already exists – choose another name."}'; end if;
  if coalesce(p->>'kind', 'resident') not in ('resident','admin') then bad := bad || '{"f":"kind","m":"Choose resident or admin group."}'; end if;
  if jsonb_array_length(coalesce(p->'blocks', '[]')) + jsonb_array_length(coalesce(p->'units', '[]')) + jsonb_array_length(coalesce(p->'roles', '[]'))
     + jsonb_array_length(coalesce(p->'user_ids', '[]')) + jsonb_array_length(coalesce(p->'emails', '[]')) = 0 then
    bad := bad || '{"f":"members","m":"Add members: blocks, flats, owners / tenants, committee logins or email addresses."}'; end if;
  if exists (select 1 from jsonb_array_elements_text(coalesce(p->'units', '[]')) u where not public.res_unit_ok((public.res_split(upper(u)))[1], (public.res_split(upper(u)))[2])) then
    bad := bad || '{"f":"units","m":"One of the flats is not in the society list. Write flats like E-903, separated by commas."}'; end if;
  select x into em from jsonb_array_elements_text(coalesce(p->'emails', '[]')) x where trim(x) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 1;
  if em is not null then bad := bad || jsonb_build_object('f', 'emails', 'm', format('"%s" is not an email address. Write one address per line, like name@gmail.com.', em)); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  if coalesce(p->>'id', '') = '' then
    insert into public.comm_groups (name, name_gu, kind, blocks, units, roles, user_ids, emails, note, created_by_name)
    values (trim(p->>'name'), nullif(trim(coalesce(p->>'name_gu', '')), ''), coalesce(p->>'kind', 'resident'),
            array(select upper(x) from jsonb_array_elements_text(coalesce(p->'blocks', '[]')) x), array(select upper(trim(x)) from jsonb_array_elements_text(coalesce(p->'units', '[]')) x),
            array(select x from jsonb_array_elements_text(coalesce(p->'roles', '[]')) x where x in ('owner','tenant','family')),
            array(select x::uuid from jsonb_array_elements_text(coalesce(p->'user_ids', '[]')) x), array(select lower(trim(x)) from jsonb_array_elements_text(coalesce(p->'emails', '[]')) x),
            nullif(trim(coalesce(p->>'note', '')), ''), me) returning * into g;
  else
    update public.comm_groups set name = trim(p->>'name'), name_gu = nullif(trim(coalesce(p->>'name_gu', '')), ''), kind = coalesce(p->>'kind', 'resident'),
           blocks = array(select upper(x) from jsonb_array_elements_text(coalesce(p->'blocks', '[]')) x), units = array(select upper(trim(x)) from jsonb_array_elements_text(coalesce(p->'units', '[]')) x),
           roles = array(select x from jsonb_array_elements_text(coalesce(p->'roles', '[]')) x where x in ('owner','tenant','family')),
           user_ids = array(select x::uuid from jsonb_array_elements_text(coalesce(p->'user_ids', '[]')) x), emails = array(select lower(trim(x)) from jsonb_array_elements_text(coalesce(p->'emails', '[]')) x),
           note = nullif(trim(coalesce(p->>'note', '')), ''), updated_at = now(), updated_by_name = me where id = (p->>'id')::uuid and active returning * into g;
    if g.id is null then raise exception 'This group no longer exists – refresh the list.' using hint = 'bGone'; end if;
  end if;
  return to_json(g);
end $$;

create or replace function public.comm_group_delete(p_id uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.has_permission('notices', 'edit', null) then raise exception 'Only committee members who can change Notices can manage groups.' using hint = 'denied'; end if;
  update public.comm_groups set active = false, updated_at = now(), updated_by_name = public.acl_user_name(auth.uid()) where id = p_id;
end $$;

create or replace function public.comm_admin_people() returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.can_view('notices') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return (select coalesce(json_agg(json_build_object('id', a.user_id, 'name', public.acl_user_name(a.user_id), 'roles', a.roles) order by public.acl_user_name(a.user_id)), '[]')
            from (select user_id, string_agg(distinct r.name, ', ') roles from public.acl_assign x join public.acl_roles r on r.id = x.role_id
                   where x.revoked_at is null and x.start_on <= public.acl_today() and (x.end_on is null or x.end_on >= public.acl_today()) group by user_id) a);
end $$;

create or replace function public.board_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad text; s jsonb;
begin
  if not public.is_super_admin() then raise exception 'Only the super admin can change these settings.' using hint = 'denied'; end if;
  if p ? 'senders' then
    select x->>'email' into bad from jsonb_array_elements(p->'senders') x where coalesce(x->>'email', '') !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 1;
    if bad is not null or jsonb_array_length(p->'senders') = 0 then raise exception 'Each sender needs a valid email address, and keep at least one sender.' using hint = 'bSenders'; end if;
    if p ? 'default_sender' and not exists (select 1 from jsonb_array_elements(p->'senders') x where lower(x->>'email') = lower(p->>'default_sender')) then
      raise exception 'The default sender must be one of the senders in the list.' using hint = 'bDefault'; end if;
  end if;
  if p ? 'email_from' and coalesce(p->>'email_from', '') !~ '@' then raise exception 'Write the sending address like "Serenity Space <notices@your-domain.in>".' using hint = 'bFrom'; end if;
  if p ? 'pilot_flats' then
    select x into bad from jsonb_array_elements_text(p->'pilot_flats') x where not public.res_unit_ok((public.res_split(upper(x)))[1], (public.res_split(upper(x)))[2]) limit 1;
    if bad is not null then raise exception 'Flat % is not in the society list.', bad using hint = 'bPilot'; end if;
  end if;
  update public.board_config set senders = coalesce(p->'senders', senders), default_sender = coalesce(nullif(p->>'default_sender', ''), default_sender),
         email_from = coalesce(nullif(p->>'email_from', ''), email_from), pilot_all = coalesce((p->>'pilot_all')::boolean, pilot_all),
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(x)) from jsonb_array_elements_text(p->'pilot_flats') x) else pilot_flats end,
         updated_at = now(), updated_by_name = public.acl_user_name(auth.uid()) where id = 1;
  if p ? 'docs_pilot_flats' or p ? 'docs_pilot_all' then
    select x into bad from jsonb_array_elements_text(coalesce(p->'docs_pilot_flats', '[]')) x where not public.res_unit_ok((public.res_split(upper(x)))[1], (public.res_split(upper(x)))[2]) limit 1;
    if bad is not null then raise exception 'Flat % is not in the society list.', bad using hint = 'dPilot'; end if;
    update public.docs_config set pilot_all = coalesce((p->>'docs_pilot_all')::boolean, pilot_all),
           pilot_flats = case when p ? 'docs_pilot_flats' then array(select distinct upper(trim(x)) from jsonb_array_elements_text(p->'docs_pilot_flats') x) else pilot_flats end,
           updated_at = now(), updated_by_name = public.acl_user_name(auth.uid()) where id = 1;
  end if;
  return json_build_object('board', (select to_json(c) from public.board_config c where id = 1), 'docs', (select to_json(c) from public.docs_config c where id = 1));
end $$;

-- ---------- notice board: residents ----------
create or replace function public.board_res_home() returns json language plpgsql security definer set search_path = public as $$
declare since timestamptz := now() - interval '180 days';
begin
  if not public.board_pilot() then return json_build_object('pilot_ok', false); end if;
  update public.board_recipients r set delivered_at = now() where r.user_id = auth.uid() and r.delivered_at is null
     and exists (select 1 from public.board_posts b where b.id = r.post_id and b.status = 'published');
  return json_build_object('pilot_ok', true, 'server_now', now(),
    'posts', (select coalesce(json_agg(json_build_object('id', b.id, 'category', b.category, 'title_en', b.title_en, 'title_gu', b.title_gu, 'body_en', b.body_en, 'body_gu', b.body_gu,
                 'pinned', b.pinned and b.status = 'published', 'files', b.files, 'at', b.published_at, 'expires_on', b.expires_on, 'out_no', b.out_no, 'archived', b.status = 'archived',
                 'read', r.read_at is not null, 'by', (select coalesce(s->>'role', 'Committee') from public.notice_config c, jsonb_array_elements(c.signatories) s where c.id = 1 limit 1))
               order by (b.pinned and b.status = 'published') desc, b.published_at desc), '[]')
              from public.board_recipients r join public.board_posts b on b.id = r.post_id
             where r.user_id = auth.uid() and b.status in ('published','archived') and b.published_at > since),
    'unread', (select count(*) from public.board_recipients r join public.board_posts b on b.id = r.post_id where r.user_id = auth.uid() and b.status = 'published' and r.read_at is null),
    'emergency', (select coalesce(json_agg(json_build_object('id', b.id, 'title_en', b.title_en, 'title_gu', b.title_gu, 'body_en', b.body_en, 'body_gu', b.body_gu, 'at', b.published_at) order by b.published_at desc), '[]')
                    from public.board_recipients r join public.board_posts b on b.id = r.post_id
                   where r.user_id = auth.uid() and b.status = 'published' and b.category = 'emergency' and r.read_at is null and b.published_at > now() - interval '2 days'));
end $$;

create or replace function public.board_res_read(p_id uuid) returns json language plpgsql security definer set search_path = public as $$
begin
  update public.board_recipients set read_at = coalesce(read_at, now()), delivered_at = coalesce(delivered_at, now()) where post_id = p_id and user_id = auth.uid();
  update public.notif_inbox set read_at = coalesce(read_at, now()) where user_id = auth.uid() and url = 'events.html?board=' || p_id and read_at is null;
  return json_build_object('ok', found);
end $$;

-- ---------- documents ----------
create or replace function public.doc_can_read(d public.doc_items) returns boolean language sql stable security definer set search_path = public as $$
  select not d.archived and case d.level
    when 'personal' then d.owner = auth.uid()
    when 'society' then public.can_view('notices') or public.docs_pilot()
    when 'block' then public.can_view('notices') or (public.docs_pilot() and exists (select 1 from public.shell_my_units() m where m.block = d.block))
    when 'flat' then public.can_view('notices') or (public.docs_pilot() and exists (select 1 from public.res_people r where r.user_id = auth.uid() and r.status = 'active'
                       and r.role = 'owner' and r.block = d.block and r.flat = d.flat))
  end
$$;
create or replace function public.doc_can_write(p_level text, p_block text, p_flat text, p_owner uuid) returns boolean language sql stable security definer set search_path = public as $$
  select case p_level
    when 'personal' then p_owner = auth.uid() and public.docs_pilot()
    when 'society' then public.has_permission('notices', 'edit', null)
    when 'block' then public.has_permission('notices', 'edit', null) or public.has_permission('residents', 'edit', p_block)
    when 'flat' then public.has_permission('notices', 'edit', null)
    else false end
$$;
revoke all on function public.doc_can_read(public.doc_items) from public, anon, authenticated;
revoke all on function public.doc_can_write(text, text, text, uuid) from public, anon, authenticated;

create or replace function public.doc_cats() returns jsonb language sql immutable as $$
  select '{"society":["byelaws","rules","agm","audit","other"],"block":["notice","plan","other"],"flat":["share","noc","receipt","other"],"personal":["personal"]}'::jsonb
$$;

-- storage: upload only to a slot reserved by doc_begin; read only right after a logged download (so every download is in the log)
create or replace function public.doc_file_ok(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_write then exists (select 1 from public.doc_versions v where v.path = p_name and v.by = auth.uid() and not v.confirmed and v.at > now() - interval '1 hour')
              else exists (select 1 from public.doc_downloads d where d.path = p_name and d.user_id = auth.uid() and d.at > now() - interval '10 minutes')
                   or exists (select 1 from public.doc_versions v where v.path = p_name and v.by = auth.uid() and v.at > now() - interval '1 hour') end
$$;
revoke all on function public.doc_file_ok(text, boolean) from public, anon;
grant execute on function public.doc_file_ok(text, boolean) to authenticated;
drop policy if exists docs_insert on storage.objects;
drop policy if exists docs_read on storage.objects;
create policy docs_insert on storage.objects for insert to authenticated with check (bucket_id = 'docs' and public.doc_file_ok(name, true));
create policy docs_read on storage.objects for select to authenticated using (bucket_id = 'docs' and public.doc_file_ok(name, false));

create or replace function public.doc_list() returns json language plpgsql stable security definer set search_path = public as $$
declare adm boolean := public.can_view('notices');
begin
  if not (adm or public.docs_pilot()) then return json_build_object('pilot_ok', false); end if;
  return json_build_object('pilot_ok', true, 'admin', adm, 'cats', public.doc_cats(),
    'cfg', (select json_build_object('max_mb', max_mb, 'personal_max', personal_max) from public.docs_config where id = 1),
    'units', (select coalesce(json_agg(json_build_object('unit', m.unit, 'block', m.block, 'flat', m.flat, 'role', m.role)), '[]') from public.shell_my_units() m),
    'can', json_build_object('society', public.doc_can_write('society', null, null, null), 'flat', public.doc_can_write('flat', null, null, null),
                             'block', (select coalesce(json_agg(b), '[]') from (select distinct s.block b from public.society_flats s where public.doc_can_write('block', s.block, null, null) order by 1) z),
                             'personal', public.docs_pilot()),
    'docs', (select coalesce(json_agg(json_build_object('id', d.id, 'level', d.level, 'block', d.block, 'flat', d.flat, 'unit', case when d.flat is not null then public.acc_unit_key(d.block, d.flat) end,
               'category', d.category, 'title', d.title, 'title_gu', d.title_gu, 'ver', d.cur_ver, 'updated_at', coalesce(d.updated_at, d.created_at), 'by_name', d.created_by_name,
               'mine', d.owner = auth.uid(), 'can_edit', public.doc_can_write(d.level, d.block, d.flat, d.owner),
               'file', (select json_build_object('name', v.file_name, 'size', v.size, 'mime', v.mime, 'at', v.at, 'by_name', v.by_name) from public.doc_versions v where v.doc_id = d.id and v.ver = d.cur_ver),
               'downloads', case when adm and d.level <> 'personal' then (select count(*) from public.doc_downloads x where x.doc_id = d.id) end)
             order by d.level, d.block nulls first, d.flat nulls first, d.category, d.title), '[]')
             from public.doc_items d where d.cur_ver > 0 and public.doc_can_read(d)),
    'personal_used', (select count(*) from public.doc_items d where d.owner = auth.uid() and d.level = 'personal' and not d.archived));
end $$;

create or replace function public.doc_begin(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare me text := public.acl_user_name(auth.uid()); d public.doc_items; lv text := p->>'level'; blk text := nullif(upper(trim(coalesce(p->>'block', ''))), '');
        fl text := nullif(trim(coalesce(p->>'flat', '')), ''); nv int; pth text; sz bigint := coalesce((p->>'size')::bigint, 0); mx int := (select max_mb from public.docs_config where id = 1);
        nm text := regexp_replace(coalesce(p->>'file_name', 'file'), '[^A-Za-z0-9._-]+', '_', 'g'); bad jsonb := '[]';
begin
  if coalesce(p->>'doc_id', '') <> '' then
    select * into d from public.doc_items where id = (p->>'doc_id')::uuid and not archived;
    if d.id is null then raise exception 'This document no longer exists – refresh the list.' using hint = 'dGone'; end if;
    lv := d.level; blk := d.block; fl := d.flat;
  else
    if coalesce(lv, '') not in ('society','block','flat','personal') then bad := bad || '{"f":"level","m":"Choose where the document belongs: Society, Block, Flat or Personal."}'; end if;
    if lv = 'block' and (blk is null or not exists (select 1 from public.society_flats where block = blk)) then bad := bad || '{"f":"block","m":"Choose the block."}'; end if;
    if lv = 'flat' and not coalesce(public.res_unit_ok((public.res_split(upper(coalesce(p->>'unit', ''))))[1], (public.res_split(upper(coalesce(p->>'unit', ''))))[2]), false) then
      bad := bad || '{"f":"unit","m":"Write the flat like E-903."}'; end if;
    if lv in ('society','block','flat','personal') and not (public.doc_cats()->lv) ? coalesce(p->>'category', '') then bad := bad || '{"f":"category","m":"Choose a category."}'; end if;
    if length(trim(coalesce(p->>'title', ''))) < 3 then bad := bad || '{"f":"title","m":"Write a title (at least 3 letters), e.g. AGM minutes 2026."}'; end if;
  end if;
  if coalesce(p->>'mime', '') not in ('application/pdf','image/jpeg','image/png') then bad := bad || '{"f":"file","m":"Choose a PDF, JPG or PNG file."}'; end if;
  if sz <= 0 or sz > mx * 1048576 then bad := bad || jsonb_build_object('f', 'file', 'm', format('The file must be smaller than %s MB.', mx)); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  if lv = 'flat' and d.id is null then blk := (public.res_split(upper(p->>'unit')))[1]; fl := (public.res_split(upper(p->>'unit')))[2]; end if;
  if not public.doc_can_write(lv, blk, fl, case when lv = 'personal' then coalesce(d.owner, auth.uid()) end) then
    raise exception '%', case lv when 'personal' then 'Personal documents are open only to pilot flats for now.' when 'block' then 'Only the committee and that block''s representatives can add block documents.'
                       else 'Only committee members who can change Notices can add society and flat documents.' end using hint = 'denied';
  end if;
  if lv = 'personal' and d.id is null and (select count(*) from public.doc_items x where x.owner = auth.uid() and x.level = 'personal' and not x.archived) >= (select personal_max from public.docs_config where id = 1) then
    raise exception 'You can keep up to % personal documents. Delete an old one first.', (select personal_max from public.docs_config where id = 1) using hint = 'dFull';
  end if;
  if d.id is null then
    insert into public.doc_items (level, block, flat, owner, category, title, title_gu, created_by_name)
    values (lv, case when lv in ('block','flat') then blk end, case when lv = 'flat' then fl end, case when lv = 'personal' then auth.uid() end,
            p->>'category', trim(p->>'title'), nullif(trim(coalesce(p->>'title_gu', '')), ''), me) returning * into d;
  end if;
  select coalesce(max(ver), 0) + 1 into nv from public.doc_versions where doc_id = d.id;
  pth := format('%s/%s/%s-%s', d.level, d.id, nv, right(nm, 80));
  insert into public.doc_versions (doc_id, ver, path, file_name, mime, size, note, by_name) values (d.id, nv, pth, coalesce(p->>'file_name', nm), p->>'mime', sz, nullif(trim(coalesce(p->>'note', '')), ''), me);
  return json_build_object('doc_id', d.id, 'ver', nv, 'path', pth);
end $$;

create or replace function public.doc_finish(p_doc uuid, p_ver int) returns json language plpgsql security definer set search_path = public as $$
declare v public.doc_versions;
begin
  select * into v from public.doc_versions where doc_id = p_doc and ver = p_ver and by = auth.uid();
  if v.doc_id is null then raise exception 'Upload not found – please try again.' using hint = 'dGone'; end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'docs' and o.name = v.path) then raise exception 'The file did not reach the server – check the internet and try again.' using hint = 'dUpload'; end if;
  update public.doc_versions set confirmed = true where doc_id = p_doc and ver = p_ver;
  update public.doc_items set cur_ver = greatest(cur_ver, p_ver), updated_at = now() where id = p_doc;
  return json_build_object('ok', true, 'ver', p_ver);
end $$;

create or replace function public.doc_download(p_doc uuid, p_ver int default null) returns json language plpgsql security definer set search_path = public as $$
declare d public.doc_items; v public.doc_versions;
begin
  select * into d from public.doc_items where id = p_doc;
  if d.id is null or not public.doc_can_read(d) then raise exception 'You cannot open this document.' using hint = 'denied'; end if;
  select * into v from public.doc_versions where doc_id = p_doc and ver = coalesce(p_ver, d.cur_ver) and confirmed;
  if v.doc_id is null then raise exception 'This version is not available.' using hint = 'dGone'; end if;
  insert into public.doc_downloads (doc_id, ver, path, by_name) values (p_doc, v.ver, v.path, public.acl_user_name(auth.uid()));
  return json_build_object('path', v.path, 'name', v.file_name, 'mime', v.mime);
end $$;

create or replace function public.doc_history(p_doc uuid) returns json language plpgsql stable security definer set search_path = public as $$
declare d public.doc_items;
begin
  select * into d from public.doc_items where id = p_doc;
  if d.id is null or not public.doc_can_read(d) then raise exception 'You cannot open this document.' using hint = 'denied'; end if;
  return json_build_object('versions', (select coalesce(json_agg(json_build_object('ver', v.ver, 'name', v.file_name, 'size', v.size, 'at', v.at, 'by_name', v.by_name, 'note', v.note) order by v.ver desc), '[]')
                                          from public.doc_versions v where v.doc_id = p_doc and v.confirmed),
    'downloads', case when public.can_view('notices') and d.level <> 'personal' then
                   (select coalesce(json_agg(json_build_object('at', x.at, 'by_name', x.by_name, 'ver', x.ver) order by x.at desc), '[]') from (select * from public.doc_downloads where doc_id = p_doc order by at desc limit 200) x)
                 when d.level = 'personal' then (select coalesce(json_agg(json_build_object('at', x.at, 'by_name', x.by_name, 'ver', x.ver) order by x.at desc), '[]') from (select * from public.doc_downloads where doc_id = p_doc order by at desc limit 50) x) end);
end $$;

create or replace function public.doc_remove(p_doc uuid) returns void language plpgsql security definer set search_path = public as $$
declare d public.doc_items;
begin
  select * into d from public.doc_items where id = p_doc;
  if d.id is null then raise exception 'This document no longer exists – refresh the list.' using hint = 'dGone'; end if;
  if not public.doc_can_write(d.level, d.block, d.flat, d.owner) then raise exception 'You cannot remove this document.' using hint = 'denied'; end if;
  update public.doc_items set archived = true, updated_at = now() where id = p_doc;   -- history and download log are kept
end $$;

-- ---------- committee home counts ----------
do $$ begin
  if to_regprocedure('public.cshell_home__raw()') is null then alter function public.cshell_home() rename to cshell_home__raw; end if;
end $$;
revoke all on function public.cshell_home__raw() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw()::jsonb; fy_start date := make_date(extract(year from (now() at time zone 'Asia/Kolkata') - interval '3 months')::int, 4, 1);
begin
  if public.cshell_sees('notices') then
    h := jsonb_set(h, '{nums}', (h->'nums') || jsonb_build_array(jsonb_build_object('key', 'comms',
      'sent', (select count(*) from public.board_posts where published_at >= fy_start) + (select count(*) from public.notices where created_at >= fy_start),
      'read_pct', (select case when count(*) = 0 then null else round(100.0 * count(*) filter (where read_at is not null) / count(*)) end
                     from public.board_recipients r join public.board_posts b on b.id = r.post_id where b.published_at > now() - interval '90 days'),
      'replies', (select count(*) from public.notices where status = 'sent' and reply_by is not null),
      'blocked', (select count(distinct (block, flat)) from public.facility_blocks where active), 'go', 'bdList')));
  end if;
  return h::json;
end $$;

do $$ declare f text; begin
  foreach f in array array['cshell_home()','comm_preview(jsonb)','board_admin_home()','board_save(jsonb)','board_archive(uuid,boolean)','board_report(uuid)','comm_group_save(jsonb)','comm_group_delete(uuid)',
                           'comm_admin_people()','board_settings(jsonb)','board_res_home()','board_res_read(uuid)','doc_list()','doc_begin(jsonb)','doc_finish(uuid,integer)','doc_download(uuid,integer)',
                           'doc_history(uuid)','doc_remove(uuid)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
