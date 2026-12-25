# Phone numbers hidden in Gate, Daily help, NOC, Hall, EV, Events and Meal Pass admin screens — database tests (synthetic data)
import psycopg2, json, uuid, re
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
FULL = re.compile(r"\b[6-9]\d{9}\b")
nums = lambda x: set(FULL.findall(J(x, default=str)))

SUP, STF, STV, HALL, EVT, MEAL, GRD, RES = [str(uuid.uuid4()) for _ in range(8)]
for i, u in enumerate([SUP, STF, STV, HALL, EVT, MEAL, GRD, RES]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"p{i}@x.y")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren',array[]::text[],array[]::text[],true)", SUP)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Staff desk',array['staff','noc'],array[]::text[],false)", STF)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['staff','noc','venue','events','mealpass'],false)", STV)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Hall desk',array['venue'],array[]::text[],false)", HALL)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Events desk',array['events'],array[]::text[],false)", EVT)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Meal desk',array['mealpass'],array[]::text[],false)", MEAL)
owner("insert into guards(id, code, name, role, active) values (%s, 'G7', 'Gate guard', 'guard', true)", GRD); owner("update gate_config set guards_enabled = true")

# ---- data ----
sid = o1("insert into gate_staff(name,kind,code,mobile,status) values ('Sita','Maid','S-1','9898989898','approved') returning id")
sid2 = o1("insert into gate_staff(name,kind,code,mobile,status) values ('Sita B','Maid','S-2','+91 97000 12345','approved') returning id")
owner("insert into gate_staff_flats(staff_id,block,flat) values (%s,'E','903')", sid)
vid = o1("insert into gate_visits(kind,name,mobile,block,flat,status) values ('guest','Ravi','9123456789','E','903','waiting') returning id")
owner("insert into gate_members(user_id,block,flat,name,role,status,mobile) values (%s,'E','903','Om','owner','approved','9000011111')", RES)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Om Patel','9000011111','E','903')", RES)
nid = o1("""insert into noc_applications(block,flat,txn_type,owner_name,owner_mobile,in_name,in_mobile,in_address,in_occupation,ashant,declared_at,status,coming_as)
            values ('E','903','sale','Om Patel','9000011111','Neha Rao','9000022222','Flat 12, Shanti Nagar, Ahmedabad 380015','Software engineer','na',now(),'submitted','family') returning id""")
bid = o1("""insert into vb_bookings(block,flat,occupant,applicant_name,mobile,venue_key,venue_name,on_date,slot,occasion,guests,food,sound,undertaking_at,policy_version,status)
            values ('E','903','owner','Om Patel','9000011111','hall','Club house',current_date + 10,'day','birthday',40,'none','none',now(),1,'submitted') returning id""")
cid = o1("""insert into evc_chargers(block,flat,occupant,applicant_name,mobile,request_type,vehicle_type,vehicle_model,charger_type,kw,supply,undertaking_at,policy_version,status,photos)
            values ('E','903','owner','Om Patel','9000011111','new','car','Nexon EV','wallbox_1ph',7.2,'own_meter',now(),1,'submitted','{p.jpg}') returning id""")

# ---- no direct reading of raw numbers ----
for t, col in [("gate_visits", "mobile"), ("gate_staff", "mobile"), ("gate_members", "mobile"), ("ev_profiles", "mobile"), ("ev_people", "mobile"), ("ev_people", "parent_mobile"), ("mp_bookings", "mobile")]:
    e = err(SUP, f"select {col} from {t} limit 1"); check(f"{t}.{col}: even the super admin cannot read it directly", e and "permission denied" in e[0], e)
    e = err(SUP, f"select * from {t} limit 1"); check(f"{t}: 'select *' refused (no back door)", e and "permission denied" in e[0], e)
check("masked copies readable: gate_visits.mobile_m", as_(SUP, "select mobile_m from gate_visits where id=%s", vid) == [("xxxxxx6789",)])
check("…gate_staff with +91 and spaces masked to the last 4", as_(SUP, "select mobile_m from gate_staff where id=%s", sid2)[0][0].endswith("2345"))
check("other columns still readable (name, status)", as_(SUP, "select name, status from gate_visits where id=%s", vid) == [("Ravi", "waiting")])
check("admin can still update a row (block daily help)", err(SUP, "update gate_staff set active = false where id = %s", sid2) is None and o1("select active from gate_staff where id=%s", sid2) is False)
check("resident saves own profile with mobile through the server", err(RES, "select ev_profile_save('Om P','+91 90000 11112','e','903')") is None
      and owner("select name, mobile, block from ev_profiles where user_id=%s", RES) == [("Om P", "9000011112", "E")])
e = err(RES, "select ev_profile_save('Om P','12345','E','903')"); check("profile: bad mobile → field error", e and e[1] == "pm", e)
NEWR = str(uuid.uuid4()); owner("insert into auth.users(id,email) values (%s,'nr@x.y')", NEWR)
check("profile: a new resident's first save creates the row", err(NEWR, "select ev_profile_save('Nita Rao','9000033333','A','101')") is None and o1("select count(*) from ev_profiles where user_id=%s", NEWR) == 1)
owner("update ev_profiles set mobile='9000011111' where user_id=%s", RES)

# ---- admin screens come masked ----
for fn, u in [("staff_admin_home", STF), ("noc_admin_home", STF), ("vb_admin_home", HALL), ("evc_admin_home", SUP), ("gate_board", SUP)]:
    d = one(u, f"select {fn}()"); check(f"{fn}: no full number in the answer", not nums(d), nums(d))
