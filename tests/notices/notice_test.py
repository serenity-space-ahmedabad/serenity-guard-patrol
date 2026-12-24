# Notices & Correspondence — database tests (synthetic data)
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

ADM, COMM, VIEW, BIREN, TEN, A101 = [str(uuid.uuid4()) for _ in range(6)]
for i, u in enumerate([ADM, COMM, VIEW, BIREN, TEN, A101]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"n{i}@x.y")
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Biren (Chair)',array[]::text[],true)", ADM)
owner("insert into admins(user_id,name,modules,is_super) values (%s,'Akash',array['notices'],false)", COMM)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['notices'],false)", VIEW)
for u, n, b, f in [(BIREN, "Biren Shah", "E", "903"), (TEN, "Tina Tenant", "E", "903"), (A101, "Asha", "A", "101"), (COMM, "Akash", "C", "301")]:
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9825012345',%s,%s)", u, n, b, f)
owner("insert into acc_unit_users(user_id,block,flat) values (%s,'E','903'),(%s,'A','101')", BIREN, A101)
owner("insert into gate_members(user_id,block,flat,name,role,status) values (%s,'E','903','Tina Tenant','tenant','approved')", TEN)
up = o1("insert into acc_maint_uploads(month,file_name,rows) values (date_trunc('month', now())::date,'statement.xlsx',2) returning id")
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','903','Biren H Shah',1250,0,6250,150),(%s,'A','101','Asha Patel',1450,1450,0,0)", up, up)
def file(u, name="x.pdf"):
    p = f"{u}/{uuid.uuid4()}-{name}"; owner("insert into storage.objects(bucket_id,name,owner) values ('notices',%s,%s)", p, u); return {"path": p, "name": name}

check("notices switch exists and starts off", {r["key"]: r["enabled"] for r in one(ADM, "select app_modules_list()")}.get("notices") is False)
check("switched off: even the pilot flat sees nothing", one(BIREN, "select notice_res_home()")["pilot_ok"] is False)
one(ADM, "select app_module_set('notices', true)")
check("switched on by the super admin", {r["key"]: r["enabled"] for r in one(ADM, "select app_modules_list()")}.get("notices") is True)
info = {x["unit"]: x for x in one(COMM, "select notice_flat_info(%s)", ["E-903", "A-101"])}
check("flat info: owner name and dues from the statement", info["E-903"]["owner"] == "Biren H Shah" and float(info["E-903"]["dues"]["out"]) == 6250 and info["E-903"]["dues"]["days"] == 150, info["E-903"])
check("flat info: owners / tenants counted, in-app only for pilot flat", info["E-903"]["owners"] == 1 and info["E-903"]["tenants"] == 1 and info["E-903"]["in_app"] and not info["A-101"]["in_app"], info)
e = err(BIREN, "select notice_flat_info(%s)", ["E-903"]); check("residents cannot look up flats", e and e[1] == "denied", e)

tpl = {t["k"]: t for t in one(COMM, "select notice_admin_home(null)")["cfg"]["templates"]}
check("three templates in English and Gujarati", set(tpl) == {"dues", "final", "general"} and all(tpl[k]["body_gu"] for k in tpl))
base = {"units": ["E-903"], "template": "dues", "lang": "en", "subject": tpl["dues"]["subject"], "body": tpl["dues"]["body"], "reply_by": str(today + datetime.timedelta(days=15)), "facilities": ["hall", "evc", "meal"], "to_tenant": True}
for over, hint, label in [({"units": []}, "ntUnits", "flat needed"), ({"subject": "Hi"}, "ntSubject", "subject needed"), ({"body": "short"}, "ntBody", "text needed"),
                          ({"reply_by": str(today - datetime.timedelta(days=1))}, "ntReplyBy", "reply-by not in past"), ({"facilities": ["water"]}, "ntFac", "water can never be blocked"),
                          ({"facilities": ["lift"]}, "ntFac", "lift can never be blocked"), ({"files": [{"path": "nope/x.pdf", "name": "x"}]}, "ntFiles", "attachment must be uploaded"),
                          ({"block_now": True, "facilities": []}, "ntFac", "hold now needs facilities")]:
    e = err(COMM, "select notice_send(%s::jsonb)", J({**base, **over})); check("send: " + label, e and e[1] == hint, e)
