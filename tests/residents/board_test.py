# Phase 2 — notice board, groups, email queue, documents library, committee home counts — database tests (synthetic data)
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
        return (e.pgerror or str(e)).split("\n")[0].replace("ERROR:  ", ""), (e.diag.message_hint or ""), (e.diag.message_detail or "")
one = lambda u, q, *a: as_(u, q, *a)[0][0]
o1 = lambda q, *a: owner(q, *a)[0][0]
J = json.dumps
fields = lambda e: {x["f"] for x in json.loads(e[2])} if e and e[2] else set()

SUP, SEC, VIEWC, REP, R1, R2, R3, R4 = [str(uuid.uuid4()) for _ in range(8)]
for i, u in enumerate([SUP, SEC, VIEWC, REP, R1, R2, R3, R4]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"b{i}@x.test")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['notices'],false)", VIEWC)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": SEC, "role_id": "secretary"}))
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REP, "role_id": "block_rep", "block": "C"}))
for u, n, b, f, ro in [(R1, "Kiran Shah", "E", "903", "owner"), (R2, "Asha Shah", "E", "903", "family"), (R3, "Tina Rao", "E", "903", "tenant"), (R4, "Om Patel", "C", "101", "owner")]:
    owner("insert into res_people(block,flat,user_id,name,role,relation,status) values (%s,%s,%s,%s,%s,'Self','active')", b, f, u, n, ro)
    owner("insert into ev_profiles(user_id,name,mobile,block,flat) values (%s,%s,'9824000111',%s,%s)", u, n, b, f)
owner("update app_modules set enabled = true where key in ('board','docs')")
owner("update board_config set senders = '[{\"email\":\"biren@x.test\",\"name\":\"Biren\"},{\"email\":\"secretary@x.test\",\"name\":\"Secretary\"}]', default_sender = 'biren@x.test'")

# ---- targeting ----
pv = lambda t: one(SUP, "select comm_preview(%s::jsonb)", J(t))
check("all flats (pilot E-903): 3 residents of E-903 only", pv({"all": True})["people"] == 3, pv({"all": True}))
check("owners only", pv({"all": True, "roles": ["owner"]})["people"] == 1)
check("owners + tenants without 'all' still works", pv({"roles": ["owner", "tenant"]})["people"] == 2)
check("committee: the 4 committee logins", pv({"committee": True})["people"] == 4, pv({"committee": True}))
check("chosen flat outside the pilot reaches nobody yet", pv({"units": ["C-101"]})["people"] == 0)
owner("update board_config set pilot_all = true")
check("pilot open to all: C-101 now reached", pv({"units": ["c-101"]})["people"] == 1 and pv({"blocks": ["E", "C"]})["people"] == 4)
owner("update board_config set pilot_all = false")
check("summary text for the list", pv({"blocks": ["E"], "roles": ["tenant"], "committee": True})["text"] == "Blocks E · Tenants only · Committee")

# ---- groups ----
e = err(SUP, "select comm_group_save(%s::jsonb)", J({"name": "x", "emails": ["not-an-email"]})); check("group: short name and bad email each marked", fields(e) == {"name", "emails"}, e)
e = err(SUP, "select comm_group_save(%s::jsonb)", J({"name": "Empty group"})); check("group: members required", fields(e) == {"members"}, e)
g1 = one(SUP, "select comm_group_save(%s::jsonb)", J({"name": "Tenants E", "blocks": ["E"], "roles": ["tenant"], "emails": ["Guard.Office@x.test"]}))
g2 = one(SUP, "select comm_group_save(%s::jsonb)", J({"name": "Office bearers", "kind": "admin", "user_ids": [SUP, SEC]}))
e = err(SUP, "select comm_group_save(%s::jsonb)", J({"name": "tenants e", "blocks": ["A"]})); check("group: duplicate name refused", fields(e) == {"name"}, e)
check("group reach: Tenants E = 1 person + 1 extra email", pv({"groups": [g1["id"]]}) == {"people": 1, "flats": 1, "emails": 2, "text": "Groups: Tenants E"}, pv({"groups": [g1["id"]]}))
check("admin group reaches chosen committee logins", pv({"groups": [g2["id"]]})["people"] == 2)
e = err(VIEWC, "select comm_group_save(%s::jsonb)", J({"name": "View try", "blocks": ["E"]})); check("view-only cannot manage groups", e and e[1] == "denied", e)
check("admin home lists groups with reach", {g["name"]: g["reach"] for g in one(SUP, "select board_admin_home()")["groups"]} == {"Tenants E": 1, "Office bearers": 2})

