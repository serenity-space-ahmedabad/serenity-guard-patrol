# Phase 3 — Helpdesk: raise, validation, auto-assign, numbering, visibility, me-too, staff work with photos, vendor link, escalation, reopen/confirm, defaulters, reports — database tests (synthetic data)
import psycopg2, json, uuid, datetime
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
def as_(u, q, *a):
    with C.cursor() as cur:
        role = "anon" if u is None else "authenticated"
        cur.execute(f"begin; set local role {role}; select set_config('request.jwt.claim.sub', %s, true)", (u or "",)); cur.execute(q, a); r = cur.fetchall() if cur.description else None; cur.execute("commit"); return r
def err(u, q, *a):
    try: as_(u, q, *a); return None
    except Exception as e:
        with C.cursor() as cur: cur.execute("rollback")
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()

SUP, SEC, REPC, REPE, CHR, R1, R2, R3, R4, GRD, HKS = [str(uuid.uuid4()) for _ in range(11)]
for i, u in enumerate([SUP, SEC, REPC, REPE, CHR, R1, R2, R3, R4, GRD, HKS]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"h{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REPC, "role_id": "block_rep", "block": "C"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REPE, "role_id": "block_rep", "block": "E"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": CHR, "role_id": "chairman"}))
owner("insert into guards(id, code, name, role, active) values (%s,'G1','Ramesh guard','guard',true),(%s,'H1','Lata supervisor','hk_supervisor',true)", GRD, HKS)
W1 = o1("insert into hk_workers(name) values ('Kanta ben') returning id")
V1 = o1("insert into bill_vendors(name, phone) values ('Shree Lifts', '98250 11111') returning id")
for u, n, b, f, ro in [(R1, "Kiran Shah", "E", "903", "owner"), (R2, "Asha Shah", "E", "903", "family"), (R3, "Neel Desai", "E", "501", "owner"), (R4, "Om Patel", "C", "101", "owner")]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status) values (%s,%s,%s,%s,%s,'Self','active')", b, f, u, n, ro)
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9824000111',%s,%s)", u, n, b, f)
P = lambda **k: {"unit": "E-903", "kind": "flat", "category": "plumbing", "subcat": "tap", "description": "Kitchen tap dripping all night", **k}

# ---- switch and pilot ----
check("switch off: residents get pilot_ok false", one(R1, "select hd_res_home()")["pilot_ok"] is False)
e = err(R1, "select hd_raise(%s::jsonb)", J(P())); check("switch off: cannot raise", e and e[1] == "hdPilot", e)
owner("update app_modules set enabled = true where key = 'helpdesk'")
check("pilot flat E-903 sees the helpdesk with 11 categories", (lambda h: h["pilot_ok"] and len(h["cats"]) == 11)(one(R1, "select hd_res_home()")))
check("E-501 (not in pilot) does not", one(R3, "select hd_res_home()")["pilot_ok"] is False)
check("committee not in the residents' pilot by default (E-903 only)", one(SEC, "select hd_res_home()")["pilot_ok"] is False)
owner("update app_pilot set committee_sees = true")
check("committee is in the pilot when switched in", one(SEC, "select hd_res_home()")["pilot_ok"] is True)

# ---- validation ----
e = err(R1, "select hd_raise(%s::jsonb)", J({"unit": "E-903"}))
check("empty form: kind, category, description marked", {"kind", "category", "description"} <= fields(e), e)
e = err(R1, "select hd_raise(%s::jsonb)", J(P(subcat="xx"))); check("wrong sub-category marked", fields(e) == {"subcat"}, e)
e = err(R1, "select hd_raise(%s::jsonb)", J(P(unit="C-101"))); check("someone else's flat refused", "unit" in fields(e), e)
e = err(R1, "select hd_raise(%s::jsonb)", J(P(kind="common", category="lift", subcat="noise"))); check("common area needs area and block", {"area", "area_block"} <= fields(e), e)
e = err(R1, "select hd_raise(%s::jsonb)", J(P(media=[{"path": f"{R1}/new/a.jpg", "type": "image"}] * 4))); check("max 3 photos", fields(e) == {"media"}, e)
e = err(R1, "select hd_raise(%s::jsonb)", J(P(media=[{"path": f"{R1}/new/a.mp4", "type": "video"}, {"path": f"{R1}/new/b.jpg", "type": "image"}]))); check("video and photo not both", fields(e) == {"media"}, e)
e = err(R1, "select hd_raise(%s::jsonb)", J(P(media=[{"path": f"{R4}/new/a.jpg", "type": "image"}]))); check("someone else's upload refused", fields(e) == {"media"}, e)