e = err(COMM, "select notice_send(%s::jsonb)", J({**base, "units": ["Z-999"]})); check("send: unknown flat refused, named", e and e[1] == "ntUnits" and "Z-999" in e[0], e)
e = err(VIEW, "select notice_send(%s::jsonb)", J(base)); check("view-only cannot send", e and e[1] == "denied", e)
check("nothing numbered while refused", o1("select count(*) from app_register where kind='NOTICE'") == 0)
att = file(COMM, "statement.pdf"); pf0 = file(COMM, "private.pdf")
r = one(COMM, "select notice_send(%s::jsonb)", J({**base, "units": ["E-903", "a-101"], "files": [att]}))
check("two notices, numbers in own 4-digit series", [x["out_no"] for x in r] == ["SS/NOTICE/OUT/2026-27/0001", "SS/NOTICE/OUT/2026-27/0002"], r)
n1 = o1("select to_jsonb(n) from notices n where block='E'")
check("placeholders filled: owner, flat, amount, days, out no., facilities, reply date", "Dear Biren H Shah" in n1["body"] and "₹6,250" in n1["body"] and "150 days" in n1["body"] and n1["out_no"] in n1["body"]
      and "Hall / common-area booking, EV charger registration, Event meal passes" in n1["body"] and (today + datetime.timedelta(days=15)).strftime("%d-%b-%Y") in n1["body"] and "{" not in n1["body"], n1["body"][:400])
