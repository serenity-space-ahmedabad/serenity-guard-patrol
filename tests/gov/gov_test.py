# Phase 7 — Polls, elections, meetings, committee tasks: voter settings (flat owner / flat any / member, tenants, blocks, committee only), multi choice, change vote,
# results visibility, secret ballot (no choice stored), fresh sign-in, nominations, meetings (notice, RSVP, attendance, quorum, minutes → tasks), tasks (workflow, spending approval) — DB tests
import psycopg2, json, uuid, datetime, time
C = psycopg2.connect(host="/tmp", port=5499, user="postgres", dbname="t"); C.autocommit = True
ok = []
def check(n, c, extra=""): ok.append(bool(c)); print(("PASS " if c else "FAIL ") + n, "" if c else extra)
def owner(q, *a):
    with C.cursor() as cur: cur.execute(q, a); return cur.fetchall() if cur.description else None
CLAIMS = {}
def as_(u, q, *a):
    with C.cursor() as cur:
        cur.execute(f"begin; set local role {'anon' if u is None else 'authenticated'}; select set_config('request.jwt.claim.sub', %s, true), set_config('request.jwt.claims', %s, true)", (u or "", json.dumps(CLAIMS.get(u, {}))))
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
iso = lambda **k: (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(**k)).isoformat()

SUP, CHR, TRE, SEC, R1, R2, R3, T1, R5 = [str(uuid.uuid4()) for _ in range(9)]
for i, u in enumerate([SUP, CHR, TRE, SEC, R1, R2, R3, T1, R5]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"g{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
for u, r in [(CHR, "chairman"), (TRE, "treasurer"), (SEC, "secretary")]: one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": u, "role_id": r}))
for u, n, b, f, ro, fo in [(R1, "Kiran Shah", "E", "903", "owner", None), (R2, "Asha Shah", "E", "903", "family", "owner"), (T1, "Tina Rao", "E", "903", "tenant", None), (R3, "Neel Desai", "E", "501", "owner", None),
                           (R5, "Om Patel", "C", "101", "owner", None), (CHR, "Biren Shah", "A", "101", "owner", None), (TRE, "Sachin Patel", "B", "202", "owner", None), (SEC, "Akash", "D", "303", "owner", None)]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status,family_of) values (%s,%s,%s,%s,%s,'Self','active',%s)", b, f, u, n, ro, fo)
P = lambda **k: {"kind": "poll", "title": "Should we install a second lift camera?", "voter": "flat_owner", "options": ["Yes", "No", "Not sure"], "closes_at": iso(days=3), **k}

# ---- switch & pilot ----
check("switch off: residents see nothing", one(R1, "select gv_res_home()")["pilot_ok"] is False)
owner("update app_modules set enabled = true where key = 'gov'")
check("E-903 is the pilot", one(R1, "select gv_res_home()")["pilot_ok"] is True and one(R3, "select gv_res_home()")["pilot_ok"] is False)
check("committee flat not in the residents' pilot (E-903 only)", one(CHR, "select gv_res_home()")["pilot_ok"] is False)
check("anon blocked; internal functions hidden", err(None, "select gv_res_home()") is not None and not o1("select has_function_privilege('authenticated','public.gv_tick()','execute')") and not o1("select has_function_privilege('authenticated','public.gv_task_new(jsonb)','execute')"))

# ---- poll set-up validation ----
e = err(CHR, "select gv_poll_save(%s::jsonb)", J({"kind": "poll", "title": "x", "voter": "", "options": ["A"], "closes_at": iso(hours=-1), "max_choices": 5}))
check("poll form: title, voter, closes, options, max choices marked", {"title", "voter", "closes_at", "options", "max_choices"} <= fields(e), e)
e = err(R1, "select gv_poll_save(%s::jsonb)", J(P())); check("residents cannot create polls", e and e[1] == "denied", e)
e = err(TRE, "select gv_poll_save(%s::jsonb)", J(P())); check("treasurer cannot create (chairman / secretary / super)", e and e[1] == "denied", e)

