-- Chairman, 24/25-Dec-2026 — Phase 5: Maintenance billing, payments and accounts reports.
-- Decisions (24-Dec spec): MyGate stays the base (opening balance + monthly settling) and the app keeps its own ledger alongside; app payments settle a flat
-- once it is switched to app payments; cash vouchers by Accounts / billing admins; ₹100 per month penalty, no cap (slab / % options); oldest bill first, penalty last;
-- owner / tenant status set by the committee or asked by the owner; UPI + UTR now, payment gateway as an option.
-- Decisions (25-Dec): daily summary voucher into the books (Treasurer reviews); gateway built but switched off; society not GST-registered;
-- own bills from January 2027 with opening balance from the latest MyGate statement; pilot E-903 + committee members.

alter table public.app_modules drop constraint if exists app_modules_key_check;
alter table public.app_modules add constraint app_modules_key_check check (key in ('gate','accounts','evc','venue','noc','staff','notices','residents','shell','cshell','board','docs','helpdesk','mpay'));
insert into public.app_modules (key, enabled) values ('mpay', false) on conflict (key) do nothing;

-- ---------- settings ----------
create table if not exists public.mt_config (
  id int primary key default 1 check (id = 1),
  pilot_flats text[] not null default '{E-903}', pilot_all boolean not null default false,
  start_month date not null default '2027-01-01',
  due_day int not null default 10 check (due_day between 1 and 28), grace_days int not null default 0 check (grace_days between 0 and 30),
  penalty_mode text not null default 'flat' check (penalty_mode in ('flat','slab','pct')),
  penalty_amt numeric(10,2) not null default 100, penalty_slabs jsonb not null default '[100,200,300]', penalty_pct numeric(5,2) not null default 2,
  penalty_cap numeric(12,2),
  yearly_disc_pct numeric(5,2) not null default 5, disc_from text not null default '04-01', disc_to text not null default '04-30', disc_needs_clear boolean not null default true,
  gateway_on boolean not null default false, gateway_name text not null default 'Razorpay', gateway_fee_note text default 'About 2% gateway fee',
  invoice_seq jsonb not null default '{"maintenance":"MB","penalty":"PB","amenity":"AB","other":"OB","receipt":"RC"}',
  remind jsonb not null default '{"before":3,"on_due":true,"after":[5,15,30]}',
  mis_emails text[] not null default '{}', mis_day int not null default 5 check (mis_day between 1 and 28),
  app_settles_all boolean not null default false, app_settle_flats text[] not null default '{}',
  books_auto boolean not null default true, cash_ledger text not null default '1000',
  updated_at timestamptz, updated_by_name text
);
alter table public.mt_config enable row level security;
insert into public.mt_config (id) values (1) on conflict (id) do nothing;

create table if not exists public.mt_rates (
  id uuid primary key default gen_random_uuid(), unit_type text not null check (unit_type in ('2BHK','3BHK','SHOP')),
  occupancy text not null check (occupancy in ('owner','rented')), amount numeric(10,2) not null check (amount >= 0), from_month date not null,
  created_by_name text, created_at timestamptz not null default now(), unique (unit_type, occupancy, from_month)
);
alter table public.mt_rates enable row level security;
insert into public.mt_rates (unit_type, occupancy, amount, from_month) values
 ('2BHK','owner',1250,'2027-01-01'),('3BHK','owner',1450,'2027-01-01'),('2BHK','rented',1450,'2027-01-01'),('3BHK','rented',1650,'2027-01-01'),('SHOP','owner',700,'2027-01-01'),('SHOP','rented',700,'2027-01-01')
on conflict do nothing;

create table if not exists public.mt_overrides (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, amount numeric(10,2) not null check (amount >= 0),
  reason text not null check (length(trim(reason)) >= 5), from_month date not null, to_month date, by_name text, created_at timestamptz not null default now(), active boolean not null default true
);
alter table public.mt_overrides enable row level security;

-- non-member dues (shops billed separately, instructors, others)
create table if not exists public.mt_parties (
  id uuid primary key default gen_random_uuid(), name text not null check (length(trim(name)) >= 2), kind text not null default 'instructor' check (kind in ('shop','instructor','vendor','other')),
  mobile text, email text, amount numeric(10,2) not null default 0 check (amount >= 0), ledger_code text not null default '4110', bill_type text not null default 'other' check (bill_type in ('amenity','other')),
  note text, active boolean not null default true, created_at timestamptz not null default now(), by_name text
);
alter table public.mt_parties enable row level security;

create table if not exists public.mt_seq (kind text, fy text, n int not null default 0, primary key (kind, fy));
alter table public.mt_seq enable row level security;

-- the ledger: positive = the flat owes (bill, penalty, opening dues); negative = paid / credited (payment, credit, waiver, discount)
create table if not exists public.mt_entries (
  id uuid primary key default gen_random_uuid(),
  block text, flat text, party_id uuid references public.mt_parties(id),
  kind text not null check (kind in ('opening','bill','penalty','payment','credit','waiver','discount','reversal','refund')),
  month date, doc_no text, amount numeric(12,2) not null check (amount <> 0), mode text check (mode is null or mode in ('cash','cheque','upi','neft','mygate','gateway','adjust')),
  ref text, note text, paid_on date, source text not null default 'app' check (source in ('app','mygate','system')),
  reversal_of uuid references public.mt_entries(id), reversed boolean not null default false, intimation_id uuid,
  posted_voucher uuid, by_name text, created_by uuid default auth.uid(), created_at timestamptz not null default now(),
  check ((block is not null and flat is not null) or party_id is not null)
);
alter table public.mt_entries enable row level security;
create index if not exists mt_entries_unit on public.mt_entries (block, flat, created_at);
create index if not exists mt_entries_party on public.mt_entries (party_id) where party_id is not null;
create unique index if not exists mt_entries_bill_once on public.mt_entries (block, flat, month, kind) where kind in ('bill','penalty','opening') and not reversed and party_id is null;
create unique index if not exists mt_entries_party_bill_once on public.mt_entries (party_id, month) where kind = 'bill' and not reversed and party_id is not null;
create index if not exists mt_entries_day on public.mt_entries (created_at) where posted_voucher is null;

-- payment intimations from residents (UPI + UTR, cash, cheque, NEFT) and gateway orders
create table if not exists public.mt_intimations (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, amount numeric(12,2) not null check (amount > 0),
  mode text not null check (mode in ('upi','cash','cheque','neft','gateway')), ref text, paid_on date not null, photo_path text, note text,
  yearly boolean not null default false, months int,
  status text not null default 'pending' check (status in ('pending','verified','rejected','cancelled')),
  reason text, verified_by_name text, verified_at timestamptz, entry_id uuid, gateway_order text, gateway_payment text,
  by_user uuid default auth.uid(), by_name text, created_at timestamptz not null default now()
);
alter table public.mt_intimations enable row level security;
create unique index if not exists mt_intim_ref on public.mt_intimations (mode, upper(ref)) where ref is not null and status in ('pending','verified');

create table if not exists public.mt_occ_requests (
  id uuid primary key default gen_random_uuid(), block text not null, flat text not null, want text not null check (want in ('owner','rented','vacant')),
  note text, status text not null default 'pending' check (status in ('pending','approved','rejected')), by_name text, by_user uuid default auth.uid(),
  decided_by_name text, decided_at timestamptz, reason text, created_at timestamptz not null default now()
);
alter table public.mt_occ_requests enable row level security;

create table if not exists public.mt_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(), by uuid default auth.uid(), by_name text,
  block text, flat text, action text not null, note text
);
alter table public.mt_log enable row level security;
create table if not exists public.mt_reminders (
  id bigint generated always as identity primary key, block text, flat text, kind text not null, month date, amount numeric(12,2), at timestamptz not null default now(), by_name text
);
alter table public.mt_reminders enable row level security;
create unique index if not exists mt_rem_once on public.mt_reminders (block, flat, kind, month) where kind <> 'manual';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mpay', 'mpay', false, 5242880, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;

-- ---------- helpers ----------
create or replace function public.mt_role(p_level text) returns boolean language sql stable security definer set search_path = public as $$
  select case p_level
    when 'admin' then public.is_super_admin() or exists (select 1 from public.acl_assign a where a.user_id = auth.uid() and a.role_id in ('treasurer','chairman') and a.revoked_at is null
                                                          and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today()))
    when 'entry' then public.mt_role('admin') or public.has_permission('billing', 'edit', null) or public.has_permission('accounts', 'edit', null)
    else public.mt_role('entry') or public.can_view('billing') or public.can_view('accounts') or public.can_view('residents') end
$$;
create or replace function public.mt_name() returns text language sql stable security definer set search_path = public as $$ select coalesce(public.res_my_name(), 'Committee') $$;
create or replace function public.mt_next(p_kind text, p_at date default (now() at time zone 'Asia/Kolkata')::date) returns text language plpgsql security definer set search_path = public as $$
declare f text := public.hd_fy(p_at::timestamptz); n int; pre text := coalesce((select invoice_seq->>p_kind from public.mt_config where id = 1), upper(left(p_kind, 2)));
begin
  insert into public.mt_seq as s (kind, fy, n) values (p_kind, f, 1) on conflict on constraint mt_seq_pkey do update set n = s.n + 1 returning s.n into n;
  return 'SS/' || pre || '/' || f || '/' || lpad(n::text, 4, '0');
end $$;
create or replace function public.mt_month(p date default (now() at time zone 'Asia/Kolkata')::date) returns date language sql immutable as $$ select date_trunc('month', p)::date $$;
create or replace function public.mt_in_scope(p_block text, p_flat text) returns boolean language sql stable security definer set search_path = public as $$
  select c.pilot_all or public.acc_unit_key(p_block, p_flat) = any(c.pilot_flats)
      or exists (select 1 from public.res_people r join public.acl_assign a on a.user_id = r.user_id and a.revoked_at is null and a.start_on <= public.acl_today() and (a.end_on is null or a.end_on >= public.acl_today())
                  where r.block = p_block and r.flat = p_flat and r.status = 'active')
    from public.mt_config c where c.id = 1
