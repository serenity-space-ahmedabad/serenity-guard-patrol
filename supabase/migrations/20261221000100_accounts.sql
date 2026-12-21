-- =====================================================================
-- Accounts: yearly budget (expense + income), actuals, maintenance forecast
--   * Departments (expense / income) – expense departments are linked to billing heads, so every approved / paid
--     vendor bill counts as spent against the budget automatically (no double entry).
--   * Budget lines: nature recurring / variable / unexpected, category regular / future scope / ad-hoc,
--     last-year base + inflation % (salary hike etc.), spread over months.
--   * Approval: draft → committee → AGM (locked). Later changes = a new revision with a reason.
--   * Actuals: monthly entries (other income, cash expenses) + MyGate maintenance report uploads (flat-wise).
--   * Pilot: admin side super admin only; residents of pilot flats see a read-only summary.
-- =====================================================================

create table if not exists public.acc_config (
  id int primary key default 1 check (id = 1),
  fy_start_month int not null default 4,
  units jsonb not null default '[{"k":"2bhk_own","label":"2 BHK (owner)","count":0,"rate":1250},{"k":"2bhk_rent","label":"2 BHK (rented)","count":0,"rate":1450},{"k":"3bhk_own","label":"3 BHK (owner)","count":0,"rate":1450},{"k":"3bhk_rent","label":"3 BHK (rented)","count":0,"rate":1650},{"k":"shop","label":"Shops","count":0,"rate":700}]',
  default_inflation numeric not null default 6,
  collection_pct numeric not null default 95,          -- share of maintenance billed that is actually collected
  round_to int not null default 10,                     -- suggested maintenance rounded to ₹10
  pilot_flats text[] not null default array['E-903'],
  updated_at timestamptz not null default now()
);
insert into public.acc_config (id) values (1) on conflict do nothing;
-- unit counts from the flat register (owner / rented split is set by the committee in Settings)
update public.acc_config set units = jsonb_build_array(
  jsonb_build_object('k','2bhk_own','label','2 BHK (owner)','count',(select count(*) from public.society_flats where bhk::text like '2%'),'rate',1250),
  jsonb_build_object('k','2bhk_rent','label','2 BHK (rented)','count',0,'rate',1450),
  jsonb_build_object('k','3bhk_own','label','3 BHK (owner)','count',(select count(*) from public.society_flats where bhk::text like '3%'),'rate',1450),
  jsonb_build_object('k','3bhk_rent','label','3 BHK (rented)','count',0,'rate',1650),
  jsonb_build_object('k','shop','label','Shops','count',0,'rate',700)) where id = 1;

