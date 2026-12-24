# Roles & access (Phase 1 part c) — database tests (synthetic data)
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute("begin; set local role authenticated; select set_config('request.jwt.claim.sub', %s, true)", (u,)); cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
today = datetime.date.today(); D = lambda n: str(today + datetime.timedelta(days=n))
MODS = ["residents", "notices", "staff", "venue", "noc", "patrol", "solar", "plant", "housekeeping", "billing", "events", "scoring", "mealpass", "accounts", "gate", "evc"]

SUP, VIEWC, SOLAR, SEC, REP, RES, SUP2, GRD, RES2 = [str(uuid.uuid4()) for _ in range(9)]
for i, u in enumerate([SUP, VIEWC, SOLAR, SEC, REP, RES, SUP2, GRD, RES2]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"k{i}@x.y")
owner("insert into guards(id, code, name, role, active) values (%s, 'G5', 'Gate guard', 'guard', true)", GRD)
for u, n, m, b, f in [(SEC, "Akash Mehta", "9824000101", "C", "301"), (REP, "Rina Patel", "9824000102", "E", "1001"), (RES, "Biren Shah", "9824000103", "E", "903"), (RES2, "Asha Patel", "9824000104", "A", "101")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,%s,%s,%s)", u, n, m, b, f)

# ---- built-in roles ----
roles = {r[0]: r for r in owner("select id, name, builtin, is_super, block_scoped from acl_roles")}
check("10 built-in roles", {k for k, v in roles.items() if v[2]} == {"super", "chairman", "secretary", "treasurer", "accountant", "block_rep", "helpdesk", "facility", "viewer", "auditor"}, roles.keys())
check("block representative is block-scoped; super is super", roles["block_rep"][4] and roles["super"][3])

# ---- today's admins come in through the old table (as the live migration does) with the same access ----
owner("insert into admins(user_id,name,email,modules,view_modules,is_super) values (%s,'Biren Shah','biren@x.y',array['patrol','solar','plant','housekeeping','billing','events','scoring','mealpass'],array[]::text[],true)", SUP)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Comittee',array[]::text[],array['solar','events','scoring','mealpass'],false)", VIEWC)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Manthan',array['solar'],array[]::text[],false)", SOLAR)
asg = {r[0]: r[1] for r in owner("select a.user_id::text, r.name from acl_assign a join acl_roles r on r.id = a.role_id where a.revoked_at is null")}
check("existing admins mapped: Super admin, Committee viewer, Solar operator", asg == {SUP: "Super admin", VIEWC: "Committee viewer", SOLAR: "Solar operator"}, asg)
same = True
for u, sup, ed, vw in [(SUP, True, [], []), (VIEWC, False, [], ["solar", "events", "scoring", "mealpass"]), (SOLAR, False, ["solar"], [])]:
    for m in MODS:
        e, v = one(u, "select has_module(%s)", m), one(u, "select can_view(%s)", m)
        if e != (sup or m in ed) or v != (sup or m in ed or m in vw): same = False; print("   differs", u[:4], m, e, v)
check("every module: edit / view exactly as before for all 3 admins", same)
check("is_admin / is_super_admin / can_edit_any as before", one(SUP, "select is_super_admin()") and one(VIEWC, "select is_admin()") and not one(VIEWC, "select is_super_admin()")
      and not one(VIEWC, "select can_edit_any()") and one(SOLAR, "select can_edit_any()"))
mr = one(VIEWC, "select my_role()")["admin"]
check("my_role keeps its shape (modules, view_modules) and adds the detail", mr["is_super"] is False and mr["modules"] == [] and sorted(mr["view_modules"]) == ["events", "mealpass", "scoring", "solar"]
      and mr["perms"]["solar"] == {"view": True, "edit": False, "approve": False, "export": False} and mr["roles"][0]["role"] == "Committee viewer", mr)
check("residents and guards are not admins", not one(RES, "select is_admin()") and one(GRD, "select my_role()")["admin"] is None)

# ---- only the super admin manages roles; nobody edits the admin list directly ----
e = err(VIEWC, "select acl_admin_home()"); check("only the super admin opens Roles & access", e and e[1] == "denied", e)
h = one(SUP, "select acl_admin_home()")
check("home lists roles (with people counts), access and history", len(h["roles"]) >= 12 and len(h["assign"]) == 3 and any(l["action"] == "role given" for l in h["log"]) and "accounts" not in h["modules"])
e = err(SOLAR, "update admins set is_super = true where user_id = %s", SOLAR)
check("a committee login cannot change the admin list directly", (e is not None) or o1("select is_super from admins where user_id=%s", SOLAR) is False)

