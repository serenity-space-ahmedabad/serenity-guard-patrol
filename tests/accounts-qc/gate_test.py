import psycopg2, json, uuid
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute("begin; set local role authenticated; select set_config('request.jwt.claim.sub', %s, true)", (u,)); cur.execute(q, a); r = cur.fetchall(); cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
R1, R2, R3, G, X = [str(uuid.uuid4()) for _ in range(5)]
for i, u in enumerate([R1, R2, R3, G, X]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"g{i}@x.y")
for u, n, b, f in [(R1, "Biren", "E", "903"), (R2, "Binjal", "E", "903"), (R3, "Sachin", "I", "202"), (X, "Xavier", "A", "101")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("insert into guards(id, code, name, role, active) values (%s, 'G9', 'Gate guard', 'guard', true)", G)
# pilot rules first
e = err(G, "select gate_board()"); check("guards blocked while gate is off for guards", e and e[1] == "denied", e)
e = err(R3, "select gate_join('I','202','owner')"); check("non-pilot flat cannot join", e and e[1] == "gPilot", e)
# only committee-verified units may join (profile flat alone is not enough)
owner("update gate_config set guards_enabled = true, pilot_flats = '{E-903,I-202}'")
e = err(R1, "select gate_join('E','903','owner')"); check("unverified profile cannot join", e and e[1] == "gPilot", e)
check("unverified: home says not pilot", one(R1, "select gate_res_home()") == {"pilot_ok": False})
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'I','202')", R1, R3)
# join flow
check("join → pending", one(R1, "select gate_join('E','903','owner')")["status"] == "pending")
e = err(R1, "select gate_create_pass('guest','Ravi',null,null,null,null,8,null,null,false,null)"); check("pending member cannot make pass", e and e[1] == "gNotMember", e)
owner("update gate_members set status='approved' where user_id=%s", R1)       # committee approves first member
one(R2, "select gate_join('E','903','family')")
e = err(R3, "select gate_member_decide(%s,'approved')", R2); check("other flat cannot approve", e and e[1] == "denied", e)
as_(R1, "select gate_member_decide(%s,'approved')", R2); check("flat member approves family", owner("select status from gate_members where user_id=%s", R2)[0][0] == "approved")
one(R3, "select gate_join('I','202','owner')"); owner("update gate_members set status='approved' where user_id=%s", R3)
e = err(R1, "select gate_join('Z','1','owner')"); check("bad / unverified flat refused", e is not None, e)
e = err(X, "select gate_join('A','101','owner')"); check("other residents cannot join at all", e and e[1] == "gPilot", e)
check("other residents: home hidden", one(X, "select gate_res_home()") == {"pilot_ok": False})
# guard → visitor → approval
e = err(R1, "select gate_new_visit('guest','Ravi',null,null,null,null,'E','903',null)"); check("resident cannot create gate entry", e and e[1] == "denied", e)
v = one(G, "select gate_new_visit('guest','Ravi Kumar','9876543210',null,'gj01ab1234','Family visit','E','903',null)")
check("guest waits for approval", v["status"] == "waiting" and v["vehicle"] == "GJ01AB1234", v)
e = err(R3, "select gate_decide(%s,'approve')", v["id"]); check("other flat cannot approve visitor", e and e[1] == "denied", e)
d = one(R2, "select gate_decide(%s,'approve')", v["id"]); check("flat member approves", d["ok"] and d["status"] == "approved", d)
d = one(R1, "select gate_decide(%s,'deny')", v["id"]); check("second answer told who answered", d["ok"] is False and d["by"] == "Binjal", d)
r = one(G, "select gate_guard_set(%s,'in',null)", v["id"]); check("guard lets approved guest in", r["status"] == "inside" and r["in_at"])
r = one(G, "select gate_guard_set(%s,'out',null)", v["id"]); check("guest out", r["status"] == "left" and r["out_at"])
v2 = one(G, "select gate_new_visit('delivery',null,null,'Swiggy',null,null,'I','202',null)")
c = one(G, "select gate_flat_contacts('I','202')"); check("guard gets flat numbers to call", c and c[0]["name"] == "Sachin", c)
check("resident cannot read contacts", one(R1, "select gate_flat_contacts('I','202')") == [])
r = one(G, "select gate_guard_set(%s,'call_ok','Spoke to Sachin')", v2["id"]); check("approved by call → inside", r["status"] == "inside" and r["via"] == "call")
# passes
p = one(R1, "select gate_create_pass('guest','Meena','9811111111',null,null,null,4,null,null,false,null)")
check("quick pass 6-digit code, 1 use", len(p["code"]) == 6 and p["max_uses"] == 1, p)
info = one(G, "select gate_code(%s,false,null,null,null)", p["code"]); check("guard checks code", info["type"] == "pass" and info["flat"] == "903" and info["left"] == 1, info)
use = one(G, "select gate_code(%s,true,null,null,null)", p["code"]); check("guard uses pass → inside", use["visit"]["status"] == "inside" and use["visit"]["via"] == "pass")
e = err(G, "select gate_code(%s,true,null,null,null)", p["code"]); check("used pass refused", e and e[1] == "gUsed", e)
e = err(R1, "select gate_create_pass('group','Party',null,null,null,null,6,null,1,false,null)"); check("group needs limit", e and e[1] == "gNeedLimit", e)
g = one(R1, "select gate_create_pass('group','Birthday party',null,null,null,null,6,null,3,true,null)")
for k in range(3): one(G, "select gate_code(%s,true,%s,null,null)", g["code"], f"Guest {k}")
e = err(G, "select gate_code(%s,true,null,null,null)", g["code"]); check("group pass stops at limit", e and e[1] == "gUsed", e)
check("private pass entries are private", owner("select bool_and(private) from gate_visits where pass_id=%s", g["id"])[0][0] is True)
fr = one(R1, "select gate_create_pass('frequent','Nurse Asha','9822222222',null,null,null,null,60,null,false,null)")
check("frequent pass unlimited for 60 days", fr["max_uses"] is None and fr["valid_to"] > fr["valid_from"])
dl = one(R1, "select gate_create_pass('delivery',null,null,'Amazon',null,null,2,null,null,false,null)")
v3 = one(G, "select gate_new_visit('delivery',null,null,'Amazon',null,null,'E','903',null)"); check("delivery pass → straight in", v3["status"] == "inside" and v3["via"] == "pass", v3)
v4 = one(G, "select gate_new_visit('delivery',null,null,'Zomato',null,null,'E','903',null)"); check("other company still asks", v4["status"] == "waiting")
fut = one(R1, "select gate_create_pass('guest','Later',null,null,null,now()+interval '1 day',4,null,null,false,null)")
e = err(G, "select gate_code(%s,true,null,null,null)", fut["code"]); check("future pass not yet valid", e and e[1].startswith("gNotYet"), e)
e = err(G, "select gate_code('000000',false,null,null,null)"); check("wrong code message", e and e[1] == "gBadCode", e)
as_(R2, "select gate_cancel_pass(%s)", fr["id"]); e = err(G, "select gate_code(%s,false,null,null,null)", fr["code"]); check("cancelled pass refused", e and e[1] == "gBadCode", e)
# daily help
s = one(G, "select gate_guard_add_staff('Kali Bahan','9811122233','Maid',null,array['E-903','I-202','Z-1'])")
check("guard adds maid with code", len(s["code"]) == 6)
check("linked to 2 real flats", owner("select count(*) from gate_staff_flats where staff_id=%s", s["id"])[0][0] == 2)
r = one(G, "select gate_code(%s,true,null,null,null)", s["code"]); check("maid in → visits per flat", r["action"] == "in" and owner("select count(*) from gate_visits where staff_id=%s and status='inside'", s["id"])[0][0] == 2)
r = one(G, "select gate_code(%s,true,null,null,null)", s["code"]); check("maid out closes all", r["action"] == "out" and owner("select count(*) from gate_visits where staff_id=%s and status='inside'", s["id"])[0][0] == 0)
f = one(R3, "select gate_res_staff('find',null,null,'98111 22233',null,null)"); check("resident finds help by mobile", f["found"] and f["name"] == "Kali Bahan")
one(R3, "select gate_res_staff('remove',%s,null,null,null,null)", s["id"]); check("resident removes help from own flat only", owner("select count(*) from gate_staff_flats where staff_id=%s", s["id"])[0][0] == 1)
a = one(R3, "select gate_res_staff('add',null,'Cook Ramesh','9898989898','Cook',null)"); check("resident adds own help", a["ok"] and len(a["code"]) == 6)
e = err(R3, "select gate_res_staff('add',null,'X','123','Cook',null)"); check("bad mobile message", e and e[1].startswith("needMob"), e)
# resident home + board
h = one(R1, "select gate_res_home()"); check("home: members, passes, staff, today", len(h["members"]) == 2 and len(h["passes"]) >= 2 and len(h["staff"]) == 1 and len(h["today"]) >= 4, {k: len(h[k]) for k in ["members","passes","staff","today","waiting"]})
check("home: waiting list has zomato", any(w["company"] == "Zomato" for w in h["waiting"]))
check("outsider sees no flat data", one(X, "select gate_res_home()").get("waiting") is None)
b = one(G, "select gate_board()"); check("guard board has open entries", len(b["open"]) >= 3 and b["counts"]["inside"] >= 1, b["counts"])
e = err(R1, "select gate_board()"); check("resident cannot open board", e and e[1] == "denied", e)
# RLS: residents cannot read tables directly
check("resident cannot read gate_visits table", as_(R1, "select count(*) from gate_visits")[0][0] == 0)
# expiry tick
owner("update gate_visits set created_at = now() - interval '2 hours' where id=%s", v4["id"]); owner("select gate_tick()")
check("unanswered request expires", owner("select status from gate_visits where id=%s", v4["id"])[0][0] == "expired")
print(f"{sum(ok)}/{len(ok)} passed")