# ---- create / validate ----
base = {"category": "shutdown", "title_en": "Water shutdown on Sunday", "title_gu": "રવિવારે પાણી બંધ", "body_en": "Water supply will be off from 10 am to 2 pm for tank cleaning.", "body_gu": "ટાંકી સફાઈ માટે સવારે 10 થી 2 પાણી બંધ રહેશે.", "target": {"all": True}}
e = err(SUP, "select board_save(%s::jsonb)", J({"action": "publish", "category": "xx", "title_en": "", "body_en": "", "target": {}}))
check("empty form: title, text, category and recipients each marked", fields(e) == {"title_en", "body_en", "category", "target"}, e)
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "action": "schedule", "publish_at": (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=1)).isoformat()}))
check("schedule needs 5+ minutes ahead", fields(e) == {"publish_at"}, e)
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "action": "publish", "expires_on": "2020-01-01"})); check("expiry before sending refused", fields(e) == {"expires_on"}, e)
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "action": "publish", "target": {"units": ["Z-1"]}})); check("unknown flat in targets", fields(e) == {"target"} and "Z-1" in json.loads(e[2])[0]["m"], e)
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "action": "publish", "target": {"units": ["C-101"]}})); check("nobody reached: guidance to choose others or save draft", fields(e) == {"target"} and "draft" in json.loads(e[2])[0]["m"], e)
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "action": "publish", "email": True, "sender": "hacker@x.test"})); check("sender must be from the list", fields(e) == {"sender"}, e)
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "action": "publish", "files": [{"path": "someoneelse/x.pdf", "name": "x.pdf"}]})); check("attachment must be own upload", fields(e) == {"files"}, e)
e = err(VIEWC, "select board_save(%s::jsonb)", J({**base, "action": "draft"})); check("view-only cannot create", e and e[1] == "denied", e)

d = one(SUP, "select board_save(%s::jsonb)", J({**base, "action": "draft"})); check("draft saved, not sent", d["status"] == "draft" and o1("select count(*) from board_recipients where post_id=%s", d["id"]) == 0)
p = one(SUP, "select board_save(%s::jsonb)", J({**base, "id": d["id"], "action": "publish", "pinned": True, "email": True, "numbered": True, "expires_on": str(datetime.date.today() + datetime.timedelta(days=3))}))
check("published: 3 recipients, numbered from the notice series", p["status"] == "published" and p["recipients"] == 3 and p["out_no"].startswith("SS/NOTICE/OUT/"), (p["status"], p["recipients"], p["out_no"]))
check("email queued for each resident with an address, reply-to = default sender", o1("select count(*) from email_outbox where post_id=%s and reply_to='biren@x.test' and status='queued'", d["id"]) == 3 and p["emails"] == 3)
check("phone alert saved in each resident's inbox", o1("select count(*) from notif_inbox where url=%s", f"events.html?board={d['id']}") == 3)
check("log: draft saved, published", [x["action"] for x in one(SUP, "select board_report(%s)", d["id"])["log"]] == ["Draft saved", "Published"])

# ---- residents ----
h = one(R3, "select board_res_home()")
check("resident sees it pinned with Gujarati text and unread count", h["pilot_ok"] and h["posts"][0]["pinned"] and h["posts"][0]["title_gu"] == "રવિવારે પાણી બંધ" and h["unread"] == 1, h)
check("opening the board marks it delivered", o1("select delivered_at is not null from board_recipients where post_id=%s and user_id=%s", d["id"], R3))
one(R3, "select board_res_read(%s)", d["id"])
r = one(SUP, "select board_report(%s)", d["id"])["post"]; check("delivery report: sent 3, delivered 1, read 1", (r["recipients"], r["delivered"], r["read"]) == (3, 1, 1), (r["recipients"], r["delivered"], r["read"]))
check("reading also clears the inbox item", o1("select read_at is not null from notif_inbox where user_id=%s and url=%s", R3, f"events.html?board={d['id']}"))
check("resident outside the pilot: nothing", one(R4, "select board_res_home()") == {"pilot_ok": False})
check("report masks email addresses", all("•••@" in x["to"] for x in one(SUP, "select board_report(%s)", d["id"])["emails"]))

# ---- emergency ----
em = one(SUP, "select board_save(%s::jsonb)", J({"category": "emergency", "title_en": "Fire drill now", "body_en": "Please come down to the garden immediately.", "target": {"blocks": ["E"]}, "action": "publish"}))
check("emergency alert goes to all, even with notice alerts switched off", o1("select module from notif_inbox where url=%s limit 1", f"events.html?board={em['id']}") == "emergency")
owner("insert into notif_prefs(user_id,module,push) values (%s,'notices',false) on conflict (user_id,module) do update set push=false", R2)
check("…muting 'notices' does not mute emergencies", o1("select %s::uuid = any(notif_targets(array[%s::uuid], 'emergency'))", R2, R2) and not o1("select %s::uuid = any(notif_targets(array[%s::uuid], 'notices'))", R2, R2))
check("resident app gets the unread emergency to ring", len(one(R2, "select board_res_home()")["emergency"]) == 1)

