# Committee shell (Phase 1 part e) — database tests (synthetic data)
import psycopg2, json, uuid, datetime, re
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

SUP, VIEWC, SEC, REP, RES = [str(uuid.uuid4()) for _ in range(5)]
for i, u in enumerate([SUP, VIEWC, SEC, REP, RES]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"c{i}@x.y")
for u, n, m, b, f in [(SUP, "Biren Shah", "9824000200", "E", "903"), (SEC, "Akash Joshi", "9824000201", "C", "101"), (REP, "Rina Patel", "9824000202", "E", "1001"), (RES, "Om Patel", "9824000203", "B", "202")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,%s,%s,%s)", u, n, m, b, f)
owner("insert into admins(user_id,name,email,modules,view_modules,is_super) values (%s,'Biren Shah','biren@x.y',array[]::text[],array[]::text[],true)", SUP)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Comittee',array[]::text[],array['solar','events'],false)", VIEWC)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REP, "role_id": "block_rep", "block": "E"}))

# ---- switch and list ----
check("switch starts OFF", o1("select enabled from app_modules where key='cshell'") is False)
check("off: today's admin screen for everyone", one(SUP, "select cshell_me()") == {"on": False})
e = err(SUP, "select cshell_home()"); check("off: home refused with a clear message", e and e[1] == "csOff", e)
owner("update app_modules set enabled = true where key = 'cshell'")
owner("update cshell_config set users = '{}'")
check("on, but not on the list: still off", one(SUP, "select cshell_me()") == {"on": False})
e = err(SEC, "select cshell_settings(%s::uuid[])", [SEC]); check("only the super admin chooses who gets it", e and e[1] == "denied", e)
e = err(SUP, "select cshell_settings(%s::uuid[])", [SUP, RES]); check("a non-committee login cannot be added (field error)", e and e[1] == "csUser", e)
cfg = one(SUP, "select cshell_settings(%s::uuid[])", [SUP])
check("super admin added; settings list shows every committee login", one(SUP, "select cshell_me()") == {"on": True}
      and {x["name"]: x["on"] for x in cfg["users"]} == {"Biren Shah": True, "Comittee": False, "Akash Joshi": False, "Rina Patel": False}, cfg)
check("others on the committee keep today's screen", one(SEC, "select cshell_me()") == {"on": False})
e = err(RES, "select cshell_me()"); check("a resident login gets 'off' (no error, nothing shown)", e is None and one(RES, "select cshell_me()") == {"on": False}, e)
owner("update cshell_config set users = users || %s::uuid[]", [SEC, VIEWC, REP, RES])
check("a resident on the list by mistake is still refused", one(RES, "select cshell_me()") == {"on": False})

# ---- data ----
owner("select res_merge_run()")
pid = o1("insert into res_people(block,flat,name,role,relation,mobile,status,is_primary) values ('E','903','Binjal Biren Shah','owner','Self','9274712198','active',true) returning id")
owner("insert into res_people(block,flat,name,role,relation,mobile,status) values ('E','903','Kavya Shah','family','Daughter','9824033333','active')")
owner("insert into res_people(block,flat,name,role,relation,mobile,status) values ('C','101','Akash Joshi','owner','Self','9409651908','active')")
owner("insert into res_vehicles(block,flat,person_id,type,number) values ('E','903',%s,'car','GJ01AB1234')", pid)
owner("insert into res_requests(user_id,block,flat,name,role,relation,stage) values (%s,'E','903','Neel Shah','family','Son','committee'),(%s,'B','202','Om Patel','tenant','Self','owner')", RES, RES)
owner("insert into res_moves(block,flat,kind,on_date,slot,status) values ('E','903','in',%s,'9-1','pending'),('A','101','out',%s,'2-6','approved')", D(3), D(0))
owner("insert into res_tenancies(block,flat,start_on,end_on,status) values ('B','202',%s,%s,'active')", D(-300), D(20))
owner("insert into notices(out_no,block,flat,owner_name,lang,subject,body,status,reply_by,created_by_name) values ('SS/OUT/1','E','903','Biren','en','Dues reminder','Please pay the pending maintenance dues soon.','sent',%s,'Akash'),('SS/OUT/2','B','202','Om','en','Parking','Please move the parked car from the gate soon.','replied',%s,'Akash')", D(-2), D(5))
sid = o1("insert into gate_staff(name,kind,code,mobile,status) values ('Sita','Maid','S-1','9898989898','pending') returning id")
owner("insert into gate_staff_flats(staff_id,block,flat) values (%s,'E','903')", sid)
owner("insert into gate_visits(kind,name,mobile,block,flat,status) values ('guest','Ravi','9123456789','E','903','waiting')")
owner("insert into noc_applications(block,flat,txn_type,owner_name,owner_mobile,in_name,in_mobile,in_address,in_occupation,ashant,declared_at,status,coming_as) values ('E','903','sale','Biren','9274712198','Tenant T','9000000001','Flat 12, Shanti Nagar, Ahmedabad 380015','Software engineer','na',now(),'submitted','family')")
owner("insert into vb_bookings(block,flat,occupant,venue_key,venue_name,on_date,slot,occasion,guests,food,sound,undertaking_at,policy_version,status) values ('E','903','owner','hall','Club house',%s,'day','birthday',40,'none','none',now(),1,'submitted')", D(10))
owner("insert into evc_chargers(block,flat,occupant,request_type,vehicle_type,vehicle_model,charger_type,kw,supply,undertaking_at,policy_version,status,photos) values ('E','903','owner','new','car','Nexon EV','wallbox_1ph',7.2,'own_meter',now(),1,'submitted','{p.jpg}')")
up = o1("insert into acc_maint_uploads(month,file_name,rows,outstanding) values (date_trunc('month', now())::date,'st.xlsx',2,5000) returning id")
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','903','Biren H Shah',1250,0,3750,90),(%s,'B','202','Om',1450,200,1250,30)", up, up)

