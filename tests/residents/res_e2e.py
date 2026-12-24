# Browser E2E: Flats & residents (committee). Mock backend, synthetic fixture.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/residents"; PORT = 8837; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
for (const n of ['res_admin_unit_save','res_admin_person_leave','res_admin_tenancy_end','res_admin_vehicle_remove','res_admin_emergency_save','res_admin_issue_done']) MOCK.rpcOverride[n]=rec(n,null);
MOCK.rpcOverride.res_admin_person_save=rec('res_admin_person_save',{id:'p9'});MOCK.rpcOverride.res_admin_tenancy_save=rec('res_admin_tenancy_save',{id:'t9'});
MOCK.rpcOverride.res_admin_vehicle_save=rec('res_admin_vehicle_save',(a)=>a.p.number==='GJ05ZZ9999'?(()=>{const e=new Error('Vehicle GJ05ZZ9999 is already registered to C-301.');e.hint='rsVDup';throw e;})():{id:'v9',number:a.p.number});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept("Sold") if d.type == "prompt" else d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    unit = pa.evaluate("window.__FX.rpc.res_admin_flat[window.__FX.users.admin].unit")
    pa.evaluate("go('rsFlats')"); time.sleep(1); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_flats.png", full_page=True)
    check("flats: KPIs incl. 461 units and 45 shops", "461" in txt and "45 shops" in txt and "Merge items to check" in txt, txt[:500])
    check("result count and paging (50 per page)", "461 of 461 units" in txt and "Page 1 of 10" in txt and pa.evaluate("document.querySelectorAll('.btable tbody tr').length") == 50)
    pa.evaluate("RS.ty='Shop';RS.page=0;go('rsFlats')"); time.sleep(.5)
    check("filter chip Shops: 45 shops", "45 of 461 units" in pa.inner_text("body") and pa.evaluate("[...document.querySelectorAll('.btable tbody tr td:first-child b')].every(b=>b.textContent.startsWith('SHOP-'))"))
    pa.evaluate("RS.ty='';RS.st='renovation';go('rsFlats')"); time.sleep(.5)
    check("status filter: B-202 under renovation", "B-202" in pa.inner_text(".btable") and "1 of 461" in pa.inner_text("body"))
    pa.evaluate("RS.st='';RS.jn='joined';go('rsFlats')"); time.sleep(.4); n = pa.evaluate("document.querySelectorAll('.btable tbody tr').length")
    check("joined filter", n >= 1 and unit in pa.inner_text(".btable"))
    pa.evaluate("RS.jn='';RS.q='%s';go('rsFlats')" % unit); time.sleep(.5)
    check("search by flat", pa.evaluate("document.querySelectorAll('.btable tbody tr').length") == 1)
    pa.evaluate("RS.q='';RS.sort='owner';RS.dir=1;go('rsFlats')"); time.sleep(.4)
    check("sortable columns (owner)", "▲" in pa.inner_text("thead"))
    pa.evaluate("RS.sort='unit';go('rsFlats')"); time.sleep(.3)
    check("no platform name", "mygate" not in pa.content().lower())
    # flat profile drawer
    pa.evaluate(f"rsOpen('{unit}')"); time.sleep(.8); txt = pa.inner_text("#rsDraw"); pa.screenshot(path=f"{OUT}/a_flat.png")
    check("drawer: breadcrumb, tabs, people with roles and joined status", "Flats & residents ›" in txt and all(w in txt for w in ["People", "Tenancy", "Vehicles", "Emergency", "History", "Primary", "Joined", "Not yet joined"]), txt[:700])
    check("linked modules shown on a person", pa.query_selector(".rslinks") is not None and "App login" in txt)
    pa.evaluate("rsPersonForm('')"); time.sleep(.3); pa.evaluate("rsPersonSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.3); txt = pa.inner_text("#rsForm"); pa.screenshot(path=f"{OUT}/a_person_err.png")
    check("add person: name, role, relation, mobile errors with count", all(w in txt for w in ["full name", "owner, tenant or family", "relation", "10-digit mobile"]) and "correct the 4 field" in txt and not calls(pa, "res_admin_person_save"), txt[:600])
    pa.fill("#rpN", "Krisha Shah"); pa.select_option("#rpRo", "family"); pa.fill("#rpRe", "Daughter"); pa.fill("#rpM", "98240 12345"); pa.check("#rpPr"); pa.evaluate("rsPersonSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.3)
    check("primary only for owner", "Only an owner can be the primary" in pa.inner_text("#rsForm") and not calls(pa, "res_admin_person_save"))
    pa.uncheck("#rpPr"); pa.fill("#rpE", "krisha@"); pa.evaluate("rsPersonSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.3)
    check("email checked", "check the email" in pa.inner_text("#rsForm"))
    pa.fill("#rpE", "krisha@gmail.com"); pa.evaluate("rsPersonSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.6)
    c = calls(pa, "res_admin_person_save"); q_ = c[-1][1]["p"] if c else {}
    check("person saved with cleaned mobile", c and q_["mobile"] == "9824012345" and q_["role"] == "family" and q_["unit"] == unit, q_)
    # tenancy
    pa.evaluate("RS.tabp='tenancy';rsDraw()"); time.sleep(.3); txt = pa.inner_text("#rsDraw")
    check("tenancy tab: agreement with ends-soon and missing documents flagged", "Ends soon" in txt and "No agreement uploaded" in txt and "No police verification" in txt, txt[:700])
    pa.evaluate("rsTenForm('')"); time.sleep(.3); pa.evaluate("document.querySelectorAll('.rtT').forEach(x=>x.checked=false)"); pa.fill("#rtS", "2026-12-01"); pa.fill("#rtE", "2026-11-01")
    pa.evaluate("rsTenSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.3); txt = pa.inner_text("#rsForm")
    check("tenancy: tenant needed and end after start", "at least one tenant" in txt and "end date must be after" in txt and not calls(pa, "res_admin_tenancy_save"), txt[:500])
    pa.evaluate("document.querySelectorAll('.rtT').forEach(x=>x.checked=true)"); pa.fill("#rtE", "2027-11-30"); pa.fill("#rtR", "14000")
    pa.set_input_files("#rtA", files=[{"name": "agreement.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4"}]); pa.evaluate("rsTenSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.6)
    c = calls(pa, "res_admin_tenancy_save"); q_ = c[-1][1]["p"] if c else {}
    check("tenancy saved with upload", c and q_["end_on"] == "2027-11-30" and q_["agreement_path"] and len(q_["tenants"]) >= 1, q_)
    # vehicles
    pa.evaluate("RS.tabp='vehicles';rsDraw()"); time.sleep(.3)
    check("vehicles listed", "GJ01AB1234" in pa.inner_text("#rsDraw"))
    pa.evaluate("rsVehForm('')"); time.sleep(.3); pa.select_option("#rvT", "car"); pa.fill("#rvN", "GJ AB 12"); pa.evaluate("rsVehSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.3)
    check("vehicle number format explained", "like GJ01AB1234" in pa.inner_text("#rsForm") and not calls(pa, "res_admin_vehicle_save"))
    pa.fill("#rvN", "gj05 zz 9999"); pa.evaluate("rsVehSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.5)
    check("duplicate from server shown on the number field", "already registered to C-301" in pa.inner_text("#rsForm") and pa.evaluate("document.getElementById('rvN').classList.contains('inv')"))
    pa.fill("#rvN", "GJ05ZZ1111"); pa.evaluate("rsVehSave('', document.querySelector('#rsForm .btn'))"); time.sleep(.5)
    check("vehicle saved", calls(pa, "res_admin_vehicle_save")[-1][1]["p"]["number"] == "GJ05ZZ1111")
    pa.evaluate("RS.tabp='vehicles';rsDraw()"); time.sleep(.3); vid = pa.evaluate("RS.cur.vehicles[0].id")
    pa.evaluate(f"rsVehDel('{vid}','X')"); time.sleep(.5)
    check("remove vehicle asks reason", calls(pa, "res_admin_vehicle_remove") and calls(pa, "res_admin_vehicle_remove")[-1][1]["p_reason"] == "Sold")
    # emergency
    pa.evaluate("RS.tabp='emergency';rsDraw()"); time.sleep(.3); pa.fill("#reN2", "Dr Mehta"); pa.evaluate("rsEmSave(document.querySelector('#rsBody button[onclick^=rsEmSave]'))"); time.sleep(.3)
    check("emergency: incomplete line explained", "Contact 2: please give the name, the relation and a 10-digit mobile" in pa.inner_text("#rsBody") and not calls(pa, "res_admin_emergency_save"))
    pa.fill("#reR2", "Doctor"); pa.fill("#reM2", "9824000002"); pa.evaluate("rsEmSave(document.querySelector('#rsBody button[onclick^=rsEmSave]'))"); time.sleep(.5)
    c = calls(pa, "res_admin_emergency_save"); check("emergency saved (2 contacts)", c and len(c[-1][1]["p_list"]) == 2, c)
    # move out + status with undo
    pa.evaluate("RS.tabp='people';rsDraw()"); time.sleep(.3); pid = pa.evaluate("RS.cur.people.find(p=>p.role==='family').id")
    pa.evaluate(f"rsLeaveForm('{pid}')"); time.sleep(.2); pa.evaluate(f"rsLeave('{pid}', document.querySelector('#rsForm .btn'))"); time.sleep(.3)
    check("move-out needs reason", "reason (at least 5 letters)" in pa.inner_text("#rsForm") and not calls(pa, "res_admin_person_leave"))
    pa.fill("#rlR", "Moved to Pune for studies"); pa.evaluate(f"rsLeave('{pid}', document.querySelector('#rsForm .btn'))"); time.sleep(.5)
    check("move-out saved after confirm", calls(pa, "res_admin_person_leave"))
    prev = pa.evaluate("RS.cur.status"); pa.select_option("#rsDraw select", "vacant"); time.sleep(.6)
    check("status change shows undo toast", pa.query_selector(".undotoast") is not None)
    pa.click(".undotoast button"); time.sleep(.5)
    st = [c[1]["p"]["status"] for c in calls(pa, "res_admin_unit_save")]
    check("undo restores the previous status", st[-2:] == ["vacant", prev], st)
    pa.evaluate("RS.tabp='history';rsDraw()"); time.sleep(.3)
    check("history tab with log", "tenancy added" in pa.inner_text("#rsDraw") or "vehicle added" in pa.inner_text("#rsDraw"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    for v, w in [("rsTen", "Rent agreements"), ("rsVeh", "vehicles"), ("rsMerge", "Merge report")]:
        pa.evaluate(f"go('{v}')"); time.sleep(.8); check(f"{v} renders", w in pa.inner_text("body")); pa.screenshot(path=f"{OUT}/a_{v}.png", full_page=True)
    pa.evaluate("go('rsMerge')"); time.sleep(.6)
    check("merge report: counts and items to check", "People recorded" in pa.inner_text("body") and "Not yet joined" in pa.inner_text("body") and "To check" in pa.inner_text("body"))
    pa.evaluate("RS.vq='GJ01AB';go('rsVeh')"); time.sleep(.5)
    check("vehicle search", "GJ01AB1234" in pa.inner_text("body") and "GJ01XY4321" not in pa.inner_text(".btable"))
    # phone layout: drawer full screen, touch targets
    pm = page(b, "admin", (390, 844)); pm.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3)
    pm.evaluate(f"go('rsFlats');setTimeout(()=>rsOpen('{unit}'),600)"); time.sleep(1.8); pm.screenshot(path=f"{OUT}/m_flat.png")
    w = pm.evaluate("document.querySelector('.modal.rsd .box')?.getBoundingClientRect().width")
    check("phone: flat profile is full screen", w and w >= 385, w)
    check("phone: tab buttons at least 44 px tall", pm.evaluate("[...document.querySelectorAll('.rstabs button')].every(b=>b.getBoundingClientRect().height>=44)"))
    check("no page errors", not errs, errs[:5])
finally:
    srv.terminate()
print(f"\n{sum(1 for _, c in R if c)}/{len(R)} passed")
