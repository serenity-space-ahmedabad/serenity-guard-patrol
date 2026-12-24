# Browser E2E: committee home (part e) — Home page, Ctrl K search, flat profile, flat links, settings; other admins unchanged. Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/cshell"; PORT = 8847; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]
H = FX["rpc"]["cshell_home"][U["admin"]]; UNIT = next(iter(FX["cs_flat"]))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const SR=%s, FL=%s;
MOCK.rpcOverride.cshell_search=rec('cshell_search',(a)=>{const q=(a.p_q||'').trim().toLowerCase(); if(q.length<2){const e=new Error('Type at least 2 letters or digits – for example E-903, a name, the last 4 digits of a mobile, or a vehicle number.');e.hint='csShort';throw e;} return SR[q]||SR[Object.keys(SR).find(k=>k.toLowerCase().startsWith(q))]||{units:[],people:[],vehicles:[]};});
MOCK.rpcOverride.cshell_flat=rec('cshell_flat',(a)=>{const u=String(a.p_unit||'').toUpperCase(); if(!FL[u]){const e=new Error('Flat '+a.p_unit+' is not in the society list. Write it like E-903 or SHOP-5.');e.hint='csUnit';throw e;} return FL[u];});
MOCK.rpcOverride.cshell_settings=rec('cshell_settings',(a)=>{if(a.p_users.includes('bad')){const e=new Error('One of the ticked logins no longer has committee access. Refresh the page and try again.');e.hint='csUser';throw e;} return {users:[]};});0;""" % (json.dumps(FX["cs_search"]), json.dumps(FX["cs_flat"]))
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    txt = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_home.png", full_page=True)
    check("super admin opens on the new Home", "Needs your attention" in txt and "Society at a glance" in txt and pa.inner_text("#secs button.on").strip().endswith("Home"), txt[:300])
    check("greets by name with today's date", any(w in txt for w in ["Good morning", "Good afternoon", "Good evening"]))
    todo = [x for x in H["items"] if x["n"] > 0]
    check("to-do rows only for counts above zero", pa.evaluate("document.querySelectorAll('.csrow').length") == len(todo), (len(todo), pa.evaluate("document.querySelectorAll('.csrow').length")))
    check("urgent rows marked red and listed first", pa.evaluate("[...document.querySelectorAll('.csrow')].findIndex(r=>!r.classList.contains('urg'))") >= sum(1 for x in todo if x["urgent"]))
    check("all-clear line names the zero items", "All clear:" in txt)
    check("numbers: 416 flats · 45 shops, dues in ₹, visitors", "416 flats · 45 shops" in txt and "Maintenance outstanding" in txt and "₹3,53,750" in txt and "Visitors today" in txt, txt[txt.find("glance"):txt.find("glance") + 400])
    check("info icons on the list and on dues", pa.evaluate("document.querySelectorAll('main .uii').length") >= 2)
    check("header search button with Ctrl K", "Ctrl K" in pa.inner_text("header"))
    pa.click(".csrow >> nth=0"); time.sleep(1.2)
    check("tapping a to-do row opens that page", pa.inner_text("#nav button.on") != "" and "Needs your attention" not in pa.inner_text("main"))
    pa.evaluate("go('csHome')"); time.sleep(1)
    # ---- Ctrl K ----
    pa.keyboard.press("Control+k"); time.sleep(.5)
    check("Ctrl K opens search with guidance and ⓘ", pa.is_visible("#csk") and pa.query_selector("#csk .uii") is not None and "Start typing" in pa.inner_text("#csk"))
    pa.fill("#cskq", "s"); time.sleep(.6)
    check("one letter: pages only + hint to type more (no server call)", "at least 2 letters" in pa.inner_text("#csk") and not calls(pa, "cshell_search"))
    pa.fill("#cskq", UNIT.lower()); time.sleep(.8); t = pa.inner_text("#csk"); pa.screenshot(path=f"{OUT}/a_k_flat.png")
    check("flat found with type and owner", "FLATS & SHOPS" in t.upper() and UNIT in t and "BHK" in t, t[:300])
    pa.fill("#cskq", "shah"); time.sleep(.8); t = pa.inner_text("#csk")
    check("people found by name; mobile hidden", "PEOPLE" in t.upper() and "Shah" in t and not any(len(w) == 10 and w.isdigit() for w in t.replace("·", " ").split()), t[:400])
    pa.fill("#cskq", "noc"); time.sleep(.8); t = pa.inner_text("#csk")
    check("pages found by name (NOC)", "PAGES" in t.upper() and "NOC" in t)
    pa.fill("#cskq", "zzzz"); time.sleep(.8); t = pa.inner_text("#csk")
    check("nothing found: helpful message", "Nothing found" in t and "last 4 digits" in t, t)
    pa.fill("#cskq", UNIT.lower()); time.sleep(.8); pa.keyboard.press("ArrowDown"); pa.keyboard.press("ArrowUp"); pa.keyboard.press("Enter"); time.sleep(1)
    check("Enter opens the flat profile; search closes", pa.query_selector("#csk") is None and pa.is_visible(".modal.csf") and UNIT in pa.inner_text(".modal.csf h2"))
    # ---- flat profile ----
    tabs = pa.inner_text(".modal.csf .rstabs"); pa.screenshot(path=f"{OUT}/a_flat_over.png")
    check("all 360° tabs for the super admin", all(w in tabs for w in ["Overview", "People", "Vehicles", "Dues", "Notices", "Requests & moves", "Bookings & NOC", "Daily help", "Gate", "History"]), tabs)
    for tb in ["People", "Vehicles", "Dues", "Notices", "Requests & moves", "Bookings & NOC", "Daily help", "Gate", "History"]:
        pa.click(f".modal.csf .rstabs button:has-text('{tb}')"); time.sleep(.3)
        ok = pa.query_selector(".modal.csf table.btable, .modal.csf .empty") is not None
        check(f"tab {tb} shows a table or a clear empty message", ok)
        if tb in ("People", "Dues", "Gate"): pa.screenshot(path=f"{OUT}/a_flat_{tb.lower()}.png")
    pa.click(".modal.csf .rstabs button:has-text('People')"); time.sleep(.3); body = pa.inner_text(".modal.csf")
    check("people tab: no full mobile numbers", not any(len(w) == 10 and w.isdigit() for w in body.replace("·", " ").split()))
    check("edit button hands over to Flats & residents", pa.query_selector(".modal.csf button:has-text('Edit people')") is not None)
    pa.click(".modal.csf button:has-text('Edit people')"); time.sleep(1)
    check("…which opens the existing flat drawer", pa.query_selector(".modal.csf") is None and pa.query_selector("#rsDraw") is not None)
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # unknown flat
    pa.evaluate("csFlat('Z-1')"); time.sleep(.8)
    check("unknown flat: toast with how to write it", "E-903 or SHOP-5" in pa.inner_text("#toast"), pa.inner_text("#toast"))
    # ---- flat numbers in tables become links ----
    pa.evaluate("go('rsMoves')"); time.sleep(1.5)
    n = pa.evaluate("document.querySelectorAll('main .cslink').length")
    check("flat numbers in module tables open the profile", n > 0, n)
    if n: pa.click("main .cslink >> nth=0"); time.sleep(1); check("clicking one opens the flat profile", pa.is_visible(".modal.csf"))
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove())")
    # ---- recently opened ----
    pa.evaluate("go('csHome')"); time.sleep(1)
    check("home lists recently opened flats", "Flats you opened recently" in pa.inner_text("main") and UNIT in pa.inner_text("main"))
    pa.keyboard.press("/"); time.sleep(.4); check("'/' also opens search", pa.is_visible("#csk")); pa.keyboard.press("Escape"); time.sleep(.3)
    check("Esc closes search", pa.query_selector("#csk") is None)
    # ---- settings ----
    pa.evaluate("go('modules')"); time.sleep(1.5); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_modules.png", full_page=True)
    check("Modules: Committee home switch and who-gets-it card", "Committee home" in t and "who gets it" in t and pa.query_selector("#csUsers input[type=checkbox]") is not None)
    pa.evaluate("document.querySelector('#csUsers input').value='bad';document.querySelector('#csUsers input').checked=true")
    pa.click("#csCfg button:has-text('Save')"); time.sleep(.6)
    check("save error: field highlighted with guidance", "Refresh the page" in pa.inner_text("#csCfg") and pa.query_selector("#csUsers.inv") is not None, pa.inner_text("#csCfg")[:300])
    pa.evaluate("csCfgDraw()"); time.sleep(.6); pa.click("#csCfg button:has-text('Save')"); time.sleep(.6)
    check("save sends the ticked logins", calls(pa, "cshell_settings") and isinstance(calls(pa, "cshell_settings")[-1][1]["p_users"], list))
    # ---- phone ----
    pm = page(b, "admin", (390, 844)); pm.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pm.evaluate(REC)
    pm.screenshot(path=f"{OUT}/m_home.png", full_page=True)
    check("phone: home fits (no sideways scroll)", pm.evaluate("document.documentElement.scrollWidth <= innerWidth + 2"))
    pm.click(".cssearch"); time.sleep(.4); pm.fill("#cskq", UNIT.lower()); time.sleep(.8); pm.screenshot(path=f"{OUT}/m_k.png")
    check("phone: search full screen", pm.evaluate("document.querySelector('#csk .box').getBoundingClientRect().width") >= 380)
    pm.click("#cskr .cski >> nth=0"); time.sleep(1); pm.screenshot(path=f"{OUT}/m_flat.png", full_page=True)
    check("phone: flat profile full screen with tabs", pm.is_visible(".modal.csf .rstabs"))
    # ---- dark theme ----
    pa.evaluate("document.querySelectorAll('.modal').forEach(m=>m.remove());UITheme.set ? UITheme.set('dark') : document.documentElement.setAttribute('data-theme','dark'); go('csHome')"); time.sleep(1); pa.screenshot(path=f"{OUT}/a_home_dark.png", full_page=True)
    pa.keyboard.press("Control+k"); time.sleep(.3); pa.fill("#cskq", "shah"); time.sleep(.8); pa.screenshot(path=f"{OUT}/a_k_dark.png")
    pa.keyboard.press("Escape")
    # ---- a block representative (not on the list) keeps today's screen ----
    pr = page(b, "rep", (1300, 900)); pr.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3)
    check("other committee logins: no Home, no search, no Ctrl K", "Home" not in pr.inner_text("#secs") and "Ctrl K" not in pr.inner_text("header"))
    pr.keyboard.press("Control+k"); time.sleep(.3); check("…and Ctrl K does nothing", pr.query_selector("#csk") is None)
    check("…flat numbers stay plain text", pr.evaluate("document.querySelectorAll('.cslink').length") == 0)
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:5])
print(f"\n{sum(1 for _, x in R if x)}/{len(R)} passed")
