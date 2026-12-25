# Committee sets the role of current logins (Flats & residents → Roles to confirm) — database tests (synthetic data)
import psycopg2, json, uuid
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

SUP, REP, VIEWC, U1, U2, U3, U4 = [str(uuid.uuid4()) for _ in range(7)]
for i, u in enumerate([SUP, REP, VIEWC, U1, U2, U3, U4]): owner("insert into auth.users(id,email) values (%s,%s)", u, f"r{i}@x.y")
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Biren Shah',array[]::text[],array[]::text[],true)", SUP)
owner("insert into admins(user_id,name,modules,view_modules,is_super) values (%s,'Viewer',array[]::text[],array['residents'],false)", VIEWC)
one(SUP, "select acl_assign_save(%s::jsonb)", J({"user_id": REP, "role_id": "block_rep", "block": "E"}))
P = {}
for u, n, b, f in [(U1, "Kiran Shah", "E", "903"), (U2, "Asha Shah", "E", "903"), (U3, "Ravi Mehta", "E", "504"), (U4, "Om Patel", "B", "202")]:
    P[u] = o1("insert into res_people(block,flat,user_id,name,mobile,status,source) values (%s,%s,%s,%s,'9824000111','active','login') returning id", b, f, u, n)
owner("insert into res_people(block,flat,name,role,relation,status,is_primary) values ('E','903','Biren Shah','owner','Self','active',true)")
owner("insert into res_requests(user_id,block,flat,name,role,relation,stage) values (%s,'E','903','Asha Shah','family','Spouse','owner')", U2)

L = one(SUP, "select res_admin_role_list()"); by = {x["name"]: x for x in L}
check("list: the 4 logins without a role, flats in order", [x["name"] for x in L] == ["Om Patel", "Ravi Mehta", "Kiran Shah", "Asha Shah"] or [x["unit"] for x in L] == ["B-202", "E-504", "E-903", "E-903"], [x["unit"] for x in L])
check("list: who is already in the flat and what they asked in the app", by["Asha Shah"]["others"][0]["name"] == "Biren Shah" and by["Asha Shah"]["asked"]["stage"] == "owner" and by["Asha Shah"]["asked"]["relation"] == "Spouse")
check("list: numbers hidden", all(x["mobile"] == "xxxxxx0111" for x in L))
check("view-only can see the list", len(one(VIEWC, "select res_admin_role_list()")) == 4)

e = err(VIEWC, "select res_admin_set_roles(%s::jsonb)", J([{"id": str(P[U1]), "choice": "owner"}])); check("view-only cannot save", e and e[1] == "rlRows" and "own block" in e[2], e)
e = err(SUP, "select res_admin_set_roles('[]'::jsonb)"); check("nothing ticked: guidance", e and e[1] == "rlNone", e)
e = err(SUP, "select res_admin_set_roles(%s::jsonb)", J([{"id": str(P[U1]), "choice": "owner"}, {"id": str(P[U2]), "choice": "owner_family"}, {"id": str(P[U3]), "choice": "boss"}]))
rows = json.loads(e[2]) if e else []
check("wrong rows reported one by one (relation missing, bad role); nothing saved", e and e[1] == "rlRows" and {(r["id"], r["f"]) for r in rows} == {(str(P[U2]), "relation"), (str(P[U3]), "choice")}
      and o1("select count(*) from res_people where role is not null and user_id is not null") == 0, rows)
e = err(REP, "select res_admin_set_roles(%s::jsonb)", J([{"id": str(P[U4]), "choice": "owner"}])); check("block rep (E) cannot set B-202", e and json.loads(e[2])[0]["msg"].startswith("You can set roles only in your own block"), e)

r = one(SUP, "select res_admin_set_roles(%s::jsonb)", J([{"id": str(P[U1]), "choice": "owner"}, {"id": str(P[U2]), "choice": "owner_family", "relation": "Spouse"}, {"id": str(P[U4]), "choice": "tenant_family", "relation": "Son"}]))
check("saved 3", r == {"saved": 3})
got = {n: (ro, fo, rel) for n, ro, fo, rel in owner("select name, role, family_of, relation from res_people where user_id is not null and role is not null")}
check("roles saved: Owner (Self), Owner's family (Spouse), Tenant's family (Son)", got == {"Kiran Shah": ("owner", None, "Self"), "Asha Shah": ("family", "owner", "Spouse"), "Om Patel": ("family", "tenant", "Son")}, got)
check("the waiting role question is closed", owner("select stage, reason from res_requests where user_id=%s", U2) == [("cancelled", "Role set by the committee")])
check("flat history records it with who set it", owner("select by_name, action, note from res_log where person_id=%s", P[U2]) == [("Biren Shah", "Role set by committee", "Asha Shah: Owner's family (Spouse)")])
check("list now has only Ravi", [x["name"] for x in one(SUP, "select res_admin_role_list()")] == ["Ravi Mehta"])
check("block rep sets a role in own block", one(REP, "select res_admin_set_roles(%s::jsonb)", J([{"id": str(P[U3]), "choice": "tenant"}])) == {"saved": 1} and o1("select relation from res_people where id=%s", P[U3]) == "Tenant")
check("the person's app no longer asks the role", one(U3, "select res_res_home()").get("units", [{}])[0].get("state") != "role_needed" if one(U3, "select res_res_home()").get("units") else True)
e = err(SUP, "select res_admin_set_roles(%s::jsonb)", J([{"id": str(uuid.uuid4()), "choice": "owner"}])); check("unknown person: refresh message", e and "no longer active" in json.loads(e[2])[0]["msg"], e)
print(f"\n{sum(ok)}/{len(ok)} passed")