check("subject filled with flat", n1["subject"] == "Notice for overdue maintenance – Flat E-903", n1["subject"])
check("register subject matches the notice", o1("select subject from app_register where no=%s", n1["out_no"]) == n1["subject"])
check("recipients: owner and tenant", sorted(x[0] for x in owner("select role from notice_recipients where notice_id=%s", n1["id"])) == ["owner", "tenant"])
check("app delivery recorded", o1("select count(*) from notice_deliveries where notice_id=%s and mode='app'", n1["id"]) == 1)
check("numbers never reused: counter at 2", o1("select last_no from app_numbers where kind='NOTICE' and dir='OUT'") == 2)
n2 = o1("select id from notices where block='A'")
# residents
check("A-101 (not pilot) does not see the module", one(A101, "select notice_res_home()")["pilot_ok"] is False)
h = one(BIREN, "select notice_res_home()")
check("owner sees own notice only, delivered on opening", h["pilot_ok"] and [x["out_no"] for x in h["notices"]] == [n1["out_no"]] and o1("select delivered_at is not null from notice_recipients where notice_id=%s and user_id=%s", n1["id"], BIREN))
check("owner sees the attachment link", h["notices"][0]["files"][0]["name"] == "statement.pdf")
check("resident view has no committee log", h["notices"][0].get("log") is None)
check("not read yet", o1("select read_at is null from notice_recipients where notice_id=%s and user_id=%s", n1["id"], BIREN))
one(BIREN, "select notice_res_read(%s)", n1["id"])
check("read with time", o1("select read_at is not null from notice_recipients where notice_id=%s and user_id=%s", n1["id"], BIREN))
check("tenant also sees it (sent to tenant)", [x["out_no"] for x in one(TEN, "select notice_res_home()")["notices"]] == [n1["out_no"]])
check("attachment: recipient may open", one(BIREN, "select notice_file_ok(%s,false)", att["path"]) is True)
check("attachment: A-101 also got it (same send) but not B-202's", one(A101, "select notice_file_ok(%s,false)", att["path"]) is True and one(TEN, "select notice_file_ok(%s,false)", pf0["path"]) is False)
e = err(A101, "select notice_res_reply(%s::jsonb)", J({"notice_id": n1["id"], "kind": "reply", "summary": "x"})); check("cannot reply to another flat's notice", e and e[1] == "denied", e)
e = err(BIREN, "select notice_res_reply(%s::jsonb)", J({"notice_id": n1["id"], "kind": "payment_proof", "summary": "Paid by UPI"})); check("payment proof needs a file", e and e[1] == "ntFiles", e)
e = err(BIREN, "select notice_res_reply(%s::jsonb)", J({"notice_id": n1["id"], "kind": "reply", "summary": ""})); check("reply needs text", e and e[1] == "ntSummary", e)
pf = file(BIREN, "upi.jpg")
rp = one(BIREN, "select notice_res_reply(%s::jsonb)", J({"notice_id": n1["id"], "kind": "payment_proof", "summary": "Paid ₹6,250 by UPI on 20-Dec", "files": [pf]}))
check("resident reply gets inward number", rp["in_no"] == "SS/NOTICE/IN/2026-27/0001", rp)
check("notice marked replied", o1("select status from notices where id=%s", n1["id"]) == "replied")
check("inward from name and mode app", owner("select from_name, mode from notice_inward where id=%s", rp["id"]) == [("Biren Shah", "app")])
check("committee can open the payment proof", one(COMM, "select notice_file_ok(%s,false)", pf["path"]))
# committee inward + delivery
e = err(COMM, "select notice_inward_add(%s::jsonb)", J({"block": "A", "flat": "101", "mode": "fax", "kind": "letter", "from_name": "Asha", "summary": "Objection"})); check("inward: mode checked", e and e[1] == "ntMode", e)
e = err(COMM, "select notice_inward_add(%s::jsonb)", J({"block": "A", "flat": "101", "mode": "hand", "kind": "letter", "from_name": "Asha", "summary": "Objection", "received_on": str(today + datetime.timedelta(days=2))})); check("inward: no future date", e and e[1] == "ntDate", e)
ia = one(COMM, "select notice_inward_add(%s::jsonb)", J({"notice_id": n2, "mode": "hand", "kind": "objection", "from_name": "Asha Patel", "summary": "Already paid in November, receipt attached", "files": [file(COMM, "receipt.jpg")]}))
check("committee inward numbered next", ia["in_no"] == "SS/NOTICE/IN/2026-27/0002", ia)
e = err(COMM, "select notice_delivery_add(%s::jsonb)", J({"notice_id": n2, "mode": "post", "on_date": str(today), "by_name": "Ramesh guard"})); check("post needs receipt number", e and e[1] == "ntRef", e)
e = err(COMM, "select notice_delivery_add(%s::jsonb)", J({"notice_id": n2, "mode": "hand", "on_date": str(today - datetime.timedelta(days=5)), "by_name": "Ramesh"})); check("delivery date not before notice", e and e[1] == "ntDate", e)
one(COMM, "select notice_delivery_add(%s::jsonb)", J({"notice_id": n2, "mode": "post", "on_date": str(today), "by_name": "Akash", "ref": "RG123456789IN"}))
row2 = [x for x in one(COMM, "select notice_admin_home(null)")["notices"] if x["id"] == n2][0]
check("thread: post delivery and inward on the notice", any(d["mode"] == "post" and d["ref"] == "RG123456789IN" for d in row2["deliveries"]) and row2["inward"][0]["in_no"] == ia["in_no"] and row2["delivered"])
# facility holds
e = err(COMM, "select notice_block_apply(%s, array['water'], current_date, 'Dues pending')", n1["id"]); check("hold: water refused", e and e[1] == "ntFac", e)
e = err(COMM, "select notice_block_apply(%s, array['hall'], current_date, 'x')", n1["id"]); check("hold: reason needed", e and e[1] == "ntReason", e)
c = one(COMM, "select notice_block_apply(%s, array['hall','evc','meal','gym'], current_date, 'Dues of ₹6,250 pending after notice')", n1["id"])
check("hold applied for 4 facilities", c == 4)
check("hold again: no duplicates", one(COMM, "select notice_block_apply(%s, array['hall'], current_date, 'Again pending')", n1["id"]) == 0)
e = err(BIREN, "select vb_submit(%s::jsonb)", J({"block": "E", "flat": "903"})); check("hall booking refused with notice number", e and e[1].startswith("facBlocked") and n1["out_no"] in e[0], e)
e = err(BIREN, "select evc_submit(%s::jsonb)", J({"block": "E", "flat": "903"})); check("EV registration refused", e and e[1].startswith("facBlocked"), e)
e = err(BIREN, "select mp_book(%s, array[]::uuid[], 1, 0, 'Biren', '9825012345', null, null)", str(uuid.uuid4())); check("meal pass refused (flat from profile)", e and e[1].startswith("facBlocked"), e)
check("gym: flat not allowed", one(BIREN, "select gym_flat_allowed('E','903')") is False and one(BIREN, "select gym_flat_allowed('A','101')") is True)
e = err(A101, "select vb_submit(%s::jsonb)", J({"block": "A", "flat": "101"})); check("other flat not affected by the hold", e is None or not e[1].startswith("facBlocked"), e)
hb = one(BIREN, "select notice_res_home()")["blocks"]
check("resident sees what is on hold and why", sorted(b["facility"] for b in hb) == ["evc", "gym", "hall", "meal"] and all(b["out_no"] == n1["out_no"] for b in hb))
ad = one(COMM, "select notice_admin_home(null)")
check("blocked list: owner, facility, since, notice, amount due", len(ad["blocks"]) == 4 and ad["blocks"][0]["owner"] == "Biren H Shah" and float(ad["blocks"][0]["due"]) == 6250)
bid = [b["id"] for b in ad["blocks"] if b["facility"] == "hall"][0]
e = err(COMM, "select notice_unblock(%s,'ok',null)", bid); check("restore needs reason", e and e[1] == "ntReason", e)
e = err(COMM, "select notice_unblock(%s,'Dues cleared','SS/NOTICE/IN/2026-27/0999')", bid); check("restore: unknown inward number refused", e and e[1] == "ntInNo", e)
one(COMM, "select notice_unblock(%s,'Dues cleared on 20-Dec',%s)", bid, rp["in_no"])
e = err(BIREN, "select vb_submit(%s::jsonb)", J({"block": "E", "flat": "903"})); check("hall booking open again after restore", e is None or not e[1].startswith("facBlocked"), e)
e = err(COMM, "select notice_unblock(%s,'Dues cleared',null)", bid); check("restore twice refused", e and e[1] == "ntGone", e)
check("restore logged with inward no.", o1("select count(*) from notice_log where action like 'restored:%%' and note like %s", "%" + rp["in_no"] + "%") == 1)
check("past holds listed", one(COMM, "select notice_admin_home(null)")["blocks_past"][0]["lift_in_no"] == rp["in_no"])
one(ADM, "select app_module_set('notices', false)")
e = err(BIREN, "select evc_submit(%s::jsonb)", J({"block": "E", "flat": "903"})); check("module off: holds not enforced", e is None or not e[1].startswith("facBlocked"), e)
check("module off: residents do not see notices", one(BIREN, "select notice_res_home()")["pilot_ok"] is False)
one(ADM, "select app_module_set('notices', true)")
# history, register, close, settings
hist = one(VIEW, "select notice_flat_history('E-903')")
check("flat history: thread with reply and holds", hist["notices"][0]["out_no"] == n1["out_no"] and hist["notices"][0]["inward"][0]["kind"] == "payment_proof" and len(hist["notices"][0]["blocks"]) == 4)
reg = one(VIEW, "select app_register_list(%s)", o1("select app_fy(now())"))["rows"]
nr = [x for x in reg if x["kind"] == "NOTICE"]
check("register: 2 outward + 2 inward notice numbers with status", sorted(x["no"] for x in nr) == ["SS/NOTICE/IN/2026-27/0001", "SS/NOTICE/IN/2026-27/0002", "SS/NOTICE/OUT/2026-27/0001", "SS/NOTICE/OUT/2026-27/0002"]
      and {x["no"]: x["status"] for x in nr}["SS/NOTICE/IN/2026-27/0001"] == "payment_proof", nr)
