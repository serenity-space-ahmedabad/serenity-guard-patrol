# Joining, approvals, move-in / move-out, several units (Phase 1 part b) — database tests (synthetic data)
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
today = datetime.date.today()   # tests run in India time on the CI box; dates below are days apart, so the offset does not matter
D = lambda n: str(today + datetime.timedelta(days=n))

ADM, COMM, VIEW, OWN, TEN, FAM, ASHA, OUT, GRD, FAM2 = [str(uuid.uuid4()) for _ in range(10)]
for i, u in enumerate([ADM, COMM, VIEW, OWN, TEN, FAM, ASHA, OUT, GRD, FAM2]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"j{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Akash',array['residents'],false)", COMM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['residents'],false)", VIEW)
owner("insert into guards(id, code, name, role, active) values (%s, 'G9', 'Ramesh guard', 'guard', true)", GRD)
up = o1("insert into acc_maint_uploads(month,file_name,rows) values (date_trunc('month', now())::date,'statement.xlsx',2) returning id")
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','903','Biren H Shah',1250,0,2500,60),(%s,'A','101','Asha Patel',1450,1450,0,0)", up, up)
owner("select res_merge_run()")
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Biren Shah','9824011111','E','903')", OWN)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903')", OWN)          # dues link → owner of E-903
for u, n, m, b, f in [(TEN, "Tina Tenant", "9824022222", "E", "903"), (FAM, "Kavya Shah", "9824033333", "E", "903"), (ASHA, "Asha Patel", "9824066666", "A", "101"), (OUT, "Om Outsider", "9824077777", "B", "202"), (FAM2, "Neel Shah", "9824088888", "E", "903")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,%s,%s,%s)", u, n, m, b, f)
owner("update res_config set pilot_flats = '{E-903,A-101}'")

# ---- switch and pilot ----
check("module starts off: nothing for residents", one(OWN, "select res_res_home()") == {"pilot_ok": False})
e = err(TEN, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "tenant", "relation": "Tenant"})); check("module off: no requests", e and e[1] == "rjPilot", e)
owner("update app_modules set enabled = true where key = 'residents'")
h = one(OWN, "select res_res_home()")
check("owner sees E-903 as a member (owner, primary)", h["pilot_ok"] and [(u["unit"], u["role"], u["state"], u["primary"]) for u in h["units"]] == [("E-903", "owner", "member", True)], h.get("units"))
check("statement owner of E-903 was linked by the merge, not doubled", o1("select count(*) from res_people where block='E' and flat='903' and role='owner'") == 1)
check("outside the pilot: nothing", one(OUT, "select res_res_home()") == {"pilot_ok": False})
ht = one(TEN, "select res_res_home()")
check("new login on E-903 is asked its role", [(u["unit"], u["state"]) for u in ht["units"]] == [("E-903", "role_needed")], ht.get("units"))

# ---- validation ----
for p, hint, n in [({"unit": "", "role": "tenant", "relation": "Tenant"}, "rjUnit", "unit needed"), ({"unit": "Z-1", "role": "tenant", "relation": "Tenant"}, "rjUnit", "unknown flat"),
                   ({"unit": "B-202", "role": "tenant", "relation": "Tenant"}, "rjPilot", "flat outside the pilot"), ({"unit": "E-903", "role": "boss", "relation": "Tenant"}, "rjRole", "role checked"),
                   ({"unit": "E-903", "role": "tenant", "relation": ""}, "rjRelation", "relation needed"), ({"unit": "E-903", "role": "tenant", "relation": "Tenant", "note": "x" * 301}, "rjNote", "note length")]:
    e = err(TEN, "select res_req_submit(%s::jsonb)", J(p)); check("join: " + n, e and e[1] == hint, e)
e = err(OWN, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "owner", "relation": "Self"})); check("already a member cannot ask again", e and e[1] == "rjAlready", e)
nop = str(uuid.uuid4()); owner("insert into auth.users(id,email) values (%s,'np@x.y')", nop)
e = err(nop, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "family", "relation": "Son"})); check("profile needed first", e and e[1] == "gNoProfile", e)