$$;
create or replace function public.mt_my_units() returns table (block text, flat text, role text) language sql stable security definer set search_path = public as $$
  select m.block, m.flat, m.role from public.shell_my_units() m where public.mt_in_scope(m.block, m.flat)
$$;
create or replace function public.mt_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('mpay') and exists (select 1 from public.mt_my_units())
$$;
create or replace function public.mt_rate(p_block text, p_flat text, p_month date) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select o.amount from public.mt_overrides o where o.active and o.block = p_block and o.flat = p_flat and o.from_month <= p_month and (o.to_month is null or o.to_month >= p_month) order by o.from_month desc limit 1),
    (select r.amount from public.mt_rates r, public.society_flats s where s.block = p_block and s.flat = p_flat and r.unit_type = s.bhk
        and r.occupancy = case when s.status = 'rented' then 'rented' else 'owner' end and r.from_month <= p_month order by r.from_month desc limit 1), 0)
$$;
create or replace function public.mt_balance(p_block text, p_flat text) returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(sum(amount), 0) from public.mt_entries where block = p_block and flat = p_flat and party_id is null
$$;
create or replace function public.mt_log_add(p_block text, p_flat text, p_action text, p_note text) returns void language sql security definer set search_path = public as $$
  insert into public.mt_log (by_name, block, flat, action, note) values (public.mt_name(), p_block, p_flat, p_action, left(p_note, 500))
$$;
-- oldest bill first, penalty last; waivers reduce penalties first.
create or replace function public.mt_dues(p_block text, p_flat text) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare credit numeric; waive numeric; r record; take numeric; out jsonb := '[]'; oldest date; total numeric := 0;
begin
  select coalesce(-sum(e.amount) filter (where e.amount < 0 and e.kind <> 'waiver'), 0), coalesce(-sum(e.amount) filter (where e.kind = 'waiver'), 0) into credit, waive
    from public.mt_entries e where e.block = p_block and e.flat = p_flat and e.party_id is null;
  for r in select e.id, e.kind, e.month, e.doc_no, e.amount from public.mt_entries e
            where e.block = p_block and e.flat = p_flat and e.party_id is null and e.amount > 0
            order by (e.kind = 'penalty'), e.month nulls first, e.created_at loop
    take := 0;
    if r.kind = 'penalty' and waive > 0 then take := least(waive, r.amount); waive := waive - take; end if;
    if take < r.amount and credit > 0 then declare x numeric := least(credit, r.amount - take); begin credit := credit - x; take := take + x; end; end if;
    if r.amount - take > 0 then
      out := out || jsonb_build_array(jsonb_build_object('id', r.id, 'kind', r.kind, 'month', r.month, 'doc_no', r.doc_no, 'amount', r.amount, 'due', r.amount - take));
      total := total + r.amount - take;
      if r.kind <> 'penalty' and (oldest is null or coalesce(r.month, '1900-01-01') < oldest) then oldest := coalesce(r.month, '1900-01-01'); end if;
    end if;
  end loop;
  return jsonb_build_object('open', out, 'due', total, 'advance', credit + waive, 'oldest', oldest,
    'days', case when oldest is null then 0 else greatest(0, (now() at time zone 'Asia/Kolkata')::date - (oldest + ((select due_day from public.mt_config where id = 1) - 1)))::int end);
end $$;

-- ---------- billing ----------
create or replace function public.mt_units_in_scope() returns table (block text, flat text) language sql stable security definer set search_path = public as $$
  select s.block, s.flat from public.society_flats s where public.mt_in_scope(s.block, s.flat) order by s.block, s.flat
$$;
create or replace function public.mt_generate(p_month date, p_post boolean) returns json language plpgsql security definer set search_path = public as $$
declare m date := public.mt_month(p_month); cfg public.mt_config; u record; amt numeric; rows jsonb := '[]'; n int := 0; tot numeric := 0; pt record;
begin
  if not public.mt_role('admin') then raise exception 'Only the Treasurer, Chairman or super admin can generate bills.' using hint = 'denied'; end if;
  select * into cfg from public.mt_config where id = 1;
  if m < cfg.start_month then raise exception 'Bills start from %. Choose that month or later.', to_char(cfg.start_month, 'Mon YYYY') using hint = 'mpMonth'; end if;
  if m > public.mt_month() + interval '1 month' then raise exception 'You can bill up to next month only.' using hint = 'mpMonth'; end if;
  for u in select * from public.mt_units_in_scope() loop
    continue when exists (select 1 from public.mt_entries e where e.block = u.block and e.flat = u.flat and e.month = m and e.kind = 'bill' and not e.reversed);
    amt := public.mt_rate(u.block, u.flat, m);
    continue when amt <= 0;
    rows := rows || jsonb_build_array(jsonb_build_object('unit', public.acc_unit_key(u.block, u.flat), 'amount', amt, 'type', (select bhk || ' ' || status from public.society_flats s where s.block = u.block and s.flat = u.flat)));
    tot := tot + amt; n := n + 1;
    if p_post then
      insert into public.mt_entries (block, flat, kind, month, doc_no, amount, note, source, by_name)
      values (u.block, u.flat, 'bill', m, public.mt_next('maintenance', m), amt, 'Maintenance ' || to_char(m, 'Mon YYYY'), 'system', public.mt_name());
    end if;
  end loop;
  for pt in select * from public.mt_parties where active and amount > 0 loop
    continue when exists (select 1 from public.mt_entries e where e.party_id = pt.id and e.month = m and e.kind = 'bill' and not e.reversed);
    rows := rows || jsonb_build_array(jsonb_build_object('unit', pt.name, 'amount', pt.amount, 'type', pt.kind));
    tot := tot + pt.amount; n := n + 1;
    if p_post then
      insert into public.mt_entries (party_id, kind, month, doc_no, amount, note, source, by_name)
      values (pt.id, 'bill', m, public.mt_next(pt.bill_type, m), pt.amount, pt.name || ' – ' || to_char(m, 'Mon YYYY'), 'system', public.mt_name());
    end if;
  end loop;
  if p_post then perform public.mt_log_add(null, null, 'bills generated', format('%s · %s bills · ₹%s', to_char(m, 'Mon YYYY'), n, tot)); end if;
  return json_build_object('month', m, 'count', n, 'total', tot, 'posted', p_post, 'rows', rows);
end $$;

-- opening balance from the latest MyGate statement before the start month (once per flat)
create or replace function public.mt_opening(p_post boolean) returns json language plpgsql security definer set search_path = public as $$
declare cfg public.mt_config; u record; d jsonb; amt numeric; rows jsonb := '[]'; n int := 0; up uuid;
begin
  if not public.mt_role('admin') then raise exception 'Only the Treasurer, Chairman or super admin can do this.' using hint = 'denied'; end if;
  select * into cfg from public.mt_config where id = 1;
  for u in select * from public.mt_units_in_scope() loop
    continue when exists (select 1 from public.mt_entries e where e.block = u.block and e.flat = u.flat and e.kind = 'opening' and not e.reversed);
    d := public.notice_dues(u.block, u.flat); amt := coalesce((d->>'out')::numeric, 0);
    rows := rows || jsonb_build_array(jsonb_build_object('unit', public.acc_unit_key(u.block, u.flat), 'amount', amt, 'statement', d->>'month'));
    n := n + 1;
    if p_post and amt <> 0 then
      insert into public.mt_entries (block, flat, kind, month, doc_no, amount, note, source, by_name)
      values (u.block, u.flat, case when amt > 0 then 'opening' else 'credit' end, (d->>'month')::date, null, amt,
              'Opening balance from the maintenance statement ' || coalesce(to_char((d->>'month')::date, 'Mon YYYY'), ''), 'mygate', public.mt_name());
    end if;
  end loop;
  if p_post then perform public.mt_log_add(null, null, 'opening balances', n || ' flats'); end if;
  return json_build_object('count', n, 'rows', rows, 'posted', p_post);
end $$;

-- penalty once a month after the due date (+ grace) while a bill is unpaid; waiver / reversal by admin only
create or replace function public.mt_penalty_tick() returns int language plpgsql security definer set search_path = public as $$
declare cfg public.mt_config; u record; d jsonb; m date := public.mt_month(); amt numeric; n int := 0; months int;
begin
  if not public.mod_on('mpay') then return 0; end if;
  select * into cfg from public.mt_config where id = 1;
  if (now() at time zone 'Asia/Kolkata')::date < m + (cfg.due_day + cfg.grace_days) then return 0; end if;
  for u in select * from public.mt_units_in_scope() loop
    continue when exists (select 1 from public.mt_entries e where e.block = u.block and e.flat = u.flat and e.month = m and e.kind = 'penalty' and not e.reversed);
    d := public.mt_dues(u.block, u.flat);
    continue when coalesce((d->>'due')::numeric, 0) <= 0 or (d->>'oldest') is null or (d->>'oldest')::date > m;
    months := greatest(1, (extract(year from age(m, (d->>'oldest')::date)) * 12 + extract(month from age(m, (d->>'oldest')::date)))::int + 1);
    amt := case cfg.penalty_mode when 'flat' then cfg.penalty_amt
             when 'slab' then coalesce((cfg.penalty_slabs->>(least(months, jsonb_array_length(cfg.penalty_slabs)) - 1))::numeric, cfg.penalty_amt)
             else round((d->>'due')::numeric * cfg.penalty_pct / 100, 0) end;
    if cfg.penalty_cap is not null then
      amt := least(amt, greatest(0, cfg.penalty_cap - coalesce((select sum(amount) from public.mt_entries e where e.block = u.block and e.flat = u.flat and e.kind = 'penalty' and not e.reversed), 0)));
    end if;
    continue when amt <= 0;
    insert into public.mt_entries (block, flat, kind, month, doc_no, amount, note, source, by_name)
    values (u.block, u.flat, 'penalty', m, public.mt_next('penalty', m), amt, format('Late payment penalty %s (rule 1.1)', to_char(m, 'Mon YYYY')), 'system', 'System');
    n := n + 1;
  end loop;
  return n;
end $$;

