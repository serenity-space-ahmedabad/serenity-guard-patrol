-- =====================================================================
-- Accounts foundation for full society accounting (double entry, bank reconciliation, audit trail, year close)
--   * acc_ledgers: chart of accounts in the usual co-operative society groups (assets, liabilities, income, expense)
--   * acc_vouchers + acc_voucher_lines: double-entry vouchers (receipt, payment, journal, contra) – debit must equal credit
--   * acc_banks + acc_bank_lines: bank accounts and imported statement lines, matched to bills / entries / vouchers
--   * acc_audit: who changed what, for every accounts table
--   * acc_fy_close: a closed year cannot be changed
-- Departments link to ledgers so the budget, billing and the books stay one system.
-- =====================================================================

create table if not exists public.acc_ledgers (
  id uuid primary key default gen_random_uuid(),
  code text unique, name text not null,
  grp text not null check (grp in ('asset','liability','income','expense','equity')),
  sub text,                                    -- e.g. Bank, Cash, Members' dues, Sinking fund, Sundry creditors
  parent_id uuid references public.acc_ledgers(id) on delete set null,
  opening numeric(14,2) not null default 0, opening_fy text,
  active boolean not null default true, sort int not null default 0, created_at timestamptz not null default now()
);
alter table public.acc_depts add column if not exists ledger_id uuid references public.acc_ledgers(id) on delete set null;

create table if not exists public.acc_banks (
  id uuid primary key default gen_random_uuid(),
  name text not null, bank text, account_no_last4 text, ifsc text,
  ledger_id uuid references public.acc_ledgers(id) on delete set null,
  opening numeric(14,2) not null default 0, opening_on date,
  active boolean not null default true, created_at timestamptz not null default now()
);

create table if not exists public.acc_vouchers (
  id uuid primary key default gen_random_uuid(),
  vtype text not null check (vtype in ('receipt','payment','journal','contra')),
  vno text, vdate date not null, narration text,
  bill_id uuid references public.bills(id) on delete set null,
  actual_id uuid references public.acc_actuals(id) on delete set null,
  file_path text, status text not null default 'posted' check (status in ('draft','posted','cancelled')),
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);
create table if not exists public.acc_voucher_lines (
  id uuid primary key default gen_random_uuid(),
  voucher_id uuid not null references public.acc_vouchers(id) on delete cascade,
  ledger_id uuid not null references public.acc_ledgers(id),
  dr numeric(14,2) not null default 0 check (dr >= 0), cr numeric(14,2) not null default 0 check (cr >= 0),
  dept_id uuid references public.acc_depts(id) on delete set null,
  block text, flat text, note text,
  check (dr = 0 or cr = 0)
);
create index if not exists acc_vl_voucher on public.acc_voucher_lines (voucher_id);
create index if not exists acc_vl_ledger on public.acc_voucher_lines (ledger_id);
-- a posted voucher must balance (checked at the end of the transaction)
create or replace function public.acc_voucher_balance() returns trigger language plpgsql as $$
declare v uuid := coalesce(new.voucher_id, old.voucher_id); d numeric; c numeric; st text;
begin
  select status into st from public.acc_vouchers where id = v;
  if st = 'posted' then
    select coalesce(sum(dr), 0), coalesce(sum(cr), 0) into d, c from public.acc_voucher_lines where voucher_id = v;
    if d <> c then raise exception 'Voucher does not balance: debit % vs credit %', d, c using hint = 'accUnbalanced'; end if;
  end if;
  return null;
end $$;
drop trigger if exists acc_vl_balance on public.acc_voucher_lines;
create constraint trigger acc_vl_balance after insert or update or delete on public.acc_voucher_lines
  deferrable initially deferred for each row execute function public.acc_voucher_balance();

create table if not exists public.acc_bank_lines (
  id uuid primary key default gen_random_uuid(),
  bank_id uuid not null references public.acc_banks(id) on delete cascade,
  txn_date date not null, value_date date, description text, ref text,
  debit numeric(14,2) not null default 0, credit numeric(14,2) not null default 0, balance numeric(14,2),
  import_id uuid, hash text unique,                -- same line imported twice is skipped
  status text not null default 'open' check (status in ('open','matched','ignored','to_book')),
  match_kind text check (match_kind in ('bill','actual','voucher','upload')), match_id uuid, matched_by uuid, matched_at timestamptz, note text,
  created_at timestamptz not null default now()
);
create index if not exists acc_bl_bank on public.acc_bank_lines (bank_id, txn_date);

