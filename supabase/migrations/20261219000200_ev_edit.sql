-- Residents can edit their own registration (people, ages, mobiles, group name).
--  * All registration rules are checked again exactly as for a new registration (ev_register),
--    leaving out this registration itself. The registration keeps its id, status, payment and place in the queue.
--  * Not allowed once teams or match times are made for it (committee changes it then) or after registration closes.
--  * ev_my now returns everything the edit form needs (flat, mobiles) and a 'locked' flag.

create or replace function public.ev_edit(p_reg uuid, p_entry_name text, p_people jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare r public.ev_regs; i public.ev_items; v json; ids uuid[]; x jsonb; pid uuid; k int := 0; n int;
begin
  if auth.uid() is null then perform public.ev_err('Please log in again to register.', 'login'); end if;
  select * into r from public.ev_regs where id = p_reg and (user_id = auth.uid() or public.has_module('events')) and status <> 'cancelled';
  if r.id is null then perform public.ev_err('This registration was not found or is already cancelled.', 'regGone'); end if;
  select * into i from public.ev_items where id = r.item_id;
  if not public.has_module('events') and (
       exists (select 1 from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id)
    or exists (select 1 from public.ev_fixtures f where f.item_id = i.id and (f.a_ref = 'R:' || r.id or f.b_ref = 'R:' || r.id
               or f.a_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id) or f.b_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id)))) then
    perform public.ev_err('Teams / match times are already made for this entry. Please contact the committee to change it.', 'locked');
  end if;
  n := jsonb_array_length(coalesce(p_people, '[]'::jsonb));
  if i.team_mode <> 'group_self' and n <> 1 then perform public.ev_err('Please add at least one person.', 'addOne'); end if;

  -- check everything again as a fresh registration, with this one left out; any error undoes all of this
  update public.ev_regs set status = 'cancelled' where id = r.id;
  v := public.ev_register(r.item_id, p_entry_name, p_people);
  select array_agg(id) into ids from public.ev_regs where item_id = r.item_id and id <> r.id and created_at = now();
  delete from public.ev_people where reg_id = any(ids);
  delete from public.ev_regs where id = any(ids);

  -- same people rows are updated in place (keeps their ids for teams / scores)
  for x in select * from jsonb_array_elements(p_people) loop
    select p.id into pid from public.ev_people p where p.reg_id = r.id order by p.sort, p.id offset k limit 1;
    if pid is null then
      insert into public.ev_people (reg_id, name, mobile, age, gender, block, flat, parent_mobile, captain_wish, sort)
      values (r.id, trim(x->>'name'), nullif(trim(x->>'mobile'), ''), (x->>'age')::int, x->>'gender', upper(trim(x->>'block')), nullif(trim(x->>'flat'), ''),
              nullif(trim(x->>'parent_mobile'), ''), coalesce((x->>'captain')::boolean, false) and i.team_mode = 'team_draw', k);
    else
      update public.ev_people set name = trim(x->>'name'), mobile = nullif(trim(x->>'mobile'), ''), age = (x->>'age')::int, gender = x->>'gender',
             block = upper(trim(x->>'block')), flat = nullif(trim(x->>'flat'), ''), parent_mobile = nullif(trim(x->>'parent_mobile'), ''),
             captain_wish = coalesce((x->>'captain')::boolean, false) and i.team_mode = 'team_draw', sort = k
       where id = pid;
    end if;
    k := k + 1; pid := null;
  end loop;
  delete from public.ev_people where reg_id = r.id and id not in (select p.id from public.ev_people p where p.reg_id = r.id order by p.sort, p.id limit k);

  update public.ev_regs set status = r.status, cancelled_at = null,
         entry_name = case when i.team_mode = 'group_self' then nullif(trim(p_entry_name), '') else r.entry_name end,
         fee_due = case when r.paid then r.fee_due else (v->>'fee')::numeric end
   where id = r.id;
  return json_build_object('ok', true, 'status', r.status);
end $$;
revoke all on function public.ev_edit(uuid, text, jsonb) from public, anon;
grant execute on function public.ev_edit(uuid, text, jsonb) to authenticated;

create or replace function public.ev_my() returns json
language sql stable security definer set search_path = public as $$
  select coalesce(json_agg(json_build_object('id', r.id, 'item_id', r.item_id, 'entry_name', r.entry_name, 'status', r.status, 'perf', r.perf,
      'fee_due', r.fee_due, 'paid', r.paid, 'created_at', r.created_at, 'season_id', (select i.season_id from public.ev_items i where i.id = r.item_id),
      'pay', (select json_build_object('id', y.id, 'status', y.status, 'ref', y.ref, 'note', y.note, 'submitted_at', y.submitted_at) from public.ev_payments y
              where r.id = any(y.reg_ids) order by y.submitted_at desc limit 1),
      'people', (select json_agg(json_build_object('name', p.name, 'age', p.age, 'gender', p.gender, 'block', p.block, 'flat', p.flat, 'captain', p.captain_wish,
                   'mobile', p.mobile, 'parent_mobile', p.parent_mobile) order by p.sort, p.id) from public.ev_people p where p.reg_id = r.id),
      'locked', exists (select 1 from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id)
             or exists (select 1 from public.ev_fixtures f where f.item_id = r.item_id and (f.a_ref = 'R:' || r.id or f.b_ref = 'R:' || r.id
                   or f.a_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id) or f.b_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id))),
      'team', (select t.name from public.ev_team_members m join public.ev_teams t on t.id = m.team_id join public.ev_people p on p.id = m.person_id where p.reg_id = r.id limit 1),
      'slots', (select json_agg(json_build_object('starts_at', f.starts_at, 'label', f.label) order by f.starts_at) from public.ev_fixtures f
                 where f.starts_at is not null and (f.a_ref = 'R:' || r.id or f.b_ref = 'R:' || r.id
                   or f.a_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id) or f.b_ref in (select 'P:' || p.id from public.ev_people p where p.reg_id = r.id)
                   or f.a_ref in (select 'T:' || m.team_id from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id)
                   or f.b_ref in (select 'T:' || m.team_id from public.ev_team_members m join public.ev_people p on p.id = m.person_id where p.reg_id = r.id))))
    order by r.created_at desc), '[]'::json)
  from public.ev_regs r where r.user_id = auth.uid()
$$;