-- ---------- payments ----------
create or replace function public.mt_receipt(p_block text, p_flat text, p_party uuid, p_amount numeric, p_mode text, p_ref text, p_paid_on date, p_note text, p_intim uuid default null) returns public.mt_entries
language plpgsql security definer set search_path = public as $$
declare e public.mt_entries;
begin
  insert into public.mt_entries (block, flat, party_id, kind, doc_no, amount, mode, ref, note, paid_on, source, intimation_id, by_name)
  values (p_block, p_flat, p_party, 'payment', public.mt_next('receipt', p_paid_on), -abs(p_amount), p_mode, nullif(trim(p_ref), ''), nullif(trim(p_note), ''), p_paid_on, case when p_mode = 'mygate' then 'mygate' else 'app' end, p_intim, public.mt_name())
  returning * into e;
  if p_block is not null then
    perform public.gate_push(p_block, p_flat, public.gate_unit_users(p_block, p_flat), '🧾 Payment received ₹' || to_char(abs(p_amount), 'FM99,99,999'),
            'Receipt ' || e.doc_no || ' · balance ₹' || to_char(greatest(public.mt_balance(p_block, p_flat), 0), 'FM99,99,999'), '🧾 ચુકવણી મળી ₹' || to_char(abs(p_amount), 'FM99,99,999'), 'રસીદ ' || e.doc_no, 'mp-' || e.id, 'events.html?app=pay');
  end if;
  return e;
end $$;

create or replace function public.mt_cash_voucher(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; u text := upper(trim(coalesce(p->>'unit', ''))); b text; f text; pid uuid := nullif(p->>'party_id', '')::uuid; amt numeric := (p->>'amount')::numeric; e public.mt_entries; d date := coalesce((p->>'paid_on')::date, (now() at time zone 'Asia/Kolkata')::date);
begin
  if not public.mt_role('entry') then raise exception 'Only admins with Accounts / Billing access can enter payments.' using hint = 'denied'; end if;
  if pid is null then
    b := (public.res_split(u))[1]; f := (public.res_split(u))[2];
    if not public.res_unit_ok(b, f) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Write the flat like E-903 (or choose a non-member party).')); end if;
  elsif not exists (select 1 from public.mt_parties where id = pid) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Party not found.')); end if;
  if amt is null or amt <= 0 or amt > 1000000 or amt <> round(amt, 2) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Enter the amount received (₹1 to ₹10,00,000).')); end if;
  if coalesce(p->>'mode', '') not in ('cash','cheque','upi','neft') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'mode', 'm', 'Choose how it was paid.')); end if;
  if p->>'mode' in ('cheque','upi','neft') and length(trim(coalesce(p->>'ref', ''))) < 4 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'ref', 'm', 'Write the cheque / UTR / reference number.')); end if;
  if p->>'mode' = 'cash' and length(trim(coalesce(p->>'ref', ''))) < 1 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'ref', 'm', 'Write the cash voucher / book receipt number.')); end if;
  if d > (now() at time zone 'Asia/Kolkata')::date or d < (now() at time zone 'Asia/Kolkata')::date - 120 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'paid_on', 'm', 'Date must be within the last 120 days and not in the future.')); end if;
  if length(trim(coalesce(p->>'received_by', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'received_by', 'm', 'Write who received the payment.')); end if;
  if p->>'mode' in ('cheque','upi','neft') and exists (select 1 from public.mt_entries x where x.kind = 'payment' and not x.reversed and x.mode = p->>'mode' and upper(x.ref) = upper(trim(p->>'ref'))) then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'ref', 'm', 'This reference number is already recorded. Check for a duplicate.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  e := public.mt_receipt(b, f, pid, amt, p->>'mode', p->>'ref', d, 'Received by ' || trim(p->>'received_by') || coalesce(' · ' || nullif(trim(p->>'note'), ''), ''));
  perform public.mt_log_add(b, f, 'payment entered', format('%s ₹%s %s %s', e.doc_no, amt, p->>'mode', coalesce(p->>'ref', '')));
  return json_build_object('id', e.id, 'receipt', e.doc_no, 'balance', case when b is null then null else public.mt_balance(b, f) end);
end $$;

-- residents tell the society they paid (UPI + UTR, cash, cheque, NEFT with a photo); the Treasurer verifies
create or replace function public.mt_intimate(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; u text := upper(coalesce(p->>'unit', '')); b text; f text; x public.mt_intimations; amt numeric := (p->>'amount')::numeric; d date := (p->>'paid_on')::date;
begin
  select m.block, m.flat into b, f from public.mt_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null or not public.mod_on('mpay') then raise exception 'Payments in the app are being tested with a few flats right now.' using hint = 'mpPilot'; end if;
  if amt is null or amt <= 0 or amt > 500000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Enter the amount you paid.')); end if;
  if coalesce(p->>'mode', '') not in ('upi','cash','cheque','neft') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'mode', 'm', 'Choose how you paid.')); end if;
  if p->>'mode' = 'upi' and coalesce(regexp_replace(p->>'ref', '\s', '', 'g'), '') !~ '^[0-9]{12}$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'ref', 'm', 'UPI reference (UTR) is the 12-digit number in your UPI app.')); end if;
  if p->>'mode' in ('cheque','neft') and length(trim(coalesce(p->>'ref', ''))) < 4 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'ref', 'm', 'Write the cheque or NEFT reference number.')); end if;
  if p->>'mode' in ('cash','cheque') and coalesce(p->>'photo', '') = '' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'photo', 'm', 'Add a photo of the receipt or cheque.')); end if;
  if d is null or d > (now() at time zone 'Asia/Kolkata')::date or d < (now() at time zone 'Asia/Kolkata')::date - 60 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'paid_on', 'm', 'Date of payment (within the last 60 days).')); end if;
  if coalesce(p->>'ref', '') <> '' and exists (select 1 from public.mt_intimations i where i.mode = p->>'mode' and upper(i.ref) = upper(regexp_replace(p->>'ref', '\s', '', 'g')) and i.status in ('pending','verified')) then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'ref', 'm', 'This reference is already sent. Please wait for the Treasurer to confirm it.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  insert into public.mt_intimations (block, flat, amount, mode, ref, paid_on, photo_path, note, yearly, months, by_name)
  values (b, f, amt, p->>'mode', nullif(regexp_replace(coalesce(p->>'ref', ''), '\s', '', 'g'), ''), d, nullif(p->>'photo', ''), nullif(trim(p->>'note'), ''), coalesce((p->>'yearly')::boolean, false), (p->>'months')::int, public.mt_name())
  returning * into x;
  perform public.gate_push(b, f, array(select distinct a.user_id from public.acl_assign a where a.role_id in ('treasurer','super') and a.revoked_at is null) || public.gate_supers(),
          '💳 Payment to confirm – ' || b || '-' || f, format('₹%s by %s%s', amt, x.mode, coalesce(' · ' || x.ref, '')), '💳 ચુકવણી ખાતરી કરો', format('₹%s', amt), 'mp-int-' || x.id, 'admin.html');
  return json_build_object('id', x.id, 'status', x.status);
end $$;

