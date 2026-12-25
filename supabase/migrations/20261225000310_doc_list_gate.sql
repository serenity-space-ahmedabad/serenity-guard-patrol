-- Documents switch off → the residents' app shows no Documents icon, also for committee members (the committee library still opens).
do $$ declare s text; n int; begin
  s := pg_get_functiondef('public.doc_list()'::regprocedure); n := length(s);
  s := replace(s, $a$return json_build_object('pilot_ok', true, 'admin', adm,$a$, $a$return json_build_object('pilot_ok', public.docs_pilot(), 'module_on', public.mod_on('docs'), 'admin', adm,$a$);
  if length(s) = n then raise exception 'not changed'; end if; execute s;
end $$;