# ---- raise + numbering + auto-assign ----
one(SUP, "select hd_cat_save(%s::jsonb)", J({"id": "plumbing", "name": "Plumbing", "name_gu": "પ્લમ્બિંગ", "icon": "🚰", "priority": "medium",
    "subcats": [{"k": "leak", "en": "Water leakage", "safety": True}, {"k": "tap", "en": "Tap / flush"}], "assignee": {"kind": "staff", "id": GRD}}))
t1 = one(R1, "select hd_raise(%s::jsonb)", J(P(media=[{"path": f"{R1}/new/a.jpg", "type": "image"}], visit_pref="After 6 pm")))
fy = o1("select hd_fy()")
check("ticket number SS/HD/<FY>/0001", t1["no"] == f"SS/HD/{fy}/0001", t1)
check("auto-assigned to the category's default staff", t1["status"] == "assigned" and o1("select assignee->>'name' from hd_tickets where id=%s", t1["id"]) == "Ramesh guard")
check("medium SLA = 72 h (chairman's decision)", o1("select sla_hours from hd_tickets where id=%s", t1["id"]) == 72)
check("assignee got an alert", o1("select count(*) from notif_inbox where tag=%s and user_id=%s", "hd-" + t1["id"], GRD) >= 1)
t2 = one(R1, "select hd_raise(%s::jsonb)", J(P(subcat="leak", description="Water leaking from bathroom ceiling")))
check("safety item becomes urgent with 8 h SLA", o1("select priority||'|'||sla_hours||'|'||safety from hd_tickets where id=%s", t2["id"]) == "urgent|8|true")
check("numbers run on: 0002", t2["no"].endswith("/0002"))

# ---- visibility + me-too ----
tc = one(R1, "select hd_raise(%s::jsonb)", J(P(kind="common", category="lift", subcat="noise", area_block="E", area="E lift", floor="5", description="Lift makes loud noise when moving")))
check("common lift complaint: no default assignee → New", tc["status"] == "new")
owner("update hd_config set pilot_all = true")
h3 = one(R3, "select hd_res_home()")
check("E-501 sees E-block common complaint (not E-903's flat ones)", [x["id"] for x in h3["block"]] == [tc["id"]] and h3["mine"] == [], h3["block"])
check("C-101 does not see E-block complaint", one(R4, "select hd_res_home()")["block"] == [])
check("me too +1", one(R3, "select hd_metoo_toggle(%s)", tc["id"])["metoo"] == 1)
e = err(R2, "select hd_metoo_toggle(%s)", tc["id"]); check("raising flat cannot +1 its own", e and e[1] == "hdOwn", e)
check("me too again removes it", one(R3, "select hd_metoo_toggle(%s)", tc["id"])["on"] is False)
one(R3, "select hd_metoo_toggle(%s)", tc["id"])
tg = one(R4, "select hd_raise(%s::jsonb)", J({"unit": "C-101", "kind": "common", "category": "garden", "subcat": "trim", "society_wide": True, "area": "Garden", "description": "Garden plants not trimmed for weeks"}))
check("society-wide area visible to E residents too", tg["id"] in [x["id"] for x in one(R3, "select hd_res_home()")["block"]])
check("family member sees the flat's tickets", {t1["id"], t2["id"], tc["id"]} <= {x["id"] for x in one(R2, "select hd_res_home()")["mine"]})

