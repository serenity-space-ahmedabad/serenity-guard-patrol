# Phase 8 — Staff attendance (selfie, location, duplicate photo, shifts, roster, monthly sheet vs bill), vendors & purchasing (quotations,
# approval slabs, PO outward no., receipt, bill), assets (register, service, reminders, QR), store (stock in / out, supervisor issue, low stock) — DB tests
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute(f"begin; set local role {'anon' if u is None else 'authenticated'}; select set_config('request.jwt.claim.sub', %s, true), set_config('request.jwt.claims', %s, true)", (u or "", json.dumps({"sub": u} if u else {})))
        cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()
today = o1("select (now() at time zone 'Asia/Kolkata')::date")
FY = o1("select hd_fy()")

SUP, CHR, TRE, SEC, FAC, VIEW, RES, GRD, GRD2, HKS = [str(uuid.uuid4()) for _ in range(10)]
for i, u in enumerate([SUP, CHR, TRE, SEC, FAC, VIEW, RES, GRD, GRD2, HKS]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"o{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
for u, r in [(CHR, "chairman"), (TRE, "treasurer"), (SEC, "secretary"), (FAC, "facility"), (VIEW, "viewer")]: one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": u, "role_id": r}))
owner("insert into admins(user_id,name) values (%s,'Chair') on conflict (user_id) do update set name='Chair'", CHR)
owner("insert into guards(id, code, name, role, active) values (%s,'G1','Ramesh Sharma','guard',true),(%s,'G2','Mahesh Sharma','guard',true),(%s,'H1','Lata supervisor','hk_supervisor',true)", GRD, GRD2, HKS)
owner("insert into res_people(block,flat,user_id,name,role,relation,status) values ('E','903',%s,'Kiran','owner','Self','active')", RES)
def photo(g, tag="x"):
    p = f"{g}/att/{uuid.uuid4().hex}_{tag}.jpg"; owner("insert into storage.objects(bucket_id,name) values ('patrol-media',%s)", p); return p

# ---- access & starting data ----
check("anon blocked; resident denied", err(None, "select op_admin_home()") is not None and err(RES, "select op_admin_home()")[1] == "denied")
check("internal functions hidden", not o1("select has_function_privilege('authenticated','public.op_tick()','execute')") and not o1("select has_function_privilege('authenticated','public.op_users()','execute')"))
h = one(FAC, "select op_admin_home()")
check("facility manager can edit; switch starts off", h["can_edit"] and h["module_on"] is False)
check("viewer sees but cannot edit", one(VIEW, "select op_admin_home()")["can_edit"] is False and err(VIEW, "select op_item_save(%s::jsonb)", J({"name": "Soap", "category": "cleaning", "unit": "pc"}))[1] == "denied")
check("starting data: 3 shifts, 8 store items, water-plant machines as assets", len(h["shifts"]) == 3 and len(h["items"]) == 8 and len(h["assets"]) == o1("select count(*) from plant_equipment where active and kind in ('borewell','pressure_pump')") and h["assets"][0]["code"] == "SS/AST/0001")
check("role editor lists the module", "ops" in o1("select acl_std()") and o1("select (perms->'ops'->>'approve')::boolean from acl_roles where id='facility'"))

# ---- staff & shifts ----
e = err(FAC, "select op_staff_save(%s::jsonb)", J({"name": "", "kind": "x", "phone_last4": "12a", "rate": -1}))
check("staff form: name, kind, last-4, rate marked", {"name", "kind", "phone_last4", "rate"} <= fields(e), e)
sh = {s["name"]: s["id"] for s in h["shifts"]}
now_l = datetime.datetime.strptime(o1("select to_char(now() at time zone 'Asia/Kolkata','HH24:MI')"), "%H:%M")
st = (now_l - datetime.timedelta(minutes=40)).strftime("%H:%M"); en = (now_l - datetime.timedelta(minutes=5)).strftime("%H:%M")
cur_shift = one(FAC, "select op_shift_save(%s::jsonb)", J({"name": "Test shift", "starts": st, "ends": en}))["id"]
check("shift: same start and end refused", fields(err(FAC, "select op_shift_save(%s::jsonb)", J({"name": "Bad", "starts": "08:00", "ends": "08:00"}))) == {"ends"})
SEC_HEAD = o1("select id::text from bill_heads where code='SEC'"); GUARD_HEAD = o1("select id::text from bill_heads where code='GUARD'")
s1 = one(FAC, "select op_staff_save(%s::jsonb)", J({"name": "Ramesh Sharma", "kind": "guard", "guard_id": GRD, "head_id": GUARD_HEAD, "shift_id": cur_shift, "pay_basis": "month", "rate": 15000, "leave_deduct": 550, "joined_on": str(today - datetime.timedelta(days=2))}))["id"]
check("one login links to one person only", fields(err(FAC, "select op_staff_save(%s::jsonb)", J({"name": "Other", "kind": "guard", "guard_id": GRD}))) == {"guard_id"})
s2 = one(FAC, "select op_staff_save(%s::jsonb)", J({"name": "Agency guard Raju", "kind": "guard", "head_id": SEC_HEAD, "agency": "Sinduja Security", "shift_id": sh["Day"], "pay_basis": "shift", "rate": 700}))["id"]
s3 = one(FAC, "select op_staff_save(%s::jsonb)", J({"name": "Gardener Mohan", "kind": "society", "role_title": "Gardener", "shift_id": sh["General"], "pay_basis": "month", "rate": 7000}))["id"]

# ---- staff app: check-in ----
check("switch off: staff app shows nothing", one(GRD, "select op_staff_home()")["on"] is False)
e = err(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s1, "photo_path": photo(GRD)})); check("switch off: check-in refused", e and e[1] == "opOff", e)
owner("update app_modules set enabled = true where key = 'ops'")
sh_home = one(GRD, "select op_staff_home()")
check("guard sees own card + kiosk of staff without a login", sh_home["me"]["id"] == s1 and {k["id"] for k in sh_home["kiosk"]} == {s2, s3} and sh_home["store"] is None)
check("housekeeping supervisor: no kiosk, gets the store", one(HKS, "select op_staff_home()")["kiosk"] == [] and len(one(HKS, "select op_staff_home()")["store"]["items"]) == 5)
e = err(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s1})); check("no selfie → refused", e and e[1] == "opPhoto", e)
e = err(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s1, "photo_path": photo(GRD2)})); check("someone else's photo path refused", e and e[1] == "opPhoto", e)
e = err(GRD2, "select op_checkin(%s::jsonb)", J({"staff_id": s1, "photo_path": photo(GRD2)})); check("person with own login checks in only from it", e and e[1] == "opNotYou", e)
owner("update op_config set geo_lat = 23.0225, geo_lng = 72.5714, geo_radius = 300")
x = AT1 = one(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s1, "dir": "in", "photo_path": photo(GRD), "hash": "f0f0f0f0f0f0f0f0", "lat": 23.0226, "lng": 72.5715, "acc": 12}))
check("check-in inside the society: late by ~30 min after 10 min grace, no flags", x["ok"] and 25 <= x["att"]["late_min"] <= 31 and x["att"]["flags"] == [] and x["att"]["in_dist"] < 50, x)
e = err(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s1, "dir": "in", "photo_path": photo(GRD)})); check("second check-in refused", e and e[1] == "opAlreadyIn", e)
x = one(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s1, "dir": "out", "photo_path": photo(GRD), "hash": "0f0f0f0f0f0f0f0f", "lat": 23.0226, "lng": 72.5715}))
check("check-out after shift end: early 0, OT under threshold = 0", x["att"]["out_at"] and x["att"]["early_min"] == 0 and x["att"]["ot_min"] == 0, x)
x = one(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s3, "dir": "in", "photo_path": photo(GRD), "hash": "f0f0f0f0f0f0f0f1", "lat": 23.10, "lng": 72.70}))
check("kiosk check-in: same picture as another person today + far away flagged", set(x["flags"]) == {"SAME_PHOTO", "FAR"}, x)
e = err(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s2, "dir": "out", "photo_path": photo(GRD)})); check("check-out without check-in refused", e and e[1] == "opNotIn", e)
x = one(GRD, "select op_checkin(%s::jsonb)", J({"staff_id": s2, "dir": "in", "photo_path": photo(GRD), "hash": "123456789abcdef0"}))
check("no location → NO_GPS flag", "NO_GPS" in x["flags"], x)

