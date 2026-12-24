# Flats & residents (Phase 1 part a) — database tests (synthetic data)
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
today = datetime.date.today()

check("45 shops added, 461 units in all", o1("select count(*) from society_flats where block='SHOP'") == 45 and o1("select count(*) from society_flats") == 461)
check("flat counts for budget unchanged (2 BHK 232, 3 BHK 184)", o1("select count(*) from society_flats where bhk like '2%%'") == 232 and o1("select count(*) from society_flats where bhk like '3%%'") == 184)
check("shop key SHOP-5 accepted", o1("select acc_unit_key('SHOP','5')") == "SHOP-5" and o1("select valid_flat('SHOP','5')"))

ADM, COMM, VIEW, BIREN, TEN, J1, J2, HALL, ASHA, NOBODY = [str(uuid.uuid4()) for _ in range(10)]
for i, u in enumerate([ADM, COMM, VIEW, BIREN, TEN, J1, J2, HALL, ASHA, NOBODY]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"r{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Chair',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Akash',array['residents'],false)", COMM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['residents'],false)", VIEW)
# existing data as it is today, written without the triggers' help to imitate the live state before the migration
owner("alter table ev_profiles disable trigger res_profile; alter table gate_members disable trigger res_gate; alter table acc_unit_users disable trigger res_dues")
for u, n, m, b, f in [(BIREN, "Biren Shah", "9824011111", "E", "903"), (TEN, "Tina Tenant", "9824022222", "E", "903"), (J1, "Jaimeen", "9824034892", "G", "502"), (J2, "Jaimeen", "9824034892", "G", "502"), (HALL, "Hari Lal", "9824055555", "C", "301")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,%s,%s,%s)", u, n, m, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903')", BIREN)
owner("insert into gate_members(user_id,block,flat,name,role,status) values (%s,'E','903','Tina Tenant','tenant','approved')", TEN)
up = o1("insert into acc_maint_uploads(month,file_name,rows) values (date_trunc('month', now())::date,'statement.xlsx',6) returning id")
owner("""insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding) values (%s,'E','903','Biren H Shah',1250,0,2500),(%s,'A','101','Asha Patel',1450,1450,0),
         (%s,'G','502','Jaimeen Shah',1450,0,1450),(%s,'Shop','5','Kumar Traders',700,700,0),(%s,'Z','999','Ghost',0,0,0),(%s,'B','202','Vacant',0,0,0),(%s,'Shop','7','SHOP-7',700,0,700)""", up, up, up, up, up, up, up)
owner("alter table ev_profiles enable trigger res_profile; alter table gate_members enable trigger res_gate; alter table acc_unit_users enable trigger res_dues")
before = {"profiles": o1("select count(*) from ev_profiles"), "dues": o1("select count(*) from acc_unit_users"), "gate": o1("select count(*) from gate_members")}
r = o1("select res_merge_run()")
check("merge: statement owners added (E-903, A-101, G-502, SHOP-5; vacant skipped)", r["statement_owners_added"] == 4, r)
check("merge: nothing deleted from the module tables", before == {"profiles": o1("select count(*) from ev_profiles"), "dues": o1("select count(*) from acc_unit_users"), "gate": o1("select count(*) from gate_members")})
p = {x[0]: x for x in owner("select coalesce(user_id::text, name), block||'-'||flat, role, status, is_primary, name, source from res_people")}
check("Biren's login linked to the statement owner (one person, owner, primary, joined)", p[BIREN][1:5] == ("E-903", "owner", "active", True) and o1("select count(*) from res_people where block='E' and flat='903' and role='owner'") == 1, p.get(BIREN))
check("tenant from the gate members", p[TEN][2] == "tenant" and p[TEN][3] == "active")
check("Jaimeen: both logins kept as two people on G-502", o1("select count(*) from res_people where block='G' and flat='502' and user_id is not null") == 2)
check("Jaimeen: one linked to the statement owner, other's role to confirm", o1("select count(*) from res_people where block='G' and flat='502' and role='owner' and user_id is not null") == 1 and o1("select count(*) from res_people where block='G' and flat='502' and role is null") == 1)
check("hall login with no role known: role to confirm", p[HALL][2] is None and p[HALL][3] == "active")
check("Asha (no login yet) shown as not yet joined owner", o1("select status||'|'||role from res_people where block='A' and flat='101'") == "not_joined|owner")
check("placeholder shop name SHOP-7 not added as an owner", o1("select count(*) from res_people where block='SHOP' and flat='7'") == 0)
check("shop owner added on SHOP-5", o1("select name from res_people where block='SHOP' and flat='5'") == "Kumar Traders")
rep = one(VIEW, "select res_merge_report()")
iss = [i["issue"] for i in rep["issues"]]
check("report: unknown flat Z-999 listed", any("not in the society list" in i and x["unit"].startswith("Z") for x, i in zip(rep["issues"], iss)), rep["issues"])
check("report: roles to confirm listed (Jaimeen 2nd login, Hari)", sum("role not known" in i for i in iss) == 2, iss)
check("report: same mobile on G-502 listed", any("same mobile" in i for i in iss))
check("report summary", rep["summary"]["joined"] == 5 and rep["summary"]["not_joined"] == 2 and rep["summary"]["units_total"] == 461, rep["summary"])
n0 = o1("select count(*) from res_people"); r2 = o1("select res_merge_run()")
check("merge is safe to run again (no duplicates)", o1("select count(*) from res_people") == n0 and r2["statement_owners_added"] == 0, r2)
# a sign-up after the merge is NOT linked to the statement owner by name alone (the committee confirms it in part b)
owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Asha Patel','9824066666','A','101')", ASHA)
check("new sign-up is added with role to confirm; statement owner stays not yet joined",
      o1("select role is null and status = 'active' from res_people where user_id=%s", ASHA) and o1("select status from res_people where block='A' and flat='101' and user_id is null") == "not_joined")
