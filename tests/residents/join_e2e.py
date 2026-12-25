# Browser E2E: joining, approvals, moves, unit switcher (resident), committee screens and the guard's gate list. Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/joining"; PORT = 8839; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fail=(msg,hint)=>{const e=new Error(msg);e.hint=hint;throw e;};
MOCK.rpcOverride.res_req_submit=rec('res_req_submit',(a)=>a.p.unit==='SHOP-9'?fail('Joining a flat in the app is being tested with a few flats right now. Please contact the committee.','rjPilot'):{id:'q9',stage:a.p.role==='owner'?'committee':'owner'});
MOCK.rpcOverride.res_move_submit=rec('res_move_submit',(a)=>a.p.vehicle==='BAD'?fail('This flat already has a move-out request for that date.','rmDup'):{id:'m9',warnings:a.p.kind==='out'?['dues']:[],checks:{dues:2500}});
for (const n of ['res_req_owner_decide','res_req_cancel','res_move_cancel','res_req_admin_decide','res_move_admin_decide','res_admin_settings','res_move_guard_done']) MOCK.rpcOverride[n]=rec(n,(a)=>n==='res_req_owner_decide'&&!a.p_approve&&(!a.p_reason||a.p_reason.length<5)?fail('Please write the reason (at least 5 letters), so the person knows why.','rjReason'):{stage:'approved',status:'approved'});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["rpc"]["res_res_home"][FX["users"]["res"]]["units"][0]["unit"]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---- resident (owner) on a phone ----
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    pr.evaluate("openApp('home')"); time.sleep(.8); txt = pr.inner_text("body")
    check("home: My flat tile with a 🔔 for approvals", "My flat" in txt and "🔔 2" in txt, txt[:400])
    pr.evaluate("openApp('myflat')"); time.sleep(.8); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_home.png", full_page=True)
    check("my flat: members, approvals, moves, requests", all(w in txt for w in [f"My flat · {U}", "Approve members of your flat", "Riya Shah", "Kiran Mehta", f"Members of {U}", "Move-in / move-out", "Join another flat"]), txt[:900])
    check("status chips with fixed colours", pr.evaluate("['ok','pend','bad'].every(c=>document.querySelector('.st.'+c))"))
    check("dues shown for the flat", "Dues pending for" in txt)
    check("ⓘ information on tricky items", pr.evaluate("document.querySelectorAll('.uii').length") >= 2)
    rid = FX["rpc"]["res_res_home"][FX["users"]["res"]]["to_approve"][0]["id"]
    pr.evaluate(f"MyFlat.decide('{rid}',false)"); time.sleep(.5)
    check("not approving needs a reason (field highlighted, no call)", pr.evaluate(f"document.getElementById('mfWhy_{rid}').classList.contains('inv')") and not calls(pr, "res_req_owner_decide"))
    pr.fill(f"#mfWhy_{rid}", "I do not know this person"); pr.evaluate(f"MyFlat.decide('{rid}',false)"); time.sleep(.5)
    c = calls(pr, "res_req_owner_decide"); check("owner's reply sent with the reason", c and c[-1][1]["p_approve"] is False and c[-1][1]["p_reason"] == "I do not know this person", c)
    rid2 = FX["rpc"]["res_res_home"][FX["users"]["res"]]["to_approve"][1]["id"]
    pr.evaluate(f"MyFlat.decide('{rid2}',true)"); time.sleep(.5); check("owner approves", calls(pr, "res_req_owner_decide")[-1][1]["p_approve"] is True)
    # move form
    pr.evaluate("MyFlat.go('move')"); time.sleep(.5); pr.screenshot(path=f"{OUT}/r_move_empty.png", full_page=True)
    check("move form: asterisks on required fields", pr.evaluate("document.querySelectorAll('#mf_form .req').length") >= 4)
    pr.click("#mfGo"); time.sleep(.5); txt = pr.inner_text("#mf_form"); pr.screenshot(path=f"{OUT}/r_move_errors.png", full_page=True)
    check("empty move: summary + each field explained", "Please correct the 3 field(s)" in txt and all(w in txt for w in ["Please choose move-in or move-out", "Please choose the date", "Please choose a time slot"]), txt[:600])
    check("invalid fields highlighted", pr.evaluate("document.querySelectorAll('#mf_form .inv').length") >= 3)
    check("no call on errors", not calls(pr, "res_move_submit"))
    pr.click("#mf_kind .chipbtn[onclick=\"MyFlat.set('kind','out')\"]"); time.sleep(.3)
    check("move-out lists who is leaving (tenants / family only)", "Who is leaving" in pr.inner_text("#mf_form") and pr.evaluate("document.querySelectorAll('[name=mfPpl]').length") >= 1)
    d5 = pr.evaluate("new Date(Date.now()+5*864e5).toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})")
    pr.fill("#mfDate", d5); pr.click("#mf_slot .chipbtn[onclick=\"MyFlat.set('slot','pm')\"]"); time.sleep(.2); pr.fill("#mfLab", "50"); pr.click("#mfGo"); time.sleep(.4)
    check("labourers limit explained", "between 0 and 20" in pr.inner_text("#mf_form"))
    pr.fill("#mfLab", "4"); pr.fill("#mfVeh", "BAD"); pr.check("[name=mfPpl]"); pr.click("#mfGo"); time.sleep(.6)
    check("server error lands on its field (date)", "already has a move-out" in pr.inner_text("#mf_date"), pr.inner_text("#mf_form")[:300])
    pr.fill("#mfVeh", "Truck GJ18AB0099"); pr.click("#mfGo"); time.sleep(.8)
    c = calls(pr, "res_move_submit")[-1][1]["p"]
    check("move-out sent: date, slot, labourers, vehicle, people", c["kind"] == "out" and c["on_date"] == d5 and c["slot"] == "pm" and c["labourers"] == 4 and len(c["people"]) == 1 and c["unit"] == U, c)
    check("dues warning shown to the resident", "Dues of ₹2,500" in pr.inner_text("#toast"))
    pr.evaluate("MyFlat.go('move')"); time.sleep(.3); pr.click("#mf_kind .chipbtn[onclick=\"MyFlat.set('kind','in')\"]"); time.sleep(.3)
    check("move-in: who is moving in + tenant tick with ⓘ", "Who is moving in" in pr.inner_text("#mf_form") and pr.query_selector("#mfTen") is not None)
    # join another flat
    pr.evaluate("MyFlat.go('join')"); time.sleep(.4); pr.click("#mfGo"); time.sleep(.4); txt = pr.inner_text("#mf_form")
    check("join: unit, role and relation explained", all(w in txt for w in ["Please choose your block and flat", "Please choose owner, tenant or family", "Please choose your relation"]), txt[:500])
    pr.select_option("#mfB", "SHOP"); time.sleep(.3); pr.select_option("#mfF", "9"); pr.click("#mf_role .chipbtn[onclick=\"MyFlat.set('role','owner')\"]"); time.sleep(.2); pr.select_option("#mfRel", "Self"); pr.click("#mfGo"); time.sleep(.6)
    check("join outside the pilot: explained on the unit field", "being tested with a few flats" in pr.inner_text("#mf_unit").lower() or "being tested" in pr.inner_text("#mf_form"))
    pr.select_option("#mfB", "A"); time.sleep(.3); pr.select_option("#mfF", "101"); pr.click("#mfGo"); time.sleep(.6)
    c = calls(pr, "res_req_submit")[-1][1]["p"]; check("join request sent", c == {"unit": "A-101", "role": "owner", "relation": "Self", "note": ""}, c)
    check("no platform name", "mygate" not in pr.content().lower())
    # Gujarati
    pr.evaluate("L='gu';localStorage.setItem('lang','gu');MyFlat.go()"); time.sleep(.6); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_home_gu.png", full_page=True)
    check("Gujarati: my flat in Gujarati", "મારો ફ્લેટ" in txt and "આવવું / ખાલી કરવું" in txt, txt[:300])
    pr.evaluate("L='en';localStorage.setItem('lang','en')")
    # ---- a login with no role yet: asked once on home ----
    p3 = page(b, "res3", (390, 844)); p3.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); p3.evaluate(REC); p3.evaluate("openApp('home')"); time.sleep(.8)
    txt = p3.inner_text("body"); p3.screenshot(path=f"{OUT}/r3_banner.png", full_page=True)
    check("home asks the role (keeps access meanwhile)", f"Confirm your role in {U}" in txt and "Later" in txt, txt[:400])
    p3.evaluate("MyFlat.later()"); time.sleep(.4); check("'Later' hides the prompt for this session (stays as a quiet line under Needs you)", "Later" not in p3.inner_text("body") and p3.query_selector("button.shchip:has-text('Confirm your role')") is not None)
    p3.evaluate(f"MyFlat.go('role','{U}')"); time.sleep(.4); p3.click("#mf_role .chipbtn[onclick=\"MyFlat.set('role','family')\"]"); time.sleep(.2); p3.select_option("#mfRel", "Son"); p3.fill("#mfNote", "Biren's son"); p3.click("#mfGo"); time.sleep(.6)
    c = calls(p3, "res_req_submit")[-1][1]["p"]; check("role confirmation sent for the linked flat", c == {"unit": U, "role": "family", "relation": "Son", "note": "Biren's son"}, c)
    check("told an owner approves first", "An owner of" in p3.inner_text("#toast"))
    # ---- committee ----
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    pa.evaluate("go('rsJoin')"); time.sleep(1); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_requests.png", full_page=True)
    check("member requests: open list with stages, statement check, filter chips", all(w in txt for w in ["Member requests", "Waiting for the owner", "Waiting for the committee", "Mehul Desai", "Open (3)"]), txt[:900])
    mid = [r for r in FX["rpc"]["res_admin_requests"][FX["users"]["admin"]]["requests"] if r["name"] == "Mehul Desai"][0]["id"]
    pa.evaluate(f"jnDecide('{mid}',false)"); time.sleep(.4); pa.click("#jnGo"); time.sleep(.3)
    check("rejecting needs a reason (highlighted)", pa.evaluate("document.getElementById('jnWhy').classList.contains('inv')") and not calls(pa, "res_req_admin_decide"))
    pa.fill("#jnWhy", "Not in the sale deed – please contact the office"); pa.click("#jnGo"); time.sleep(.6)
    check("committee rejection sent", calls(pa, "res_req_admin_decide")[-1][1]["p_reason"].startswith("Not in the sale deed"))
    oid = [r for r in FX["rpc"]["res_admin_requests"][FX["users"]["admin"]]["requests"] if r["stage"] == "owner"][0]["id"]
    pa.evaluate(f"jnDecide('{oid}',true)"); time.sleep(.4)
    check("deciding before the owner: warned and reason required", "has not answered yet" in pa.inner_text(".modal")); pa.evaluate("document.querySelector('.modal').remove()")
    pa.evaluate("go('rsMoves')"); time.sleep(.8); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_moves.png", full_page=True)
    check("moves: waiting list with dues / NOC checks", all(w in txt for w in ["Move-in / move-out", "Waiting (2)", "No NOC / agreement", "Dues"]), txt[:900])
    mv = FX["rpc"]["res_admin_requests"][FX["users"]["admin"]]["moves"]
    tm = [x for x in mv if x["status"] == "pending" and x["as_tenant"]][0]["id"]
    pa.evaluate(f"jnMove('{tm}',true)"); time.sleep(.4)
    check("tenant move-in without NOC: approve disabled with a way to add the agreement", pa.evaluate("document.getElementById('jnGo').disabled") and "Add rent agreement" in pa.inner_text(".modal"))
    pa.evaluate("document.querySelector('.modal').remove()")
    om = [x for x in mv if x["status"] == "pending" and x["kind"] == "out"][0]
    pa.evaluate(f"jnMove('{om['id']}',true)"); time.sleep(.4)
    if float(om["checks"]["dues"]) > 0:
        pa.click("#jnGo"); time.sleep(.3); check("dues pending: override reason required", pa.evaluate("document.getElementById('jnOv').classList.contains('inv')"))
        pa.fill("#jnOv", "Owner paid by cheque, clearing Monday"); pa.click("#jnGo"); time.sleep(.6)
        check("approved with override", calls(pa, "res_move_admin_decide")[-1][1]["p_override"].startswith("Owner paid"))
    else:
        pa.click("#jnGo"); time.sleep(.6); check("move-out approved (no dues)", calls(pa, "res_move_admin_decide")[-1][1]["p_approve"] is True)
    pa.evaluate("JN.mf='today';go('rsMoves')"); time.sleep(.5); check("today filter shows today's approved move", "Kiran Mehta" in pa.inner_text(".btable"))
    pa.evaluate("go('rsJoinSet')"); time.sleep(.8); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_settings.png", full_page=True)
    check("settings: approval mode, slots, blocked days, limits, pilot", all(w in txt for w in ["Who approves tenants and family", "Owner + committee", "Move time slots", "Days with no moves", "Maximum labourers", "Pilot flats"]), txt[:700])
    pa.fill("#jsPi", "E903, ???"); pa.evaluate("jnSetSave()"); time.sleep(.4)
    check("settings: pilot flats checked with guidance", "Write flats like E-903" in pa.inner_text("body") and not calls(pa, "res_admin_settings"))
    pa.fill("#jsPi", f"{U}, C-1102"); pa.evaluate("jnSlotAdd()"); time.sleep(.2); pa.evaluate("jnSetSave()"); time.sleep(.4)
    check("settings: empty slot explained", "Each slot needs a start and an end" in pa.inner_text("body") and not calls(pa, "res_admin_settings"))
    pa.evaluate("JN.slots.pop();jnSlotsDraw();jnSetSave()"); time.sleep(.6)
    c = calls(pa, "res_admin_settings"); check("settings saved", c and c[-1][1]["p"]["pilot_flats"] == [U, "C-1102"] and len(c[-1][1]["p"]["slots"]) == 2, c)
    pm = page(b, "admin", (390, 844)); pm.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pm.evaluate("go('rsMoves')"); time.sleep(.8); pm.screenshot(path=f"{OUT}/a_moves_phone.png", full_page=True)
    check("phone: moves list readable (no sideways scroll)", pm.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
    # ---- guard ----
    pg = page(b, "guard", (390, 844)); pg.goto(f"http://localhost:{PORT}/index.html"); time.sleep(3); pg.evaluate(REC)
    pg.evaluate("lang='en';openGate()"); time.sleep(1.5); txt = pg.inner_text("#gate"); pg.screenshot(path=f"{OUT}/g_gate.png", full_page=True)
    check("guard gate screen: today's moves with slot, vehicle, labourers", "Moves today" in txt and U in txt and "Move-in" in txt and "Tempo GJ01CD5678" in txt and "3 labourers" in txt, txt[:700])
    gm = FX["rpc"]["res_moves_guard"][FX["users"]["guard"]][0]["id"]
    pg.evaluate(f"gMoveDone('{gm}')"); time.sleep(.6); check("guard marks the move done", calls(pg, "res_move_guard_done")[-1][1]["p_id"] == gm)
    check("no page errors", not errs, errs[:3])
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(1 for _, c in R if c)}/{len(R)} passed")