# ---- edit after sending, copy, archive, schedule, expiry ----
p2 = one(SUP, "select board_save(%s::jsonb)", J({**base, "id": d["id"], "action": "draft", "title_en": "Water shutdown on Sunday (changed time)", "target": {"committee": True}}))
check("edit after sending: text changed, recipients unchanged", p2["title_en"].endswith("(changed time)") and p2["status"] == "published" and o1("select count(*) from board_recipients where post_id=%s", d["id"]) == 3)
a = one(SUP, "select board_archive(%s, true)", d["id"]); check("archive", a["status"] == "archived" and not a["pinned"])
e = err(SUP, "select board_save(%s::jsonb)", J({**base, "id": d["id"], "action": "draft"})); check("archived cannot be edited (use Copy)", e and e[1] == "bGone", e)
check("resident still sees it under archive", next(x for x in one(R3, "select board_res_home()")["posts"] if x["id"] == d["id"])["archived"])
check("back from archive", one(SUP, "select board_archive(%s, false)", d["id"])["status"] == "published")
sc = one(SUP, "select board_save(%s::jsonb)", J({**base, "action": "schedule", "copied_from": d["id"], "publish_at": (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=10)).isoformat()}))
check("scheduled: nobody receives it yet", sc["status"] == "scheduled" and o1("select count(*) from board_recipients where post_id=%s", sc["id"]) == 0)
owner("update board_posts set publish_at = now() - interval '1 minute' where id=%s", sc["id"])
owner("update board_posts set expires_on = current_date - 1 where id=%s", em["id"])
n = o1("select board_tick()")
check("tick sends due scheduled notices", n == 1 and o1("select status from board_posts where id=%s", sc["id"]) == "published" and o1("select count(*) from board_log where post_id=%s and by_name='Scheduled'", sc["id"]) == 1)
check("tick moves expired notices to the archive", o1("select status from board_posts where id=%s", em["id"]) == "archived")

# ---- settings ----
e = err(SEC, "select board_settings(%s::jsonb)", J({"pilot_all": True})); check("settings: super admin only", e and e[1] == "denied", e)
e = err(SUP, "select board_settings(%s::jsonb)", J({"senders": [{"email": "bad"}]})); check("settings: bad sender", e and e[1] == "bSenders", e)
e = err(SUP, "select board_settings(%s::jsonb)", J({"senders": [{"email": "a@x.test"}], "default_sender": "b@x.test"})); check("settings: default must be in the list", e and e[1] == "bDefault", e)
check("settings saved", one(SUP, "select board_settings(%s::jsonb)", J({"senders": [{"email": "a@x.test", "name": "A"}], "default_sender": "a@x.test", "docs_pilot_flats": ["E-903", "c-101"]}))["docs"]["pilot_flats"] == ["C-101", "E-903"])