create table if not exists public.acc_fy_close (
  fy text primary key, closed_on date not null default current_date, closed_by uuid default auth.uid(), note text
);

create table if not exists public.acc_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(), by_user uuid default auth.uid(),
  tbl text not null, row_id text, op text not null, old jsonb, new jsonb
);
create index if not exists acc_audit_at on public.acc_audit (at desc);

alter table public.acc_ledgers enable row level security;
alter table public.acc_banks enable row level security;
alter table public.acc_vouchers enable row level security;
alter table public.acc_voucher_lines enable row level security;
alter table public.acc_bank_lines enable row level security;
alter table public.acc_fy_close enable row level security;
alter table public.acc_audit enable row level security;
do $$ declare t text; begin
  foreach t in array array['acc_ledgers','acc_banks','acc_vouchers','acc_voucher_lines','acc_bank_lines','acc_fy_close'] loop
    execute format('create policy mod_all on public.%I for all to authenticated using ((select public.has_module(''accounts''))) with check ((select public.has_module(''accounts'')))', t);
    execute format('create policy view_accounts on public.%I for select to authenticated using ((select public.can_view(''accounts'')))', t);
  end loop;
end $$;
create policy view_accounts on public.acc_audit for select to authenticated using ((select public.can_view('accounts')));   -- audit is written only by triggers

-- audit trail on every accounts table (old / new row as JSON)
create or replace function public.acc_audit_row() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.acc_audit (tbl, row_id, op, old, new)
  values (tg_table_name, coalesce((to_jsonb(new) ->> 'id'), (to_jsonb(old) ->> 'id')), tg_op,
          case when tg_op <> 'INSERT' then to_jsonb(old) end, case when tg_op <> 'DELETE' then to_jsonb(new) end);
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['acc_config','acc_depts','acc_budgets','acc_lines','acc_actuals','acc_maint_uploads','acc_ledgers','acc_banks','acc_vouchers','acc_voucher_lines','acc_bank_lines','acc_fy_close'] loop
    execute format('drop trigger if exists acc_audit on public.%I', t);
    execute format('create trigger acc_audit after insert or update or delete on public.%I for each row execute function public.acc_audit_row()', t);
  end loop;
end $$;

-- closed year: no change to its entries, uploads or vouchers
create or replace function public.acc_fy_of(d date) returns text language sql stable as $$
  select case when extract(month from d) >= coalesce((select fy_start_month from public.acc_config where id = 1), 4)
              then extract(year from d)::int else extract(year from d)::int - 1 end::text || '-' ||
         lpad(((case when extract(month from d) >= coalesce((select fy_start_month from public.acc_config where id = 1), 4) then extract(year from d)::int else extract(year from d)::int - 1 end + 1) % 100)::text, 2, '0')
$$;
create or replace function public.acc_closed_guard() returns trigger language plpgsql as $$
declare d date;
begin
  d := (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> case tg_table_name when 'acc_vouchers' then 'vdate' else 'month' end)::date;
  if d is not null and exists (select 1 from public.acc_fy_close where fy = public.acc_fy_of(d)) then
    raise exception 'FY % is closed. Entries of a closed year cannot be changed.', public.acc_fy_of(d) using hint = 'accClosed';
  end if;
  return coalesce(new, old);
end $$;
do $$ declare t text; begin
  foreach t in array array['acc_actuals','acc_maint_uploads','acc_vouchers'] loop
    execute format('drop trigger if exists acc_closed on public.%I', t);
    execute format('create trigger acc_closed before insert or update or delete on public.%I for each row execute function public.acc_closed_guard()', t);
  end loop;
end $$;

-- chart of accounts in the usual society groups; every department gets its ledger
insert into public.acc_ledgers (code, name, grp, sub, sort)
select * from (values
  ('1000','Cash in hand','asset','Cash',10), ('1100','Bank accounts','asset','Bank',20), ('1200','Members – maintenance receivable','asset','Members'' dues',30),
  ('1300','Fixed deposits','asset','Investments',40), ('1400','Advances & deposits paid','asset','Advances',50), ('1500','Fixed assets (equipment)','asset','Fixed assets',60),
  ('2000','Sinking fund','liability','Funds',10), ('2100','Repair & maintenance fund','liability','Funds',20), ('2200','Sundry creditors (vendors)','liability','Creditors',30),
  ('2300','Members – advance maintenance','liability','Advances received',40), ('2400','Deposits received (interior / move-in)','liability','Deposits',50),
  ('2500','TDS payable','liability','Duties & taxes',60), ('2600','GST payable','liability','Duties & taxes',70),
  ('3000','Income & expenditure account (surplus)','equity','Surplus',10)
) as l(code, name, grp, sub, sort)
where not exists (select 1 from public.acc_ledgers);
insert into public.acc_ledgers (code, name, grp, sub, sort)
select (case d.kind when 'income' then 4000 else 5000 end + d.sort)::text, d.name, d.kind, 'Department', d.sort
  from public.acc_depts d where d.ledger_id is null and not exists (select 1 from public.acc_ledgers l where l.name = d.name and l.grp = d.kind);