# ---- committee: day board, correction, roster, sheet ----
d = one(VIEW, "select op_att_day(%s)", AT1["att"]["day"])
codes = {r["staff_id"]: r["code"] for r in d["rows"]}
check("day board: Ramesh late (L)", codes[s1] == "L", codes)
e = err(FAC, "select op_att_fix(%s::jsonb)", J({"staff_id": s2, "day": str(today + datetime.timedelta(days=1)), "reason": "x"}))
check("correction: future date, no time/mark, short reason marked", {"day", "in_at", "reason"} <= fields(e), e)
y = str(today - datetime.timedelta(days=2))
one(FAC, "select op_att_fix(%s::jsonb)", J({"staff_id": s1, "day": y, "mark": "LV", "reason": "Approved leave, family function"}))
check("leave marked with MANUAL flag and logged", o1("select status_override||array_to_string(flags,',') from op_att where staff_id=%s and day=%s", s1, y) == "LVMANUAL" and o1("select count(*) from op_log where obj='att' and action='fix'") == 1)
wk = one(FAC, "select op_roster_get(null)")
monday = wk["from"]; nxt = str(datetime.date.fromisoformat(monday) + datetime.timedelta(days=7))
one(FAC, "select op_roster_save(%s::jsonb)", J({"rows": [{"staff_id": s2, "cells": {monday: sh["Night"], str(datetime.date.fromisoformat(monday) + datetime.timedelta(days=1)): "off"}}]}))
g = one(FAC, "select op_roster_get(null)")["rows"]; r2 = [r for r in g if r["staff_id"] == s2][0]["cells"]
check("roster: override to night and an off day", r2[monday]["shift"] == sh["Night"] and r2[monday]["override"] and r2[str(datetime.date.fromisoformat(monday) + datetime.timedelta(days=1))]["shift"] is None)
check("roster copied to next week", one(FAC, "select op_roster_save(%s::jsonb)", J({"copy_from": monday, "to": nxt}))["n"] == 2)
one(FAC, "select op_staff_save(%s::jsonb)", J({"id": s3, "name": "Gardener Mohan", "kind": "society", "role_title": "Gardener", "shift_id": sh["General"], "week_off": int(o1("select extract(dow from %s::date)::int", y)), "pay_basis": "month", "rate": 7000}))
check("weekly off shows as O", one(FAC, "select op_att_day(%s)", y)["rows"] and [r for r in one(FAC, "select op_att_day(%s)", y)["rows"] if r["staff_id"] == s3][0]["code"] == "O")
owner("insert into hk_workers(name) values ('Savita'),('Geeta')")
owner("insert into hk_attendance_days(day, present) values (%s, 1.5)", y)
owner("insert into hk_attendance(day, worker_id, status) select %s, id, case name when 'Savita' then 'P' else 'H' end from hk_workers where name in ('Savita','Geeta')", y)
owner("insert into bills(head_id, bill_month, bill_no, status) values (%s, date_trunc('month', %s::date)::date, 'G-1', 'draft')", GUARD_HEAD, today)
bid = o1("select id from bills where bill_no='G-1'")
owner("insert into bill_lines(bill_id, particular_id, qty) select %s, id, 1 from bill_particulars where head_id=%s limit 1", bid, GUARD_HEAD)
sht = one(TRE, "select op_att_sheet(null)")
rm = {r.get("staff_id") or r.get("worker_id"): r for r in sht["rows"]}
same_month = datetime.date.fromisoformat(y).month == today.month
check("sheet: Ramesh ₹550 deducted per leave / absent day from ₹15,000", (not same_month) or (rm[s1]["leave"] == 1 and rm[s1]["amount"] == 15000 - 550 * (rm[s1]["leave"] + rm[s1]["absent"] + 0.5 * rm[s1]["half"])), rm[s1])
check("sheet: agency guard paid per shift worked (1 × ₹700)", rm[s2]["present"] == 1 and rm[s2]["amount"] == 700, rm[s2])
hk = [r for r in sht["rows"] if r.get("kind") == "hk" and r["name"] in ("Savita", "Geeta")]
check("sheet: housekeeping from the group photo, ₹366.67 per person-day", (not same_month) or (sum(r["present"] for r in hk) == 1 and sum(r["half"] for r in hk) == 1 and sht["hk_rate"] == 366.67), hk)
grp = {x["code"]: x for x in sht["groups"]}
check("sheet: in-house guards computed vs the bill entered for the month", grp["GUARD"]["billed"] == 15000 and grp["GUARD"]["computed"] == rm[s1]["amount"], grp.get("GUARD"))