create or replace function public.mt_verify(p_id uuid, p_ok boolean, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare x public.mt_intimations; e public.mt_entries; disc numeric; y jsonb;
begin
  if not public.mt_role('entry') then raise exception 'Only the Treasurer or Accounts admins can confirm payments.' using hint = 'denied'; end if;
  select * into x from public.mt_intimations where id = p_id for update;
  if x.id is null or x.status <> 'pending' then raise exception 'This payment is already decided.' using hint = 'mpGone'; end if;
  if not p_ok then
    if length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Write the reason (at least 5 letters), e.g. "UTR not found in the bank statement".' using hint = 'mpReason'; end if;
    update public.mt_intimations set status = 'rejected', reason = trim(p_reason), verified_by_name = public.mt_name(), verified_at = now() where id = p_id;
    perform public.gate_push(x.block, x.flat, public.gate_unit_users(x.block, x.flat), '❌ Payment not confirmed', trim(p_reason), '❌ ચુકવણી પુષ્ટિ નહીં', trim(p_reason), 'mp-int-' || x.id, 'events.html?app=pay');
    perform public.mt_log_add(x.block, x.flat, 'payment rejected', format('₹%s %s – %s', x.amount, coalesce(x.ref, ''), trim(p_reason)));
    return json_build_object('status', 'rejected');
  end if;
  if x.yearly then y := public.mt_yearly_quote(x.block, x.flat, x.paid_on); end if;
  e := public.mt_receipt(x.block, x.flat, null, x.amount, x.mode, x.ref, x.paid_on, 'Confirmed by ' || public.mt_name() || case when x.yearly then ' · yearly payment' else '' end, x.id);
  if x.yearly then
    disc := coalesce((y->>'discount')::numeric, 0);
    -- discount only inside the window and when the payment covers the full year (plus any dues, if the rule asks for clear dues)
    if disc > 0 and coalesce((y->>'eligible')::boolean, false)
       and x.amount >= (case when coalesce((y->>'needs_clear')::boolean, true) then (y->>'pay')::numeric else (y->>'gross')::numeric - disc end) then
      insert into public.mt_entries (block, flat, kind, doc_no, amount, note, source, by_name) values (x.block, x.flat, 'discount', null, -disc, format('Yearly payment discount %s%%', y->>'pct'), 'app', public.mt_name());
    end if;
  end if;
  update public.mt_intimations set status = 'verified', verified_by_name = public.mt_name(), verified_at = now(), entry_id = e.id where id = p_id;
  perform public.mt_log_add(x.block, x.flat, 'payment confirmed', format('%s ₹%s %s', e.doc_no, x.amount, coalesce(x.ref, '')));
  return json_build_object('status', 'verified', 'receipt', e.doc_no);
end $$;

-- yearly payment quote: 12 months at the current rate less the discount, only inside the window (and with no dues if set)
create or replace function public.mt_yearly_quote(p_block text, p_flat text, p_on date default (now() at time zone 'Asia/Kolkata')::date) returns jsonb language plpgsql stable security definer set search_path = public as $$
declare cfg public.mt_config; fyb date; rate numeric; months int; gross numeric; disc numeric; inwin boolean; due numeric;
begin
  select * into cfg from public.mt_config where id = 1;
  fyb := make_date(extract(year from p_on - interval '3 months')::int, 4, 1);
  inwin := to_char(p_on, 'MM-DD') between cfg.disc_from and cfg.disc_to;
  months := greatest(1, 12 - ((extract(year from age(public.mt_month(p_on), fyb)) * 12 + extract(month from age(public.mt_month(p_on), fyb)))::int));
  rate := public.mt_rate(p_block, p_flat, greatest(public.mt_month(p_on), cfg.start_month));
  gross := rate * months; disc := round(gross * cfg.yearly_disc_pct / 100, 0);
  due := greatest(public.mt_balance(p_block, p_flat), 0);
  return jsonb_build_object('open', inwin, 'months', months, 'rate', rate, 'gross', gross, 'pct', cfg.yearly_disc_pct, 'discount', disc, 'pay', gross - disc + due, 'dues', due,
    'eligible', inwin and cfg.yearly_disc_pct > 0, 'needs_clear', cfg.disc_needs_clear, 'window', cfg.disc_from || ' to ' || cfg.disc_to);
end $$;

create or replace function public.mt_adjust(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(trim(coalesce(p->>'unit', ''))); b text; f text; k text := p->>'kind'; amt numeric := (p->>'amount')::numeric; e public.mt_entries; t public.mt_entries; bad jsonb := '[]';
begin
  if not public.mt_role('admin') then raise exception 'Only the Treasurer, Chairman or super admin can waive, credit or reverse.' using hint = 'denied'; end if;
  if k = 'reverse' then
    select * into t from public.mt_entries where id = (p->>'entry_id')::uuid for update;
    if t.id is null or t.reversed or t.kind = 'reversal' then raise exception 'This entry cannot be reversed.' using hint = 'mpGone'; end if;
    if length(trim(coalesce(p->>'reason', ''))) < 5 then raise exception 'Write the reason for the reversal (at least 5 letters).' using hint = 'bFields', detail = '[{"f":"reason","m":"Write the reason (at least 5 letters)."}]'; end if;
    update public.mt_entries set reversed = true where id = t.id;
    insert into public.mt_entries (block, flat, party_id, kind, month, amount, note, reversal_of, reversed, source, by_name)
    values (t.block, t.flat, t.party_id, 'reversal', t.month, -t.amount, 'Reversal of ' || coalesce(t.doc_no, t.kind) || ': ' || trim(p->>'reason'), t.id, true, 'app', public.mt_name()) returning * into e;
    perform public.mt_log_add(t.block, t.flat, 'reversed', coalesce(t.doc_no, t.kind) || ' – ' || trim(p->>'reason'));
    return json_build_object('id', e.id);
  end if;
  b := (public.res_split(u))[1]; f := (public.res_split(u))[2];
  if not public.res_unit_ok(b, f) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Write the flat like E-903.')); end if;
  if coalesce(k, '') not in ('waiver','credit','refund') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose waiver, credit or refund.')); end if;
  if amt is null or amt <= 0 or amt > 1000000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Enter the amount.')); end if;
  if length(trim(coalesce(p->>'reason', ''))) < 5 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'reason', 'm', 'Write the reason (at least 5 letters).')); end if;
  if k = 'waiver' and amt > coalesce((select sum(amount) from public.mt_entries where block = b and flat = f and kind = 'penalty' and not reversed), 0)
                         + coalesce((select sum(amount) from public.mt_entries where block = b and flat = f and kind = 'waiver'), 0) then
    bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'A waiver can be up to the penalties charged and not yet waived.')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  insert into public.mt_entries (block, flat, kind, amount, note, source, mode, by_name)
  values (b, f, k, case when k = 'refund' then amt else -amt end, initcap(k) || ': ' || trim(p->>'reason'), 'app', case when k = 'refund' then 'adjust' end, public.mt_name()) returning * into e;
  perform public.mt_log_add(b, f, k, format('₹%s – %s', amt, trim(p->>'reason')));
  return json_build_object('id', e.id, 'balance', public.mt_balance(b, f));
end $$;

