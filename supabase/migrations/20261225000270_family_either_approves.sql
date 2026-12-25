-- Family members joining a flat: the owner OR the committee approves – whichever answers first. No second approval.
-- Tenants keep the current rule (owner, then committee – or owner only, as set in Settings).
do $$ declare s text; n int;
begin
  -- owner says yes to a family member → approved at once
  s := pg_get_functiondef('public.res_req_owner_decide(uuid,boolean,text)'::regprocedure); n := length(s);
  s := replace(s, $a$stage = case when cfg.approval = 'owner_only' then 'approved' else 'committee' end$a$, $a$stage = case when cfg.approval = 'owner_only' or r.role = 'family' then 'approved' else 'committee' end$a$);
  s := replace(s, $a$decided_by_name = case when cfg.approval = 'owner_only' then me end, decided_at = case when cfg.approval = 'owner_only' then now() end$a$,
                  $a$decided_by_name = case when cfg.approval = 'owner_only' or r.role = 'family' then me end, decided_at = case when cfg.approval = 'owner_only' or r.role = 'family' then now() end$a$);
  if length(s) = n then raise exception 'owner rule not changed'; end if; execute s;
  -- committee approves a family member without waiting for the owner, no reason needed
  s := pg_get_functiondef('public.res_req_admin_decide(uuid,boolean,text)'::regprocedure); n := length(s);
  s := replace(s, $a$if r.stage = 'owner' and length(trim(coalesce(p_reason, ''))) < 5 then$a$, $a$if r.stage = 'owner' and r.role <> 'family' and length(trim(coalesce(p_reason, ''))) < 5 then$a$);
  if length(s) = n then raise exception 'committee rule not changed'; end if; execute s;
  -- a family request also reaches the committee straight away
  s := pg_get_functiondef('public.res_req_submit(jsonb)'::regprocedure); n := length(s);
  s := replace(s, $a$  return json_build_object('id', r.id, 'stage', st);$a$,
$a$  if st = 'owner' and ro = 'family' then
    perform public.gate_push(b, f, public.res_comm_users(), '👤 New member request', format('%s asks to join %s as family. The owner or the committee can approve.', pr.name, public.acc_unit_key(b, f)),
      '👤 નવા સભ્યની વિનંતી', format('%s %s માં પરિવારજન તરીકે જોડાવા માંગે છે. માલિક અથવા કમિટી મંજૂર કરી શકે.', pr.name, public.acc_unit_key(b, f)), 'res-req-' || r.id, 'admin.html', false);
  end if;
  return json_build_object('id', r.id, 'stage', st);$a$);
  if length(s) = n then raise exception 'submit not changed'; end if; execute s;
end $$;