# ---- tenant: owner → committee ----
r = one(TEN, "select res_req_submit(%s::jsonb)", J({"unit": "e-903", "role": "tenant", "relation": "Tenant", "note": "Agreement from 1-Jan"}))
check("tenant request goes to the owner first", r["stage"] == "owner", r)
e = err(TEN, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "tenant", "relation": "Tenant"})); check("no second open request", e and e[1] == "rjDup", e)
check("tenant waits (state shown)", one(TEN, "select res_res_home()")["units"][0]["state"] == "waiting")
ta = one(OWN, "select res_res_home()")["to_approve"]
check("owner sees it to approve, marked as a role confirmation", len(ta) == 1 and ta[0]["name"] == "Tina Tenant" and ta[0]["kind"] == "role", ta)
e = err(TEN, "select res_req_owner_decide(%s, true, null)", r["id"]); check("cannot approve own request", e and e[1] == "denied", e)
e = err(FAM, "select res_req_owner_decide(%s, true, null)", r["id"]); check("a non-owner cannot approve", e and e[1] == "denied", e)
e = err(OWN, "select res_req_owner_decide(%s, false, 'no')", r["id"]); check("owner's rejection needs a reason", e and e[1] == "rjReason", e)
check("owner approves → committee next", one(OWN, "select res_req_owner_decide(%s, true, null)", r["id"])["stage"] == "committee")
check("not a member until the committee approves", o1("select role is null from res_people where user_id=%s", TEN))
e = err(OWN, "select res_req_owner_decide(%s, true, null)", r["id"]); check("owner cannot answer twice", e and e[1] == "rjGone", e)
e = err(VIEW, "select res_req_admin_decide(%s, true, null)", r["id"]); check("view-only committee cannot decide", e and e[1] == "denied", e)
ar = one(VIEW, "select res_admin_requests()")
check("committee list shows owner's approval and dues", ar["requests"][0]["owner_by_name"] == "Biren Shah" and float(ar["requests"][0]["dues"]) == 2500, ar["requests"][0])
check("committee approves", one(COMM, "select res_req_admin_decide(%s, true, null)", r["id"])["stage"] == "approved")
check("tenant is now a member with role tenant (same record)", o1("select role||'|'||relation||'|'||status from res_people where user_id=%s", TEN) == "tenant|Tenant|active" and o1("select count(*) from res_people where user_id=%s", TEN) == 1)
check("gate member list updated", o1("select role||'|'||status from gate_members where user_id=%s", TEN) == "tenant|approved")
check("'role not known' issue resolved", o1("select count(*) from res_merge_issues where user_id=%s and not resolved", TEN) == 0)

# ---- family, owner-only setting ----
e = err(COMM, "select res_admin_settings(%s::jsonb)", J({"approval": "owner_only"})); check("only the super admin changes the approval setting", e and e[1] == "denied", e)
e = err(ADM, "select res_admin_settings(%s::jsonb)", J({"approval": "anyone"})); check("approval setting checked", e and e[1] == "rsApproval", e)
one(ADM, "select res_admin_settings(%s::jsonb)", J({"approval": "owner_only"}))
r2 = one(FAM, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "family", "relation": "Daughter"}))
check("owner only: owner's yes is final", one(OWN, "select res_req_owner_decide(%s, true, null)", r2["id"])["stage"] == "approved" and o1("select role from res_people where user_id=%s", FAM) == "family")
one(ADM, "select res_admin_settings(%s::jsonb)", J({"approval": "owner_committee"}))
r3 = one(FAM2, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "family", "relation": "Son"}))
check("family: committee's yes is enough, no reason and no owner needed (25-Dec rule)", one(COMM, "select res_req_admin_decide(%s, true, null)", r3["id"])["stage"] == "approved"
      and o1("select role from res_people where user_id=%s", FAM2) == "family")