# ---- committee: block scope ----
ids = lambda u: {x["id"] for x in one(u, "select hd_admin_home()")["tickets"]}
check("block reps see all blocks (view), like the rest of the app", tc["id"] in ids(REPE) and tg["id"] in ids(REPE) and t1["id"] in ids(REPC))
e = err(REPC, "select hd_assign(%s, %s::jsonb)", tc["id"], J({"assignee": {"kind": "staff", "id": GRD}})); check("C rep cannot assign an E ticket", e and e[1] == "denied", e)
e = err(SEC, "select hd_assign(%s, %s::jsonb)", tc["id"], J({"assignee": {"kind": "staff", "id": str(uuid.uuid4())}})); check("unknown assignee refused", e and e[1] == "hdAssignee", e)

# ---- vendor: WhatsApp link, done without login ----
r = one(SEC, "select hd_assign(%s, %s::jsonb)", tc["id"], J({"assignee": {"kind": "vendor", "id": V1}, "priority": "high"}))
check("assigned to vendor, high priority → 48 h SLA", r["status"] == "assigned" and r["priority"] == "high" and r["sla_hours"] == 48, r)
tok = o1("select vendor_token from hd_tickets where id=%s", tc["id"])
msg = one(SEC, "select hd_vendor_msg(%s, 'https://x.test/app')", tc["id"])
check("WhatsApp text has the link and 91 + phone", msg["phone"] == "919825011111" and f"hdv.html?t={tok}" in msg["text"], msg)
check("vendor page opens with the token (no login)", one(None, "select hd_vendor_get(%s)", tok)["no"] == tc["no"])
check("wrong token shows nothing", one(None, "select hd_vendor_get(%s)", "x" * 30)["ok"] is False)
e = err(None, "select hd_vendor_done(%s,'Fixed rollers', null)", tok); check("vendor must add after photo", e and e[1] == "hdAfter", e)
check("storage: vendor may upload only to their ticket folder", o1("select hd_vendor_file_ok(%s)", f"vendor-{tok}/{tc['id']}/after.jpg") and not o1("select hd_vendor_file_ok(%s)", f"vendor-{tok}/{t1['id']}/after.jpg"))
check("vendor done → resolved", one(None, "select hd_vendor_done(%s,'Rollers greased', %s)", tok, f"vendor-{tok}/{tc['id']}/after.jpg")["ok"] and o1("select status from hd_tickets where id=%s", tc["id"]) == "resolved")

# ---- staff work: photos required ----
sh = one(GRD, "select hd_staff_home()")
check("guard sees tickets assigned to him", {t1["id"], t2["id"]} <= {x["id"] for x in sh["tickets"]}, sh)
e = err(GRD, "select hd_work(%s, %s::jsonb)", t1["id"], J({"action": "hold", "reason": "x"})); check("hold needs a reason", e and e[1] == "hdReason", e)
check("start work", one(GRD, "select hd_work(%s, %s::jsonb)", t1["id"], J({"action": "start", "before_photo": f"{GRD}/t/b.jpg"}))["status"] == "in_progress")
e = err(GRD, "select hd_work(%s, %s::jsonb)", t1["id"], J({"action": "resolve", "note": ""})); check("resolve without after photo and note: both marked", fields(e) == {"after_photo", "note"}, e)
one(GRD, "select hd_work(%s, %s::jsonb)", t1["id"], J({"action": "resolve", "note": "Washer replaced", "after_photo": f"{GRD}/t/a.jpg"}))
check("resolved; flat alerted", o1("select status from hd_tickets where id=%s", t1["id"]) == "resolved" and o1("select count(*) from notif_inbox where tag=%s and user_id=%s and title_en like '%%resolved%%'", "hd-" + t1["id"], R1) >= 1)
e = err(R4, "select hd_work(%s, %s::jsonb)", t2["id"], J({"action": "start"})); check("a resident cannot work on tickets", e and e[1] == "denied", e)
one(SEC, "select hd_assign(%s, %s::jsonb)", t2["id"], J({"assignee": {"kind": "worker", "id": W1}}))
check("housekeeping worker's ticket shows to the supervisor", t2["id"] in {x["id"] for x in one(HKS, "select hd_staff_home()")["tickets"]})