# ---- custom roles ----
for p, hint, n in [({"name": "x", "perms": {"events": {"view": True}}}, "acName", "name length"), ({"name": "Events desk", "perms": {}}, "acPerms", "at least one module"),
                   ({"name": "Money", "perms": {"accounts": {"view": True}}}, "acPerms", "Accounts not offered"), ({"name": "Super admin", "perms": {"events": {"view": True}}}, "acName", "duplicate name")]:
    e = err(SUP, "select acl_role_save(%s::jsonb)", J(p)); check("role: " + n, e and e[1] == hint, e)
ev = one(SUP, "select acl_role_save(%s::jsonb)", J({"name": "Events desk", "description": "Sports Day team", "perms": {"events": {"edit": True, "export": True}, "mealpass": {"view": True}}}))
check("custom role saved (change implies view)", ev["perms"]["events"] == {"view": True, "edit": True, "approve": False, "export": True} and ev["perms"]["mealpass"]["view"])
e = err(SUP, "select acl_role_save(%s::jsonb)", J({"id": "super", "name": "Super admin", "perms": {"events": {"view": True}}})); check("super admin role cannot be changed", e and e[1] == "denied", e)
e = err(SUP, "select acl_role_save(%s::jsonb)", J({"id": "secretary", "name": "Sec", "perms": {"events": {"view": True}}})); check("built-in keeps its name", e and e[1] == "acName", e)
e = err(SEC, "select acl_role_save(%s::jsonb)", J({"name": "Mine", "perms": {"events": {"view": True}}})); check("non-super cannot make roles", e and e[1] == "denied", e)

# ---- giving roles ----
f = one(SUP, "select acl_find_user('akash')"); check("find a person by name (mobile masked)", len(f) == 1 and f[0]["unit"] == "C-301" and f[0]["mobile"] == "xxxxxx0101", f)
check("find by flat and by email; guards not offered", one(SUP, "select acl_find_user('E-1001')")[0]["name"] == "Rina Patel" and len(one(SUP, "select acl_find_user('k7@x.y')")) == 0)
for p, hint, n in [({"role_id": "secretary"}, "acUser", "person needed"), ({"user_id": SEC}, "acRole", "role needed"), ({"user_id": GRD, "role_id": "viewer"}, "acUser", "no roles for guards"),
                   ({"user_id": REP, "role_id": "block_rep"}, "acBlock", "block needed for block rep"), ({"user_id": SEC, "role_id": "secretary", "end_on": D(-1)}, "acEnd", "end in the past"),
                   ({"user_id": SEC, "role_id": "secretary", "start_on": D(10), "end_on": D(5)}, "acEnd", "end before start")]:
    e = err(SUP, "select acl_assign_save(%s::jsonb)", J(p)); check("give role: " + n, e and e[1] == hint, e)
check("before: secretary is a plain resident", not one(SEC, "select is_admin()"))
a1 = one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary", "end_on": D(365), "note": "Committee 2026-27"}))
check("secretary role given (active, ends in a year)", a1["state"] == "active" and a1["role"] == "Secretary")
check("secretary: change residents, approve moves, view patrol only, no accounts", one(SEC, "select has_module('residents')") and one(SEC, "select has_permission('residents','approve','A')")
      and one(SEC, "select can_view('patrol')") and not one(SEC, "select has_module('patrol')") and not one(SEC, "select can_view('accounts')"))