check("family request also reached the committee's inbox", o1("select count(*) from notif_inbox where tag=%s", "res-req-" + r3["id"]) >= 2)

# family with owner + committee setting: the owner's yes is final too
FAM3 = str(uuid.uuid4()); owner("insert into auth.users(id,email) values (%s,'j99@x.y')", FAM3)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Mira Shah','9824099999','E','903')", FAM3)
r5 = one(FAM3, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "family", "relation": "Mother"}))
check("family, owner + committee setting: owner's yes is final", one(OWN, "select res_req_owner_decide(%s, true, null)", r5["id"])["stage"] == "approved" and o1("select role from res_people where user_id=%s", FAM3) == "family")
e = err(COMM, "select res_req_admin_decide(%s, true, null)", r5["id"]); check("…and the committee cannot decide it again", e and e[1] == "rjGone", e)

# ---- owner joining: statement owner confirmed by the committee ----
check("Asha's sign-up is not linked by name alone", o1("select count(*) from res_people where block='A' and flat='101'") == 2 and o1("select status from res_people where block='A' and flat='101' and user_id is null") == "not_joined")
r4 = one(ASHA, "select res_req_submit(%s::jsonb)", J({"unit": "A-101", "role": "owner", "relation": "Self"}))
check("owner request goes straight to the committee", r4["stage"] == "committee")
check("committee sees the matching statement owner", [x for x in one(COMM, "select res_admin_requests()")["requests"] if x["id"] == r4["id"]][0]["statement_owner"] == "Asha Patel")
e = err(COMM, "select res_req_admin_decide(%s, false, 'x')", r4["id"]); check("rejection needs a reason", e and e[1] == "rjReason", e)
one(COMM, "select res_req_admin_decide(%s, true, null)", r4["id"])
check("approved owner joins the statement record (one person, active, primary)", o1("select count(*) from res_people where block='A' and flat='101'") == 1
      and o1("select status||'|'||role||'|'||is_primary||'|'||user_id from res_people where block='A' and flat='101'") == f"active|owner|true|{ASHA}")
# several flats on one login
owner("update res_config set pilot_flats = '{E-903,A-101,A-102}'")
r5 = one(ASHA, "select res_req_submit(%s::jsonb)", J({"unit": "A-102", "role": "owner", "relation": "Self"}))
one(COMM, "select res_req_admin_decide(%s, true, null)", r5["id"])
check("one login, two flats (unit switcher list)", [u["unit"] for u in one(ASHA, "select res_res_home()")["units"]] == ["A-101", "A-102"])
check("gate keeps its first flat (one per login)", o1("select flat from gate_members where user_id=%s", ASHA) == "101")
r6 = one(OUT, "select res_req_submit(%s::jsonb)", J({"unit": "A-101", "role": "tenant", "relation": "Tenant"}))
one(OUT, "select res_req_cancel(%s)", r6["id"])
e = err(OUT, "select res_req_cancel(%s)", r6["id"]); check("cancelled request cannot be cancelled again", e and e[1] == "rjGone", e)
r7 = one(OUT, "select res_req_submit(%s::jsonb)", J({"unit": "A-101", "role": "tenant", "relation": "Tenant"}))
e = err(ASHA, "select res_req_owner_decide(%s, false, 'Not my tenant')", r7["id"])
check("owner's rejection is recorded with the reason", e is None and o1("select stage||'|'||reason from res_requests where id=%s", r7["id"]) == "rejected|Not my tenant")

