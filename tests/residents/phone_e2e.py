# Browser E2E: phone numbers hidden in Gate, Daily help, NOC, Hall, EV, Events, Meal Pass admin screens (👁 Show with reason, printed forms full),
# and Flats & residents → Roles to confirm (committee sets roles of current logins). Mock backend, synthetic fixture.
import subprocess, sys, time, os, json, re
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/phone"; PORT = 8848; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]; T = FX["tables"]
RAW = set()
for t, ks in [("gate_visits", ["mobile"]), ("gate_staff", ["mobile"]), ("gate_members", ["mobile"]), ("ev_people", ["mobile", "parent_mobile"]), ("ev_profiles", ["mobile"]), ("mp_bookings", ["mobile"]),
              ("noc_applications", ["owner_mobile", "in_mobile"]), ("vb_bookings", ["mobile"]), ("evc_chargers", ["mobile"])]:
    for r in T.get(t) or []:
        for k in ks:
            d = re.sub(r"\D", "", str(r.get(k) or ""))[-10:]
            if len(d) == 10: RAW.add(d)
def leaks(txt): d = re.sub(r"[\s-]", "", txt); return sorted(x for x in RAW if x in d)
ROLE_LIST = FX["rpc"]["res_admin_role_list"][U["admin"]]
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
MOCK.rpcOverride.acl_reveal_phone=rec('acl_reveal_phone',(a)=>({mobile:'9000099999',name:'x'}));
MOCK.rpcOverride.acl_print_contacts=rec('acl_print_contacts',(a)=>a.p_kind==='noc'?{owner_mobile:'9000088888',in_mobile:'9000077777'}:{mobile:'9000066666'});
MOCK.rpcOverride.staff_admin_save=rec('staff_admin_save',(a)=>({id:'x'}));
MOCK.rpcOverride.res_admin_set_roles=rec('res_admin_set_roles',(a)=>{const bad=a.p.filter(x=>x.choice==='boss');if(bad.length){const e=new Error('Please correct the 1 row(s) marked in red.');e.hint='rlRows';e.details=JSON.stringify(bad.map(x=>({id:x.id,f:'choice',msg:'Choose Owner, Owner\\'s family, Tenant or Tenant\\'s family.'})));throw e;}return {saved:a.p.length};});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
def tab(pr, t, wait=1.5): pr.evaluate(f"document.querySelectorAll('.modal').forEach(m=>m.remove());go('{t}')"); time.sleep(wait); return pr.inner_text("main")
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    check("fixture has real-looking numbers to hide", len(RAW) >= 10, len(RAW))
    for t, name in [("gateLog", "Gate register"), ("gateBoard", "Gate live board"), ("gateStaff", "Gate daily help"), ("gateMembers", "Gate flat members"), ("stfDir", "Daily help directory"),
                    ("nocApps", "NOC applications"), ("vbApps", "Hall applications"), ("evcApps", "EV applications"), ("evRegs", "Event registrations"), ("evPay", "Event payments"), ("mpBook", "Meal Pass bookings"), ("mpPay", "Meal Pass payments")]:
        txt = tab(pa, t); check(f"{name}: no full number on screen", not leaks(txt), leaks(txt)[:3])
        if t in ("gateLog", "gateStaff", "stfDir", "evRegs", "mpBook"): pa.screenshot(path=f"{OUT}/a_{t}.png", full_page=False)
    txt = tab(pa, "gateLog"); check("gate register shows xxxxxx and 👁 Show", "xxxxxx" in txt and pa.query_selector("main button:has-text('Show')") is not None)
    pa.click("main button:has-text('Show') >> nth=0"); time.sleep(.4)
    check("Show asks why (reason box with *)", pa.is_visible("#rvR") and "Why do you need it?" in pa.inner_text(".modal"))
    pa.click("#rvGo"); time.sleep(.3); check("reason too short: field highlighted with guidance", "at least 5 letters" in pa.inner_text(".modal") and pa.query_selector("#rvR.inv") is not None)
    pa.fill("#rvR", "Visitor left a bag at the gate"); pa.click("#rvGo"); time.sleep(.5)
    c = calls(pa, "acl_reveal_phone"); check("…then the number is shown and the request carries kind + reason", "9000099999" in pa.inner_text(".modal") and c and c[-1][1]["p_kind"] == "visit" and c[-1][1]["p_reason"].startswith("Visitor"), c[-1:] )
    tab(pa, "gateStaff"); check("gate daily help: duplicates come from the server (no numbers)", any(x[1] == "gate_staff_dups" for x in pa.evaluate("MOCK.calls")))
    # Daily help: edit keeps the hidden number
    tab(pa, "stfDir"); pa.evaluate("staEdit(STA.data.staff[0].id)"); time.sleep(.5)
    check("edit form: mobile box empty with 'Unchanged (xxxxxx…)' and ⓘ", pa.input_value("#sfM") == "" and "Unchanged (xxxxxx" in (pa.get_attribute("#sfM", "placeholder") or "") and pa.query_selector("#sf_mobile .uii"))
    pa.fill("#sfM", "123"); pa.click(".modal button:has-text('Save')"); time.sleep(.5)
    check("wrong new number: field highlighted with 'leave empty to keep' guidance", "Leave empty to keep the saved number" in pa.inner_text(".modal"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # NOC detail + print
    tab(pa, "nocApps"); pa.click("main table.btable tbody tr >> nth=0"); time.sleep(.6); md = pa.inner_text(".modal") if pa.query_selector(".modal") else ""
    if not md: pa.evaluate("nocaOpen(NOCA.data.apps[0].id)"); time.sleep(.6); md = pa.inner_text(".modal")
    check("NOC detail: owner and buyer masked, each with 👁 Show", md.count("xxxxxx") >= 2 and pa.evaluate("document.querySelectorAll('.modal button[aria-label^=\"Show number\"]').length") >= 2 and not leaks(md), md[:300])
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove()); nocaPrint(NOCA.data.apps[0].id)"); time.sleep(1.2)
    prt = pa.inner_text("body"); check("printed NOC form has the full numbers (logged on the server)", "9000088888" in prt and calls(pa, "acl_print_contacts")[-1][1]["p_kind"] == "noc", prt[-300:])
    pa.evaluate("AppPrint.close && AppPrint.close()"); time.sleep(.3)
    pa.evaluate("MOCK.rpcOverride.acl_print_contacts=()=>{const e=new Error('denied');e.hint='denied';throw e;}; vbaPrint(VBA.data?.bookings?.[0]?.id)") if False else None
    tab(pa, "vbApps"); pa.evaluate("MOCK.rpcOverride.acl_print_contacts=()=>{const e=new Error('Only admins…');e.hint='denied';throw e;}; vbaPrint(VBA.data.bookings[0].id)"); time.sleep(1.2)
    check("no print right: form prints masked, with a clear note", "hidden phone numbers" in pa.inner_text("#toast") and not leaks(pa.inner_text("body")), pa.inner_text("#toast"))
    pa.evaluate("AppPrint.close && AppPrint.close()"); time.sleep(.3)
    # Excel downloads are built from masked data
    tab(pa, "gateLog"); out = pa.evaluate("JSON.stringify((window._gaRows||[]).map(v=>v.mobile).filter(Boolean))")   # the Excel rows are built from these
    check("gate register Excel has xxxxxx, not full numbers", "xxxxxx" in out and not leaks(out), out[:200])
    # Events registration: people + booker masked with Show
    txt = tab(pa, "evRegs"); check("event registrations: people and bookers masked with 👁 Show", "xxxxxx" in txt and pa.query_selector("main button:has-text('Show')") is not None)
    # ---- Roles to confirm ----
    txt = tab(pa, "rsRoles"); pa.screenshot(path=f"{OUT}/a_roles.png", full_page=True)
    check("Roles to confirm tab lists the logins without a role", "Roles to confirm" in txt and pa.evaluate("document.querySelectorAll('#rl2Tbl tbody tr').length") == len(ROLE_LIST), (len(ROLE_LIST), txt[:200]))
    check("4 choices: Owner, Owner's family, Tenant, Tenant's family", all(w in pa.inner_text("#rl2Tbl select >> nth=0") for w in ["Owner", "Owner's family", "Tenant", "Tenant's family"]))
    check("ⓘ help and * on the role column", pa.query_selector("main .uii") is not None and "*" in pa.inner_text("#rl2Tbl thead"))
    pa.click("#rl2Save"); time.sleep(.3); check("save with nothing ticked: guidance", "Tick at least one person" in pa.inner_text("#rl2Top"))
    ids = [x["id"] for x in ROLE_LIST]
    pa.select_option(f"#rl2c_{ids[0]}", "owner_family"); time.sleep(.2)
    check("choosing a role ticks the row and asks the relation", pa.is_checked(f"tr[data-id='{ids[0]}'] input[type=checkbox]") and pa.query_selector(f"#rl2r_{ids[0]}") is not None)
    pa.check(f"tr[data-id='{ids[1]}'] input[type=checkbox]"); time.sleep(.2)
    pa.click("#rl2Save"); time.sleep(.4)
    check("missing relation and missing role: both rows marked red with messages", pa.query_selector(f"#rl2r_{ids[0]}.inv") and pa.query_selector(f"#rl2c_{ids[1]}.inv") and "2 row(s) marked in red" in pa.inner_text("#rl2Top"))
    pa.select_option(f"#rl2r_{ids[0]}", "Spouse"); pa.select_option(f"#rl2c_{ids[1]}", "owner"); time.sleep(.2)
    pa.check(f"tr[data-id='{ids[2]}'] input[type=checkbox]"); pa.click("main button:has-text('Tenant') >> nth=0") if False else None
    pa.evaluate("rl2Fill('tenant')"); time.sleep(.2)
    check("quick fill sets only ticked rows without a choice", pa.input_value(f"#rl2c_{ids[2]}") == "tenant" and pa.input_value(f"#rl2c_{ids[1]}") == "owner")
    pa.click("#rl2Save"); time.sleep(1)
    c = calls(pa, "res_admin_set_roles")
    check("save sends each ticked person with role and relation", c and sorted((x["id"], x["choice"], x["relation"]) for x in c[-1][1]["p"]) == sorted([(ids[0], "owner_family", "Spouse"), (ids[1], "owner", ""), (ids[2], "tenant", "")]), c[-1:] )
    check("saved message", "role(s) set" in pa.inner_text("#toast"))
    tab(pa, "rsRoles"); pa.select_option(f"#rl2c_{ids[0]}", "owner"); pa.evaluate(f"RL2.pick['{ids[0]}'].choice='boss'"); pa.click("#rl2Save"); time.sleep(.6)
    check("server row errors are shown on that row", pa.query_selector(f"#rl2c_{ids[0]}.inv") is not None and "Tenant's family" in pa.inner_text("#rl2Tbl"))
    # committee home sends the role to-do here
    tab(pa, "csHome"); n = pa.evaluate("[...document.querySelectorAll('.csrow')].findIndex(r=>r.innerText.includes('confirm their role'))")
    if n >= 0: pa.click(f".csrow >> nth={n}"); time.sleep(1.2); check("Home → 'still to confirm their role' opens Roles to confirm", "Roles to confirm" in pa.inner_text("main"))
    else: check("Home has the role to-do row", False)
    # phone
    pm = page(b, "admin", (390, 844)); pm.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3)
    tab(pm, "rsRoles"); pm.screenshot(path=f"{OUT}/m_roles.png", full_page=True); check("phone: roles list fits", pm.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
    # block representative: other blocks read-only
    pr = page(b, "rep", (1300, 900)); pr.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); tab(pr, "rsRoles")
    blk = pr.evaluate("MYROLE.block"); dis = pr.evaluate(f"[...document.querySelectorAll('#rl2Tbl tbody tr')].filter(t=>!t.querySelector('td b').innerText.startsWith('{blk}-')).every(t=>t.querySelector('select').disabled)")
    check("block representative: rows of other blocks cannot be changed", dis)
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:5])
print(f"\n{sum(1 for _, x in R if x)}/{len(R)} passed")