# ---- confirm / reopen ----
e = err(R1, "select hd_confirm(%s, false, null, 'no')", t1["id"]); check("reopen needs a reason", e and e[1] == "hdReason", e)
check("reopen", one(R2, "select hd_confirm(%s, false, null, 'Still dripping a little')", t1["id"])["status"] == "assigned" and o1("select reopened from hd_tickets where id=%s", t1["id"]) == 1)
one(GRD, "select hd_work(%s, %s::jsonb)", t1["id"], J({"action": "resolve", "note": "Tap replaced", "after_photo": f"{GRD}/t/a2.jpg"}))
e = err(R1, "select hd_confirm(%s, true, 9, '')", t1["id"]); check("rating 1–5 only", e and e[1] == "hdRating", e)
check("confirm with 5 stars closes it", one(R1, "select hd_confirm(%s, true, 5, 'Quick work')", t1["id"])["status"] == "closed")
owner("update hd_tickets set status='resolved', resolved_at = now() - interval '10 days' where id=%s", tc["id"])
e = err(R1, "select hd_confirm(%s, false, null, 'Noise is back again')", tc["id"]); check("reopen after 7 days refused", e and e[1] == "hdLate", e)

# ---- comments ----
one(R1, "select hd_comment(%s, 'Please come after 6 pm', null, false)", t2["id"])
one(SEC, "select hd_comment(%s, 'Vendor quote needed', null, true)", t2["id"])
th = [x for x in one(R1, "select hd_res_home()")["mine"] if x["id"] == t2["id"]][0]["thread"]
check("resident sees own message but not the committee's internal note", any("6 pm" in x["body"] for x in th) and not any("quote" in x["body"] for x in th))
check("committee sees the internal note", any(x["internal"] for x in one(SEC, "select hd_admin_get(%s)", t2["id"])["thread"]))
e = err(R4, "select hd_comment(%s, 'hello', null, false)", t2["id"]); check("another flat cannot write", e and e[1] == "denied", e)

# ---- escalation ----
owner("update hd_tickets set due_at = now() - interval '1 hour' where id=%s", t2["id"])
check("tick escalates overdue ticket", o1("select hd_tick()") >= 1 and o1("select level from hd_tickets where id=%s", t2["id"]) == 2)
check("level 2 = E block representative alerted", o1("select count(*) from notif_inbox where tag=%s and user_id=%s and title_en like '%%Escalated%%'", "hd-" + t2["id"], REPE) == 1
      and o1("select count(*) from notif_inbox where tag=%s and user_id=%s and title_en like '%%Escalated%%'", "hd-" + t2["id"], REPC) == 0)
owner("update hd_tickets set due_at = now() - interval '1 hour', escalated_at = now() - interval '2 hours' where id=%s", t2["id"]); owner("select hd_tick()")
owner("update hd_tickets set due_at = now() - interval '1 hour', escalated_at = now() - interval '2 hours' where id=%s", t2["id"]); owner("select hd_tick()")
check("level 3 secretary, level 4 chairman", o1("select level from hd_tickets where id=%s", t2["id"]) == 4
      and o1("select count(*) from notif_inbox where tag=%s and user_id=%s and title_en like '%%Escalated%%'", "hd-" + t2["id"], CHR) == 1)
owner("update hd_tickets set due_at = now() - interval '1 hour', escalated_at = now() - interval '2 hours' where id=%s", t2["id"])
check("no level 5", owner("select hd_tick()") and o1("select level from hd_tickets where id=%s", t2["id"]) == 4)