# ---- moves ----
tp = o1("select id from res_people where user_id=%s", TEN); fp = o1("select id from res_people where user_id=%s", FAM); op = o1("select id from res_people where user_id=%s", OWN)
base = {"unit": "E-903", "kind": "out", "on_date": D(5), "slot": "am", "labourers": 4, "vehicle": "Tempo GJ01AB1234", "people": [tp]}
for ch, hint, n in [({"kind": "x"}, "rmKind", "kind"), ({"on_date": ""}, "rmDate", "date needed"), ({"on_date": D(-1)}, "rmDate", "no past date"), ({"on_date": D(200)}, "rmDate", "too far ahead"),
                    ({"slot": "night"}, "rmSlot", "slot"), ({"labourers": 50}, "rmLab", "labourers"), ({"vehicle": "x" * 41}, "rmVeh", "vehicle length"),
                    ({"people": [op]}, "rmPeople", "owner cannot be marked leaving"), ({"kind": "in", "names": ""}, "rmNames", "who moves in")]:
    e = err(TEN, "select res_move_submit(%s::jsonb)", J({**base, **ch})); check("move: " + n, e and e[1] == hint, e)
e = err(OUT, "select res_move_submit(%s::jsonb)", J(base)); check("move: only members of the flat", e and e[1] == "denied", e)
m1 = one(TEN, "select res_move_submit(%s::jsonb)", J(base))
check("move-out with dues is accepted with a dues warning", m1["warnings"] == ["dues"] and float(m1["checks"]["dues"]) == 2500, m1)
e = err(TEN, "select res_move_submit(%s::jsonb)", J(base)); check("one move-out per flat per date", e and e[1] == "rmDup", e)
e = err(COMM, "select res_move_admin_decide(%s, true, null, null)", m1["id"]); check("dues pending: approval blocked", e and e[1] == "rmDues" and "2,500" in e[0], e)
e = err(COMM, "select res_move_admin_decide(%s, true, null, 'ok')", m1["id"]); check("override needs a real reason", e and e[1] == "rmDues", e)
one(COMM, "select res_move_admin_decide(%s, true, null, 'Owner paid by cheque, clearing on Monday')", m1["id"])
check("approved with the override recorded; access not ended before the date", o1("select status||'|'||(override_reason is not null)||'|'||(access_ended_at is null) from res_moves where id=%s", m1["id"]) == "approved|true|true"
      and o1("select status from res_people where id=%s", tp) == "active")
# tenant move-in needs NOC or agreement
mi = one(OWN, "select res_move_submit(%s::jsonb)", J({"unit": "E-903", "kind": "in", "on_date": D(10), "slot": "pm", "names": "New tenant family (3)", "as_tenant": True}))
check("tenant move-in without NOC: warning", mi["warnings"] == ["noc"], mi)
e = err(COMM, "select res_move_admin_decide(%s, true, null, null)", mi["id"]); check("tenant move-in blocked without NOC or agreement", e and e[1] == "rmNoc", e)
one(COMM, "select res_admin_tenancy_save(%s::jsonb)", J({"unit": "E-903", "start_on": D(8), "end_on": D(373), "tenants": [tp]}))
check("with a rent agreement it can be approved", one(COMM, "select res_move_admin_decide(%s, true, null, null)", mi["id"])["status"] == "approved")
mo = one(OWN, "select res_move_submit(%s::jsonb)", J({"unit": "E-903", "kind": "in", "on_date": D(12), "slot": "am", "names": "My parents"}))
check("owner's own family move-in needs no NOC", mo["warnings"] == [])
e = err(COMM, "select res_move_admin_decide(%s, false, 'no')", mo["id"]); check("move rejection needs a reason", e and e[1] == "rmReason", e)
one(COMM, "select res_move_admin_decide(%s, false, 'Lift maintenance that day, please choose another date')", mo["id"])
# today: guard list and access ending
m2 = one(FAM, "select res_move_submit(%s::jsonb)", J({"unit": "E-903", "kind": "out", "on_date": D(0), "slot": "pm", "labourers": 2, "people": [fp]}))
one(COMM, "select res_move_admin_decide(%s, true, null, 'Hostel move only, dues are the owner''s matter')", m2["id"])
check("move-out dated today ends access now", o1("select status from res_people where id=%s", fp) == "left" and o1("select count(*) from gate_members where user_id=%s", FAM) == 0)
check("login kept (profile remains)", o1("select count(*) from ev_profiles where user_id=%s", FAM) == 1)
check("left member no longer sees the flat", one(FAM, "select res_res_home()").get("units") in ([], None))
e = err(FAM, "select res_move_cancel(%s)", m2["id"]); check("ended move cannot be cancelled by the person who left", e and e[1] == "denied", e)
g = one(GRD, "select res_moves_guard()")
check("guard sees today's approved move", len(g) == 1 and g[0]["unit"] == "E-903" and g[0]["kind"] == "out" and g[0]["leaving"] == "Kavya Shah" and g[0]["slot_txt"] == "14:00–18:00", g)
e = err(TEN, "select res_moves_guard()"); check("residents cannot read the guard list", e and e[1] == "denied", e)
one(GRD, "select res_move_guard_done(%s)", m2["id"])
check("guard marks it done", o1("select status||'|'||done_by_name from res_moves where id=%s", m2["id"]) == "done|Ramesh guard")
e = err(GRD, "select res_move_guard_done(%s)", m1["id"]); check("guard cannot complete a move of another day", e and e[1] == "rmGone", e)
check("daily job is safe to run again", o1("select res_move_end_access()") == 0)
# the tenant's future move-out, when its day comes
owner("update res_moves set on_date = current_date - 1 where id=%s", m1["id"])
check("daily job ends the tenant's access and the agreement", o1("select res_move_end_access()") == 1 and o1("select status from res_people where id=%s", tp) == "left"
      and o1("select status from res_tenancies where block='E' and flat='903' order by created_at desc limit 1") == "ended")