lk = [x for x in one(COMM, "select res_admin_flat('E-903')")["people"] if x["user_id"] == BIREN][0]["links"]
check("linked modules on the profile (login, dues, gate is tenant's)", lk.get("login") and lk.get("dues") == 1, lk)
# committee screens
fl = one(VIEW, "select res_admin_flats()")
check("flats list: 461 units, shops last, counts", len(fl["units"]) == 461 and fl["units"][-1]["unit"].startswith("SHOP-") and [u for u in fl["units"] if u["unit"] == "E-903"][0]["owners"] == 1 and [u for u in fl["units"] if u["unit"] == "SHOP-5"][0]["type"] == "Shop")
e = err(BIREN, "select res_admin_flats()"); check("residents cannot open the committee list", e and e[1] == "denied", e)
e = err(VIEW, "select res_admin_person_save(%s::jsonb)", J({"unit": "E-903", "name": "X Y", "role": "family", "relation": "Son", "mobile": "9824077777"})); check("view-only cannot edit", e and e[1] == "denied", e)
base = {"unit": "E-903", "name": "Darshil Shah", "role": "family", "relation": "Son", "mobile": "9824077777"}
for over, hint, lab in [({"name": "D"}, "rsName", "name"), ({"role": ""}, "rsRole", "role"), ({"relation": ""}, "rsRelation", "relation"), ({"mobile": "12345"}, "rsMobile", "mobile"),
                        ({"email": "abc@"}, "rsEmail", "email"), ({"dob": str(today + datetime.timedelta(days=3))}, "rsDob", "date of birth"), ({"unit": "E-999"}, "rsUnit", "flat"),
                        ({"is_primary": True}, "rsPrimary", "primary must be owner")]:
    e = err(COMM, "select res_admin_person_save(%s::jsonb)", J({**base, **over})); check("person: " + lab + " checked", e and e[1] == hint, e)
d = one(COMM, "select res_admin_person_save(%s::jsonb)", J({**base, "email": "darshil@gmail.com", "dob": "2005-06-01", "move_in": "2024-01-01"}))
check("family member added", o1("select role||'|'||relation from res_people where id=%s", d["id"]) == "family|Son")
hid = o1("select id from res_people where user_id=%s", HALL)
one(COMM, "select res_admin_person_save(%s::jsonb)", J({"id": str(hid), "unit": "C-301", "name": "Hari Lal", "role": "owner", "relation": "Self", "mobile": "9824055555", "is_primary": True}))
check("confirming a role clears it from the report and sets primary", o1("select is_primary from res_people where id=%s", hid) and not any(x["name"] == "Hari Lal" and "role" in x["issue"] for x in one(VIEW, "select res_merge_report()")["issues"]))
co = one(COMM, "select res_admin_person_save(%s::jsonb)", J({"unit": "E-903", "name": "Binjal Shah", "role": "owner", "relation": "Co-owner", "mobile": "9824088888", "is_primary": True}))
check("one primary owner only", o1("select count(*) from res_people where block='E' and flat='903' and is_primary") == 1 and o1("select is_primary from res_people where id=%s", co["id"]))
# tenancy
tid = str(p[TEN][0]); tpid = o1("select id from res_people where user_id=%s", TEN)
ag = f"{COMM}/{uuid.uuid4()}-agreement.pdf"; owner("insert into storage.objects(bucket_id,name,owner) values ('residents',%s,%s)", ag, COMM)
tb = {"unit": "E-903", "tenants": [str(tpid)], "start_on": str(today - datetime.timedelta(days=330)), "end_on": str(today + datetime.timedelta(days=20)), "agreement_path": ag}
for over, hint, lab in [({"start_on": ""}, "rsStart", "start"), ({"end_on": ""}, "rsEnd", "end"), ({"end_on": tb["start_on"]}, "rsEnd", "end after start"), ({"tenants": []}, "rsTenants", "tenant needed"),
                        ({"tenants": [str(d["id"])]}, "rsTenants", "tenant must have role tenant"), ({"agreement_path": "x/none.pdf"}, "rsFile", "agreement uploaded")]:
    e = err(COMM, "select res_admin_tenancy_save(%s::jsonb)", J({**tb, **over})); check("tenancy: " + lab, e and e[1] == hint, e)