# ---- vendors ----
e = err(FAC, "select op_vendor_save(%s::jsonb)", J({"name": "", "gstin": "24ABC", "pan": "ABC", "bank_ifsc": "SBIN1", "bank_account": "12ab", "phone": "123", "email": "x@", "amc_from": "2027-01-01", "amc_to": "2026-01-01"}))
check("vendor form: name, GSTIN, PAN, IFSC, account, phone, email, AMC dates", {"name", "gstin", "pan", "bank_ifsc", "bank_account", "phone", "email", "amc_to"} <= fields(e), e)
V = {}
for n in ["Arti Electric", "Subh Electrical", "Shree Traders"]:
    V[n] = one(FAC, "select op_vendor_save(%s::jsonb)", J({"name": n, "gstin": "24ABCDE1234F1Z5", "pan": "ABCDE1234F", "bank_ifsc": "SBIN0001234", "bank_account": "123456789012", "phone": "9876543210", "category": "Electrical"}))["id"]
check("duplicate vendor name refused", fields(err(FAC, "select op_vendor_save(%s::jsonb)", J({"name": "arti electric"}))) == {"name"})
vh = [v for v in one(FAC, "select op_admin_home()")["vendors"] if v["id"] == V["Arti Electric"]][0]
check("bank account masked in lists", "bank_account" not in vh and vh["bank_last4"] == "9012")
e = err(FAC, "select op_vendor_bank(%s,'')", V["Arti Electric"]); check("full account needs a reason", fields(e) == {"reason"})
check("full account with reason, logged", one(FAC, "select op_vendor_bank(%s,'NEFT payment of bill')", V["Arti Electric"])["bank_account"] == "123456789012" and o1("select count(*) from op_log where action='show_bank'") == 1)
one(FAC, "select op_vendor_save(%s::jsonb)", J({"id": V["Arti Electric"], "name": "Arti Electric", "bank_account": ""}))
check("empty account box keeps the saved number", o1("select bank_account from bill_vendors where id=%s", V["Arti Electric"]) == "123456789012")

