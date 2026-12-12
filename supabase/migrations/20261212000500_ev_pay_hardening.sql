-- Payment hardening
-- 1) UPI reference number is mandatory (12 digits) and can be used only once.
-- 2) Only the SUPER ADMIN can change the UPI ID / payee name; every change is logged.
-- 3) The UPI ID must be a plain UPI address (no way to inject a link or script).
-- 4) Simple flood protection: max 10 payment submissions per resident per day.

alter table public.ev_seasons drop constraint if exists ev_seasons_pay_upi_chk;
alter table public.ev_seasons add constraint ev_seasons_pay_upi_chk
  check (pay_upi is null or pay_upi ~ '^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,32}$');
alter table public.ev_seasons drop constraint if exists ev_seasons_pay_name_chk;
alter table public.ev_seasons add constraint ev_seasons_pay_name_chk
  check (pay_name is null or (length(pay_name) <= 60 and pay_name !~ '[<>"''`\\]'));

create table if not exists public.ev_pay_cfg_log (
  id         bigint generated always as identity primary key,
  season_id  uuid,
  old_upi    text, new_upi text, old_name text, new_name text,
  changed_by uuid, changed_at timestamptz not null default now()
);
alter table public.ev_pay_cfg_log enable row level security;
create policy mod_read on public.ev_pay_cfg_log for select to authenticated using ((select public.has_module('events')));
grant select on public.ev_pay_cfg_log to authenticated;

create or replace function public.ev_pay_cfg_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.pay_upi is distinct from old.pay_upi or new.pay_name is distinct from old.pay_name) then
    -- auth.uid() is null only for the database owner / migrations
    if auth.uid() is not null and not public.is_super_admin() then
      raise exception 'Only the super admin can change the UPI payment details';
    end if;
    insert into public.ev_pay_cfg_log (season_id, old_upi, new_upi, old_name, new_name, changed_by)
    values (new.id, old.pay_upi, new.pay_upi, old.pay_name, new.pay_name, auth.uid());
  end if;
  return new;
end $$;
drop trigger if exists ev_pay_cfg_guard on public.ev_seasons;
create trigger ev_pay_cfg_guard before update on public.ev_seasons for each row execute function public.ev_pay_cfg_guard();
-- also stop a non-super admin from creating a season with their own UPI ID
create or replace function public.ev_pay_cfg_guard_ins() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.pay_upi is not null and auth.uid() is not null and not public.is_super_admin() then
    raise exception 'Only the super admin can set the UPI payment details';
  end if;
  return new;
end $$;
drop trigger if exists ev_pay_cfg_guard_ins on public.ev_seasons;
create trigger ev_pay_cfg_guard_ins before insert on public.ev_seasons for each row execute function public.ev_pay_cfg_guard_ins();

-- one UPI reference can pay only once (rejected ones can be re-used after correction)
create unique index if not exists ev_payments_ref_once on public.ev_payments (ref) where status <> 'rejected';

create or replace function public.ev_pay_submit(p_regs uuid[], p_ref text, p_proof text) returns json
language plpgsql security definer set search_path = public as $$
declare n int; amt numeric; sid uuid; pid uuid; v_ref text := regexp_replace(coalesce(p_ref, ''), '\s', '', 'g'); v_proof text := nullif(trim(coalesce(p_proof, '')), '');
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if coalesce(array_length(p_regs, 1), 0) = 0 then raise exception 'Nothing to pay'; end if;
  if v_ref = '' then raise exception 'Please enter the 12-digit UPI reference number'; end if;
  if v_ref !~ '^[0-9]{12}$' then raise exception 'The UPI reference number must be exactly 12 digits'; end if;
  if v_proof is not null and (split_part(v_proof, '/', 1) <> auth.uid()::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'ev-pay' and o.name = v_proof)) then
    raise exception 'Screenshot upload not found – please attach it again'; end if;
  if (select count(*) from public.ev_payments where user_id = auth.uid() and submitted_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many payment submissions today – please contact the committee'; end if;
  if exists (select 1 from public.ev_payments where ref = v_ref and status <> 'rejected') then
    raise exception 'This UPI reference number is already used for another payment'; end if;
  select count(*), sum(r.fee_due), min(i.season_id::text)::uuid into n, amt, sid
    from public.ev_regs r join public.ev_items i on i.id = r.item_id
   where r.id = any(p_regs) and r.user_id = auth.uid() and r.status = 'confirmed' and not r.paid and r.fee_due > 0;
  if n <> array_length(p_regs, 1) then raise exception 'Some of these entries are not yours, are already paid, or are on the waitlist'; end if;
  if exists (select 1 from public.ev_payments y where y.status = 'submitted' and y.reg_ids && p_regs) then
    raise exception 'A payment for these entries is already waiting for confirmation'; end if;
  insert into public.ev_payments (user_id, season_id, reg_ids, amount, ref, proof_path)
  values (auth.uid(), sid, p_regs, amt, v_ref, v_proof) returning id into pid;
  return json_build_object('ok', true, 'id', pid, 'amount', amt);
end $$;
revoke execute on function public.ev_pay_submit(uuid[], text, text) from public, anon;
grant execute on function public.ev_pay_submit(uuid[], text, text) to authenticated;
revoke all on function public.ev_pay_cfg_guard(), public.ev_pay_cfg_guard_ins() from public, anon, authenticated;
