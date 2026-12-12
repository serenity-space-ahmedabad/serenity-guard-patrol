-- UPI payment of event fees: resident pays by QR / UPI app, then submits reference no. and/or screenshot;
-- the committee confirms (or rejects) within 48 hours in Admin → Events → Payments.
alter table public.ev_seasons add column if not exists pay_upi  text;   -- UPI ID, e.g. xyz@gscb
alter table public.ev_seasons add column if not exists pay_name text;   -- payee name shown in the UPI app
alter table public.ev_seasons add column if not exists pay_note text;   -- extra line under the QR

create table public.ev_payments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users(id) on delete cascade default auth.uid(),
  season_id    uuid references public.ev_seasons(id) on delete cascade,
  reg_ids      uuid[] not null,
  amount       numeric(10,2) not null,
  ref          text,                       -- UPI / UTR reference number
  proof_path   text,                       -- screenshot in storage bucket ev-pay
  status       text not null default 'submitted' check (status in ('submitted','confirmed','rejected')),
  note         text,                       -- reason when rejected
  submitted_at timestamptz not null default now(),
  decided_at   timestamptz,
  decided_by   uuid
);
create index on public.ev_payments (user_id);
create index on public.ev_payments (status, submitted_at);
create index on public.ev_payments using gin (reg_ids);
alter table public.ev_payments enable row level security;
create policy own_read on public.ev_payments for select to authenticated using (user_id = (select auth.uid()) or (select public.has_module('events')));
create policy mod_all on public.ev_payments for all using ((select public.has_module('events'))) with check ((select public.has_module('events')));
grant select, insert, update, delete on public.ev_payments to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('ev-pay', 'ev-pay', false, 6291456, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
create policy ev_pay_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'ev-pay' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy ev_pay_read on storage.objects for select to authenticated
  using (bucket_id = 'ev-pay' and ((storage.foldername(name))[1] = (select auth.uid())::text or (select public.has_module('events'))));

create or replace function public.ev_pay_submit(p_regs uuid[], p_ref text, p_proof text) returns json
language plpgsql security definer set search_path = public as $$
declare n int; amt numeric; sid uuid; pid uuid; v_ref text := nullif(trim(coalesce(p_ref, '')), ''); v_proof text := nullif(trim(coalesce(p_proof, '')), '');
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if coalesce(array_length(p_regs, 1), 0) = 0 then raise exception 'Nothing to pay'; end if;
  if v_ref is null and v_proof is null then raise exception 'Please enter the UPI reference number or attach the payment screenshot'; end if;
  if v_ref is not null and v_ref !~ '^[A-Za-z0-9 /-]{6,40}$' then raise exception 'The reference number looks wrong – please check it'; end if;
  if v_proof is not null and (split_part(v_proof, '/', 1) <> auth.uid()::text
      or not exists (select 1 from storage.objects o where o.bucket_id = 'ev-pay' and o.name = v_proof)) then
    raise exception 'Screenshot upload not found – please attach it again'; end if;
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

create or replace function public.ev_pay_decide(p_pay uuid, p_ok boolean, p_note text) returns json
language plpgsql security definer set search_path = public as $$
declare y public.ev_payments;
begin
  if not public.has_module('events') then raise exception 'Not allowed'; end if;
  select * into y from public.ev_payments where id = p_pay for update;
  if y.id is null then raise exception 'Payment not found'; end if;
  if not p_ok and nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Please write the reason for rejecting'; end if;
  update public.ev_payments set status = case when p_ok then 'confirmed' else 'rejected' end, note = nullif(trim(coalesce(p_note, '')), ''),
         decided_at = now(), decided_by = auth.uid() where id = y.id;
  update public.ev_regs set paid = p_ok, paid_ref = case when p_ok then coalesce(y.ref, 'UPI screenshot') else paid_ref end where id = any(y.reg_ids);
  return json_build_object('ok', true);
end $$;
revoke execute on function public.ev_pay_submit(uuid[], text, text) from public, anon;
revoke execute on function public.ev_pay_decide(uuid, boolean, text) from public, anon;
grant execute on function public.ev_pay_submit(uuid[], text, text) to authenticated;
grant execute on function public.ev_pay_decide(uuid, boolean, text) to authenticated;

create or replace function public.ev_catalog() returns json
language sql stable security definer set search_path = public as $$
  select json_build_object('seasons', coalesce((select json_agg(json_build_object(
      'id', s.id, 'name', s.name, 'info', s.info, 'pay_upi', s.pay_upi, 'pay_name', s.pay_name, 'pay_note', s.pay_note, 'open', s.reg_open and (s.reg_close_at is null or s.reg_close_at > now()), 'close_at', s.reg_close_at,
      'venues', (select coalesce(json_agg(json_build_object('id', v.id, 'name', v.name, 'sessions', v.sessions) order by v.sort), '[]') from public.ev_venues v where v.season_id = s.id),
      'items', (select coalesce(json_agg(json_build_object('id', i.id, 'kind', i.kind, 'game', i.game, 'name', i.name, 'icon', i.icon, 'team_mode', i.team_mode,
                  'team_size', i.team_size, 'group_min', i.group_min, 'group_max', i.group_max, 'gender', i.gender, 'age_min', i.age_min, 'age_max', i.age_max,
                  'fee', i.fee, 'fee_per', i.fee_per, 'max_entries', i.max_entries, 'taken', public.ev_taken(i.id), 'slot_min', i.slot_min, 'format', i.format,
                  'venue_id', i.venue_id, 'rules', i.rules, 'perf_fields', i.perf_fields) order by i.kind desc, i.sort, i.game, i.name), '[]')
                from public.ev_items i where i.season_id = s.id and i.active)) order by s.created_at)
      from public.ev_seasons s where s.active), '[]'::json),
    'profile', (select row_to_json(p) from public.ev_profiles p where p.user_id = auth.uid()))
$$;

create or replace function public.ev_my() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', r.id, 'item_id', r.item_id, 'entry_name', r.entry_name, 'status', r.status, 'perf', r.perf,
      'fee_due', r.fee_due, 'paid', r.paid, 'created_at', r.created_at, 'season_id', (select i.season_id from public.ev_items i where i.id = r.item_id),
      'pay', (select json_build_object('id', y.id, 'status', y.status, 'ref', y.ref, 'note', y.note, 'submitted_at', y.submitted_at) from public.ev_payments y
              where r.id = any(y.reg_ids) order by y.submitted_at desc limit 1),
      'people', (select json_agg(json_build_object('name', p.name, 'age', p.age, 'gender', p.gender, 'block', p.block, 'captain', p.captain_wish) order by p.sort) from public.ev_people p where p.reg_id = r.id),
      'team', (select t.name from public.ev_team_members m join public.ev_teams t on t.id = m.team_id join public.ev_people p on p.id = m.person_id where p.reg_id = r.id limit 1),
      'slots', (select json_agg(json_build_object('starts_at', f.starts_at, 'label', f.label) order by f.starts_at) from public.ev_fixtures f
                 where f.starts_at is not null and (f.a_ref = 'R:' || r.id or f.b_ref = 'R:' || r.id
                   or f.a_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id) or f.b_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id)
                   or f.a_ref in (select 'T:' || m.team_id from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id)
                   or f.b_ref in (select 'T:' || m.team_id from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id))))
    order by r.created_at desc), '[]'::json)
  from public.ev_regs r where r.user_id = auth.uid()
$$;

update public.ev_seasons set pay_upi = '7wviz0fyyh3o@gscb', pay_name = 'SERENITY SPACE CO OP',
  pay_note = 'Gujarat State Co-op. Bank · pay by GPay / PhonePe / Paytm / BHIM' where pay_upi is null;

update public.ev_dates set note = 'Pay the fee in the app by UPI (My entries → Pay your fee). Committee confirms within 48 hours.',
  note_gu = 'ફી એપમાં UPI થી ભરો (મારા નામ → ફી ભરો). કમિટી 48 કલાકમાં કન્ફર્મ કરશે.' where title = 'Sports registration closes';