-- ---------- owner / tenant status ----------
create or replace function public.mt_occ_request(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(coalesce(p->>'unit', '')); b text; f text; x public.mt_occ_requests;
begin
  select m.block, m.flat into b, f from public.mt_my_units() m where (public.acc_unit_key(m.block, m.flat) = u or u = '') and m.role = 'owner' limit 1;
  if b is null then raise exception 'Only an owner of the flat can ask to change its status.' using hint = 'denied'; end if;
  if coalesce(p->>'want', '') not in ('owner','rented','vacant') then raise exception 'Choose: we live here, rented out, or vacant.' using hint = 'bFields', detail = '[{"f":"want","m":"Choose the status."}]'; end if;
  if p->>'want' = (select case when s.status in ('owner','rented','vacant') then s.status else 'owner' end from public.society_flats s where s.block = b and s.flat = f) then
    raise exception 'The flat already has this status.' using hint = 'bFields', detail = '[{"f":"want","m":"The flat already has this status. Choose a different one."}]'; end if;
  if exists (select 1 from public.mt_occ_requests where block = b and flat = f and status = 'pending') then raise exception 'A request is already waiting for the committee.' using hint = 'mpDup'; end if;
  insert into public.mt_occ_requests (block, flat, want, note, by_name) values (b, f, p->>'want', nullif(trim(p->>'note'), ''), public.mt_name()) returning * into x;
  return json_build_object('id', x.id, 'status', x.status);
end $$;
create or replace function public.mt_occ_decide(p_id uuid, p_ok boolean, p_reason text) returns json language plpgsql security definer set search_path = public as $$
declare x public.mt_occ_requests;
begin
  select * into x from public.mt_occ_requests where id = p_id for update;
  if x.id is null or x.status <> 'pending' then raise exception 'Already decided.' using hint = 'mpGone'; end if;
  if not (public.mt_role('admin') or public.has_permission('residents', 'approve', x.block)) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if not p_ok and length(trim(coalesce(p_reason, ''))) < 5 then raise exception 'Write the reason.' using hint = 'mpReason'; end if;
  update public.mt_occ_requests set status = case when p_ok then 'approved' else 'rejected' end, decided_by_name = public.mt_name(), decided_at = now(), reason = nullif(trim(p_reason), '') where id = p_id;
  if p_ok then update public.society_flats set status = x.want, updated_at = now(), updated_by_name = public.mt_name() where block = x.block and flat = x.flat; end if;
  perform public.mt_log_add(x.block, x.flat, 'status ' || case when p_ok then 'approved' else 'rejected' end, x.want || coalesce(' – ' || p_reason, ''));
  return json_build_object('status', case when p_ok then 'approved' else 'rejected' end);
end $$;

-- ---------- MyGate statement: compare and settle ----------
create or replace function public.mt_app_settles(p_block text, p_flat text) returns boolean language sql stable security definer set search_path = public as $$
  select c.app_settles_all or public.acc_unit_key(p_block, p_flat) = any(c.app_settle_flats) from public.mt_config c where c.id = 1
$$;
create or replace function public.mt_mygate_sync(p_upload uuid, p_post boolean) returns json language plpgsql security definer set search_path = public as $$
declare up public.acc_maint_uploads; r record; app numeric; amt numeric; rows jsonb := '[]'; n int := 0; review int := 0;
begin
  if not public.mt_role('admin') then raise exception 'Only the Treasurer, Chairman or super admin can do this.' using hint = 'denied'; end if;
  select * into up from public.acc_maint_uploads where id = p_upload and not replaced;
  if up.id is null then raise exception 'Choose an uploaded maintenance statement.' using hint = 'mpUpload'; end if;
  if up.month < (select start_month from public.mt_config where id = 1) then raise exception 'This statement is before the app''s billing start; it was used for the opening balance.' using hint = 'mpUpload'; end if;
  for r in select x.block, x.flat, x.received, x.outstanding from public.acc_maint_rows x where x.upload_id = up.id and public.mt_in_scope(upper(x.block), ltrim(regexp_replace(x.flat, '^[A-Za-z]+[- ]?', ''), '0')) loop
    -- app payments already recorded in that month are not counted twice
    app := coalesce((select -sum(e.amount) from public.mt_entries e where e.block = upper(r.block) and e.flat = ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0') and e.kind = 'payment' and not e.reversed
                       and e.mode <> 'mygate' and e.paid_on >= up.month and e.paid_on < up.month + interval '1 month'), 0);
    amt := coalesce(r.received, 0) - app;
    continue when exists (select 1 from public.mt_entries e where e.block = upper(r.block) and e.flat = ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0') and e.mode = 'mygate' and e.ref = 'MG-' || up.id);
    rows := rows || jsonb_build_array(jsonb_build_object('unit', upper(r.block) || '-' || ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0'), 'mygate_received', r.received, 'app_received', app, 'apply', greatest(amt, 0),
              'review', amt < 0, 'app_settles', public.mt_app_settles(upper(r.block), ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0')),
              'mygate_out', r.outstanding, 'app_balance', public.mt_balance(upper(r.block), ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0'))));
    if amt < 0 then review := review + 1; end if;
    if p_post and amt > 0 and not public.mt_app_settles(upper(r.block), ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0')) then
      perform public.mt_receipt(upper(r.block), ltrim(regexp_replace(r.flat, '^[A-Za-z]+[- ]?', ''), '0'), null, amt, 'mygate', 'MG-' || up.id, (up.month + interval '1 month' - interval '1 day')::date, 'Paid as per the maintenance statement of ' || to_char(up.month, 'Mon YYYY'));
      n := n + 1;
    end if;
  end loop;
  if p_post then perform public.mt_log_add(null, null, 'mygate settled', format('%s · %s flats', to_char(up.month, 'Mon YYYY'), n)); end if;
  return json_build_object('month', up.month, 'rows', rows, 'applied', n, 'review', review, 'posted', p_post);
end $$;

-- ---------- daily summary voucher into the books ----------
create or replace function public.mt_post_books(p_day date) returns json language plpgsql security definer set search_path = public as $$
-- Every entry moves "Members maintenance receivable" (1200) by its amount; the other side goes to the entry's own account.
-- Opening balances and payments that came through MyGate are left out: they are already in the books through the bank statement.
declare cfg public.mt_config; ids uuid[]; lines jsonb := '[]'; net numeric; r record; v public.acc_vouchers;
begin
  if not (public.mt_role('admin') or auth.uid() is null) then raise exception 'Only the Treasurer, Chairman or super admin can post to the books.' using hint = 'denied'; end if;
  select * into cfg from public.mt_config where id = 1;
  ids := array(select e.id from public.mt_entries e where e.posted_voucher is null and (e.created_at at time zone 'Asia/Kolkata')::date = p_day
                 and e.kind <> 'opening' and coalesce(e.mode, '') <> 'mygate'
                 and not (e.kind = 'reversal' and exists (select 1 from public.mt_entries o where o.id = e.reversal_of and (o.kind = 'opening' or coalesce(o.mode, '') = 'mygate'))));
  if coalesce(cardinality(ids), 0) = 0 then return json_build_object('posted', false, 'reason', 'Nothing to post for ' || to_char(p_day, 'DD-Mon-YYYY')); end if;
  for r in
    with x as (
      select e.amount, coalesce(o.kind, e.kind) k, coalesce(o.mode, e.mode) m, coalesce(o.party_id, e.party_id) pid, s.bhk
        from public.mt_entries e left join public.mt_entries o on o.id = e.reversal_of
        left join public.society_flats s on s.block = e.block and s.flat = e.flat where e.id = any(ids))
    select case when k = 'bill' and pid is not null then public.acc_lg((select ledger_code from public.mt_parties p where p.id = pid))
                when k in ('bill','discount') then public.acc_lg(case when bhk = 'SHOP' then '4020' else '4010' end)
                when k in ('penalty','waiver') then public.acc_lg('4030')
                when k = 'payment' and m = 'cash' then public.acc_lg(cfg.cash_ledger)
                when k in ('payment','refund') then public.acc_default_bank()
                else public.acc_lg('4110') end ledger, sum(amount) amt
      from x group by 1 loop
    continue when r.amt = 0;
    lines := lines || jsonb_build_array(jsonb_build_object('ledger_id', r.ledger, 'dr', greatest(-r.amt, 0), 'cr', greatest(r.amt, 0)));
  end loop;
  net := (select coalesce(sum(amount), 0) from public.mt_entries where id = any(ids));
  if net <> 0 then lines := lines || jsonb_build_array(jsonb_build_object('ledger_id', public.acc_lg('1200'), 'dr', greatest(net, 0), 'cr', greatest(-net, 0), 'note', 'Members – bills less receipts')); end if;
  if jsonb_array_length(lines) = 0 then
    update public.mt_entries set posted_voucher = '00000000-0000-0000-0000-000000000000' where id = any(ids);
    return json_build_object('posted', false, 'reason', 'Entries cancel out; nothing to post');
  end if;
  v := public.acc_new_voucher('journal', p_day, 'Maintenance bills & collections – daily summary ' || to_char(p_day, 'DD-Mon-YYYY'), 'Members', 'MP-' || to_char(p_day, 'YYYYMMDD'), null, null, lines, null, null, 'mp-books-' || p_day || '-' || md5(array_to_string(ids, ',')));
  update public.mt_entries set posted_voucher = v.id where id = any(ids);
  perform public.mt_log_add(null, null, 'books posted', v.vno || ' · ' || cardinality(ids) || ' entries');
  return json_build_object('posted', true, 'voucher', v.vno, 'voucher_id', v.id, 'entries', cardinality(ids));
end $$;
create or replace function public.mt_books_tick() returns json language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Kolkata')::date - 1; r json;
begin
  if not public.mod_on('mpay') or not (select books_auto from public.mt_config where id = 1) then return null; end if;
  begin r := public.mt_post_books(d); exception when others then r := json_build_object('error', sqlerrm); end;
  return r;
end $$;

-- ---------- reminders ----------
create or replace function public.mt_remind_tick() returns int language plpgsql security definer set search_path = public as $$
declare cfg public.mt_config; u record; d jsonb; today date := (now() at time zone 'Asia/Kolkata')::date; m date := public.mt_month(); due date; k text; n int := 0; x int;
begin
  if not public.mod_on('mpay') then return 0; end if;
  select * into cfg from public.mt_config where id = 1; due := m + (cfg.due_day - 1);
  k := case when today = due - coalesce((cfg.remind->>'before')::int, 3) then 'before' when today = due and coalesce((cfg.remind->>'on_due')::boolean, true) then 'on_due' else null end;
  if k is null then
    for x in select jsonb_array_elements_text(coalesce(cfg.remind->'after', '[]'))::int loop if today = due + x then k := 'after_' || x; end if; end loop;
  end if;
  if k is null then return 0; end if;
  for u in select * from public.mt_units_in_scope() loop
    d := public.mt_dues(u.block, u.flat);
    continue when coalesce((d->>'due')::numeric, 0) <= 0;
    begin insert into public.mt_reminders (block, flat, kind, month, amount, by_name) values (u.block, u.flat, k, m, (d->>'due')::numeric, 'System'); exception when unique_violation then continue; end;
    perform public.gate_push(u.block, u.flat, public.gate_unit_users(u.block, u.flat), '💳 Maintenance due ₹' || to_char((d->>'due')::numeric, 'FM99,99,999'),
            case when k = 'before' then 'Due on ' || to_char(due, 'DD Mon') || '. Pay in the app to avoid the late fee.' when k = 'on_due' then 'Due today. Late fee from tomorrow.' else 'Overdue. Please pay to stop further late fees.' end,
            '💳 મેઇન્ટેનન્સ બાકી ₹' || to_char((d->>'due')::numeric, 'FM99,99,999'), 'એપમાં ચૂકવો.', 'mp-rem-' || u.block || u.flat || k, 'events.html?app=pay');
    n := n + 1;
  end loop;
  return n;
end $$;
create or replace function public.mt_remind_now(p_units text[]) returns json language plpgsql security definer set search_path = public as $$
declare u text; b text; f text; d jsonb; n int := 0;
begin
  if not public.mt_role('entry') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  foreach u in array coalesce(p_units, '{}') loop
    b := (public.res_split(upper(u)))[1]; f := (public.res_split(upper(u)))[2]; continue when not public.res_unit_ok(b, f);
    d := public.mt_dues(b, f); continue when coalesce((d->>'due')::numeric, 0) <= 0;
    insert into public.mt_reminders (block, flat, kind, month, amount, by_name) values (b, f, 'manual', public.mt_month(), (d->>'due')::numeric, public.mt_name());
    perform public.gate_push(b, f, public.gate_unit_users(b, f), '💳 Maintenance due ₹' || to_char((d->>'due')::numeric, 'FM99,99,999'), 'Reminder from the committee. Please pay in the app or at the office.', '💳 મેઇન્ટેનન્સ બાકી', 'કમિટી તરફથી યાદ અપાવવું.', 'mp-rem-' || b || f || 'manual' || extract(epoch from now())::int, 'events.html?app=pay');
    n := n + 1;
  end loop;
  return json_build_object('sent', n);
end $$;

-- ---------- residents ----------
create or replace function public.mt_res_home() returns json language plpgsql stable security definer set search_path = public as $$
declare cfg public.mt_config;
begin
  if not public.mt_pilot() then return json_build_object('pilot_ok', false); end if;
  select * into cfg from public.mt_config where id = 1;
  return json_build_object('pilot_ok', true, 'server_now', now(),
    'pay', (select json_build_object('upi', p.pay_upi, 'name', p.pay_name, 'note', p.pay_note) from public.pay_config p limit 1),
    'gateway_on', cfg.gateway_on, 'gateway_name', cfg.gateway_name, 'gateway_note', cfg.gateway_fee_note, 'due_day', cfg.due_day,
    'units', (select coalesce(json_agg(json_build_object('unit', public.acc_unit_key(m.block, m.flat), 'role', m.role, 'balance', public.mt_balance(m.block, m.flat), 'dues', public.mt_dues(m.block, m.flat),
                 'rate', public.mt_rate(m.block, m.flat, public.mt_month()), 'status', (select s.status from public.society_flats s where s.block = m.block and s.flat = m.flat),
                 'yearly', public.mt_yearly_quote(m.block, m.flat),
                 'entries', (select coalesce(json_agg(json_build_object('id', e.id, 'kind', e.kind, 'month', e.month, 'doc_no', e.doc_no, 'amount', e.amount, 'mode', e.mode, 'ref', e.ref, 'note', e.note, 'at', e.created_at, 'paid_on', e.paid_on, 'reversed', e.reversed) order by e.created_at desc), '[]')
                             from public.mt_entries e where e.block = m.block and e.flat = m.flat and e.party_id is null),
                 'intimations', (select coalesce(json_agg(row_to_json(i) order by i.created_at desc), '[]') from public.mt_intimations i where i.block = m.block and i.flat = m.flat and i.created_at > now() - interval '120 days'),
                 'occ', (select row_to_json(o) from public.mt_occ_requests o where o.block = m.block and o.flat = m.flat order by o.created_at desc limit 1))), '[]')
              from public.mt_my_units() m));
end $$;

-- ---------- committee ----------
create or replace function public.mt_admin_home() returns json language plpgsql stable security definer set search_path = public as $$
declare m date := public.mt_month(); cfg public.mt_config;
begin
  if not public.mt_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  select * into cfg from public.mt_config where id = 1;
  return (with u as (select s.block, s.flat, s.bhk, s.status, public.mt_dues(s.block, s.flat) d, public.mt_balance(s.block, s.flat) bal from public.society_flats s where public.mt_in_scope(s.block, s.flat)),
               e as (select * from public.mt_entries where month = m or (created_at at time zone 'Asia/Kolkata')::date >= m)
  select json_build_object('server_now', now(), 'module_on', public.mod_on('mpay'), 'can_admin', public.mt_role('admin'), 'can_entry', public.mt_role('entry'), 'cfg', to_jsonb(cfg),
    'month', m,
    'kpi', json_build_object('billed', (select coalesce(sum(amount), 0) from e where kind = 'bill' and month = m and not reversed),
                             'collected', (select coalesce(-sum(amount), 0) from e where kind = 'payment' and not reversed and paid_on >= m),
                             'outstanding', (select coalesce(sum((d->>'due')::numeric), 0) from u), 'advance', (select coalesce(sum((d->>'advance')::numeric), 0) from u),
                             'penalty', (select coalesce(sum(amount), 0) from e where kind = 'penalty' and month = m and not reversed), 'waived', (select coalesce(-sum(amount), 0) from e where kind = 'waiver'),
                             'defaulters', (select count(*) from u where (d->>'due')::numeric > 0 and (d->>'days')::int > 0), 'units', (select count(*) from u),
                             'pending', (select count(*) from public.mt_intimations where status = 'pending'), 'occ_pending', (select count(*) from public.mt_occ_requests where status = 'pending'),
                             'yearly', (select count(*) from public.mt_intimations where yearly and status = 'verified' and created_at >= make_date(extract(year from m - interval '3 months')::int, 4, 1)),
                             'discount', (select coalesce(-sum(amount), 0) from public.mt_entries where kind = 'discount')),
    'flats', (select coalesce(json_agg(json_build_object('unit', public.acc_unit_key(block, flat), 'block', block, 'bhk', bhk, 'status', status, 'balance', bal, 'due', (d->>'due')::numeric, 'advance', (d->>'advance')::numeric,
                 'days', (d->>'days')::int, 'mygate', (public.notice_dues(block, flat)->>'out')::numeric, 'app_settles', public.mt_app_settles(block, flat), 'rate', public.mt_rate(block, flat, m)) order by block, flat), '[]') from u),
    'parties', (select coalesce(json_agg(json_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'amount', p.amount, 'mobile', public.acl_mask(p.mobile), 'ledger_code', p.ledger_code, 'bill_type', p.bill_type, 'active', p.active,
                 'balance', (select coalesce(sum(amount), 0) from public.mt_entries x where x.party_id = p.id)) order by p.name), '[]') from public.mt_parties p),
    'intimations', (select coalesce(json_agg(row_to_json(i) order by i.created_at), '[]') from public.mt_intimations i where i.status = 'pending'),
    'occ', (select coalesce(json_agg(json_build_object('id', o.id, 'unit', o.block || '-' || o.flat, 'want', o.want, 'now', (select s.status from public.society_flats s where s.block = o.block and s.flat = o.flat), 'by', o.by_name, 'note', o.note, 'at', o.created_at)), '[]') from public.mt_occ_requests o where o.status = 'pending'),
    'rates', (select coalesce(json_agg(row_to_json(r) order by r.from_month desc, r.unit_type, r.occupancy), '[]') from public.mt_rates r),
    'overrides', (select coalesce(json_agg(row_to_json(o) order by o.created_at desc), '[]') from public.mt_overrides o where o.active),
    'uploads', (select coalesce(json_agg(json_build_object('id', x.id, 'month', x.month, 'file', x.file_name, 'rows', x.rows) order by x.month desc), '[]') from public.acc_maint_uploads x where not x.replaced),
    'blocks', (select coalesce(json_agg(json_build_object('block', block, 'units', n, 'due', due, 'defaulters', defs) order by block), '[]') from (select block, count(*) n, sum((d->>'due')::numeric) due, count(*) filter (where (d->>'due')::numeric > 0 and (d->>'days')::int > 0) defs from u group by block) z),
    'ageing', (select json_build_object('d0_30', count(*) filter (where (d->>'days')::int between 1 and 30), 'd31_60', count(*) filter (where (d->>'days')::int between 31 and 60), 'd61_90', count(*) filter (where (d->>'days')::int between 61 and 90), 'd90', count(*) filter (where (d->>'days')::int > 90),
                     'a0_30', coalesce(sum((d->>'due')::numeric) filter (where (d->>'days')::int between 1 and 30), 0), 'a31_60', coalesce(sum((d->>'due')::numeric) filter (where (d->>'days')::int between 31 and 60), 0),
                     'a61_90', coalesce(sum((d->>'due')::numeric) filter (where (d->>'days')::int between 61 and 90), 0), 'a90', coalesce(sum((d->>'due')::numeric) filter (where (d->>'days')::int > 90), 0)) from u),
    'modes', (select coalesce(json_object_agg(mode, amt), '{}') from (select mode, -sum(amount) amt from public.mt_entries where kind = 'payment' and not reversed and paid_on >= make_date(extract(year from m - interval '3 months')::int, 4, 1) group by mode) z),
    'trend', (select coalesce(json_agg(json_build_object('month', mm, 'billed', b, 'collected', c) order by mm), '[]') from (
               select date_trunc('month', coalesce(month, created_at::date))::date mm, sum(amount) filter (where kind = 'bill' and not reversed) b, -sum(amount) filter (where kind = 'payment' and not reversed) c
                 from public.mt_entries where coalesce(month, created_at::date) > m - interval '13 months' group by 1) z)));
end $$;

create or replace function public.mt_flat(p_unit text) returns json language plpgsql stable security definer set search_path = public as $$
declare b text := (public.res_split(upper(p_unit)))[1]; f text := (public.res_split(upper(p_unit)))[2];
begin
  if not public.mt_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  return json_build_object('unit', public.acc_unit_key(b, f), 'balance', public.mt_balance(b, f), 'dues', public.mt_dues(b, f), 'rate', public.mt_rate(b, f, public.mt_month()),
    'flat', (select row_to_json(s) from public.society_flats s where s.block = b and s.flat = f), 'mygate', public.notice_dues(b, f), 'app_settles', public.mt_app_settles(b, f),
    'entries', (select coalesce(json_agg(row_to_json(e) order by e.created_at), '[]') from public.mt_entries e where e.block = b and e.flat = f and e.party_id is null),
    'intimations', (select coalesce(json_agg(row_to_json(i) order by i.created_at desc), '[]') from public.mt_intimations i where i.block = b and i.flat = f),
    'reminders', (select coalesce(json_agg(row_to_json(r) order by r.at desc), '[]') from public.mt_reminders r where r.block = b and r.flat = f),
    'log', (select coalesce(json_agg(row_to_json(l) order by l.at desc), '[]') from public.mt_log l where l.block = b and l.flat = f));
end $$;

create or replace function public.mt_settings(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare bad jsonb := '[]'; x text; c public.mt_config;
begin
  if not public.mt_role('admin') then raise exception 'Only the Treasurer, Chairman or super admin can change billing settings.' using hint = 'denied'; end if;
  if p ? 'due_day' and coalesce((p->>'due_day')::int, 0) not between 1 and 28 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'due_day', 'm', 'Due day between 1 and 28.')); end if;
  if p ? 'penalty_mode' and coalesce(p->>'penalty_mode', '') not in ('flat','slab','pct') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'penalty_mode', 'm', 'Choose the penalty type.')); end if;
  if p ? 'penalty_amt' and coalesce((p->>'penalty_amt')::numeric, -1) not between 0 and 10000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'penalty_amt', 'm', 'Penalty between ₹0 and ₹10,000.')); end if;
  if p ? 'penalty_pct' and coalesce((p->>'penalty_pct')::numeric, -1) not between 0 and 24 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'penalty_pct', 'm', 'Between 0% and 24%.')); end if;
  if p ? 'yearly_disc_pct' and coalesce((p->>'yearly_disc_pct')::numeric, -1) not between 0 and 25 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'yearly_disc_pct', 'm', 'Discount between 0% and 25%.')); end if;
  if p ? 'disc_from' and coalesce(p->>'disc_from', '') !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'disc_from', 'm', 'Write as MM-DD, e.g. 04-01.')); end if;
  if p ? 'disc_to' and coalesce(p->>'disc_to', '') !~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'disc_to', 'm', 'Write as MM-DD, e.g. 04-30.')); end if;
  if p ? 'mis_emails' then select y into x from jsonb_array_elements_text(p->'mis_emails') y where trim(y) !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'mis_emails', 'm', format('"%s" is not an email address.', x))); end if; end if;
  if p ? 'pilot_flats' then select y into x from jsonb_array_elements_text(p->'pilot_flats') y where not public.res_unit_ok((public.res_split(upper(y)))[1], (public.res_split(upper(y)))[2]) limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'pilot_flats', 'm', format('Flat %s is not in the society list.', x))); end if; end if;
  if p ? 'app_settle_flats' then select y into x from jsonb_array_elements_text(p->'app_settle_flats') y where not public.res_unit_ok((public.res_split(upper(y)))[1], (public.res_split(upper(y)))[2]) limit 1;
    if x is not null then bad := bad || jsonb_build_array(jsonb_build_object('f', 'app_settle_flats', 'm', format('Flat %s is not in the society list.', x))); end if; end if;
  if p ? 'gateway_on' and (p->>'gateway_on')::boolean and not public.is_super_admin() then bad := bad || jsonb_build_array(jsonb_build_object('f', 'gateway_on', 'm', 'Only the super admin can switch on the gateway (after adding the keys in Supabase).')); end if;
  if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
  update public.mt_config set due_day = coalesce((p->>'due_day')::int, due_day), grace_days = coalesce((p->>'grace_days')::int, grace_days), penalty_mode = coalesce(p->>'penalty_mode', penalty_mode),
         penalty_amt = coalesce((p->>'penalty_amt')::numeric, penalty_amt), penalty_slabs = coalesce(p->'penalty_slabs', penalty_slabs), penalty_pct = coalesce((p->>'penalty_pct')::numeric, penalty_pct),
         penalty_cap = case when p ? 'penalty_cap' then nullif(p->>'penalty_cap', '')::numeric else penalty_cap end,
         yearly_disc_pct = coalesce((p->>'yearly_disc_pct')::numeric, yearly_disc_pct), disc_from = coalesce(p->>'disc_from', disc_from), disc_to = coalesce(p->>'disc_to', disc_to),
         disc_needs_clear = coalesce((p->>'disc_needs_clear')::boolean, disc_needs_clear), gateway_on = coalesce((p->>'gateway_on')::boolean, gateway_on),
         invoice_seq = coalesce(p->'invoice_seq', invoice_seq), remind = coalesce(p->'remind', remind),
         mis_emails = case when p ? 'mis_emails' then array(select lower(trim(y)) from jsonb_array_elements_text(p->'mis_emails') y) else mis_emails end, mis_day = coalesce((p->>'mis_day')::int, mis_day),
         app_settles_all = coalesce((p->>'app_settles_all')::boolean, app_settles_all),
         app_settle_flats = case when p ? 'app_settle_flats' then array(select distinct upper(trim(y)) from jsonb_array_elements_text(p->'app_settle_flats') y) else app_settle_flats end,
         pilot_flats = case when p ? 'pilot_flats' then array(select distinct upper(trim(y)) from jsonb_array_elements_text(p->'pilot_flats') y) else pilot_flats end,
         pilot_all = coalesce((p->>'pilot_all')::boolean, pilot_all), books_auto = coalesce((p->>'books_auto')::boolean, books_auto),
         updated_at = now(), updated_by_name = public.mt_name() where id = 1 returning * into c;
  perform public.mt_log_add(null, null, 'settings', left(p::text, 400));
  return to_json(c);