# cancel and settings
m3 = one(OWN, "select res_move_submit(%s::jsonb)", J({"unit": "E-903", "kind": "in", "on_date": D(20), "slot": "am", "names": "Cousin"}))
one(OWN, "select res_move_cancel(%s)", m3["id"]); check("member cancels a pending move", o1("select status from res_moves where id=%s", m3["id"]) == "cancelled")
e = err(ADM, "select res_admin_settings(%s::jsonb)", J({"slots": [{"from": "13:00", "to": "09:00"}]})); check("slot times checked", e and e[1] == "rsSlots", e)
e = err(ADM, "select res_admin_settings(%s::jsonb)", J({"pilot_flats": ["E-903", "Z-9"]})); check("pilot flats checked", e and e[1] == "rsPilot", e)
one(ADM, "select res_admin_settings(%s::jsonb)", J({"blocked_dates": [D(25)], "slots": [{"from": "09:00", "to": "12:00"}, {"from": "15:00", "to": "19:00"}]}))
e = err(OWN, "select res_move_submit(%s::jsonb)", J({"unit": "E-903", "kind": "in", "on_date": D(25), "slot": "s1", "names": "Cousin"})); check("blocked date refused", e and e[1] == "rmDate", e)
check("new slots used", one(OWN, "select res_move_submit(%s::jsonb)", J({"unit": "E-903", "kind": "in", "on_date": D(26), "slot": "s2", "names": "Cousin"}))["warnings"] == [])
h = one(OWN, "select res_res_home()")
check("resident home: people, moves, dues per flat", len(h["moves"]) >= 4 and float(h["dues"]["E-903"]) == 2500 and any(p["name"] == "Neel Shah" for p in h["people"]), {k: h[k] for k in ("dues",)})
check("committee list has moves with live checks", all("checks" in m for m in one(VIEW, "select res_admin_requests()")["moves"]))
lg = {a for (a,) in owner("select distinct action from res_log")}
check("audit log covers requests, owner and committee decisions, moves and settings", lg >= {"join request", "request approved by owner", "request approved", "request rejected by owner", "request cancelled",
      "move-out requested", "move-out approved", "move-in approved", "move rejected", "move cancelled", "move-out completed", "moved out", "joining & move settings"}, lg)
print(f"\n{sum(ok)}/{len(ok)} passed")
