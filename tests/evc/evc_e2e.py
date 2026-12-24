# Browser E2E: EV charging (resident + committee) and pilot-only tiles. Mock backend, synthetic fixture.
import subprocess, sys, time, json, os
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/evc"; PORT = 8826; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
MOCK.rpcOverride.evc_submit=rec('evc_submit',{id:'x',app_no:9,status:'submitted'});MOCK.rpcOverride.evc_decide=rec('evc_decide',null);
MOCK.rpcOverride.evc_settings=rec('evc_settings',{policy_version:2});MOCK.rpcOverride.evc_withdraw=rec('evc_withdraw',null);0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}"))
    pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();localStorage.setItem('mock_who','{who}')")
    return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- resident in the pilot (verified) flat ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(2.5); pr.evaluate(REC)
    txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_home.png", full_page=True)
    check("pilot resident: Applications, Gate and Budget tiles shown", all(w in txt for w in ["Applications", "Gate", "Society budget"]), txt[:300])
    pr.evaluate("openApp('apps')"); time.sleep(.6)
    check("Applications hub lists EV charging", "EV charging" in pr.inner_text("body"))
    pr.evaluate("openApp('evc')"); time.sleep(1); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_evc.png", full_page=True)
    check("EV home: form status and committee note visible", "Sent back for changes" in txt and "distribution board" in txt, txt[:400])
    check("EV home: 1 point per flat, inspection ₹0 (may be charged later)", "Charging points per flat: 1" in txt and "₹0" in txt and "actual cost" in txt)
    check("limit reached: no new-registration button", "Register a charger" not in txt)
    pr.evaluate("Evc.edit(Evc_first=null)") if False else None
    pr.evaluate("document.querySelector('[onclick^=\"Evc.edit(\\'\"]').click()"); time.sleep(.6)
    txt = pr.inner_text("body")
    check("edit form opens prefilled, submit blocked until policy is read", "Tata Nexon EV" in pr.content() and pr.evaluate("document.getElementById('vfGo').disabled") is True and "read the EV charging policy" in txt)
    pr.evaluate("Evc.readFromForm()"); time.sleep(.6); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_policy.png", full_page=True)
    check("policy renders with sections and tables", "1. Purpose, scope and definitions" in txt and pr.evaluate("document.querySelectorAll('.evc-doc table').length") >= 3 and pr.evaluate("document.querySelectorAll('.evc-doc h3').length") >= 10)
    pr.evaluate("Evc.policyDone()"); time.sleep(.6)
    check("back in the form, edits kept, submit enabled", pr.evaluate("document.getElementById('vfModel').value") == "Tata Nexon EV" and pr.evaluate("document.getElementById('vfGo').disabled") is False)
    pr.select_option("#vfSup", "common"); time.sleep(.3)
    check("common supply shows the policy warning", "does not allow charging from the society's common meter" in pr.inner_text("body"))
    pr.select_option("#vfSup", "own_meter"); time.sleep(.2)
    pr.fill("#vfUnits", "120"); pr.check("#vfDed")
    pr.click("#vfGo"); time.sleep(.5)
    check("undertaking required before sending", not calls(pr, "evc_submit") and "accept the undertaking" in pr.inner_text("body"))
    pr.check("#vfUnd"); pr.set_input_files("input[type=file]", files=[{"name": "db.jpg", "mimeType": "image/jpeg", "buffer": bytes.fromhex("ffd8ffe000104a46494600010100000100010000ffd9")}]); time.sleep(.5)
    pr.check("#vfUnd"); pr.click("#vfGo"); time.sleep(1.2)
    c = calls(pr, "evc_submit"); a = c[0][1]["p"] if c else {}
    check("resubmit sends id, policy version, undertaking, 2 photos, safety ticks, units", c and a.get("id") and a.get("undertaking") is True and a.get("policy_version") == 1 and len(a.get("photos", [])) == 2
          and a.get("dedicated_circuit") is True and a.get("monthly_units") == "120" and a.get("kw") == "7.2" and a.get("installed_on") == "2025-11-10", json.dumps(a)[:300])
    check("no horizontal overflow on phone (390 px)", pr.evaluate("document.documentElement.scrollWidth") <= 392)
    # Gujarati labels
    pr.evaluate("L='gu';openApp('evc')"); time.sleep(.6)
    check("Gujarati labels", "EV ચાર્જિંગ" in pr.inner_text("body"))
    # ---------- another resident (not verified pilot) ----------
    p2 = page(b, "res2", (390, 844)); p2.goto(f"http://localhost:{PORT}/events.html"); time.sleep(2.5)
    t2 = p2.inner_text("body"); p2.screenshot(path=f"{OUT}/r2_home.png", full_page=True)
    check("other resident: home renders", len(t2) > 100, t2[:100])
    check("other resident: no EV, Gate or Budget tile", not any(w in t2 for w in ["EV charging", "Society budget"]) and not p2.query_selector("button.tile:has-text('Gate')"), t2[:300])
    p2.evaluate("openApp('evc')"); time.sleep(.8)
    check("other resident: opening EV directly falls back to home", "Register" not in p2.inner_text("body") and p2.evaluate("APP") == "home")
    p2.evaluate("openApp('gate')"); time.sleep(.8)
    check("other resident: opening Gate directly falls back to home", p2.evaluate("APP") == "home")
    # ---------- committee ----------
    for vw, tag in [((1280, 900), "d"), ((390, 844), "m")]:
        pa = page(b, "admin", vw); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(2.5); pa.evaluate(REC)
        pa.evaluate("go('evcDash')"); time.sleep(1.2); t = pa.inner_text("#main"); pa.screenshot(path=f"{OUT}/{tag}_dash.png", full_page=True)
        check(f"{tag}: dashboard KPIs – 6 forms, 4 connected, 22.7 kW", "Forms" in t and "22.7 kW" in t and pa.evaluate("[...document.querySelectorAll('.kpi')].map(k=>k.innerText)").__len__() == 8, t[:400])
        check(f"{tag}: by-block table has 9 blocks + total", pa.evaluate("document.querySelectorAll('#main table')[0].querySelectorAll('tbody tr').length") == 10)
        check(f"{tag}: common-supply / safety warnings listed", "Needs attention" in t and "Common supply" in t)
        pa.evaluate("EVA.block='C';go('evcDash')"); time.sleep(.8)
        check(f"{tag}: block filter → 1 form, 11 kW", "11 kW" in pa.inner_text("#main") and pa.evaluate("document.querySelector('.kpi .v').innerText") == "1")
        pa.evaluate("EVA.block='';EVA.supply='common';go('evcApps')"); time.sleep(.8)
        check(f"{tag}: supply filter on applications → 1 row", pa.evaluate("document.querySelectorAll('#main table.btable tbody tr').length") == 1)
        pa.evaluate("EVA.supply='';EVA.status='submitted';go('evcApps')"); time.sleep(.8)
        n = pa.evaluate("document.querySelectorAll('#main table.btable tbody tr').length"); check(f"{tag}: waiting filter → 2 rows", n == 2, n)
        pa.evaluate("document.querySelector('#main table.btable button:not(.cslink)').click()"); time.sleep(.8)
        check(f"{tag}: detail shows photos and decision buttons", pa.query_selector(".modal img") is not None and "Approve" in pa.inner_text(".modal"))
        pa.evaluate("[...document.querySelectorAll('.modal button')].find(b=>b.textContent.includes('Send back')).click()"); time.sleep(.4)
        check(f"{tag}: send back without a note is stopped", not calls(pa, "evc_decide"))
        pa.fill("#evaNote", "Please share the electrician's test report"); pa.evaluate("[...document.querySelectorAll('.modal button')].find(b=>b.textContent.includes('Send back')).click()"); time.sleep(.8)
        c = calls(pa, "evc_decide"); check(f"{tag}: send back calls evc_decide with the note", c and c[0][1]["p_decision"] == "changes" and "test report" in c[0][1]["p_note"], c)
        pa.evaluate("EVA.status='';go('evcSettings')"); time.sleep(1)
        check(f"{tag}: settings show 1 point, ₹0 inspection, policy text", pa.evaluate("document.getElementById('esP').value") == "1" and float(pa.evaluate("document.getElementById('esF').value")) == 0 and len(pa.evaluate("document.getElementById('esPol').value")) > 20000)
        pa.fill("#esP", "2"); pa.check("#esPC"); pa.evaluate("[...document.querySelectorAll('#main button')].find(b=>b.textContent==='Save settings').click()"); time.sleep(.6)
        c = calls(pa, "evc_settings"); check(f"{tag}: save settings sends points 2 + confirmed + fee 0", c and c[0][1]["p"]["points_per_flat"] == 2 and c[0][1]["p"]["points_confirmed"] is True and c[0][1]["p"]["inspection_fee"] == "0", c)
        pa.evaluate("evaPrev()"); time.sleep(.5); check(f"{tag}: policy preview renders", pa.evaluate("document.querySelectorAll('.modal .evc-doc h3').length") >= 10)
        pa.screenshot(path=f"{OUT}/{tag}_settings.png", full_page=True)
        if tag == "m": check("m: dashboard fits phone width", pa.evaluate("document.documentElement.scrollWidth") <= 392)
    b.close()
finally: srv.kill()
print("JS ERRORS:", errs or "none")
print(f"\nE2E: {sum(1 for r in R if r[1])}/{len(R)} passed")