t1 = one(COMM, "select res_admin_tenancy_save(%s::jsonb)", J(tb))
check("tenancy saved; flat becomes rented", o1("select status from society_flats where block='E' and flat='903'") == "rented")
e = err(COMM, "select res_admin_tenancy_save(%s::jsonb)", J(tb)); check("overlapping agreement refused", e and e[1] == "rsOverlap", e)
check("reminder within 30 days sent once", o1("select res_tenancy_remind()") == 1 and o1("select res_tenancy_remind()") == 0 and o1("select reminded_at is not null from res_tenancies where id=%s", t1["id"]))
check("tenancies list shows days left", [x for x in one(VIEW, "select res_admin_tenancies()") if x["id"] == t1["id"]][0]["days_left"] == 20)
e = err(COMM, "select res_admin_tenancy_end(%s, current_date, 'x', true)", t1["id"]); check("ending needs reason", e and e[1] == "rsReason", e)
one(COMM, "select res_admin_tenancy_end(%s, current_date, 'Tenant moved out, keys returned', true)", t1["id"])
check("tenant moved out but kept in history; flat back to owner-occupied", o1("select status from res_people where id=%s", tpid) == "left" and o1("select status from society_flats where block='E' and flat='903'") == "owner"
      and [x for x in one(VIEW, "select res_admin_flat('E-903')")["tenancies"] if x["id"] == t1["id"]][0]["tenant_names"] == "Tina Tenant")
# vehicles
vb = {"unit": "E-903", "type": "car", "number": "gj 01 ab 1234", "sticker": "S-114", "person_id": str(co["id"])}
for over, hint, lab in [({"type": ""}, "rsVType", "type"), ({"number": "1234"}, "rsVNo", "number format")]:
    e = err(COMM, "select res_admin_vehicle_save(%s::jsonb)", J({**vb, **over})); check("vehicle: " + lab, e and e[1] == hint, e)
v = one(COMM, "select res_admin_vehicle_save(%s::jsonb)", J(vb))
check("vehicle number cleaned to GJ01AB1234", v["number"] == "GJ01AB1234")
e = err(COMM, "select res_admin_vehicle_save(%s::jsonb)", J({**vb, "unit": "C-301", "person_id": ""})); check("same vehicle on another flat refused, flat named", e and e[1] == "rsVDup" and "E-903" in e[0], e)
check("BH number accepted", one(COMM, "select res_admin_vehicle_save(%s::jsonb)", J({"unit": "C-301", "type": "bike", "number": "22BH1234AB"}))["number"] == "22BH1234AB")
one(COMM, "select res_admin_vehicle_remove(%s,'Sold')", v["id"])
check("removed vehicle can be registered elsewhere", one(COMM, "select res_admin_vehicle_save(%s::jsonb)", J({**vb, "unit": "C-301", "person_id": ""}))["number"] == "GJ01AB1234")
# emergency
e = err(COMM, "select res_admin_emergency_save('E-903', %s::jsonb)", J([{"name": "A", "relation": "Brother", "mobile": "9824000001"}] * 4)); check("emergency: max 3", e and e[1] == "rsEmerg", e)
e = err(COMM, "select res_admin_emergency_save('E-903', %s::jsonb)", J([{"name": "Ravi", "relation": "Brother", "mobile": "123"}])); check("emergency: mobile checked with line number", e and "Contact 1" in e[0], e)
one(COMM, "select res_admin_emergency_save('E-903', %s::jsonb)", J([{"name": "Ravi Shah", "relation": "Brother", "mobile": "9824000001"}, {"name": "Dr Mehta", "relation": "Doctor", "mobile": "9824000002"}]))
check("2 emergency contacts saved", len(one(VIEW, "select res_admin_flat('E-903')")["emergency"]) == 2)
# leave + status + log
e = err(COMM, "select res_admin_person_leave(%s, current_date, 'ok')", d["id"]); check("leaving needs a reason", e and e[1] == "rsReason", e)
one(COMM, "select res_admin_person_leave(%s, current_date, 'Moved to Pune for studies')", d["id"])
check("left person kept with move-out date", o1("select status||'|'||(move_out is not null) from res_people where id=%s", d["id"]) == "left|true")
e = err(COMM, "select res_admin_unit_save(%s::jsonb)", J({"unit": "B-202", "status": "empty"})); check("flat status checked", e and e[1] == "rsStatus", e)
one(COMM, "select res_admin_unit_save(%s::jsonb)", J({"unit": "B-202", "status": "renovation", "note": "Kitchen work till Jan"}))
check("flat status saved", o1("select status from society_flats where block='B' and flat='202'") == "renovation")
lg = {a for (a,) in owner("select distinct action from res_log")}
check("audit log covers add, edit, primary, tenancy, reminder, vehicle, emergency, move-out, status", lg >= {"person added", "person edited", "primary owner", "tenancy added", "tenancy ended", "agreement reminder", "vehicle added", "vehicle removed", "emergency contacts", "moved out", "flat status", "joined"}, lg)
check("residents module switch exists and starts off", {x["key"]: x["enabled"] for x in one(ADM, "select app_modules_list()")}.get("residents") is False)
print(f"\n{sum(ok)}/{len(ok)} passed")