# ---- purchasing ----
ELEC = o1("select id::text from bill_heads where code='ELEC'")
e = err(FAC, "select op_pr_save(%s::jsonb)", J({"title": "", "kind": "x", "items": [{"name": "", "qty": 0}], "need_by": "2020-01-01"}))
check("request form: title, kind, head, items, need-by marked", {"title", "kind", "head_id", "items", "need_by"} <= fields(e), e)
small = one(FAC, "select op_pr_save(%s::jsonb)", J({"title": "LED bulbs for B block", "kind": "goods", "head_id": ELEC, "items": [{"name": "LED bulb 9 W", "qty": 20, "unit": "pc", "rate": 120}]}))
check("request numbered SS/PR/<FY>/0001, estimate from lines", small["no"] == f"SS/PR/{FY}/0001" and small["est_amount"] == 2400)
e = err(FAC, "select op_pr_act(%s,'submit','{}')", small["id"]); check("no quotation → refused", fields(e) == {"quotes"}, e)
one(FAC, "select op_quote_save(%s::jsonb)", J({"pr_id": small["id"], "vendor_id": V["Subh Electrical"], "amount": 2200, "gst": 396}))
e = err(FAC, "select op_pr_act(%s,'submit','{}')", small["id"]); check("one quotation must be chosen", fields(e) == {"chosen"}, e)
q = one(FAC, "select op_pr_save(%s::jsonb)", J({"id": small["id"], "title": "LED bulbs for B block", "kind": "goods", "head_id": ELEC, "items": [{"name": "LED bulb 9 W", "qty": 20, "unit": "pc", "rate": 120}]}))["quotes"][0]
one(FAC, "select op_quote_save(%s::jsonb)", J({"pr_id": small["id"], "id": q["id"], "choose": True}))
r = one(FAC, "select op_pr_act(%s,'submit','{}')", small["id"])
check("₹2,596 → Secretary or Treasurer, one approval", r["status"] == "pending" and r["slab"]["roles"] == ["secretary", "treasurer"] and r["amount"] == 2596)
check("approvers told (inbox)", o1("select count(*) from notif_inbox where tag=%s", "ops-pr-" + small["id"]) == 2)
e = err(CHR, "select op_pr_act(%s,'approve','{}')", small["id"]); check("chairman is not an approver in slab 1", e and e[1] == "opNotApprover", e)
e = err(FAC, "select op_quote_save(%s::jsonb)", J({"pr_id": small["id"], "vendor_id": V["Arti Electric"], "amount": 10})); check("quotations locked after submit", e and e[1] == "opLocked")
r = one(TRE, "select op_pr_act(%s,'approve','{}')", small["id"]); check("treasurer approves → approved", r["status"] == "approved" and r["approvals"][0]["role"] == "treasurer")
mid = one(TRE, "select op_pr_save(%s::jsonb)", J({"title": "Repair of lift lobby lights", "kind": "service", "head_id": ELEC, "items": [{"name": "Lobby light repair", "qty": 1, "unit": "job", "rate": 20000}]}))
one(TRE, "select op_quote_save(%s::jsonb)", J({"pr_id": mid["id"], "vendor_id": V["Arti Electric"], "amount": 18000, "gst": 3240}))
e = err(TRE, "select op_pr_act(%s,'submit','{}')", mid["id"]); check("above ₹10,000 three quotations needed", "quotes" in fields(e) and "3 quotations" in json.loads(e[2])[0]["m"], e)
one(TRE, "select op_pr_save(%s::jsonb)", J({"id": mid["id"], "title": "Repair of lift lobby lights", "kind": "service", "head_id": ELEC, "items": [{"name": "Lobby light repair", "qty": 1, "unit": "job", "rate": 20000}], "quotes_skip": "Only AMC vendor can work on lift wiring"}))
one(TRE, "select op_quote_save(%s::jsonb)", J({"pr_id": mid["id"], "id": [x for x in one(FAC, "select op_admin_home()")["prs"] if x["id"] == mid["id"]][0]["quotes"][0]["id"], "choose": True}))
r = one(TRE, "select op_pr_act(%s,'submit','{}')", mid["id"])
check("written reason allows fewer quotations; ₹21,240 → Chairman", r["status"] == "pending" and r["slab"]["roles"] == ["chairman"])
e = err(TRE, "select op_pr_act(%s,'approve','{}')", mid["id"]); check("treasurer cannot approve slab 2", e and e[1] == "opNotApprover")
e = err(CHR, "select op_pr_act(%s,'return','{\"note\":\"no\"}')", mid["id"]); check("send back needs a reason", fields(e) == {"note"})
r = one(CHR, "select op_pr_act(%s,'return','{\"note\":\"Please get one more quote\"}')", mid["id"]); check("sent back → draft, requester told", r["status"] == "draft" and r["reason"].startswith("Please") and o1("select count(*) from notif_inbox where user_id=%s and title_en like '↩️%%'", TRE) == 1)
r = one(TRE, "select op_pr_act(%s,'submit','{}')", mid["id"]); r = one(CHR, "select op_pr_act(%s,'approve','{\"note\":\"OK\"}')", mid["id"]); check("chairman approves slab 2", r["status"] == "approved")
big = one(FAC, "select op_pr_save(%s::jsonb)", J({"title": "New pressure pump 5 HP", "kind": "goods", "head_id": ELEC, "items": [{"name": "Pressure pump 5 HP", "qty": 1, "unit": "nos", "rate": 60000}]}))
for vn, amt in [("Arti Electric", 58000), ("Subh Electrical", 61000), ("Shree Traders", 59500)]: one(FAC, "select op_quote_save(%s::jsonb)", J({"pr_id": big["id"], "vendor_id": V[vn], "amount": amt, "gst": round(amt * 0.18, 2)}))
qs = [x for x in one(FAC, "select op_admin_home()")["prs"] if x["id"] == big["id"]][0]["quotes"]
check("quotations sorted cheapest first", [x["vendor"] for x in qs] == ["Arti Electric", "Shree Traders", "Subh Electrical"])
one(FAC, "select op_quote_save(%s::jsonb)", J({"pr_id": big["id"], "id": qs[0]["id"], "choose": True}))
r = one(FAC, "select op_pr_act(%s,'submit','{}')", big["id"])
check("₹68,440 → Chairman AND Treasurer", r["slab"]["all"] and sorted(r["waiting_for"]) == ["chairman", "treasurer"])
r = one(TRE, "select op_pr_act(%s,'approve','{}')", big["id"]); check("one of two approvals: still pending, waiting for chairman", r["status"] == "pending" and r["waiting_for"] == ["chairman"])
e = err(TRE, "select op_pr_act(%s,'approve','{}')", big["id"]); check("same person cannot approve twice", e and e[1] == "opNotApprover")
r = one(CHR, "select op_pr_act(%s,'approve','{}')", big["id"]); check("both approved → approved", r["status"] == "approved")
own = one(CHR, "select op_pr_save(%s::jsonb)", J({"title": "Office chair", "kind": "goods", "head_id": ELEC, "items": [{"name": "Chair", "qty": 1, "rate": 20000}]}))
one(CHR, "select op_quote_save(%s::jsonb)", J({"pr_id": own["id"], "vendor_id": V["Shree Traders"], "amount": 9000}))
own = one(CHR, "select op_pr_save(%s::jsonb)", J({"id": own["id"], "title": "Office chair", "kind": "goods", "head_id": ELEC, "items": [{"name": "Chair", "qty": 1, "rate": 9000}]}))
one(CHR, "select op_quote_save(%s::jsonb)", J({"pr_id": own["id"], "id": own["quotes"][0]["id"], "choose": True}))
one(CHR, "select op_pr_act(%s,'submit','{}')", own["id"])
e = err(CHR, "select op_pr_act(%s,'approve','{}')", own["id"]); check("nobody approves their own request (chairman, slab 2)", e and e[1] == "opNotApprover", e)
check("super admin may approve", one(SUP, "select op_pr_act(%s,'approve','{}')", own["id"])["status"] == "approved")
# order → receive → bill → paid
e = err(FAC, "select op_pr_act(%s,'order',%s::jsonb)", small["id"], J({"delivery_by": "2020-01-01"})); check("PO: past delivery date refused", fields(e) == {"delivery_by"})
r = one(FAC, "select op_pr_act(%s,'order',%s::jsonb)", small["id"], J({"delivery_by": str(today + datetime.timedelta(days=3))}))
check("PO gets an outward number SS/PO/OUT/<FY>/001", r["status"] == "ordered" and r["po_no"] == f"SS/PO/OUT/{FY}/001" and "Quote this PO number" in r["po_terms"], r.get("po_no"))
check("PO in the inward/outward register", o1("select count(*) from app_register where kind='PO' and dir='OUT'") == 1)
bulb = o1("select id::text from op_items where name='LED bulb 9 W'")
e = err(FAC, "select op_pr_act(%s,'receive',%s::jsonb)", small["id"], J({"received_on": str(today + datetime.timedelta(days=1))})); check("receive: future date and note marked", {"received_on", "note"} <= fields(e))
r = one(FAC, "select op_pr_act(%s,'receive',%s::jsonb)", small["id"], J({"received_on": str(today), "note": "20 bulbs received, checked", "stock": [{"item_id": bulb, "qty": 20, "rate": 110}]}))
check("received: inward number + 20 bulbs into the store", r["status"] == "received" and r["grn_no"] == f"SS/PO/IN/{FY}/001" and o1("select stock from op_items where id=%s", bulb) == 20)
e = err(FAC, "select op_pr_act(%s,'bill',%s::jsonb)", small["id"], J({})); check("bill: vendor bill no and date marked", {"bill_no", "bill_date"} <= fields(e))
r = one(FAC, "select op_pr_act(%s,'bill',%s::jsonb)", small["id"], J({"bill_no": "SE/431", "bill_date": str(today)}))
b = owner("select t.status, t.total_amount, t.vendor_id::text, b.pr_id::text from bill_totals t join bills b on b.id = t.id where t.id=%s", r["bill_id"])[0]
check("draft bill in the Billing module: ₹2,200 + GST ₹396 = ₹2,596, linked", r["status"] == "billed" and b[0] == "draft" and float(b[1]) == 2596 and b[2] == V["Subh Electrical"] and b[3] == small["id"], b)
owner("update bills set status='approved' where id=%s", r["bill_id"]); owner("update bills set status='paid', pay_mode='NEFT' where id=%s", r["bill_id"])
check("bill paid → request shows paid", [x for x in one(FAC, "select op_admin_home()")["prs"] if x["id"] == small["id"]][0]["paid"])
e = err(FAC, "select op_pr_act(%s,'cancel','{\"note\":\"Not needed now\"}')", small["id"]); check("billed request cannot be cancelled", e and e[1] == "opLocked")