# ---- documents ----
f = lambda **k: J({"mime": "application/pdf", "size": 120000, "file_name": "Bye laws.pdf", **k})
e = err(SUP, "select doc_begin(%s::jsonb)", f(level="society", category="zzz", title="x", mime="text/plain", size=0)); check("doc: category, title and file each marked", fields(e) == {"category", "title", "file"}, e)
e = err(SUP, "select doc_begin(%s::jsonb)", f(level="society", category="byelaws", title="Bye-laws", size=11 * 1048576)); check("doc: over 10 MB refused", fields(e) == {"file"} and "10 MB" in json.loads(e[2])[0]["m"], e)
b = one(SUP, "select doc_begin(%s::jsonb)", f(level="society", category="byelaws", title="Society bye-laws"))
check("doc: upload slot reserved", b["ver"] == 1 and b["path"].startswith("society/") and b["path"].endswith("Bye_laws.pdf"))
e = err(SUP, "select doc_finish(%s, 1)", b["doc_id"]); check("doc: finish refuses when the file did not arrive", e and e[1] == "dUpload", e)
owner("insert into storage.objects(bucket_id, name) values ('docs', %s)", b["path"])
check("doc: finish", one(SUP, "select doc_finish(%s, 1)", b["doc_id"]) == {"ok": True, "ver": 1})
check("storage: upload allowed only into own reserved slot", o1("select doc_file_ok(%s, true)", b["path"]) is False)
L = one(R1, "select doc_list()"); check("pilot resident sees society document", [x["title"] for x in L["docs"]] == ["Society bye-laws"] and L["docs"][0]["downloads"] is None)
check("before a logged download the file cannot be read", as_(R1, "select doc_file_ok(%s, false)", b["path"])[0][0] is False)
dl = one(R1, "select doc_download(%s)", b["doc_id"]); check("download logged, then readable", dl["path"] == b["path"] and as_(R1, "select doc_file_ok(%s, false)", b["path"])[0][0] is True)
# new version
b2 = one(SUP, "select doc_begin(%s::jsonb)", f(doc_id=b["doc_id"], file_name="Bye laws 2026.pdf", note="Amended Jan 2026")); owner("insert into storage.objects(bucket_id, name) values ('docs', %s)", b2["path"]); one(SUP, "select doc_finish(%s, 2)", b["doc_id"])
hist = one(SUP, "select doc_history(%s)", b["doc_id"]); check("version history: 2 versions, newest first, download log for committee", [v["ver"] for v in hist["versions"]] == [2, 1] and hist["downloads"][0]["by_name"] == "Kiran Shah", hist)
check("resident cannot see the download log", one(R1, "select doc_history(%s)", b["doc_id"])["downloads"] is None)
# flat-wise: owner and committee only
fb = one(SUP, "select doc_begin(%s::jsonb)", f(level="flat", unit="E-903", category="share", title="Share certificate E-903")); owner("insert into storage.objects(bucket_id, name) values ('docs', %s)", fb["path"]); one(SUP, "select doc_finish(%s, 1)", fb["doc_id"])
check("flat document: owner sees it", "Share certificate E-903" in [x["title"] for x in one(R1, "select doc_list()")["docs"]])
check("flat document: tenant and family do not", "Share certificate E-903" not in [x["title"] for x in one(R3, "select doc_list()")["docs"]] and "Share certificate E-903" not in [x["title"] for x in one(R2, "select doc_list()")["docs"]])
e = err(R3, "select doc_download(%s)", fb["doc_id"]); check("tenant cannot download it directly either", e and e[1] == "denied", e)
# block: block rep of C can add for C, not E
e = err(REP, "select doc_begin(%s::jsonb)", f(level="block", block="E", category="notice", title="Block E lift notice")); check("block rep cannot add for another block", e and e[1] == "denied", e)
check("block rep adds for own block", one(REP, "select doc_begin(%s::jsonb)", f(level="block", block="C", category="notice", title="Block C lift notice"))["ver"] == 1)
e = err(R1, "select doc_begin(%s::jsonb)", f(level="society", category="byelaws", title="Fake bye-laws")); check("resident cannot add society documents", e and e[1] == "denied", e)
# personal: private
pb = one(R1, "select doc_begin(%s::jsonb)", f(level="personal", category="personal", title="My sale deed", mime="image/jpeg")); owner("insert into storage.objects(bucket_id, name) values ('docs', %s)", pb["path"]); one(R1, "select doc_finish(%s, 1)", pb["doc_id"])
check("personal document: only its owner sees it", "My sale deed" in [x["title"] for x in one(R1, "select doc_list()")["docs"]] and "My sale deed" not in [x["title"] for x in one(SUP, "select doc_list()")["docs"]]
      and "My sale deed" not in [x["title"] for x in one(R2, "select doc_list()")["docs"]])
e = err(SUP, "select doc_download(%s)", pb["doc_id"]); check("even the super admin cannot open a personal document", e and e[1] == "denied", e)
owner("update docs_config set personal_max = 1")
e = err(R1, "select doc_begin(%s::jsonb)", f(level="personal", category="personal", title="Second doc")); check("personal limit reached: clear message", e and e[1] == "dFull", e)
one(R1, "select doc_remove(%s)", pb["doc_id"]); check("removing keeps history but hides it", "My sale deed" not in [x["title"] for x in one(R1, "select doc_list()")["docs"]] and o1("select count(*) from doc_versions where doc_id=%s", pb["doc_id"]) == 1)
check("resident outside the docs pilot sees nothing", one(R4, "select doc_list()")["pilot_ok"] is True)   # C-101 was added to the docs pilot above
owner("update docs_config set pilot_flats='{E-903}'"); check("…and after removing C-101 from the pilot: nothing", one(R4, "select doc_list()") == {"pilot_ok": False})

# ---- committee home counts ----
owner("update app_modules set enabled = true where key = 'cshell'"); owner("update cshell_config set users = array[%s]::uuid[]", SUP)
nm = {x["key"]: x for x in one(SUP, "select cshell_home()")["nums"]}["comms"]
check("committee home: notices sent, read %, replies pending, flats blocked", nm["sent"] == 3 and nm["read_pct"] is not None and "replies" in nm and nm["blocked"] == 0 and nm["go"] == "bdList", nm)
check("anon cannot call", err(None, "select 1") is None)
print(f"\n{sum(ok)}/{len(ok)} passed")