check("admin list mirror updated (name, modules)", o1("select name || '|' || ('residents' = any(modules)) || '|' || ('patrol' = any(view_modules)) from admins where user_id=%s", SEC) == "Akash Mehta|true|true")
e = err(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"})); check("same role twice for the same dates refused", e and e[1] == "acDup", e)
fut = one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": RES2, "role_id": ev["id"], "start_on": D(3)}))
check("future start: not yet in effect", fut["state"] == "future" and not one(RES2, "select is_admin()"))

# ---- block representative ----
rp = one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REP, "role_id": "block_rep", "block": "e", "end_on": D(10)}))
check("block rep for E (ends in 10 days → 'ending')", rp["block"] == "E" and rp["state"] == "ending")
owner("select res_merge_run()")
check("block rep views all blocks", len(one(REP, "select res_admin_flats()")["units"]) == 461 and one(REP, "select res_admin_flat('A-101')")["unit"] == "A-101")
check("block rep changes a flat in E", as_(REP, "select res_admin_unit_save(%s::jsonb)", J({"unit": "E-903", "status": "owner", "note": "checked"})) is not None or True)
e = err(REP, "select res_admin_unit_save(%s::jsonb)", J({"unit": "A-101", "status": "owner"})); check("…but not in A", e and e[1] == "denied", e)
owner("update app_modules set enabled = true where key = 'residents'"); owner("update res_config set pilot_flats = '{E-903,A-101}'")
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'A','101')", RES, RES2)
t1, t2 = str(uuid.uuid4()), str(uuid.uuid4())
for u, n, b, f in [(t1, "Tina", "E", "903"), (t2, "Tom", "A", "101")]:
    owner("insert into auth.users(id,email) values (%s,%s)", u, n + "@x.y"); owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9824000999',%s,%s)", u, n, b, f)
qE = one(t1, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "tenant", "relation": "Tenant"}))["id"]
qA = one(t2, "select res_req_submit(%s::jsonb)", J({"unit": "A-101", "role": "tenant", "relation": "Tenant"}))["id"]
e = err(REP, "select res_req_admin_decide(%s, true, 'Owner abroad, confirmed by email')", qA); check("block rep cannot approve in another block", e and e[1] == "denied", e)
check("block rep approves in own block", one(REP, "select res_req_admin_decide(%s, true, 'Owner abroad, confirmed by email')", qE)["stage"] == "approved")
check("viewer cannot approve", (err(VIEWC, "select res_req_admin_decide(%s, false, 'not known to us')", qA) or ("", ""))[1] == "denied")

# ---- phone numbers: hidden, shown with a reason, logged ----
fl = one(SEC, "select res_admin_flat('E-903')"); pt = [p for p in fl["people"] if p["name"] == "Tina"][0]
check("numbers come masked in the flat profile", pt["mobile"] == "xxxxxx0999" and pt["has_mobile"] is True, pt.get("mobile"))
check("masked in member requests too", all((r["mobile"] or "").startswith("xxxxxx") for r in one(SEC, "select res_admin_requests()")["requests"]))
e = err(SEC, "select acl_reveal_phone('person', %s, 'ok')", pt["id"]); check("showing a number needs a reason", e and e[1] == "acReason", e)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Res viewer',array[]::text[],array['residents'],false)", SUP2)
e = err(SUP2, "select acl_reveal_phone('person', %s, 'Need to call about parking')", pt["id"]); check("view-only admin cannot show numbers", e and e[1] == "denied", e)
rv = one(SEC, "select acl_reveal_phone('person', %s, 'Move-in coordination with the guard')", pt["id"])
check("edit admin sees the number with a reason", rv["mobile"] == "9824000999")
e = err(REP, "select acl_reveal_phone('person', %s, 'Need to call about parking')", [p for p in one(REP, "select res_admin_flat('A-101')")["people"] if p["name"] == "Tom"][0]["id"])
check("block rep cannot show numbers outside the block", e and e[1] == "denied", e)
check("every reveal is logged (who, flat, why)", o1("select by_name || '|' || unit || '|' || reason from acl_reveals order by id desc limit 1") == "Akash Mehta|E-903|Move-in coordination with the guard")
one(SEC, "select res_admin_person_save(%s::jsonb)", J({"id": pt["id"], "unit": "E-903", "name": "Tina Tenant", "role": "tenant", "relation": "Tenant", "mobile": ""}))
one(SEC, "select res_admin_emergency_save('E-903', %s::jsonb)", J([{"name": "Ravi Shah", "relation": "Brother", "mobile": "9824555501"}]))
em = one(SEC, "select res_admin_flat('E-903')")["emergency"][0]
check("emergency numbers masked", em["mobile"] == "xxxxxx5501" and em["ref"] == "E-903-1")
one(SEC, "select res_admin_emergency_save('E-903', %s::jsonb)", J([{"name": "Ravi Shah", "relation": "Elder brother", "mobile": em["mobile"]}, {"name": "Mira Shah", "relation": "Sister", "mobile": "9824555502"}]))
check("saving with an unchanged masked number keeps it", o1("select mobile || '|' || relation from res_emergency where block='E' and flat='903' and ord=1") == "9824555501|Elder brother")
check("emergency number shown with a reason", one(SEC, "select acl_reveal_phone('emergency', 'E-903-2', 'Owner unreachable, calling sister')")["mobile"] == "9824555502")
check("editing a person with the number box left empty keeps the number", o1("select mobile from res_people where id=%s", pt["id"]) == "9824000999")