# ---- home ----
h = one(SUP, "select cshell_home()"); it = {x["key"]: x for x in h["items"]}; nm = {x["key"]: x for x in h["nums"]}
check("home: member request waiting for the committee", it["res_req"]["n"] == 1 and it["res_req"]["urgent"] and it["res_req"]["go"] == "rsJoin", it.get("res_req"))
check("home: moves to approve and moves today", it["res_move"]["n"] == 1 and it["res_move_today"]["n"] == 1)
check("home: rent agreement ending within 30 days", it["res_ten"]["n"] == 1)
check("home: overdue notice reply and replied notice", it["ntc_over"]["n"] == 1 and it["ntc_over"]["urgent"] and it["ntc_rep"]["n"] == 1)
check("home: daily help to approve", it["stf_new"]["n"] == 1)
check("home: NOC, hall and EV applications", it["noc_new"]["n"] == 1 and it["vb_new"]["n"] == 1 and it["evc_new"]["n"] == 1)
check("home: patrol scans to check (none) and visitor waiting", it["pat_rev"]["n"] == 0 and not it["pat_rev"]["urgent"] and it["gate_wait"]["n"] == 1)
check("numbers: 416 flats and 45 shops", nm["units"]["n"] == 416 and nm["units"]["n2"] == 45, nm["units"])
check("numbers: dues ₹5,000 from the latest statement, 2 units", float(nm["dues"]["amt"]) == 5000 and nm["dues"]["n"] == 2, nm.get("dues"))
check("numbers: vehicles and rented flats", nm["vehicles"]["n"] == 1 and "rented" in nm)
check("home greets by name", h["name"] == "Biren Shah")
hs = one(SEC, "select cshell_home()"); ks = {x["key"] for x in hs["items"]} | {x["key"] for x in hs["nums"]}
check("secretary: no Accounts, Gate or EV items", not ks & {"dues", "gate_wait", "visitors", "evc_new"} and "res_req" in ks and "pat_rev" in ks, ks)
hv = one(VIEWC, "select cshell_home()"); kv = {x["key"] for x in hv["items"]}
check("view-only (solar, events): no residents / notices / NOC items at all", kv == set() and [x["key"] for x in hv["nums"]] == ["units"], hv)