update public.acc_depts d set ledger_id = l.id from public.acc_ledgers l where d.ledger_id is null and l.name = d.name and l.grp = d.kind;

-- bank statement import (lines de-duplicated by date + amount + description + ref)
create or replace function public.acc_bank_import(p_bank uuid, p_rows jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare imp uuid := gen_random_uuid(); n int; tot int;
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  select count(*) into tot from jsonb_array_elements(p_rows);
  insert into public.acc_bank_lines (bank_id, txn_date, value_date, description, ref, debit, credit, balance, import_id, hash)
  select p_bank, (r->>'date')::date, nullif(r->>'value_date', '')::date, r->>'desc', nullif(r->>'ref', ''), coalesce((r->>'debit')::numeric, 0), coalesce((r->>'credit')::numeric, 0),
         nullif(r->>'balance', '')::numeric, imp,
         md5(p_bank::text || (r->>'date') || coalesce(r->>'desc', '') || coalesce(r->>'ref', '') || coalesce(r->>'debit', '0') || coalesce(r->>'credit', '0') || coalesce(r->>'balance', ''))
    from jsonb_array_elements(p_rows) r
  on conflict (hash) do nothing;
  get diagnostics n = row_count;
  return json_build_object('added', n, 'skipped', tot - n);
end $$;

-- match suggestions: paid bills (paid_on ± 7 days, same total) and money entries (same month, same amount)
create or replace function public.acc_bank_suggest(p_bank uuid) returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(x), '[]') from (
    select l.id line_id, 'bill' kind, b.id match_id, coalesce(h.icon, '') || ' ' || coalesce(h.name, 'Bill') || coalesce(' · ' || v.name, '') || coalesce(' · #' || b.bill_no, '') label, b.total_amount amount, b.paid_on d
      from public.acc_bank_lines l join public.bill_totals b on b.status = 'paid' and abs(b.total_amount - l.debit) < 1 and b.paid_on between l.txn_date - 7 and l.txn_date + 7
      left join public.bill_heads h on h.id = b.head_id left join public.bill_vendors v on v.id = b.vendor_id
     where l.bank_id = p_bank and l.status = 'open' and l.debit > 0
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'bill' and z.match_id = b.id)
    union all
    select l.id, 'actual', a.id, coalesce(d.icon, '') || ' ' || coalesce(d.name, '') || coalesce(' · ' || a.title, ''), a.amount, a.month
      from public.acc_bank_lines l join public.acc_actuals a on abs(a.amount - (l.credit + l.debit)) < 1 and date_trunc('month', l.txn_date)::date = a.month
       and ((a.kind = 'income' and l.credit > 0) or (a.kind = 'expense' and l.debit > 0))
      join public.acc_depts d on d.id = a.dept_id
     where l.bank_id = p_bank and l.status = 'open'
       and not exists (select 1 from public.acc_bank_lines z where z.match_kind = 'actual' and z.match_id = a.id)
  ) x
$$;

create or replace function public.acc_bank_set(p_line uuid, p_status text, p_kind text, p_match uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.has_module('accounts') then raise exception 'Only the committee can do this.' using hint = 'denied'; end if;
  if p_status not in ('open','matched','ignored','to_book') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  update public.acc_bank_lines set status = p_status, match_kind = case when p_status = 'matched' then p_kind end, match_id = case when p_status = 'matched' then p_match end,
         matched_by = auth.uid(), matched_at = now(), note = coalesce(nullif(p_note, ''), note) where id = p_line;
end $$;

do $$ declare f text; begin
  foreach f in array array['acc_bank_import(uuid,jsonb)','acc_bank_suggest(uuid)','acc_bank_set(uuid,text,text,uuid,text)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