# ---- assets ----
e = err(FAC, "select op_asset_save(%s::jsonb)", J({"name": "", "category": "x", "location": "", "purchase_date": "2030-01-01", "amc_to": "2027-01-01"}))
check("asset form: name, category, location, future purchase, AMC vendor marked", {"name", "category", "location", "purchase_date", "amc_vendor_id"} <= fields(e), e)
lift = one(FAC, "select op_asset_save(%s::jsonb)", J({"name": "E block lift", "category": "lift", "block": "e", "location": "E block lift room", "purchase_date": "2020-04-01", "cost": 1800000,
           "amc_vendor_id": V["Arti Electric"], "amc_from": str(today - datetime.timedelta(days=335)), "amc_to": str(today + datetime.timedelta(days=30)), "licence_until": str(today + datetime.timedelta(days=7)), "service_every_days": 30}))
check("asset numbered after the water-plant machines; due list shows AMC 30 and licence 7 days", lift["code"].startswith("SS/AST/") and {x["k"]: x["days"] for x in lift["due"]} == {"amc": 30, "licence": 7, "service": 30}, lift["due"])
e = err(FAC, "select op_service_save(%s::jsonb)", J({"asset_id": lift["id"], "on_date": str(today), "kind": "licence", "note": "Renewed"})); check("licence renewal needs the new expiry", fields(e) == {"licence_until"}, e)
a2 = one(FAC, "select op_service_save(%s::jsonb)", J({"asset_id": lift["id"], "on_date": str(today), "kind": "amc_visit", "vendor_id": V["Arti Electric"], "cost": 0, "note": "Monthly AMC visit, ropes greased"}))
check("AMC visit moves next service by 30 days", a2["next_service"] == str(today + datetime.timedelta(days=30)) and a2["last_service"] == str(today))
g = one(VIEW, "select op_asset_by_qr(%s)", lift["qr_token"])
check("QR sticker opens the asset with its history", g["id"] == lift["id"] and len(g["history"]) == 1)