end $$;

create or replace function public.mt_master(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare t text := p->>'type'; bad jsonb := '[]'; b text; f text;
begin
  if not public.mt_role('admin') then raise exception 'Only the Treasurer, Chairman or super admin can change rates and parties.' using hint = 'denied'; end if;
  if t = 'rate' then
    if coalesce(p->>'unit_type', '') not in ('2BHK','3BHK','SHOP') or coalesce(p->>'occupancy', '') not in ('owner','rented') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit_type', 'm', 'Choose the unit type and occupancy.')); end if;
    if coalesce((p->>'amount')::numeric, -1) not between 0 and 100000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Enter the monthly amount.')); end if;
    if (p->>'from_month') is null or public.mt_month((p->>'from_month')::date) < public.mt_month() then bad := bad || jsonb_build_array(jsonb_build_object('f', 'from_month', 'm', 'A new rate starts this month or later; old bills keep their rate.')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    insert into public.mt_rates (unit_type, occupancy, amount, from_month, created_by_name) values (p->>'unit_type', p->>'occupancy', (p->>'amount')::numeric, public.mt_month((p->>'from_month')::date), public.mt_name())
    on conflict (unit_type, occupancy, from_month) do update set amount = excluded.amount, created_by_name = excluded.created_by_name;
  elsif t = 'override' then
    b := (public.res_split(upper(coalesce(p->>'unit', ''))))[1]; f := (public.res_split(upper(coalesce(p->>'unit', ''))))[2];
    if p ? 'remove' then update public.mt_overrides set active = false where id = (p->>'remove')::uuid; perform public.mt_log_add(null, null, 'override removed', p->>'remove'); return json_build_object('ok', true); end if;
    if not public.res_unit_ok(b, f) then bad := bad || jsonb_build_array(jsonb_build_object('f', 'unit', 'm', 'Write the flat like E-903.')); end if;
    if coalesce((p->>'amount')::numeric, -1) not between 0 and 100000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Enter the monthly amount.')); end if;
    if length(trim(coalesce(p->>'reason', ''))) < 5 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'reason', 'm', 'Write the committee''s reason for the concession.')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    insert into public.mt_overrides (block, flat, amount, reason, from_month, to_month, by_name) values (b, f, (p->>'amount')::numeric, trim(p->>'reason'), public.mt_month(coalesce((p->>'from_month')::date, now()::date)), nullif(p->>'to_month', '')::date, public.mt_name());
    perform public.mt_log_add(b, f, 'rate override', format('₹%s – %s', p->>'amount', trim(p->>'reason')));
  elsif t = 'party' then
    if length(trim(coalesce(p->>'name', ''))) < 2 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'name', 'm', 'Write the name.')); end if;
    if coalesce(p->>'kind', '') not in ('shop','instructor','vendor','other') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'kind', 'm', 'Choose the type.')); end if;
    if coalesce((p->>'amount')::numeric, -1) not between 0 and 1000000 then bad := bad || jsonb_build_array(jsonb_build_object('f', 'amount', 'm', 'Monthly amount (0 if billed only now and then).')); end if;
    if coalesce(p->>'mobile', '') <> '' and regexp_replace(p->>'mobile', '\D', '', 'g') !~ '^(91)?[6-9][0-9]{9}$' then bad := bad || jsonb_build_array(jsonb_build_object('f', 'mobile', 'm', 'Mobile must be 10 digits.')); end if;
    if not exists (select 1 from public.acc_ledgers where code = coalesce(p->>'ledger_code', '4110') and grp = 'income') then bad := bad || jsonb_build_array(jsonb_build_object('f', 'ledger_code', 'm', 'Choose an income account.')); end if;
    if jsonb_array_length(bad) > 0 then raise exception 'Please correct the % field(s) marked in red.', jsonb_array_length(bad) using hint = 'bFields', detail = bad::text; end if;
    if nullif(p->>'id', '') is null then
      insert into public.mt_parties (name, kind, mobile, email, amount, ledger_code, bill_type, note, by_name) values (trim(p->>'name'), p->>'kind', nullif(regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'), ''), nullif(trim(p->>'email'), ''),
             (p->>'amount')::numeric, coalesce(p->>'ledger_code', '4110'), coalesce(nullif(p->>'bill_type', ''), 'other'), nullif(trim(p->>'note'), ''), public.mt_name());
    else
      update public.mt_parties set name = trim(p->>'name'), kind = p->>'kind', mobile = coalesce(nullif(regexp_replace(coalesce(p->>'mobile', ''), '\D', '', 'g'), ''), mobile), email = nullif(trim(p->>'email'), ''),
             amount = (p->>'amount')::numeric, ledger_code = coalesce(p->>'ledger_code', ledger_code), bill_type = coalesce(nullif(p->>'bill_type', ''), bill_type), note = nullif(trim(p->>'note'), ''), active = coalesce((p->>'active')::boolean, active)
       where id = (p->>'id')::uuid;
    end if;
  else raise exception 'Unknown.' using hint = 'denied'; end if;
  return json_build_object('ok', true);
end $$;

-- ---------- reports: maintenance registers ----------
create or replace function public.mt_reports(p_from date, p_to date) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not public.mt_role('view') then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose from and to dates.' using hint = 'mpDates'; end if;
  return json_build_object('from', p_from, 'to', p_to,
    'entries', (select coalesce(json_agg(json_build_object('at', e.created_at, 'unit', coalesce(e.block || '-' || e.flat, (select name from public.mt_parties p where p.id = e.party_id)), 'kind', e.kind, 'month', e.month, 'doc_no', e.doc_no,
                 'amount', e.amount, 'mode', e.mode, 'ref', e.ref, 'note', e.note, 'paid_on', e.paid_on, 'by', e.by_name, 'reversed', e.reversed, 'voucher', (select vno from public.acc_vouchers v where v.id = e.posted_voucher)) order by e.created_at), '[]')
               from public.mt_entries e where (e.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'intimations', (select coalesce(json_agg(row_to_json(i) order by i.created_at), '[]') from public.mt_intimations i where (i.created_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'reminders', (select coalesce(json_agg(row_to_json(r) order by r.at), '[]') from public.mt_reminders r where (r.at at time zone 'Asia/Kolkata')::date between p_from and p_to),
    'log', (select coalesce(json_agg(row_to_json(l) order by l.at), '[]') from public.mt_log l where (l.at at time zone 'Asia/Kolkata')::date between p_from and p_to));
end $$;

-- ---------- reports: accounts (trial balance, I&E, balance sheet, day book, register, GST / TDS, Tally) ----------
create or replace function public.acc_reports(p_from date, p_to date) returns json language plpgsql stable security definer set search_path = public as $$
begin
  if not (public.can_view('accounts') or public.can_view('billing') or public.mt_role('admin')) then raise exception 'Not allowed.' using hint = 'denied'; end if;
  if p_from is null or p_to is null or p_to < p_from then raise exception 'Choose from and to dates.' using hint = 'accDates'; end if;
  return json_build_object('from', p_from, 'to', p_to, 'society', (select row_to_json(a) from (select society_name, reg_no from public.app_config where id = 1) a),
    'ledgers', (select coalesce(json_agg(json_build_object('id', l.id, 'code', l.code, 'name', l.name, 'grp', l.grp, 'sub', l.sub, 'opening', coalesce(l.opening, 0),
                  'before_dr', coalesce(b.dr, 0), 'before_cr', coalesce(b.cr, 0), 'dr', coalesce(x.dr, 0), 'cr', coalesce(x.cr, 0)) order by l.code), '[]')
                from public.acc_ledgers l
                left join (select vl.ledger_id, sum(vl.dr) dr, sum(vl.cr) cr from public.acc_voucher_lines vl join public.acc_vouchers v on v.id = vl.voucher_id and v.status = 'posted' and v.vdate < p_from group by 1) b on b.ledger_id = l.id
                left join (select vl.ledger_id, sum(vl.dr) dr, sum(vl.cr) cr from public.acc_voucher_lines vl join public.acc_vouchers v on v.id = vl.voucher_id and v.status = 'posted' and v.vdate between p_from and p_to group by 1) x on x.ledger_id = l.id),
    'vouchers', (select coalesce(json_agg(json_build_object('id', v.id, 'vno', v.vno, 'vtype', v.vtype, 'vdate', v.vdate, 'narration', v.narration, 'party', v.party, 'ref', v.ref, 'mode', v.pay_mode,
                  'lines', (select json_agg(json_build_object('code', l.code, 'name', l.name, 'dr', vl.dr, 'cr', vl.cr, 'unit', case when vl.block is not null then vl.block || '-' || vl.flat end) order by vl.dr desc) from public.acc_voucher_lines vl join public.acc_ledgers l on l.id = vl.ledger_id where vl.voucher_id = v.id))
                  order by v.vdate, v.vno), '[]') from public.acc_vouchers v where v.status = 'posted' and v.vdate between p_from and p_to),
    'taxes', (select coalesce(json_agg(json_build_object('bill_no', b.bill_no, 'bill_date', b.bill_date, 'month', b.bill_month, 'vendor', (select name from public.bill_vendors w where w.id = b.vendor_id), 'pan', (select pan from public.bill_vendors w where w.id = b.vendor_id),
                  'gstin', (select gstin from public.bill_vendors w where w.id = b.vendor_id), 'gst', b.gst_amount, 'tds', b.tds_amount, 'status', b.status) order by b.bill_date), '[]')
              from public.bills b where coalesce(b.bill_date, b.bill_month) between p_from and p_to and (b.gst_amount <> 0 or b.tds_amount <> 0) and b.status <> 'cancelled'));
end $$;

-- ---------- monthly MIS email to the committee (5th) ----------
create or replace function public.mt_mis_tick() returns int language plpgsql security definer set search_path = public as $$
declare cfg public.mt_config; m date := public.mt_month() - interval '1 month'; h text; e text; n int := 0; k jsonb;
begin
  if not public.mod_on('mpay') then return 0; end if;
  select * into cfg from public.mt_config where id = 1;
  if extract(day from now() at time zone 'Asia/Kolkata') <> cfg.mis_day or cardinality(cfg.mis_emails) = 0 then return 0; end if;
  if exists (select 1 from public.mt_log where action = 'mis sent' and note = to_char(m, 'YYYY-MM')) then return 0; end if;
  select json_build_object('billed', coalesce(sum(amount) filter (where kind = 'bill' and month = m and not reversed), 0), 'collected', coalesce(-sum(amount) filter (where kind = 'payment' and not reversed and paid_on >= m and paid_on < m + interval '1 month'), 0),
                           'penalty', coalesce(sum(amount) filter (where kind = 'penalty' and month = m and not reversed), 0))::jsonb into k from public.mt_entries;
  h := format('<div style="font-family:Arial,sans-serif;max-width:640px;margin:auto"><div style="background:#1f3864;color:#fff;padding:12px 16px;font-weight:700">%s – monthly MIS %s</div><div style="padding:16px">'
        || '<table style="width:100%%;border-collapse:collapse"><tr><td>Billed</td><td align="right"><b>₹%s</b></td></tr><tr><td>Collected</td><td align="right"><b>₹%s</b></td></tr><tr><td>Penalty charged</td><td align="right">₹%s</td></tr>'
        || '<tr><td>Outstanding now</td><td align="right"><b>₹%s</b></td></tr><tr><td>Open complaints</td><td align="right">%s</td></tr><tr><td>Gate entries last month</td><td align="right">%s</td></tr></table>'
        || '<p style="font-size:12px;color:#666">Open the admin app → Maintenance → Reports for the full MIS page.</p></div></div>',
        coalesce((select society_name from public.app_config where id = 1), 'Serenity Space'), to_char(m, 'Mon YYYY'), k->>'billed', k->>'collected', k->>'penalty',
        (select coalesce(sum((public.mt_dues(block, flat)->>'due')::numeric), 0) from public.mt_units_in_scope()),
        (select count(*) from public.hd_tickets where status in ('new','assigned','in_progress','on_hold')),
        (select count(*) from public.gate_visits where created_at >= m and created_at < m + interval '1 month'));
  foreach e in array cfg.mis_emails loop
    insert into public.email_outbox (to_email, subject, html) values (e, coalesce((select society_name from public.app_config where id = 1), 'Serenity Space') || ' – MIS ' || to_char(m, 'Mon YYYY'), h); n := n + 1;
  end loop;
  insert into public.mt_log (by_name, action, note) values ('System', 'mis sent', to_char(m, 'YYYY-MM'));
  perform public.board_email_kick();
  return n;
end $$;

-- ---------- payment gateway (switched off; the edge function pay-gateway creates payment links and receives the webhook) ----------
create or replace function public.mt_gateway_start(p jsonb) returns json language plpgsql security definer set search_path = public as $$
declare u text := upper(coalesce(p->>'unit', '')); b text; f text; amt numeric := (p->>'amount')::numeric; x public.mt_intimations;
begin
  if not (select gateway_on from public.mt_config where id = 1) then raise exception 'Online card / net-banking payment is not switched on yet. Please pay by UPI and send the UTR.' using hint = 'mpGateway'; end if;
  select m.block, m.flat into b, f from public.mt_my_units() m where public.acc_unit_key(m.block, m.flat) = u or u = '' limit 1;
  if b is null then raise exception 'Payments in the app are being tested with a few flats right now.' using hint = 'mpPilot'; end if;
  if amt is null or amt < 1 or amt > 500000 then raise exception 'Enter the amount.' using hint = 'bFields', detail = '[{"f":"amount","m":"Enter the amount."}]'; end if;
  insert into public.mt_intimations (block, flat, amount, mode, paid_on, by_name, note) values (b, f, amt, 'gateway', (now() at time zone 'Asia/Kolkata')::date, public.mt_name(), 'Gateway payment started') returning * into x;
  return json_build_object('intimation', x.id, 'amount', amt, 'unit', b || '-' || f);
end $$;
-- called only by the edge function (service role) after the gateway confirms the payment
create or replace function public.mt_gateway_paid(p_intim uuid, p_payment text, p_amount numeric) returns json language plpgsql security definer set search_path = public as $$
declare x public.mt_intimations; e public.mt_entries;
begin
  select * into x from public.mt_intimations where id = p_intim and mode = 'gateway' for update;
  if x.id is null then return json_build_object('ok', false); end if;
  if x.status = 'verified' then return json_build_object('ok', true, 'already', true); end if;
  e := public.mt_receipt(x.block, x.flat, null, coalesce(p_amount, x.amount), 'gateway', p_payment, (now() at time zone 'Asia/Kolkata')::date, 'Paid online', x.id);
  update public.mt_intimations set status = 'verified', gateway_payment = p_payment, verified_by_name = 'Payment gateway', verified_at = now(), entry_id = e.id where id = x.id;
  return json_build_object('ok', true, 'receipt', e.doc_no);
end $$;

-- ---------- storage: payment proofs ----------
create or replace function public.mt_file_ok(p_name text, p_write boolean) returns boolean language sql stable security definer set search_path = public as $$
  select case when p_write then split_part(p_name, '/', 1) = auth.uid()::text
              else split_part(p_name, '/', 1) = auth.uid()::text or public.mt_role('entry') end
$$;
revoke all on function public.mt_file_ok(text, boolean) from public, anon;
grant execute on function public.mt_file_ok(text, boolean) to authenticated;
drop policy if exists mt_insert on storage.objects;
drop policy if exists mt_read on storage.objects;
create policy mt_insert on storage.objects for insert to authenticated with check (bucket_id = 'mpay' and public.mt_file_ok(name, true));
create policy mt_read on storage.objects for select to authenticated using (bucket_id = 'mpay' and public.mt_file_ok(name, false));

-- ---------- schedules ----------
do $$ begin
  perform cron.schedule('mp-penalty', '15 19 * * *', 'select public.mt_penalty_tick()');      -- 00:45 IST
  perform cron.schedule('mp-books', '50 18 * * *', 'select public.mt_books_tick()');           -- 00:20 IST, yesterday's summary
  perform cron.schedule('mp-remind', '30 4 * * *', 'select public.mt_remind_tick()');          -- 10:00 IST
  perform cron.schedule('mp-mis', '0 3 * * *', 'select public.mt_mis_tick()');                 -- 08:30 IST on the MIS day
exception when others then null; end $$;

-- ---------- committee home card ----------
do $$ begin
  if to_regprocedure('public.cshell_home__raw3()') is null then alter function public.cshell_home() rename to cshell_home__raw3; end if;
end $$;
revoke all on function public.cshell_home__raw3() from public, anon, authenticated;
create or replace function public.cshell_home() returns json language plpgsql stable security definer set search_path = public as $$
declare h jsonb := public.cshell_home__raw3()::jsonb;
begin
  if public.mod_on('mpay') and public.mt_role('view') then
    h := jsonb_set(h, '{nums}', coalesce(h->'nums', '[]') || jsonb_build_array(jsonb_build_object('key', 'mpay',
      'pending', (select count(*) from public.mt_intimations where status = 'pending'),
      'collected', (select coalesce(-sum(amount), 0) from public.mt_entries where kind = 'payment' and not reversed and paid_on >= public.mt_month()),
      'billed', (select coalesce(sum(amount), 0) from public.mt_entries where kind = 'bill' and not reversed and month = public.mt_month()), 'go', 'mtHome')));
    h := jsonb_set(h, '{items}', coalesce(h->'items', '[]') || jsonb_build_array(
      jsonb_build_object('key', 'mt_pending', 'n', (select count(*) from public.mt_intimations where status = 'pending'), 'urgent', false, 'go', 'mtHome'),
      jsonb_build_object('key', 'mt_occ', 'n', (select count(*) from public.mt_occ_requests where status = 'pending'), 'urgent', false, 'go', 'mtHome')));
  end if;
  return h::json;
end $$;

do $$ declare f text; begin
  foreach f in array array['mt_generate(date,boolean)','mt_opening(boolean)','mt_cash_voucher(jsonb)','mt_intimate(jsonb)','mt_verify(uuid,boolean,text)','mt_adjust(jsonb)','mt_occ_request(jsonb)','mt_occ_decide(uuid,boolean,text)',
                           'mt_mygate_sync(uuid,boolean)','mt_post_books(date)','mt_remind_now(text[])','mt_res_home()','mt_admin_home()','mt_flat(text)','mt_settings(jsonb)','mt_master(jsonb)','mt_reports(date,date)','acc_reports(date,date)',
                           'mt_gateway_start(jsonb)','cshell_home()'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
  foreach f in array array['mt_role(text)','mt_name()','mt_next(text,date)','mt_in_scope(text,text)','mt_my_units()','mt_pilot()','mt_rate(text,text,date)','mt_balance(text,text)','mt_log_add(text,text,text,text)','mt_dues(text,text)',
                           'mt_units_in_scope()','mt_penalty_tick()','mt_receipt(text,text,uuid,numeric,text,text,date,text,uuid)','mt_yearly_quote(text,text,date)','mt_app_settles(text,text)','mt_books_tick()','mt_remind_tick()','mt_mis_tick()','mt_gateway_paid(uuid,text,numeric)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
grant execute on function public.mt_gateway_paid(uuid, text, numeric) to service_role;