# ---- search ----
s = one(SUP, "select cshell_search('e-903')")
check("search 'e-903' finds the flat with its owner", s["units"][0]["unit"] == "E-903" and s["units"][0]["owner"] == "Binjal Biren Shah", s["units"][:2])
check("search 'E903' and 'e 903' work too", one(SUP, "select cshell_search('E903')")["units"][0]["unit"] == "E-903" and one(SUP, "select cshell_search('e 903')")["units"][0]["unit"] == "E-903")
check("search 'shop-1' lists shops", one(SUP, "select cshell_search('shop-1')")["units"][0]["unit"] == "SHOP-1")
p = one(SUP, "select cshell_search('kavya')")["people"]
check("search by name finds the person and flat", p and p[0]["name"] == "Kavya Shah" and p[0]["unit"] == "E-903")
p = one(SUP, "select cshell_search('2198')")["people"]
check("search by last 4 digits of a mobile; number stays hidden", p and p[0]["name"] == "Binjal Biren Shah" and p[0]["mobile"].endswith("2198") and "92747" not in p[0]["mobile"], p)
v = one(SUP, "select cshell_search('gj 01 ab')")["vehicles"]
check("search a vehicle number with spaces", v and v[0]["number"] == "GJ01AB1234" and v[0]["unit"] == "E-903" and v[0]["person"] == "Binjal Biren Shah", v)
e = err(SUP, "select cshell_search('e')"); check("one letter: guidance to type more", e and e[1] == "csShort" and "E-903" in e[0], e)
e = err(SUP, "select cshell_search(%s)", "x" * 61); check("too long refused", e and e[1] == "csLong", e)
sv = one(VIEWC, "select cshell_search('kavya')")
check("view-only without Residents: no people or vehicles", sv["people"] == [] and sv["vehicles"] == [], sv)
check("…but flat numbers still found (no owner name)", one(VIEWC, "select cshell_search('e-903')")["units"][0]["owner"] is None)
check("injection-like text is just text", one(SUP, "select cshell_search(%s)", "'; drop table x; --")["people"] == [])

# ---- flat profile ----
f = one(SUP, "select cshell_flat('e-903')")
check("flat profile: overview", f["unit"] == "E-903" and f["type"] in ("2 BHK", "3 BHK") and f["owner"] == "Biren H Shah", {k: f.get(k) for k in ("unit", "type", "owner")})
check("super admin sees every tab", all(k in f for k in ("res", "requests", "moves", "dues", "dues_hist", "notices", "halls", "nocs", "evs", "help", "gate", "members", "history")), list(f))
txt = J(f)
check("no full mobile number anywhere in the profile", not re.search(r"9274712198|9824033333|9898989898|9123456789", txt))
check("people, vehicles from Residents; dues only once (Accounts tab)", {"Binjal Biren Shah", "Kavya Shah"} <= {p["name"] for p in f["res"]["people"]} and f["res"]["vehicles"][0]["number"] == "GJ01AB1234" and "dues" not in f["res"])
check("dues ₹3,750 and this month's row", float(f["dues"]["out"]) == 3750 and f["dues_hist"][0]["out"] == 3750)
check("requests, moves, notices, hall, NOC, EV, daily help, gate", f["requests"][0]["name"] == "Neel Shah" and f["moves"][0]["status"] == "pending" and f["notices"][0]["out_no"] == "SS/OUT/1"
      and f["halls"][0]["venue"] == "Club house" and f["nocs"][0]["in_name"] == "Tenant T" and f["evs"][0]["vehicle"].startswith("Nexon") and f["help"][0]["name"] == "Sita" and f["gate"][0]["name"] == "Ravi")
fs = one(SEC, "select cshell_flat('E-903')")
check("secretary: no Accounts, Gate or EV tabs", not any(k in fs for k in ("dues", "dues_hist", "gate", "members", "evs")) and "res" in fs and "nocs" in fs, list(fs))
fv = one(VIEWC, "select cshell_flat('E-903')")
check("view-only (solar, events): overview only", not any(k in fv for k in ("res", "notices", "halls", "nocs", "help")) and fv["history"] == [], list(fv))
check("block rep may edit own block only", one(REP, "select cshell_flat('E-903')")["can_edit_res"] is True and one(REP, "select cshell_flat('B-202')")["can_edit_res"] is False)
for bad in ["Z-1", "E-9999", "", "hello"]:
    e = err(SUP, "select cshell_flat(%s)", bad); check(f"unknown flat '{bad}': field guidance", e and e[1] == "csUnit" and "E-903" in e[0], e)
check("shop profile opens", one(SUP, "select cshell_flat('shop-5')")["unit"] == "SHOP-5")

# ---- switch off again / removed from list ----
owner("update cshell_config set users = array_remove(users, %s::uuid)", SEC)
e = err(SEC, "select cshell_flat('E-903')"); check("removed from the list: refused", e and e[1] == "csOff", e)
owner("update app_modules set enabled = false where key = 'cshell'")
check("switch off: off for everyone", one(SUP, "select cshell_me()") == {"on": False})
e = err(None, "select cshell_home()") if False else None
try:
    with C.cursor() as cur: cur.execute("begin; set local role anon"); cur.execute("select cshell_home()")
    check("anon cannot call", False)
except Exception:
    with C.cursor() as cur: cur.execute("rollback")
    check("anon cannot call", True)
print(f"\n{sum(ok)}/{len(ok)} passed")