# ---- reminders ----
n = o1("select op_tick()")
check("reminders sent once: AMC in 30 days and licence in 7 days", n >= 2 and o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "ops-due-" + lift["id"], FAC) >= 2, n)
check("second run sends nothing new", o1("select op_tick()") == 0)

# ---- store ----
e = err(HKS, "select op_move(%s::jsonb)", J({"item_id": bulb, "qty": 1, "issued_to": "Savita"})); check("supervisor cannot issue electrical items", e and e[1] == "denied")
phen = o1("select id::text from op_items where name='Phenyl'")
one(FAC, "select op_move(%s::jsonb)", J({"kind": "in", "item_id": phen, "qty": 12, "rate": 85}))
e = err(HKS, "select op_move(%s::jsonb)", J({"item_id": phen, "qty": 20})); check("issue: more than stock and no receiver marked", {"qty", "issued_to"} <= fields(e), e)
e = err(HKS, "select op_move(%s::jsonb)", J({"kind": "in", "item_id": phen, "qty": 5})); check("supervisor cannot add stock", e and e[1] == "denied")
x = one(HKS, "select op_move(%s::jsonb)", J({"item_id": phen, "qty": 3, "issued_to": "Savita", "purpose": "A block mopping"}))
check("supervisor issues 3 L: stock 9, below minimum 10 → alert", x["stock"] == 9 and x["low"] and o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "ops-stock-" + phen, FAC) == 1)
one(HKS, "select op_move(%s::jsonb)", J({"item_id": phen, "qty": 1, "issued_to": "Geeta"}))
check("already low: no second alert", o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "ops-stock-" + phen, FAC) == 1)
e = err(FAC, "select op_move(%s::jsonb)", J({"kind": "count", "item_id": phen, "qty": 7})); check("stock count needs a reason", fields(e) == {"note"})
one(FAC, "select op_move(%s::jsonb)", J({"kind": "count", "item_id": phen, "qty": 7, "note": "Physical count on 31st"}))
rep = one(FAC, "select op_stock_report(null, null)")
p = [i for i in rep["items"] if i["id"] == phen][0]
check("report: in 12, out 4, count −1, closing 7, value ₹340", p["in"] == 12 and p["out"] == 4 and p["adjust"] == -1 and p["closing"] == 7 and p["out_value"] == 340, p)
check("report: consumption by person", {x["to"] for x in rep["by_person"]} >= {"Savita", "Geeta"} and len(rep["monthly"]) == 6)
check("staff app store shows today's issues", len(one(HKS, "select op_staff_home()")["store"]["today"]) == 2)
e = err(FAC, "select op_item_save(%s::jsonb)", J({"name": "phenyl", "category": "zz", "unit": ""})); check("item form: duplicate name, category, unit marked", {"name", "category", "unit"} <= fields(e), e)

