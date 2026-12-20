-- When the committee opens more places in a category (max_entries goes up), waiting-list entries are confirmed
-- automatically, oldest first, as long as places allow. Works from any screen that changes max_entries.
create or replace function public.ev_fill_from_waitlist() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; need int;
begin
  if new.max_entries > old.max_entries then
    perform pg_advisory_xact_lock(hashtext(new.id::text));
    for r in select g.id, (select count(*) from public.ev_people p where p.reg_id = g.id) n from public.ev_regs g
              where g.item_id = new.id and g.status = 'waitlist' order by g.created_at loop
      need := case when new.team_mode = 'group_self' then 1 else r.n end;
      exit when public.ev_taken(new.id) + need > new.max_entries;
      update public.ev_regs set status = 'confirmed' where id = r.id;
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists ev_fill_from_waitlist on public.ev_items;
create trigger ev_fill_from_waitlist after update of max_entries on public.ev_items for each row execute function public.ev_fill_from_waitlist();
