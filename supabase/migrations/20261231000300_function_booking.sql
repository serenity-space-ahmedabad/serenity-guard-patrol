-- Function booking (was "Hall booking"), 26-Dec-2026, Chairman's decisions:
--  * name: Function booking (Gujarati: પ્રસંગ બુકિંગ); the indoor hall stays switched off
--  * who: every verified resident of a flat (Flats & residents), or the pilot list – one switch "all flats"
--  * money: the charge goes to the society account; the refundable deposit is given to the block representative
--  * rules approved: no "(draft)", no approval date, no "7 days before" line
-- Function bodies are changed in place (same logic), so nothing else in them moves.

alter table public.vb_config add column if not exists all_flats boolean not null default false;

-- the units this login may book for: verified flats from Flats & residents (plus the older links), within "all flats" or the pilot list
create or replace function public.vb_units() returns setof text language sql stable security definer set search_path = public as $$
  select u.unit from public.shell_my_units() u, public.vb_config c where c.id = 1 and (c.all_flats or u.unit = any(c.pilot_flats))
$$;
revoke all on function public.vb_units() from public, anon, authenticated;

create or replace function public.vb_pilot() returns boolean language sql stable security definer set search_path = public as $$
  select public.mod_on('venue') and exists (select 1 from public.vb_units())
$$;
revoke all on function public.vb_pilot() from public, anon, authenticated;

do $m$
declare f text; d text; o text;
begin
  foreach f in array array['vb_res_home','vb_submit_core','vb_withdraw','vb_decide','acl_print_contacts','app_number_trg','notice_block_apply','notice_send'] loop
    d := null;
    select pg_get_functiondef(p.oid) into d from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = f limit 1;
    if d is null then continue; end if;
    o := d;
    d := replace(d, 'public.acc_my_units() k where k = any(c.pilot_flats)', 'public.vb_units() k');
    if f like 'vb\_%' then d := replace(d, 'public.acc_my_units()', 'public.vb_units()'); end if;
    d := replace(d, 'Hall booking is being tested with a few flats right now.', 'Function booking is not open for your flat yet.');
    d := replace(d, 'Please confirm that the charge and deposit reached the society account before approving.',
                    'Please confirm that the charge reached the society account and the block representative has the deposit before approving.');
    d := replace(d, 'Hall booking', 'Function booking');
    d := replace(d, 'hall booking', 'function booking');
    if d <> o then execute d; end if;
  end loop;
end $m$;

-- who can book: all flats or the pilot list (super admin)
create or replace function public.vb_set_who(p_all boolean) returns json language plpgsql security definer set search_path = public as $$
begin
  if not coalesce((select is_super from public.admins where user_id = auth.uid()), false) then
    raise exception 'Only the super admin can change who can book.' using hint = 'denied'; end if;
  update public.vb_config set all_flats = coalesce(p_all, false), updated_at = now(), updated_by = auth.uid() where id = 1;
  return json_build_object('ok', true, 'all_flats', coalesce(p_all, false));
end $$;
revoke all on function public.vb_set_who(boolean) from public, anon; grant execute on function public.vb_set_who(boolean) to authenticated;

-- rules: approved, deposit to the block representative, no 7-day line (only the wording that matches is changed)
update public.vb_config set
  policy_md = replace(replace(replace(replace(replace(replace(replace(policy_md,
    '# Serenity Space – booking rules for the club house hall and common areas (draft)',
    '# Serenity Space – function booking rules (common areas and club house hall)'),
    'Approved by the managing committee on ________ · applies to bookings made through the Serenity app.',
    'Approved by the managing committee · applies to bookings made through the Serenity app.'),
    '- **₹5,000 રીફંડેબલ ડીપોઝીટ** અરજી સાથે ભરવાની રહેશે.',
    '- ચાર્જ અરજી સાથે **સોસાયટીના ખાતામાં** ભરવાનો રહેશે. **₹5,000 રીફંડેબલ ડીપોઝીટ** તમારા **બ્લોકના પ્રતિનિધિને** આપવાની રહેશે; પ્રસંગ પછી તે જ પરત આપશે.'),
    E'- A **refundable security deposit of ₹5,000** is paid together with the charge.\n- Charge and deposit are paid **with the application** to the society''s bank account (UPI); the application form shows the society''s UPI QR. Enter the 12-digit UPI reference (UTR) in the form. If you pay at the society office by cheque, choose "paid at the office" – the committee approves only after the money reaches the society account.',
    E'- The **charge** is paid **with the application** to the society''s bank account (UPI); the application form shows the society''s UPI QR. Enter the 12-digit UPI reference (UTR) in the form. If you pay at the society office by cheque, choose "paid at the office".\n- The **refundable security deposit of ₹5,000** is given to the **block representative** of your block, not to the society account.\n- The committee approves only after the charge reaches the society account and the block representative confirms the deposit.'),
    '- At least **7 days before** the program (society rule 1.2) and not more than 120 days ahead.',
    '- Not more than 120 days ahead. The application form shows the earliest date you can choose.'),
    '- Refunds are made to the bank account the money came from.',
    '- The charge is refunded to the bank account it came from. The deposit is returned by the block representative.'),
    'The deposit is refunded within 7 days if the place is clean',
    'The block representative returns the deposit within 7 days if the place is clean'),
  policy_version = policy_version + 1, policy_updated_at = now(), updated_at = now()
where id = 1 and policy_md like '%(draft)%';
