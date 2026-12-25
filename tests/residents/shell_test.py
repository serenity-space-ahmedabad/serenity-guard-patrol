# Residents' app shell (Phase 1 part d) — database tests (synthetic data)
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

ADM, OWN, FAM, OTHER, NEWB = [str(uuid.uuid4()) for _ in range(5)]
for i, u in enumerate([ADM, OWN, FAM, OTHER, NEWB]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"s{i}@x.y")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Chair',array[]::text[],array[]::text[],true)", ADM)
for u, n, m, b, f in [(OWN, "Biren Shah", "9824011111", "E", "903"), (FAM, "Kavya Shah", "9824033333", "E", "903"), (OTHER, "Om Patel", "9824077777", "B", "202"), (NEWB, "Neel Shah", "9824088888", "E", "903")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,%s,%s,%s)", u, n, m, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'B','202')", OWN, OTHER)
owner("insert into gate_members(user_id,block,flat,name,role,status) values (%s,'E','903','Kavya Shah','family','approved'),(%s,'E','903','Biren Shah','owner','approved')", FAM, OWN)

# ---- switch and pilot ----
check("starts off: today's home for everyone", one(OWN, "select shell_home()") == {"pilot_ok": False} and o1("select enabled from app_modules where key='shell'") is False)
owner("update app_modules set enabled = true where key = 'shell'")
owner("update app_modules set enabled = false where key in ('gate','accounts','notices','residents','staff','evc','venue','noc')")
h = one(OWN, "select shell_home()")
check("pilot flat E-903 gets the new layout", h["pilot_ok"] and [u["unit"] for u in h["units"]] == ["E-903"] and h["units"][0]["role"] == "owner")
check("family member of E-903 too", one(FAM, "select shell_home()")["pilot_ok"])
check("other flats keep today's home", one(OTHER, "select shell_home()") == {"pilot_ok": False})
check("modules switched off: no visitors / dues / notices / approvals shown", all(h["units"][0][k] is None for k in ("visitors", "dues", "notices", "approvals", "help")))

# ---- needs-you numbers follow each module's switch and pilot ----
for k in ("gate", "accounts", "notices", "residents", "staff"): owner("update app_modules set enabled = true where key = %s", k)
owner("update gate_config set pilot_flats = '{E-903}'"); owner("update acc_config set pilot_flats = '{E-903}'"); owner("update notice_config set pilot_flats = '{E-903}'")
owner("update res_config set pilot_flats = '{E-903}'"); owner("update staff_config set pilot_flats = '{E-903}'")
up = o1("insert into acc_maint_uploads(month,file_name,rows) values (date_trunc('month', now())::date,'statement.xlsx',1) returning id")
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','903','Biren H Shah',1250,0,3750,90)", up)
owner("insert into gate_visits(kind,name,block,flat,status) values ('guest','Ravi','E','903','waiting'),('delivery','Swiggy','E','903','waiting'),('guest','Old','E','903','approved')")
sid = o1("insert into gate_staff(name,kind,code) values ('Sita','Maid','S-101') returning id")
owner("insert into gate_staff_flats(staff_id,block,flat) values (%s,'E','903')", sid)
owner("insert into gate_visits(kind,name,block,flat,status,via,staff_id,in_at) values ('staff','Sita','E','903','inside','staff',%s,now() - interval '1 minute')", sid)
n1 = o1("insert into notices(out_no,block,flat,owner_name,lang,subject,body,created_by_name) values ('SS/NOTICE/OUT/2026-27/0001','E','903','Biren','en','Dues reminder for E-903','Please pay the pending maintenance dues soon.','Akash') returning id")
owner("insert into notice_recipients(notice_id,user_id,role,name) values (%s,%s,'owner','Biren')", n1, OWN)
owner("select res_merge_run()")
as_(NEWB, "select res_req_submit(%s::jsonb)", J({"unit": "E-903", "role": "family", "relation": "Son"}))
u = one(OWN, "select shell_home()")["units"][0]
check("needs you: 2 visitors waiting (approved one not counted)", u["visitors"] == 2, u)
check("needs you: dues ₹3,750 with month", float(u["dues"]) == 3750 and u["dues_month"])
check("needs you: 1 unread notice", u["notices"] == 1)
check("needs you: 1 family request to approve (owner only)", u["approvals"] == 1 and one(FAM, "select shell_home()")["units"][0]["approvals"] is None)
check("today's daily help: Sita inside since this morning", u["help"][0]["name"] == "Sita" and u["help"][0]["inside"] and u["help"][0]["in_at"])
check("a login waiting for its role gets the layout; the prompt is hidden while the request waits", one(NEWB, "select shell_home()")["role_needed"] == [])
nb2 = str(uuid.uuid4()); owner("insert into auth.users(id,email) values (%s,'nb2@x.y')", nb2); owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,'Mira Shah','9824099999','E','903')", nb2)
check("…and a login that has not asked yet is prompted", one(nb2, "select shell_home()")["role_needed"] == ["E-903"])