# ---- committee home & settings ----
owner("update app_modules set enabled = true where key = 'cshell'"); owner("update cshell_config set users = array[%s,%s]::uuid[]", TRE, SEC)
ch = one(SEC, "select cshell_home()")
check("committee home: ops card and low-stock item", any(n["key"] == "ops" for n in ch.get("nums", [])) and any(i["key"] == "op_stock" for i in ch.get("items", [])))
pp = one(SEC, "select op_pr_save(%s::jsonb)", J({"title": "Brooms", "kind": "goods", "head_id": ELEC, "items": [{"name": "Broom", "qty": 10, "rate": 80}]}))
qq = one(SEC, "select op_quote_save(%s::jsonb)", J({"pr_id": pp["id"], "vendor_id": V["Shree Traders"], "amount": 800}))["quotes"][0]
one(SEC, "select op_quote_save(%s::jsonb)", J({"pr_id": pp["id"], "id": qq["id"], "choose": True})); one(SEC, "select op_pr_act(%s,'submit','{}')", pp["id"])
check("approver (treasurer) gets 'to approve' on committee home", any(i["key"] == "op_approve" and i["n"] == 1 for i in one(TRE, "select cshell_home()")["items"]))
e = err(CHR, "select op_settings(%s::jsonb)", J({"quotes_need": 2})); check("settings: super admin only", e and e[1] == "denied")
e = err(SUP, "select op_settings(%s::jsonb)", J({"slabs": [{"upto": 5000, "roles": ["secretary"]}, {"upto": 1000, "roles": ["chairman"]}], "geo_lat": "23"}))
check("settings: slabs must rise and end open; lat needs lng", {"slabs", "geo_lat"} <= fields(e), e)
c = one(SUP, "select op_settings(%s::jsonb)", J({"slabs": [{"upto": 2000, "roles": ["treasurer"], "need": 1}, {"upto": None, "roles": ["chairman"], "need": 1}], "quotes_over": 15000, "quotes_need": 2}))
check("settings saved", c["quotes_need"] == 2 and len(c["slabs"]) == 2)
print(f"\n{sum(ok)}/{len(ok)} passed")