e = err(COMM, "select notice_close(%s,'ok')", n1["id"]); check("close needs reason", e and e[1] == "ntReason", e)
one(COMM, "select notice_close(%s,'Dues cleared, matter closed')", n1["id"])
e = err(BIREN, "select notice_res_reply(%s::jsonb)", J({"notice_id": n1["id"], "kind": "reply", "summary": "Thanks"})); check("no reply to a closed notice", e and e[1] == "ntClosed", e)
e = err(COMM, "select notice_settings(%s::jsonb)", J({"signatories": [{"role": "Chairman", "name": ""}]})); check("signatory needs a name", e and e[1] == "ntSign", e)
s = one(COMM, "select notice_settings(%s::jsonb)", J({"signatories": [{"role": "Chairman", "name": "Biren Shah"}, {"role": "Secretary", "name": "Akash"}, {"role": "Treasurer", "name": "Sachin Patel"}]}))
check("three signatories saved", [x["role"] for x in s["signatories"]] == ["Chairman", "Secretary", "Treasurer"])
check("audit log covers send, read, inward, hold, restore, close", {a for (a,) in owner("select distinct split_part(action, ':', 1) from notice_log")} >= {"sent", "read", "inward payment_proof", "inward objection", "on hold", "restored", "closed", "delivered"},
      owner("select distinct action from notice_log"))
# other forms keep 3 digits
nn = o1("select app_take_no('NOC','IN', gen_random_uuid(), 'E-903', 'test')")
check("NOC numbers stay 3 digits", nn.endswith("/001"), nn)
print(f"\n{sum(ok)}/{len(ok)} passed")