# ---- defaulters (option off by default) ----
up = o1("insert into acc_maint_uploads(month,file_name,rows) values (date_trunc('month', now())::date,'s.xlsx',1) returning id")
owner("insert into acc_maint_rows(upload_id,block,flat,name,billed,received,outstanding,overdue_days) values (%s,'E','501','Neel',1250,0,5000,120)", up)
check("option off: defaulter can raise", one(R3, "select hd_raise(%s::jsonb)", J(P(unit="E-501")))["no"])
owner("update hd_config set block_defaulters = true")
e = err(R3, "select hd_raise(%s::jsonb)", J(P(unit="E-501"))); check("option on: defaulter's flat complaint paused", e and e[1] == "hdDefaulter", e)
check("…but safety items always allowed", one(R3, "select hd_raise(%s::jsonb)", J(P(unit="E-501", subcat="leak")))["no"])
check("…and common-area complaints too", one(R3, "select hd_raise(%s::jsonb)", J(P(unit="E-501", kind="common", category="garden", subcat="trim", society_wide=True, area="Garden")))["no"])
owner("update hd_config set block_defaulters = false")

# ---- settings, categories, reports ----
e = err(SEC, "select hd_settings(%s::jsonb)", J({"reopen_days": 5})); check("only super admin changes settings", e and e[1] == "denied", e)
e = err(SUP, "select hd_settings(%s::jsonb)", J({"sla": {"urgent": 0, "high": 48, "medium": 72, "low": 168}, "pilot_flats": ["Z-1"]})); check("settings validated", {"sla_urgent", "pilot_flats"} <= fields(e), e)
check("settings saved", one(SUP, "select hd_settings(%s::jsonb)", J({"reopen_days": 5, "levels": ["assignee", "secretary"]}))["reopen_days"] == 5)
one(SUP, "select hd_settings(%s::jsonb)", J({"levels": ["assignee", "block_rep", "secretary", "chairman"]}))
e = err(REPE, "select hd_cat_save(%s::jsonb)", J({"id": "intercom", "name": "Intercom", "subcats": [{"en": "Not working"}]})); check("block rep cannot edit categories", e and e[1] == "denied", e)
e = err(SUP, "select hd_cat_save(%s::jsonb)", J({"id": "Inter Com", "name": "", "subcats": []})); check("category form validated", {"id", "name", "subcats"} <= fields(e), e)
check("new category with vendor default", any(c["id"] == "intercom" and c["assignee"]["name"] == "Shree Lifts" for c in one(SUP, "select hd_cat_save(%s::jsonb)", J({"id": "intercom", "name": "Intercom", "subcats": [{"en": "Not working"}], "assignee": {"kind": "vendor", "id": V1}}))["cats"]))
today = str(datetime.date.today())
rep = one(SEC, "select hd_report(%s, %s)", str(datetime.date.today() - datetime.timedelta(days=30)), today)
check("report: totals, by category / block / assignee, rating", rep["total"] >= 6 and rep["rating"] == 5 and len(rep["by"]["category"]) >= 3 and any(b["k"] == "Society" for b in rep["by"]["block"]), rep["total"])
e = err(SEC, "select hd_report(%s, %s)", today, "2020-01-01"); check("report dates checked", e and e[1] == "hdDates", e)
owner("update app_modules set enabled = true where key = 'cshell'"); owner("update cshell_config set users = array[%s]::uuid[]", SUP)
ch = [x for x in one(SUP, "select cshell_home()")["nums"] if x.get("key") == "helpdesk"]
check("committee home: helpdesk card with open and overdue", ch and ch[0]["open"] >= 3 and "overdue" in ch[0], ch)
check("withdraw only before work starts", one(R3, "select hd_cancel(%s, 'Fixed myself')", one(R3, "select hd_raise(%s::jsonb)", J(P(unit="E-501", subcat="leak")))["id"])["status"] == "cancelled")
check("helpdesk alerts are their own module in the inbox", o1("select notif_module('hd-123')") == "helpdesk")
check("anon cannot call resident functions", err(None, "select hd_res_home()") is not None)
print(f"\n{sum(ok)}/{len(ok)} passed")
