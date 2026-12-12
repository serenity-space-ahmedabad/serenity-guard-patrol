-- Society billing: monthly bills of service vendors (housekeeping, security agency, in-house guards,
-- plumbing, electrician, ...). Everything is configured by the committee:
--   bill heads  →  vendors  →  rate list ("particulars") per head.
-- A bill line can only use a configured particular (its rate is copied, never typed);
-- anything more is an "extra" amount with a written reason (emergency visit, risky job, helper ...).
-- Bills: draft → approved → paid. Approved / paid bills are locked.

create table public.bill_heads (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,
  name       text not null,
  icon       text not null default '🧾',
  color      text not null default '#64748b',
  per_block  boolean not null default false,       -- lines are booked against a block (plumbing / electrical work)
  monthly    boolean not null default true,        -- one bill per month expected (housekeeping, security)
  budget_month numeric(12,2),                      -- optional monthly budget for the dashboard
  sort       integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.bill_vendors (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  head_id    uuid references public.bill_heads(id) on delete set null,   -- usual head (optional)
  phone      text,
  gstin      text,
  pan        text,
  address    text,
  notes      text,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create index on public.bill_vendors (head_id);

create table public.bill_particulars (
  id         uuid primary key default gen_random_uuid(),
  head_id    uuid not null references public.bill_heads(id) on delete cascade,
  name       text not null,
  unit       text not null default 'job',          -- job / day / month / person-month / hour / piece / visit
  rate       numeric(12,2) not null check (rate >= 0),
  notes      text,
  sort       integer not null default 0,
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.bill_particulars (head_id);

create table public.bills (
  id           uuid primary key default gen_random_uuid(),
  head_id      uuid not null references public.bill_heads(id),
  vendor_id    uuid references public.bill_vendors(id) on delete set null,
  bill_month   date not null check (extract(day from bill_month) = 1),   -- month the work belongs to
  bill_no      text,                                                       -- vendor's bill number
  bill_date    date,
  gst_amount   numeric(12,2) not null default 0,
  tds_amount   numeric(12,2) not null default 0,                           -- tax deducted (reduces payable)
  round_off    numeric(8,2) not null default 0,
  notes        text,
  file_path    text,                                                       -- photo / PDF of the vendor's bill
  status       text not null default 'draft' check (status in ('draft','approved','paid','cancelled')),
  created_by   uuid references auth.users(id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  approved_by  uuid references auth.users(id) on delete set null,
  approved_at  timestamptz,
  paid_on      date,
  pay_mode     text,
  pay_ref      text,
  cancel_note  text
);
create index on public.bills (bill_month);
create index on public.bills (head_id, bill_month);
create index on public.bills (vendor_id);

create table public.bill_lines (
  id            uuid primary key default gen_random_uuid(),
  bill_id       uuid not null references public.bills(id) on delete cascade,
  particular_id uuid not null references public.bill_particulars(id),
  item_name     text not null default '',          -- copied from the particular (keeps old bills correct)
  unit          text not null default '',
  rate          numeric(12,2) not null default 0,  -- copied from the particular, never typed
  qty           numeric(10,2) not null default 1 check (qty > 0),
  extra_amount  numeric(12,2) not null default 0,
  extra_reason  text,
  block         text not null default '',          -- '' = common area / whole society
  work_date     date,
  note          text,                               -- e.g. flat no., worker name
  amount        numeric(12,2) generated always as (round(qty * rate + extra_amount, 2)) stored,
  sort          integer not null default 0,
  created_at    timestamptz not null default now(),
  constraint extra_needs_reason check (extra_amount = 0 or nullif(trim(extra_reason), '') is not null)
);
create index on public.bill_lines (bill_id);
create index on public.bill_lines (particular_id);

-- copy name / unit / rate from the configured particular; the particular must belong to the bill's head
create or replace function public.bill_line_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare p public.bill_particulars; b public.bills;
begin
  select * into b from public.bills where id = new.bill_id;
  if tg_op = 'INSERT' or new.particular_id is distinct from old.particular_id then
    select * into p from public.bill_particulars where id = new.particular_id;
    if p.id is null then raise exception 'Choose an item from the rate list'; end if;
    if p.head_id <> b.head_id then raise exception 'This item is not in the rate list of this bill head'; end if;
    if tg_op = 'INSERT' and not p.active then raise exception 'This item is no longer in use'; end if;
    new.item_name := p.name; new.unit := p.unit; new.rate := p.rate;
  else
    new.item_name := old.item_name; new.unit := old.unit; new.rate := old.rate;   -- rate can never be edited by hand
  end if;
  new.block := coalesce(new.block, '');
  return new;
end $$;
create trigger bill_line_fill before insert or update on public.bill_lines for each row execute function public.bill_line_fill();

-- approved / paid / cancelled bills are locked: no line changes
create or replace function public.bill_lock_lines() returns trigger
language plpgsql security definer set search_path = public as $$
declare st text;
begin
  select status into st from public.bills where id = coalesce(new.bill_id, old.bill_id);
  if st is not null and st <> 'draft' then raise exception 'This bill is % – it cannot be changed', st; end if;
  return coalesce(new, old);
end $$;
create trigger bill_lock_lines before insert or update or delete on public.bill_lines for each row execute function public.bill_lock_lines();

-- a bill's own fields: locked once approved (only payment details / cancel may change); stamp approval
create or replace function public.bill_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then raise exception 'Only a draft bill can be deleted (cancel it instead)'; end if;
    return old;
  end if;
  if old.status in ('approved','paid') and (new.head_id, new.vendor_id, new.bill_month, new.bill_no, new.bill_date, new.gst_amount, new.tds_amount, new.round_off)
       is distinct from (old.head_id, old.vendor_id, old.bill_month, old.bill_no, old.bill_date, old.gst_amount, old.tds_amount, old.round_off) then
    raise exception 'This bill is approved – amounts cannot be changed. Cancel it and make a new one.';
  end if;
  if old.status = 'cancelled' and new.status <> 'cancelled' then raise exception 'A cancelled bill cannot be opened again'; end if;
  if new.status = 'approved' and old.status = 'draft' then
    if not exists (select 1 from public.bill_lines where bill_id = new.id) then raise exception 'Add at least one item before approving'; end if;
    new.approved_by := auth.uid(); new.approved_at := now();
  end if;
  if new.status = 'paid' and new.paid_on is null then new.paid_on := (now() at time zone 'Asia/Kolkata')::date; end if;
  if new.status = 'paid' and old.status = 'draft' then raise exception 'Approve the bill before marking it paid'; end if;
  if new.status = 'draft' and old.status <> 'draft' then raise exception 'An approved bill cannot go back to draft'; end if;
  return new;
end $$;
create trigger bill_guard before update or delete on public.bills for each row execute function public.bill_guard();

-- one row per bill with its totals (respects the caller's row-level security)
create view public.bill_totals with (security_invoker = true) as
  select b.*, coalesce(l.base, 0) as base_amount, coalesce(l.extra, 0) as extra_amount, coalesce(l.sub, 0) as sub_total,
         coalesce(l.sub, 0) + b.gst_amount + b.round_off as total_amount,
         coalesce(l.sub, 0) + b.gst_amount + b.round_off - b.tds_amount as payable_amount, coalesce(l.n, 0) as line_count
    from public.bills b
    left join (select bill_id, sum(qty * rate) base, sum(extra_amount) extra, sum(amount) sub, count(*) n
                 from public.bill_lines group by bill_id) l on l.bill_id = b.id;

-- ---------------------------------------------------------------------
-- Starting configuration (the committee can change everything)
-- ---------------------------------------------------------------------
insert into public.bill_heads (code, name, icon, color, per_block, monthly, sort) values
  ('HK',    'Housekeeping agency',     '🧹', '#0d9488', false, true, 1),
  ('SEC',   'Security agency',          '🛡️', '#2563eb', false, true, 2),
  ('GUARD', 'In-house guards',          '👮', '#7c3aed', false, true, 3),
  ('PLMB',  'Plumbing',                 '🚰', '#0891b2', true,  false, 4),
  ('ELEC',  'Electrician',              '💡', '#d97706', true,  false, 5);

insert into public.bill_particulars (head_id, name, unit, rate, sort)
select h.id, x.name, x.unit, x.rate, x.sort from public.bill_heads h join (values
  ('PLMB',  'Pipe leakage in block duct – entry from house window', 'job', 1500, 1),
  ('PLMB',  'Pipe leakage in block duct – entry with safety belt',  'job', 3000, 2),
  ('PLMB',  'Terrace valve replacement',                            'job', 700, 3),
  ('HK',    'Housekeeping staff (per person per day)',              'person-day', 366.67, 1),
  ('SEC',   'Security guard – 12-hour shift',                       'shift', 700, 1),
  ('GUARD', 'In-house guard monthly salary',                        'person-month', 15000, 1),
  ('ELEC',  'Electrician visit',                                    'visit', 300, 1)
) as x(code, name, unit, rate, sort) on x.code = h.code;

insert into public.app_settings (key, value, note) values
  ('billing_approvers', 'any', 'any = any billing admin can approve bills (keep a 2-person check by having one person enter and another approve)')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- Security: only committee admins with the "billing" module
-- ---------------------------------------------------------------------
alter table public.bill_heads       enable row level security;
alter table public.bill_vendors     enable row level security;
alter table public.bill_particulars enable row level security;
alter table public.bills            enable row level security;
alter table public.bill_lines       enable row level security;
create policy mod_all on public.bill_heads       for all using ((select public.has_module('billing'))) with check ((select public.has_module('billing')));
create policy mod_all on public.bill_vendors     for all using ((select public.has_module('billing'))) with check ((select public.has_module('billing')));
create policy mod_all on public.bill_particulars for all using ((select public.has_module('billing'))) with check ((select public.has_module('billing')));
create policy mod_all on public.bills            for all using ((select public.has_module('billing'))) with check ((select public.has_module('billing')));
create policy mod_all on public.bill_lines       for all using ((select public.has_module('billing'))) with check ((select public.has_module('billing')));
grant select on public.bill_totals to authenticated;
revoke all on function public.bill_line_fill(), public.bill_lock_lines(), public.bill_guard() from public, anon, authenticated;

-- the super admin gets the new module
update public.admins set modules = array_append(modules, 'billing') where is_super and not ('billing' = any(modules));

-- vendor bill copies (photo / PDF), private
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bills', 'bills', false, 10485760, array['image/jpeg','image/png','application/pdf'])
on conflict (id) do nothing;
create policy bills_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'bills' and (select public.has_module('billing')));
create policy bills_files_read on storage.objects for select to authenticated
  using (bucket_id = 'bills' and (select public.has_module('billing')));
create policy bills_files_delete on storage.objects for delete to authenticated
  using (bucket_id = 'bills' and (select public.has_module('billing')));