create table if not exists public.acc_depts (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('expense','income')),
  name text not null, icon text not null default '📁', color text not null default '#64748b',
  bill_head_ids uuid[] not null default '{}',           -- expense: billing heads that count as spent here
  maint boolean not null default false,                -- income: maintenance (forecast + MyGate upload)
  sort int not null default 0, active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.acc_budgets (
  id uuid primary key default gen_random_uuid(),
  fy text not null check (fy ~ '^\d{4}-\d{2}$'),        -- '2027-28'
  name text not null default 'Budget',
  version int not null default 1,
  status text not null default 'draft' check (status in ('draft','committee','agm','old')),
  parent_id uuid references public.acc_budgets(id) on delete set null,
  revision_reason text,
  committee_on date, committee_note text, agm_on date, agm_note text,
  maint_increase_pct numeric,                          -- maintenance change decided with this budget (for the forecast)
  notes text, created_by uuid default auth.uid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists acc_budgets_fy on public.acc_budgets (fy);

create table if not exists public.acc_lines (
  id uuid primary key default gen_random_uuid(),
  budget_id uuid not null references public.acc_budgets(id) on delete cascade,
  dept_id uuid not null references public.acc_depts(id),
  kind text not null check (kind in ('expense','income')),
  title text not null,
  nature text not null default 'recurring' check (nature in ('recurring','variable','unexpected')),
  category text not null default 'regular' check (category in ('regular','future','adhoc')),
  base_amount numeric(14,2) not null default 0,         -- this year / last year actual (yearly)
  inflation_pct numeric not null default 0,             -- e.g. salary hike 8 %
  amount numeric(14,2) not null default 0,              -- budget for the year (base + inflation, or typed)
  months int[] not null default array[1,2,3,4,5,6,7,8,9,10,11,12],   -- FY months it falls in (1 = April)
  priority text check (priority in ('must','should','nice')),
  notes text, sort int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists acc_lines_budget on public.acc_lines (budget_id);

create table if not exists public.acc_actuals (
  id uuid primary key default gen_random_uuid(),
  dept_id uuid not null references public.acc_depts(id),
  kind text not null check (kind in ('expense','income')),
  month date not null check (extract(day from month) = 1),
  amount numeric(14,2) not null,
  title text, nature text check (nature in ('recurring','variable','unexpected')),
  note text, file_path text,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create index if not exists acc_actuals_month on public.acc_actuals (month);

create table if not exists public.acc_maint_uploads (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  file_name text, mapping jsonb,
  rows int not null default 0,
  billed numeric(14,2) not null default 0, received numeric(14,2) not null default 0, outstanding numeric(14,2) not null default 0,
  replaced boolean not null default false,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create table if not exists public.acc_maint_rows (
  upload_id uuid not null references public.acc_maint_uploads(id) on delete cascade,
  block text, flat text, name text,
  billed numeric(14,2) not null default 0, received numeric(14,2) not null default 0, outstanding numeric(14,2) not null default 0
);
create index if not exists acc_maint_rows_up on public.acc_maint_rows (upload_id);

alter table public.acc_config enable row level security;
alter table public.acc_depts enable row level security;
alter table public.acc_budgets enable row level security;
alter table public.acc_lines enable row level security;
alter table public.acc_actuals enable row level security;
alter table public.acc_maint_uploads enable row level security;
alter table public.acc_maint_rows enable row level security;
do $$ declare t text; begin
  foreach t in array array['acc_config','acc_depts','acc_budgets','acc_lines','acc_actuals','acc_maint_uploads','acc_maint_rows'] loop
    execute format('create policy mod_all on public.%I for all to authenticated using ((select public.has_module(''accounts''))) with check ((select public.has_module(''accounts'')))', t);
    execute format('create policy view_accounts on public.%I for select to authenticated using ((select public.can_view(''accounts'')))', t);
  end loop;
end $$;
-- an AGM-approved budget cannot be edited (make a revision instead)
create or replace function public.acc_lock_guard() returns trigger language plpgsql as $$
declare st text;
begin
  select status into st from public.acc_budgets where id = coalesce(new.budget_id, old.budget_id);
  if st in ('agm','old') then raise exception 'This budget is approved by the AGM and locked. Make a revision to change it.' using hint = 'accLocked'; end if;
  return coalesce(new, old);
end $$;
drop trigger if exists acc_lines_lock on public.acc_lines;
create trigger acc_lines_lock before insert or update or delete on public.acc_lines for each row execute function public.acc_lock_guard();

-- departments used in most housing societies (expense linked to the billing heads that exist)
insert into public.acc_depts (kind, name, icon, color, bill_head_ids, maint, sort)
select * from (values
  ('expense','Security','🛡️','#1d4ed8', array(select id from public.bill_heads where code in ('SEC','GUARD')), false, 10),
  ('expense','Housekeeping','🧹','#0f766e', array(select id from public.bill_heads where code = 'HK'), false, 20),
  ('expense','Staff salaries (office / supervisor)','👷','#7c3aed', '{}'::uuid[], false, 30),
  ('expense','Electricity – common areas','⚡','#ca8a04', '{}'::uuid[], false, 40),
  ('expense','Water & tanker','💧','#0284c7', '{}'::uuid[], false, 50),
  ('expense','Lift AMC & repairs','🛗','#475569', '{}'::uuid[], false, 60),
  ('expense','Plumbing','🚰','#0891b2', array(select id from public.bill_heads where code = 'PLMB'), false, 70),
  ('expense','Electrical repairs','💡','#d97706', array(select id from public.bill_heads where code = 'ELEC'), false, 80),
  ('expense','Garden & landscaping','🌳','#16a34a', '{}'::uuid[], false, 90),
  ('expense','Solar, water plant & STP','☀️','#f59e0b', '{}'::uuid[], false, 100),
  ('expense','Pest control','🐜','#a16207', '{}'::uuid[], false, 110),
  ('expense','Fire safety','🧯','#dc2626', '{}'::uuid[], false, 120),
  ('expense','CCTV, intercom & IT','📹','#334155', '{}'::uuid[], false, 130),
  ('expense','Gym & clubhouse','🏋️','#db2777', '{}'::uuid[], false, 140),
  ('expense','Festivals & events','🎉','#e11d48', '{}'::uuid[], false, 150),
  ('expense','Office, printing & software','🗂️','#64748b', '{}'::uuid[], false, 160),
  ('expense','Audit, legal & bank charges','⚖️','#4b5563', '{}'::uuid[], false, 170),
  ('expense','Insurance','🛡','#6d28d9', '{}'::uuid[], false, 180),
  ('expense','Repairs & painting (building)','🏗️','#92400e', '{}'::uuid[], false, 190),
  ('expense','Sinking / reserve fund','🏦','#065f46', '{}'::uuid[], false, 200),
  ('expense','Contingency','🆘','#991b1b', '{}'::uuid[], false, 210),
  ('income','Maintenance – flats','🏠','#0f766e', '{}'::uuid[], true, 10),
  ('income','Maintenance – shops','🏪','#0d9488', '{}'::uuid[], true, 20),
  ('income','Late payment penalty','⏰','#b91c1c', '{}'::uuid[], false, 30),
  ('income','Gym fees','🏋️','#db2777', '{}'::uuid[], false, 40),
  ('income','Parking lock / parking charges','🅿️','#1d4ed8', '{}'::uuid[], false, 50),
  ('income','Lift charges – move in / move out','🛗','#475569', '{}'::uuid[], false, 60),
  ('income','Function / hall booking','🎊','#e11d48', '{}'::uuid[], false, 70),
  ('income','Name transfer fee','📝','#7c3aed', '{}'::uuid[], false, 80),
  ('income','Interest on FD / savings','🏦','#065f46', '{}'::uuid[], false, 90),
  ('income','Advertisement / tower / rent','📡','#ca8a04', '{}'::uuid[], false, 100),
  ('income','Other income','➕','#64748b', '{}'::uuid[], false, 110)
) as d(kind, name, icon, color, heads, maint, sort)
where not exists (select 1 from public.acc_depts);

-- ---------- helpers ----------
create or replace function public.acc_fy_start(p_fy text) returns date language sql immutable as
$$ select make_date(split_part(p_fy, '-', 1)::int, coalesce((select fy_start_month from public.acc_config where id = 1), 4), 1) $$;

-- actual money per department per month for a year: billing (approved / paid) + entries + MyGate maintenance uploads
create or replace function public.acc_actuals_fy(p_fy text) returns table (dept_id uuid, kind text, month date, amount numeric, source text)
language sql stable security definer set search_path = public as $$
  with r as (select public.acc_fy_start(p_fy) s, (public.acc_fy_start(p_fy) + interval '1 year')::date e)
  select d.id, 'expense', b.bill_month, sum(b.total_amount), 'bills'
    from public.bill_totals b join public.acc_depts d on b.head_id = any(d.bill_head_ids), r
   where b.status in ('approved','paid') and b.bill_month >= r.s and b.bill_month < r.e and d.active
   group by d.id, b.bill_month
  union all
  select a.dept_id, a.kind, a.month, sum(a.amount), 'entry' from public.acc_actuals a, r where a.month >= r.s and a.month < r.e group by a.dept_id, a.kind, a.month
  union all
  select (select id from public.acc_depts where maint and active order by sort limit 1), 'income', u.month, sum(u.received), 'mygate'
    from public.acc_maint_uploads u, r where not u.replaced and u.month >= r.s and u.month < r.e group by u.month
$$;

create or replace function public.acc_can_see() returns boolean language sql stable security definer set search_path = public as $$
  select public.can_view('accounts') or exists (select 1 from public.ev_profiles p, public.acc_config c
     where p.user_id = auth.uid() and c.id = 1 and (upper(p.block) || '-' || p.flat) = any(c.pilot_flats))
$$;

-- everything the dashboards need for one year in one call
create or replace function public.acc_year(p_fy text) returns json
language plpgsql stable security definer set search_path = public as $$
declare b public.acc_budgets;
begin
  if not public.acc_can_see() then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into b from public.acc_budgets where fy = p_fy and status <> 'old'
   order by case status when 'agm' then 0 when 'committee' then 1 else 2 end, version desc limit 1;
  return json_build_object('fy', p_fy, 'start', public.acc_fy_start(p_fy), 'server_now', now(),
    'cfg', (select row_to_json(c) from public.acc_config c where id = 1),
    'depts', (select coalesce(json_agg(row_to_json(d) order by d.kind, d.sort), '[]') from public.acc_depts d where d.active),
    'budget', row_to_json(b),
    'lines', (select coalesce(json_agg(row_to_json(l) order by l.kind, l.sort, l.title), '[]') from public.acc_lines l where l.budget_id = b.id),
    'actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'month', a.month, 'amount', a.amount, 'source', a.source)), '[]') from public.acc_actuals_fy(p_fy) a),
    'last_actuals', (select coalesce(json_agg(json_build_object('dept_id', a.dept_id, 'kind', a.kind, 'amount', a.amount)), '[]')
                     from (select x.dept_id, x.kind, sum(x.amount) amount from public.acc_actuals_fy((split_part(p_fy, '-', 1)::int - 1)::text || '-' || lpad(((split_part(p_fy, '-', 1)::int) % 100)::text, 2, '0')) x group by 1, 2) a));
end $$;

-- copy a budget into a new draft (next year, or a revision of an approved one)
create or replace function public.acc_copy_budget(p_from uuid, p_fy text, p_reason text, p_inflate boolean) returns uuid
language plpgsql security definer set search_path = public as $$
declare b public.acc_budgets; nid uuid; v int; infl numeric;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  select * into b from public.acc_budgets where id = p_from;
  if b.id is null then raise exception 'Budget not found.' using hint = 'regGone'; end if;
  select coalesce(max(version), 0) + 1 into v from public.acc_budgets where fy = p_fy;
  select default_inflation into infl from public.acc_config where id = 1;
  insert into public.acc_budgets (fy, name, version, status, parent_id, revision_reason, notes, maint_increase_pct)
  values (p_fy, case when p_fy = b.fy then b.name || ' (revision ' || v || ')' else 'Budget ' || p_fy end, v, 'draft', b.id, nullif(trim(p_reason), ''), b.notes,
          case when p_fy = b.fy then b.maint_increase_pct end)
  returning id into nid;
  insert into public.acc_lines (budget_id, dept_id, kind, title, nature, category, base_amount, inflation_pct, amount, months, priority, notes, sort)
  select nid, dept_id, kind, title, nature, category,
         case when p_inflate then amount else base_amount end,
         case when p_inflate then coalesce(nullif(inflation_pct, 0), case when nature = 'recurring' then infl else 0 end) else inflation_pct end,
         case when p_inflate then round(amount * (1 + coalesce(nullif(inflation_pct, 0), case when nature = 'recurring' then infl else 0 end) / 100)) else amount end,
         months, priority, notes, sort
    from public.acc_lines where budget_id = b.id and (p_fy = b.fy or category <> 'adhoc');   -- one-off ad-hoc work is not carried to next year
  return nid;
end $$;

-- approval steps
create or replace function public.acc_approve(p_budget uuid, p_step text, p_on date, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare b public.acc_budgets;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  select * into b from public.acc_budgets where id = p_budget for update;
  if p_step = 'committee' and b.status = 'draft' then
    update public.acc_budgets set status = 'committee', committee_on = coalesce(p_on, current_date), committee_note = p_note, updated_at = now() where id = b.id;
  elsif p_step = 'agm' and b.status = 'committee' then
    update public.acc_budgets set status = 'old', updated_at = now() where fy = b.fy and status = 'agm' and id <> b.id;   -- older approved version is kept for history
    update public.acc_budgets set status = 'agm', agm_on = coalesce(p_on, current_date), agm_note = p_note, updated_at = now() where id = b.id;
  elsif p_step = 'back' and b.status = 'committee' then
    update public.acc_budgets set status = 'draft', updated_at = now() where id = b.id;
  else raise exception 'This step is not possible now.' using hint = 'accStep';
  end if;
end $$;

-- MyGate maintenance report: replace the month's earlier upload, keep flat-wise rows
create or replace function public.acc_maint_upload(p_month date, p_file text, p_mapping jsonb, p_rows jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare u public.acc_maint_uploads;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  update public.acc_maint_uploads set replaced = true where month = date_trunc('month', p_month)::date and not replaced;
  insert into public.acc_maint_uploads (month, file_name, mapping, rows, billed, received, outstanding)
  select date_trunc('month', p_month)::date, p_file, p_mapping, count(*), coalesce(sum((r->>'billed')::numeric), 0), coalesce(sum((r->>'received')::numeric), 0), coalesce(sum((r->>'outstanding')::numeric), 0)
    from jsonb_array_elements(p_rows) r returning * into u;
  insert into public.acc_maint_rows (upload_id, block, flat, name, billed, received, outstanding)
  select u.id, nullif(r->>'block', ''), nullif(r->>'flat', ''), nullif(r->>'name', ''), coalesce((r->>'billed')::numeric, 0), coalesce((r->>'received')::numeric, 0), coalesce((r->>'outstanding')::numeric, 0)
    from jsonb_array_elements(p_rows) r;
  return row_to_json(u);
end $$;

do $$ declare f text; begin
  foreach f in array array['acc_actuals_fy(text)','acc_can_see()','acc_year(text)','acc_copy_budget(uuid,text,text,boolean)','acc_approve(uuid,text,date,text)','acc_maint_upload(date,text,jsonb,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