# ---- inbox: every notification saved, alerts can be switched off per module ----
owner("select gate_push('E','903',null,'Visitor at the gate','Ravi is at the gate',null,null,'gate-x1','events.html?gate=home',true)")
owner("select gate_push('E','903',array[%s]::uuid[],'Notice from the committee','Dues reminder (SS/NOTICE/OUT/2026-27/0001)','કમિટી તરફથી નોટિસ','લેણાંની યાદ','notice-1','events.html?app=notices',false)", OWN)
owner("select gate_push('E','903',array[%s]::uuid[],'Approve a member','Neel asks to join E-903',null,null,'res-req-1','events.html?app=residents',false)", OWN)
ib = one(OWN, "select inbox_list()")
check("inbox keeps each message with its module, newest first (incl. the earlier member request)", [i["module"] for i in ib["items"]][:3] == ["residents", "notices", "gate"] and ib["unread"] == {"residents": 2, "notices": 1, "gate": 1}, ib["unread"])
check("Gujarati text kept (falls back to English)", ib["items"][1]["title_gu"] == "કમિટી તરફથી નોટિસ" and ib["items"][0]["title_gu"] == "Approve a member")
check("gate notice went to every approved member of the flat", o1("select count(*) from notif_inbox where tag='gate-x1'") == 2)
check("a person sees only their own inbox", len(one(OTHER, "select inbox_list()")["items"]) == 0 and len(one(FAM, "select inbox_list()")["items"]) == 1)
check("filter by module", [i["module"] for i in one(OWN, "select inbox_list('notices')")["items"]] == ["notices"])
check("mark one read", one(OWN, "select inbox_read(array[%s]::bigint[], null)", ib["items"][1]["id"]) == 1 and one(OWN, "select inbox_list()")["unread"].get("notices") is None)
check("mark all read", one(OWN, "select inbox_read(null, null)") == 3 and one(OWN, "select shell_home()")["inbox_unread"] == 0)
e = err(OWN, "select notif_pref_set('gate', false)"); check("gate alerts cannot be switched off", e and e[1] == "shGate", e)
e = err(OWN, "select notif_pref_set('cricket', false)"); check("unknown module refused", e and e[1] == "shModule", e)
check("notices alerts off", one(OWN, "select notif_pref_set('notices', false)") == {"notices": False})
check("alert skipped for notices, still sent for gate", o1("select cardinality(notif_targets(array[%s]::uuid[], 'notices'))", OWN) == 0 and o1("select notif_targets(array[%s]::uuid[], 'gate')::text[]", OWN) == [OWN])
owner("select gate_push('E','903',array[%s]::uuid[],'Another notice','x',null,null,'notice-2','events.html?app=notices',false)", OWN)
check("…but the inbox still saves it", o1("select count(*) from notif_inbox where user_id=%s and tag='notice-2'", OWN) == 1)
owner("update notif_inbox set at = now() - interval '100 days' where tag='gate-x1'")
check("messages older than 90 days are deleted", o1("select notif_cleanup()") >= 2 and o1("select count(*) from notif_inbox where tag='gate-x1'") == 0)

# ---- profile ----
owner("select res_admin_vehicle_save(%s::jsonb)", J({"unit": "E-903", "type": "car", "number": "GJ01AB1234"})) if False else None
as_(ADM, "select res_admin_vehicle_save(%s::jsonb)", J({"unit": "E-903", "type": "car", "number": "GJ01AB1234", "sticker": "S-1"}))
as_(ADM, "select res_admin_emergency_save('E-903', %s::jsonb)", J([{"name": "Ravi Shah", "relation": "Brother", "mobile": "9824555501"}]))
pf = one(OWN, "select shell_profile()"); pu = pf["units"][0]
me = [p for p in pu["people"] if p["me"]][0]; oth = [p for p in pu["people"] if not p["me"]]
check("profile: my number shown, others hidden", me["mobile"] == "9824011111" and all((p["mobile"] or "").startswith("xxxxxx") or p["mobile"] is None for p in oth), pu["people"])
check("profile: vehicles and emergency contacts (number hidden)", pu["vehicles"][0]["number"] == "GJ01AB1234" and pu["emergency"][0]["mobile"] == "xxxxxx5501")
check("profile: alert settings", pf["prefs"] == {"notices": False})
check("profile closed outside the pilot", one(OTHER, "select shell_profile()") == {"pilot_ok": False})

# ---- settings ----
e = err(OWN, "select shell_settings(%s::jsonb)", J({"retention_days": 30})); check("only the super admin changes the pilot / keep days", e and e[1] == "denied", e)
e = err(ADM, "select shell_settings(%s::jsonb)", J({"retention_days": 3})); check("keep days checked", e and e[1] == "shDays", e)
e = err(ADM, "select shell_settings(%s::jsonb)", J({"pilot_flats": ["E-903", "Q-1"]})); check("pilot flats checked", e and e[1] == "shPilot", e)
one(ADM, "select shell_settings(%s::jsonb)", J({"pilot_flats": ["E-903", "b-202"]}))
check("B-202 added to the pilot gets the layout", one(OTHER, "select shell_home()")["pilot_ok"])
print(f"\n{sum(ok)}/{len(ok)} passed")
