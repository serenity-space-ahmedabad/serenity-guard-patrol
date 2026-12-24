# Browser E2E: Roles & access (super admin), hidden phone numbers with reasons, block representative limits. Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/roles"; PORT = 8843; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]
FA = json.dumps(FX["rpc"]["res_admin_flat_A"][U["rep"]])
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
MOCK.rpcOverride.acl_find_user=rec('acl_find_user',[{user_id:'u-akash',name:'Akash Mehta',unit:'C-301',mobile:'xxxxxx0101',email:'akash@x.y',has_role:false}]);
MOCK.rpcOverride.acl_assign_save=rec('acl_assign_save',{state:'active'});MOCK.rpcOverride.acl_assign_end=rec('acl_assign_end',null);MOCK.rpcOverride.acl_role_save=rec('acl_role_save',{id:'x'});
MOCK.rpcOverride.acl_reveal_phone=rec('acl_reveal_phone',{mobile:'9824022222',name:'Tina Tenant'});MOCK.rpcOverride.res_admin_person_save=rec('res_admin_person_save',{id:'p'});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    pa.evaluate("go('admins')"); time.sleep(1); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_people.png", full_page=True)
    check("Roles & access tab in Settings", "👥 Roles & access" in txt and "People with access" in txt)
    check("people: block rep with block, secretary ending soon, super admin", all(w in txt for w in ["Rina Patel", "Block A", "Block representative", "Neha Patel", "Secretary", "Ends soon", "Super admin"]), txt[:1200])
    check("old admin form is gone (no direct writes)", "Add committee admin" not in txt and pa.evaluate("typeof addAdmin") == "undefined")
    pa.evaluate("ACL.st='past';rlPeople(document.getElementById('rlBody'))"); time.sleep(.3)
    check("ended / removed shown with the reason", "Term ended at the AGM" in pa.inner_text("#rlBody"))
    pa.evaluate("ACL.st='now';rlGive()"); time.sleep(.4); pa.click("#agGo"); time.sleep(.3); mt = pa.inner_text(".modal")
    check("give role: person and role required, fields highlighted", "Please search and choose the person" in mt and "Please choose a role" in mt and pa.evaluate("document.querySelectorAll('.modal .inv').length") >= 2, mt[:400])
    pa.fill("#agQ", "aka"); time.sleep(.8); pa.click("#agRes button"); time.sleep(.3)
    check("search and pick a person (number hidden)", "Akash Mehta" in pa.inner_text("#agPicked") and "xxxxxx0101" not in pa.inner_text("#agPicked"))
    pa.select_option("#agR", "block_rep"); time.sleep(.2); pa.click("#agGo"); time.sleep(.3)
    check("block rep: block asked and explained", pa.is_visible("#agBw") and "choose the block" in pa.inner_text(".modal"))
    pa.select_option("#agB", "E"); pa.fill("#agE", "2028-03-31"); pa.fill("#agN", "Elected for E block"); pa.click("#agGo"); time.sleep(.6)
    c = calls(pa, "acl_assign_save"); check("role given with block, term and note", c and c[-1][1]["p"]["user_id"] == "u-akash" and c[-1][1]["p"]["role_id"] == "block_rep" and c[-1][1]["p"]["block"] == "E" and c[-1][1]["p"]["end_on"] == "2028-03-31", c)
    aid = [a for a in FX["rpc"]["acl_admin_home"][U["admin"]]["assign"] if a["name"] == "Neha Patel"][0]["id"]
    pa.evaluate(f"rlEnd('{aid}')"); time.sleep(.3); pa.click("#aeGo"); time.sleep(.3)
    check("removal needs a reason", pa.evaluate("document.getElementById('aeR').classList.contains('inv')") and not calls(pa, "acl_assign_end"))
    pa.fill("#aeR", "Resigned from the committee"); pa.click("#aeGo"); time.sleep(.5); check("removed with the reason", calls(pa, "acl_assign_end")[-1][1]["p_reason"] == "Resigned from the committee")
    pa.evaluate("ACL.sub='roles';go('admins')"); time.sleep(.8); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_roles.png", full_page=True)
    check("roles grid: built-ins, own-block mark, custom Events desk", all(w in txt for w in ["Chairman", "Treasurer", "Auditor", "Block representative", "own block", "Events desk", "custom"]) and "VCAX" in txt, txt[:600])
    check("Accounts / Gate / EV not offered in roles", "📊 Accounts" not in pa.inner_text("#rlBody thead"))
    pa.evaluate("rlRoleForm('')"); time.sleep(.4); pa.click("#arGo"); time.sleep(.3); mt = pa.inner_text(".modal")
    check("new role: name and a module required", "give the role a name" in mt and "tick at least one module" in mt, mt[:300])
    pa.fill("#arN", "Gate desk"); pa.check("[data-m=staff][data-k=approve]"); time.sleep(.2)
    check("ticking Approve also ticks Change and View", pa.is_checked("[data-m=staff][data-k=edit]") and pa.is_checked("[data-m=staff][data-k=view]"))
    pa.click("#arGo"); time.sleep(.5); c = calls(pa, "acl_role_save")[-1][1]["p"]
    check("role saved with the grid", c["name"] == "Gate desk" and c["perms"]["staff"] == {"view": True, "edit": True, "approve": True}, c)
    pa.evaluate("ACL.sub='log';go('admins')"); time.sleep(.6); check("history lists grants and removals", "role given" in pa.inner_text("#rlBody") and "role removed" in pa.inner_text("#rlBody"))
    pa.evaluate("ACL.sub='reveals';go('admins')"); time.sleep(.6); check("phone reveals log with reason", "Move-in coordination with the guard" in pa.inner_text("#rlBody"))
    pa.evaluate("go('society')"); time.sleep(.6); check("Free up storage moved to Society", "Free up storage" in pa.inner_text("body"))
    # hidden numbers in the flat profile
    unit = FX["rpc"]["res_admin_flat"][U["admin"]]["unit"]
    pa.evaluate(f"go('rsFlats');rsOpen('{unit}','people')"); time.sleep(1); dt = pa.inner_text("#rsDraw"); pa.screenshot(path=f"{OUT}/a_flat_masked.png")
    check("numbers hidden in the flat profile, with 👁 Show", "xxxxxx" in dt and "👁 Show" in dt and "9824022222" not in pa.content(), dt[:500])
    pa.click("#rsDraw button[aria-label^='Show number']"); time.sleep(.4); pa.click("#rvGo"); time.sleep(.3)
    check("showing a number asks why", pa.evaluate("document.getElementById('rvR').classList.contains('inv')") and not calls(pa, "acl_reveal_phone"))
    pa.fill("#rvR", "Move-in coordination with the guard"); pa.click("#rvGo"); time.sleep(.5)
    last = "[...document.querySelectorAll('.modal')].pop()"
    check("number shown after giving a reason, with call button", "9824022222" in pa.evaluate(f"{last}.innerText") and pa.evaluate(f"!!{last}.querySelector(\"a[href^='tel:']\")"))
    pa.evaluate(f"{last}.remove()")
    pid = [x for x in FX["rpc"]["res_admin_flat"][U["admin"]]["people"] if x.get("has_mobile") and x["status"] != "left"][0]["id"]
    pa.evaluate(f"rsPersonForm('{pid}')"); time.sleep(.4)
    check("edit form: number box empty with 'Unchanged (xxxxxx…)'", pa.input_value("#rpM") == "" and "Unchanged (xxxxxx" in pa.get_attribute("#rpM", "placeholder"))
    pa.evaluate(f"rsPersonSave('{pid}', document.querySelector('#rsForm .btn'))"); time.sleep(.6)
    c = calls(pa, "res_admin_person_save"); check("saving keeps the hidden number (sends empty)", c and c[-1][1]["p"]["mobile"] == "", c)
    check("no platform name", "mygate" not in pa.content().lower())
    # ---- block representative (A) ----
    pr = page(b, "rep", (1300, 900)); pr.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3)
    pr.evaluate(REC + f"MOCK.rpcOverride.res_admin_flat=(a)=>a.p_unit&&a.p_unit.startsWith('A')?{FA}:window.__FX.rpc.res_admin_flat[window.__FX.users.rep];0;")
    txt = pr.inner_text("header") + pr.inner_text("#secs")
    check("block rep: Flats & residents shown, no Roles & access, no Accounts", "Flats & residents" in txt and "Accounts" not in txt and not pr.evaluate("SECTIONS_FOR().some(s=>s.tabs.some(t=>t[0]==='admins'))"))
    pr.evaluate("go('rsJoin')"); time.sleep(1); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_requests.png", full_page=True)
    check("banner: represents block A", "You represent block A" in txt)
    check("no approve buttons for another block's requests", pr.evaluate("document.querySelectorAll('button[onclick^=\"jnDecide\"]').length") == 0)
    pr.evaluate("go('rsFlats')"); time.sleep(.8)
    check("no export (Excel hidden) without the export right", not pr.evaluate("[...document.querySelectorAll('button')].some(b=>/Excel/.test(b.textContent)&&b.offsetParent)"))
    pr.evaluate(f"rsOpen('{unit}','people')"); time.sleep(.8)
    check("other block's flat: view only (no edit, no show number)", "✏️ Edit" not in pr.inner_text("#rsDraw") and "👁 Show" not in pr.inner_text("#rsDraw"))
    pr.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove());rsOpen('A-104','people')"); time.sleep(.8); pr.screenshot(path=f"{OUT}/r_flat_own.png")
    check("own block flat: can edit", "Add person" in pr.inner_text("#rsDraw"))
    check("no page errors", not errs, errs[:3])
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(1 for _, c in R if c)}/{len(R)} passed")