nh = one(STF, "select noc_admin_home()")["apps"][0]
check("NOC: owner and buyer numbers masked (last 4 kept)", nh["owner_mobile"] == "xxxxxx1111" and nh["in_mobile"] == "xxxxxx2222", (nh["owner_mobile"], nh["in_mobile"]))
check("hall applicant masked", one(HALL, "select vb_admin_home()")["bookings"][0]["mobile"] == "xxxxxx1111")
g = one(GRD, "select gate_board()"); check("guard app keeps the full number (calls the visitor)", "9123456789" in J(g), J(g)[:300])
check("society letterhead untouched", one(STF, "select noc_admin_home()")["letterhead"]["name"].startswith("Serenity"))
d = one(STF, "select noc_decide(%s, %s::jsonb)", nid, J({"decision": "changes", "note": "Please add the sale deed copy."}))
check("NOC decision answer also masked", not nums(d), nums(d))

# ---- editing a daily help person keeps the number when unchanged ----
rates = [{"key": "utensils", "label": "Utensils", "rate": "1500", "unit": "month"}]
base = {"id": str(sid), "name": "Sita Ben", "trades": ["maid"], "rates": rates}
r = one(STF, "select staff_admin_save(%s::jsonb)", J({**base, "mobile": "xxxxxx9898"}))
check("masked number sent back: stored number kept", o1("select mobile from gate_staff where id=%s", sid) == "9898989898" and not nums(r), (o1("select mobile from gate_staff where id=%s", sid), nums(r)))
one(STF, "select staff_admin_save(%s::jsonb)", J({**base, "mobile": ""}))
check("empty number: stored number kept", o1("select mobile from gate_staff where id=%s", sid) == "9898989898")
one(STF, "select staff_admin_save(%s::jsonb)", J({**base, "mobile": "9797979797"}))
check("new number typed: saved", o1("select mobile from gate_staff where id=%s", sid) == "9797979797")
e = err(STF, "select staff_admin_save(%s::jsonb)", J({**base, "mobile": "xxxxxx1234"}))
check("a wrong masked number is refused like any bad number", e and e[1] == "stMobile", e)

# ---- 👁 Show with a reason ----
R = "Calling about tomorrow's work"
cases = [("staff", sid, STF, True), ("staff", sid, STV, False), ("noc_owner", nid, STF, True), ("noc_in", nid, STV, False), ("vb", bid, HALL, True), ("vb", bid, STF, False),
         ("evc", cid, SUP, True), ("evc", cid, HALL, False), ("visit", vid, SUP, True), ("visit", vid, STF, False), ("member", RES, SUP, True), ("ev_profile", RES, EVT, True), ("ev_profile", RES, MEAL, True), ("ev_profile", RES, STV, False)]
for kind, i, u, allowed in cases:
    e = err(u, "select acl_reveal_phone(%s,%s,%s)", kind, str(i), R)
    check(f"show {kind} by {['Biren','Staff desk','Viewer','Hall desk','Events desk','Meal desk'][[SUP,STF,STV,HALL,EVT,MEAL].index(u)]}: {'allowed' if allowed else 'refused'}", (e is None) == allowed and (allowed or e[1] == "denied"), e)
d = one(HALL, "select acl_reveal_phone('vb',%s,%s)", str(bid), R); check("shown number is the full one", d["mobile"] == "9000011111")
lg = owner("select module, kind, unit, last4, reason, by_name from acl_reveals where kind='vb' order by at desc limit 1")[0]
check("each show logged: module, flat, last 4, reason, who", lg == ("venue", "vb", "E-903", "1111", R, "Hall desk"), lg)
e = err(HALL, "select acl_reveal_phone('vb',%s,'ok')", str(bid)); check("reason needed (5+ letters)", e and e[1] == "acReason", e)
e = err(SUP, "select acl_reveal_phone('visit',%s,%s)", str(uuid.uuid4()), R); check("unknown row: refresh message", e and e[1] == "acGone", e)
e = err(SUP, "select acl_reveal_phone('nonsense','x',%s)", R); check("unknown kind refused", e and e[1] == "denied", e)

# ---- printed forms keep the full number, logged ----
n0 = o1("select count(*) from acl_reveals")
p = one(STF, "select acl_print_contacts('noc', %s)", nid); check("NOC print: full owner and buyer numbers", p == {"owner_mobile": "9000011111", "in_mobile": "9000022222"}, p)
check("…two numbers logged as 'Printed NOC form'", o1("select count(*) from acl_reveals") == n0 + 2 and o1("select reason from acl_reveals order by at desc limit 1").startswith("Printed NOC form"))
check("hall print by the hall desk", one(HALL, "select acl_print_contacts('vb', %s)", bid) == {"mobile": "9000011111"})
e = err(STV, "select acl_print_contacts('noc', %s)", nid); check("view-only without export: print refused (form prints masked)", e and e[1] == "denied", e)
e = err(HALL, "select acl_print_contacts('evc', %s)", cid); check("EV print: super admin only", e and e[1] == "denied", e)
check("EV print by super admin", one(SUP, "select acl_print_contacts('evc', %s)", cid) == {"mobile": "9000011111"})

# ---- same mobile twice (Gate → Daily help) ----
owner("update gate_staff set mobile='9898989898' where id=%s", sid); owner("update gate_staff set mobile='+91 98989 89898' where id=%s", sid2)
dups = one(SUP, "select gate_staff_dups()"); check("duplicate numbers found without sending them", len(dups) == 1 and set(dups[0]) == {str(sid), str(sid2)} and not nums(dups), dups)
check("logins cannot call the raw functions", err(SUP, "select noc_admin_home__raw()") is not None and err(SUP, "select gate_board__raw()") is not None)
print(f"\n{sum(ok)}/{len(ok)} passed")