# ---- flat owner poll ----
p1 = one(CHR, "select gv_poll_save(%s::jsonb)", J(P()))
check("draft numbered SS/PL/<FY>/0001", p1["no"] == f"SS/PL/{o1('select hd_fy()')}/0001")
check("draft not visible to residents", one(R1, "select gv_res_home()")["polls"] == [])
one(CHR, "select gv_poll_act(%s,'publish',null)", p1["id"])
opts = {o["label"]: o["id"] for o in one(R1, "select gv_res_home()")["polls"][0]["options"]}
e = err(R2, "select gv_vote(%s, %s::uuid[], 'E-903')", p1["id"], [opts["Yes"]]); check("flat-owner poll: family member cannot vote", e and e[1] == "gvNotEligible" and "owner" in e[0], e)
e = err(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", p1["id"], [opts["Yes"], opts["No"]]); check("single choice: two refused", fields(e) == {"choices"}, e)
check("owner votes", one(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", p1["id"], [opts["Yes"]])["ok"])
e = err(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", p1["id"], [opts["No"]]); check("cannot change (not allowed in this poll)", e and e[1] == "gvVoted", e)
h = one(R1, "select gv_res_home()")["polls"][0]
check("results hidden until close (after-close setting)", h["results"] is None and h["my"][0]["voted"])
one(CHR, "select gv_poll_act(%s,'close',null)", p1["id"])
r = one(R1, "select gv_res_home()")["polls"][0]["results"]
check("after close: results with turnout", r and r["ballots"] == 1 and {o["label"]: o["n"] for o in r["options"]}["Yes"] == 1, r)
rep = one(CHR, "select gv_poll_report(%s)", p1["id"])
check("named poll? anonymous by default → committee sees who voted but not the choice", rep["voters"][0]["key"] == "E-903" and rep["voters"][0]["choices"] is None)

# ---- flat-any, tenants, change vote, multi, live results ----
p2 = one(SEC, "select gv_poll_save(%s::jsonb)", J(P(title="Which festival should get a bigger budget?", voter="flat_any", tenants=True, options=["Navratri", "Ganesh", "Diwali", "Holi"], max_choices=2, results="live", can_change=True, anonymous=False)))
one(SEC, "select gv_poll_act(%s,'publish',null)", p2["id"])
o2 = {o["label"]: o["id"] for o in [x for x in one(T1, "select gv_res_home()")["polls"] if x["id"] == p2["id"]][0]["options"]}
check("tenant may vote when tenants are included", one(T1, "select gv_vote(%s, %s::uuid[], 'E-903')", p2["id"], [o2["Navratri"], o2["Diwali"]])["ok"])
e = err(R2, "select gv_vote(%s, %s::uuid[], null)", p2["id"], [o2["Holi"]]); check("one vote per flat: family member of the same flat sees it already voted?", e is None or e[1] in ("gvVoted",), e)
x = one(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", p2["id"], [o2["Ganesh"]])
check("change allowed: flat changes its vote", x["changed"])
r = [p for p in one(R1, "select gv_res_home()")["polls"] if p["id"] == p2["id"]][0]["results"]
t = {o["label"]: o["n"] for o in r["options"]}
check("live results follow the change (Ganesh 1, Navratri 0, Diwali 0)", t["Ganesh"] == 1 and t["Navratri"] == 0 and t["Diwali"] == 0 and r["ballots"] == 1, t)
check("named poll: committee sees the choice", one(CHR, "select gv_poll_report(%s)", p2["id"])["voters"][0]["choices"] == "Ganesh")

# ---- member poll, blocks, committee only ----
p3 = one(CHR, "select gv_poll_save(%s::jsonb)", J(P(title="Every member: gym timings survey", voter="member", options=["Morning", "Evening"])))
one(CHR, "select gv_poll_act(%s,'publish',null)", p3["id"]); o3 = [o["id"] for o in one(R1, "select gv_poll_report(%s)", p3["id"])["poll"]["options"]] if False else [o["id"] for o in one(CHR, "select gv_poll_report(%s)", p3["id"])["poll"]["options"]]
one(R1, "select gv_vote(%s, %s::uuid[], null)", p3["id"], [o3[0]]); one(R2, "select gv_vote(%s, %s::uuid[], null)", p3["id"], [o3[1]])
check("member poll: each person in the flat votes", o1("select count(*) from gv_ballots where poll_id=%s", p3["id"]) == 2)
e = err(T1, "select gv_vote(%s, %s::uuid[], null)", p3["id"], [o3[0]]); check("…tenants excluded unless included", e and e[1] == "gvNotEligible", e)
p4 = one(CHR, "select gv_poll_save(%s::jsonb)", J(P(title="Block C only – parking change?", blocks=["C"])))
one(CHR, "select gv_poll_act(%s,'publish',null)", p4["id"])
check("block poll not shown to E-903", all(p["id"] != p4["id"] for p in one(R1, "select gv_res_home()")["polls"]))
p5 = one(CHR, "select gv_poll_save(%s::jsonb)", J(P(title="Committee: approve lift AMC vendor?", voter="member", committee_only=True, results_to="committee", options=["Vendor A", "Vendor B"])))
one(CHR, "select gv_poll_act(%s,'publish',null)", p5["id"]); o5 = [o["id"] for o in one(CHR, "select gv_poll_report(%s)", p5["id"])["poll"]["options"]]
check("committee-only poll listed for committee in the admin app", any(p["id"] == p5["id"] for p in one(TRE, "select gv_admin_home()")["my_polls"]))
check("treasurer votes from the admin app (not in residents' pilot)", one(TRE, "select gv_vote(%s, %s::uuid[], null)", p5["id"], [o5[0]])["ok"])
e = err(R1, "select gv_vote(%s, %s::uuid[], null)", p5["id"], [o5[0]]); check("resident cannot vote in a committee poll", e and e[1] == "gvNotEligible", e)
check("eligible count: committee poll = 3 members", one(CHR, "select gv_poll_report(%s)", p5["id"])["turnout"]["eligible"] == 3)

# ---- election: nominations, secret ballot, fresh sign-in, declare ----
E = {"kind": "election", "title": "Block E representative election 2027", "voter": "flat_owner", "blocks": ["E"], "officer_name": "Mr Desai (retired judge)", "nominations": True,
     "nom_until": iso(days=1), "opens_at": iso(days=2), "closes_at": iso(days=3), "posts": [{"name": "Block E representative", "seats": 1}]}
e = err(CHR, "select gv_poll_save(%s::jsonb)", J({**E, "posts": [], "officer_name": "", "nom_until": iso(days=5)}))
check("election form: posts, officer, nominations before voting", {"posts", "officer_name", "nom_until"} <= fields(e), e)
el = one(CHR, "select gv_poll_save(%s::jsonb)", J(E)); one(CHR, "select gv_poll_act(%s,'publish',null)", el["id"])
post = one(CHR, "select gv_poll_report(%s)", el["id"])["poll"]["posts"][0]["id"]
check("status: nominations", o1("select status from gv_polls where id=%s", el["id"]) == "nominations")
e = err(R2, "select gv_nominate(%s,%s,'I will help',null)", el["id"], post); check("family member cannot stand", e and e[1] == "gvNotEligible", e)
n1 = one(R1, "select gv_nominate(%s,%s,'Clean lifts, regular meetings','E-903')", el["id"], post)
owner("update gv_config set pilot_all = true")
n2 = one(R3, "select gv_nominate(%s,%s,'Better security',null)", el["id"], post)
e = err(R1, "select gv_nominate(%s,%s,'again','E-903')", el["id"], post); check("one nomination per person", e and e[1] == "gvVoted", e)
e = err(CHR, "select gv_poll_act(%s,'open',null)", el["id"]); check("cannot open voting without an approved candidate", e and e[1] == "gvEmpty", e)
one(CHR, "select gv_poll_act(%s,'nom_approve',null,%s)", el["id"], n1["id"]); one(CHR, "select gv_poll_act(%s,'nom_approve',null,%s)", el["id"], n2["id"])
owner("update gv_polls set opens_at = now() - interval '1 minute' where id=%s", el["id"])
one(CHR, "select gv_poll_act(%s,'open',null)", el["id"])
e = err(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", el["id"], [n1["id"]]); check("secret ballot needs a fresh sign-in", e and e[1] == "gvReauth", e)
CLAIMS[R1] = {"amr": [{"method": "otp", "timestamp": int(time.time()) - 60}]}
check("after a fresh OTP sign-in the owner votes", one(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", el["id"], [n1["id"]])["ok"])
check("secret: the ballot stores NO choice", o1("select choices is null from gv_ballots where poll_id=%s", el["id"]) is True)
CLAIMS[R3] = {"amr": [{"method": "otp", "timestamp": int(time.time()) - 3600}]}
e = err(R3, "select gv_vote(%s, %s::uuid[], null)", el["id"], [n1["id"]]); check("sign-in older than 15 min is not enough", e and e[1] == "gvReauth", e)
owner("update gv_config set election_reauth_min = 0")
one(R3, "select gv_vote(%s, %s::uuid[], null)", el["id"], [n2["id"]])
e = err(R1, "select gv_vote(%s, %s::uuid[], 'E-903')", el["id"], [n2["id"]]); check("no vote change in an election", e and e[1] == "gvVoted", e)
check("results hidden from everyone while open (even the chairman)", one(CHR, "select gv_poll_report(%s)", el["id"])["results"] is None and [p for p in one(R1, "select gv_res_home()")["polls"] if p["id"] == el["id"]][0]["results"] is None)
check("who voted is visible (flats only, no choices)", [v["choices"] for v in one(CHR, "select gv_poll_report(%s)", el["id"])["voters"]] == [None, None])
one(CHR, "select gv_poll_act(%s,'close',null)", el["id"])
check("closed but not declared: residents still see no result", [p for p in one(R1, "select gv_res_home()")["polls"] if p["id"] == el["id"]][0]["results"] is None)
one(CHR, "select gv_poll_act(%s,'declare','Result checked by the election officer')", el["id"])
r = [p for p in one(R1, "select gv_res_home()")["polls"] if p["id"] == el["id"]][0]["results"]
check("declared: 1 vote each, turnout 2", r["ballots"] == 2 and sorted(o["n"] for o in r["options"]) == [1, 1], r)
e = err(CHR, "select gv_poll_act(%s,'cancel','x')", el["id"]); check("a declared election cannot be cancelled", e and e[1] in ("gvState", "gvReason"), e)

# ---- meetings ----
owner("update gv_config set pilot_all = false")
e = err(SEC, "select gv_meeting_save(%s::jsonb)", J({"kind": "", "title": "x", "at": iso(hours=-2), "venue": "", "agenda": []})); check("meeting form: kind, title, at, venue, agenda", {"kind", "title", "at", "venue", "agenda"} <= fields(e), e)
mt = one(SEC, "select gv_meeting_save(%s::jsonb)", J({"kind": "agm", "title": "Annual General Meeting 2027", "at": iso(days=10), "venue": "Club house", "agenda": ["Accounts 2025-26", "Elections", "Any other matter"], "audience": "all", "quorum_kind": "pct", "quorum_n": 1}))
one(SEC, "select gv_meeting_act(%s,'notify',null)", mt["id"])
check("members notified with push", o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%Meeting: Annual%%'", R1) == 1)
check("resident sees notice with agenda", [m for m in one(R1, "select gv_res_home()")["meetings"] if m["id"] == mt["id"]][0]["agenda"][0] == "Accounts 2025-26")
one(R1, "select gv_rsvp_set(%s,'yes')", mt["id"]); one(R2, "select gv_rsvp_set(%s,'maybe')", mt["id"])
e = err(R3, "select gv_rsvp_set(%s,'yes')", mt["id"]); check("non-pilot flat cannot RSVP in the app", e and e[1] == "denied", e)
check("RSVP counts for the committee", [m for m in one(CHR, "select gv_admin_home()")["meetings"] if m["id"] == mt["id"]][0]["rsvp"]["yes"] == 1)
q = one(SEC, "select gv_attendance_save(%s,%s::jsonb)", mt["id"], J([{"name": "Kiran Shah", "unit": "E-903"}, {"name": "Neel Desai", "unit": "E-501"}, {"name": "Om Patel", "unit": "C-101", "proxy_for": "C-102"}, {"name": "x"}]))
need = q["need"]
check("attendance + quorum (1%% of all flats)", q["present"] == 3 and q["met"] == (3 >= need), q)
e = err(SEC, "select gv_minutes_save(%s,%s::jsonb)", mt["id"], J({"minutes": "short", "actions": [{"title": "Fix"}]})); check("minutes: text and action owner marked", {"minutes", "actions"} <= fields(e), e)
one(SEC, "select gv_minutes_save(%s,%s::jsonb)", mt["id"], J({"minutes": "The AGM approved the accounts and elected representatives.", "decisions": ["Accounts 2025-26 approved", "Lift camera to be installed"],
     "actions": [{"title": "Get 3 quotes for lift cameras", "owner_user": TRE, "due_on": str(datetime.date.today() + datetime.timedelta(days=14))}]}))
e = err(TRE, "select gv_minutes_act(%s,'approve')", mt["id"]); check("treasurer cannot approve minutes", e and e[1] == "denied", e)
e = err(CHR, "select gv_minutes_act(%s,'publish')", mt["id"]); check("publish needs approval first", e and e[1] == "gvState", e)
one(CHR, "select gv_minutes_act(%s,'approve')", mt["id"]); x = one(CHR, "select gv_minutes_act(%s,'publish')", mt["id"])
check("published: action point became a task for the treasurer", x["tasks"] == 1 and o1("select count(*) from gv_tasks where source_kind='meeting' and owner_user=%s", TRE) == 1)
check("residents see published minutes and decisions", [m for m in one(R1, "select gv_res_home()")["meetings"] if m["id"] == mt["id"]][0]["minutes"]["decisions"][1] == "Lift camera to be installed")
cm = one(CHR, "select gv_meeting_save(%s::jsonb)", J({"kind": "committee", "title": "Committee meeting January", "at": iso(days=5), "venue": "Office", "agenda": ["Budget"], "quorum_n": 2}))
one(CHR, "select gv_meeting_act(%s,'notify',null)", cm["id"])
check("committee meeting not shown to residents", all(m["id"] != cm["id"] for m in one(R1, "select gv_res_home()")["meetings"]))
e = err(CHR, "select gv_meeting_act(%s,'cancel','no')", cm["id"]); check("cancel needs a reason", e and e[1] == "gvReason", e)

# ---- tasks & spending approval ----
e = err(SEC, "select gv_task_save(%s::jsonb)", J({"title": "", "owner_user": str(uuid.uuid4()), "due_on": "2020-01-01", "amount": -5, "block": "Z"}))
check("task form: title, owner, due, amount, block marked", {"title", "owner_user", "due_on", "amount", "block"} <= fields(e), e)
t1 = one(SEC, "select gv_task_save(%s::jsonb)", J({"title": "Repaint E block staircase", "owner_user": SEC, "amount": 45000, "block": "E", "due_on": str(datetime.date.today() + datetime.timedelta(days=1))}))
check("task SS/TK/… assigned; spending over ₹5,000 → approval pending", t1["no"].startswith("SS/TK/") and o1("select status||'|'||approval from gv_tasks where id=%s", t1["id"]) == "assigned|pending")
check("approvers (chairman, treasurer) alerted", o1("select count(*) from notif_inbox where user_id in (%s,%s) and title_en like '%%Spending to approve%%'", CHR, TRE) == 2)
e = err(SEC, "select gv_task_move(%s,'in_progress',null)", t1["id"]); check("cannot start before approval", e and e[1] == "gvApproval", e)
e = err(SEC, "select gv_task_approve(%s,true,null)", t1["id"]); check("secretary is not an approver", e and e[1] == "denied", e)
check("treasurer approves (1 needed)", one(TRE, "select gv_task_approve(%s,true,'Within budget')", t1["id"])["approval"] == "approved")
one(SEC, "select gv_task_move(%s,'in_progress',null)", t1["id"])
e = err(SEC, "select gv_task_move(%s,'waiting','x')", t1["id"]); check("waiting needs a note", e and e[1] == "gvReason", e)
one(SEC, "select gv_task_move(%s,'waiting','Painter comes Monday')", t1["id"]); one(SEC, "select gv_task_move(%s,'done',null)", t1["id"])
e = err(SEC, "select gv_task_move(%s,'verified',null)", t1["id"]); check("owner cannot verify own work", e and e[1] == "gvSelf", e)
check("another member verifies", one(TRE, "select gv_task_move(%s,'verified',null)", t1["id"])["status"] == "verified")
check("reopen with a reason", one(CHR, "select gv_task_move(%s,'assigned','Patches left near 5th floor')", t1["id"])["status"] == "assigned")
check("every step logged with who and when", o1("select count(*) from gv_task_log where task_id=%s", t1["id"]) >= 7)
t2 = one(SEC, "select gv_task_save(%s::jsonb)", J({"title": "Replace gym mirror", "owner_user": TRE, "amount": 3000}))
check("small spend needs no approval", o1("select approval from gv_tasks where id=%s", t2["id"]) == "none")
one(SEC, "select gv_task_save(%s::jsonb)", J({"id": t2["id"], "title": "Replace gym mirror", "owner_user": TRE, "amount": 8000}))
check("raising spend above the limit puts it back to approval", o1("select approval from gv_tasks where id=%s", t2["id"]) == "pending")
e = err(TRE, "select gv_task_approve(%s,false,'no')", t2["id"]); check("reject needs a reason", e and e[1] == "gvReason", e)
one(TRE, "select gv_task_approve(%s,false,'Use the old mirror for now')", t2["id"])
e = err(TRE, "select gv_task_move(%s,'in_progress',null)", t2["id"]); check("rejected spend blocks the work", e and e[1] == "gvApproval", e)
e = err(R1, "select gv_task_save(%s::jsonb)", J({"title": "x y z"})); check("residents cannot use tasks", e and e[1] == "denied", e)

# ---- settings ----
e = err(CHR, "select gv_settings(%s::jsonb)", J({"spend_limit": 1})); check("only super admin changes spending rules", e and e[1] == "denied", e)
e = err(SUP, "select gv_settings(%s::jsonb)", J({"spend_limit": -1, "spend_approvers": ["boss"], "pilot_flats": ["Z-1"]})); check("settings validated", {"spend_limit", "spend_approvers", "pilot_flats"} <= fields(e), e)
one(SUP, "select gv_settings(%s::jsonb)", J({"spend_limit": 10000, "spend_approvers": ["chairman", "treasurer"], "spend_need": 2}))
t3 = one(SEC, "select gv_task_save(%s::jsonb)", J({"title": "New CCTV DVR", "owner_user": SEC, "amount": 25000}))
one(TRE, "select gv_task_approve(%s,true,null)", t3["id"])
check("2 approvals needed: still pending after one", o1("select approval from gv_tasks where id=%s", t3["id"]) == "pending")
check("…approved after the chairman", one(CHR, "select gv_task_approve(%s,true,null)", t3["id"])["approval"] == "approved")

# ---- tick: overdue reminders, auto close ----
owner("update gv_tasks set due_on = current_date - 1 where id=%s", t1["id"])
owner("update gv_polls set closes_at = now() - interval '1 minute' where id=%s", p2["id"])
owner("select gv_tick()")
check("tick: overdue task reminder to the owner", o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%Task overdue%%'", SEC) == 1)
check("tick: poll past its close time is closed", o1("select status from gv_polls where id=%s", p2["id"]) == "closed")
check("reminded once a day", owner("select gv_tick()") and o1("select count(*) from notif_inbox where user_id=%s and title_en like '%%Task overdue%%'", SEC) == 1)

# ---- committee home ----
owner("update app_modules set enabled = true where key = 'cshell'"); owner("update cshell_config set users = array[%s,%s]::uuid[]", TRE, SEC)
h = one(TRE, "select cshell_home()")
check("committee home: tasks card and 'my tasks' / approvals items", any(x.get("key") == "gov" for x in h["nums"]) and any(x.get("key") == "gv_mine" for x in h["items"]), h["nums"])
ah = one(CHR, "select gv_admin_home()")
check("admin home: polls, meetings, tasks, committee list", len(ah["polls"]) == 6 and len(ah["meetings"]) == 2 and len(ah["tasks"]) == 4 and len(ah["committee"]) >= 3, (len(ah["polls"]), len(ah["meetings"]), len(ah["tasks"]), len(ah["committee"])))
print(f"\n{sum(ok)}/{len(ok)} passed")