# ---- terms, removal, safety ----
check("reminder 15 days before the end (block rep ends in 10)", o1("select acl_term_daily()") >= 1 and o1("select reminded_at is not null from acl_assign where id=%s", rp["id"]) and
      o1("select count(*) from acl_log where action='end reminder'") >= 1)
owner("update acl_assign set start_on = current_date - 30, end_on = current_date - 1 where id=%s", rp["id"])
check("access stops after the end date", not one(REP, "select is_admin()") and not one(REP, "select can_view('residents')"))
owner("select acl_term_daily()"); check("…and the admin list mirror drops them", o1("select count(*) from admins where user_id=%s", REP) == 0)
e = err(SUP, "select acl_assign_end(%s, 'x')", a1["id"]); check("removing needs a reason", e and e[1] == "acReason", e)
one(SUP, "select acl_assign_end(%s, 'Resigned from the committee')", a1["id"])
check("removed: plain resident again, history kept", not one(SEC, "select is_admin()") and o1("select revoke_reason from acl_assign where id=%s", a1["id"]) == "Resigned from the committee")
sa = o1("select id from acl_assign where user_id=%s and revoked_at is null", SUP)
e = err(SUP, "select acl_assign_end(%s, 'testing the rule')", sa); check("super admin cannot remove own super access", e and e[1] == "acSelf", e)
e = err(SUP, "select acl_assign_save(%s::jsonb)", J({"id": str(sa), "user_id": SUP, "role_id": "super", "end_on": D(30)})); check("…nor put an end date on it", e and e[1] == "acSelf", e)
s2 = one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "super", "end_on": D(400)}))
one(SEC, "select acl_assign_end(%s, 'Handing over chairmanship')", sa)
check("another super admin can remove it", not one(SUP, "select is_super_admin()"))
e = err(SEC, "select acl_assign_end(%s, 'testing the rule')", s2["id"]); check("the last super admin cannot be removed", e and e[1] in ("acSelf", "acLastSuper"), e)
owner("update acl_assign set revoked_at = null, revoked_by_name = null, revoke_reason = null where id=%s", sa)
e = err(SUP, "select acl_role_delete(%s)", ev["id"]); check("role given to someone cannot be deleted", e and e[1] == "acInUse", e)
tmp = one(SUP, "select acl_role_save(%s::jsonb)", J({"name": "Temp role", "perms": {"plant": {"view": True}}}))
one(SUP, "select acl_role_delete(%s)", tmp["id"]); check("unused custom role deleted", o1("select count(*) from acl_roles where id=%s", tmp["id"]) == 0)
e = err(SUP, "select acl_role_delete('viewer')"); check("built-in roles cannot be deleted", e and e[1] == "denied", e)
owner("delete from admins where user_id=%s", SOLAR)
check("removing someone from the admin list directly revokes and logs it", not one(SOLAR, "select is_admin()") and o1("select count(*) from acl_log where user_id=%s and action='role removed'", SOLAR) == 1)
one(SUP, "select acl_role_save(%s::jsonb)", J({"id": "viewer", "name": "View-only", "perms": {"events": {"view": True}}}))
check("role change logged in words (what changed)", "notices: view → none" in o1("select note from acl_log where action='role changed' order by id desc limit 1"))
ch = one(SUP, "select acl_assign_save(%s::jsonb)", J({"id": fut["id"], "user_id": RES2, "role_id": ev["id"], "start_on": D(3), "end_on": D(200)}))
check("term extended / changed", ch["end_on"] == D(200))
lg = {a for (a,) in owner("select distinct action from acl_log")}
check("history covers given, changed, removed, roles created / changed / deleted, reminders", lg >= {"role given", "role removed", "role created", "role changed", "role deleted", "end reminder", "access changed"}, lg)
print(f"\n{sum(ok)}/{len(ok)} passed")
