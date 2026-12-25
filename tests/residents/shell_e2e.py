# Browser E2E: residents' app layout (pilot), notification inbox, profile, alerts; non-pilot home unchanged; admin switch. Mock backend, synthetic fixture.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/shell"; PORT = 8846; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
FX = json.load(open("/home/claude/uitest/fixture.json")); U = FX["users"]
H = FX["rpc"]["shell_home"][U["res"]]
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
MOCK.rpcOverride.notif_pref_set=rec('notif_pref_set',(a)=>({[a.p_module]:a.p_push}));MOCK.rpcOverride.inbox_read=rec('inbox_read',1);0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    pr.evaluate("openApp('home')"); time.sleep(1); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_home.png", full_page=True)
    bar = pr.inner_text("#navIn")
    check("bottom bar: Home · Gate · Pay · Bookings · More", all(w in bar for w in ["Home", "Gate", "Pay", "Bookings", "More"]) and pr.is_visible("#nav"), bar)
    check("needs you: visitors, approvals, notice, dues", pr.query_selector(".shsrow[aria-label='Needs you']") is not None and all(w in txt for w in ["2 visitor(s) waiting at the gate", "2 member request(s) to approve", "1 new notice(s)"]) and ("Maintenance dues ₹2,500" in txt or "Maintenance due ₹3,050" in txt), txt[:900])   # app ledger replaces the statement figure for pilot flats
    check("today's daily help with in-time and 'inside now'", pr.query_selector(".shsrow[aria-label=\"Today's daily help\"]") is not None and "Kali Bahan" in txt and "inside now" in txt and "Not come yet" in txt)
    check("quick actions: Pre-approve, Pay, Book, Raise a complaint (Helpdesk pilot)", all(w in txt for w in ["Pre-approve a guest", "Raise a complaint"]) and pr.query_selector(".shsrow[aria-label='Quick actions'] .shchip.q") is not None)
    check("compact strip: needs / help / quick fit in under 200 px", pr.evaluate("document.querySelector('.shstrip').getBoundingClientRect().height") < 200, pr.evaluate("document.querySelector('.shstrip').getBoundingClientRect().height"))
    check("services tiles still there", pr.evaluate("document.querySelectorAll('.tile').length") >= 6)
    check("bell shows unread count", f"🔔 {H['inbox_unread']}" in pr.inner_text(".hello"))
    pr.click("button.shchip:has-text('member request')"); time.sleep(.6); check("tapping a need opens it (My flat)", "Approve members of your flat" in pr.inner_text("body"))
    pr.evaluate("openApp('pay')"); time.sleep(.6); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_pay.png", full_page=True)
    check("Pay: maintenance dues (statement, or app ledger for pilot flats) with ⓘ, and event / meal payments", "Maintenance – E-504" in txt and ("₹2,500" in txt or "3,050" in txt) and "Event fees and meal passes" in txt and pr.query_selector(".uii") is not None, txt[:500])
    check("Pay tab marked in the bar", "on" in (pr.get_attribute("#navIn button:nth-child(3)", "class") or ""))
    pr.evaluate("openApp('bookings')"); time.sleep(.6); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_book.png", full_page=True)
    check("Bookings: meal passes, event registrations (and modules switched on)", "Meal passes" in txt and "Event registrations" in txt)
    pr.evaluate("openApp('more')"); time.sleep(.6); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_more.png", full_page=True)
    check("More: profile, notifications, alerts per module, language, theme, log out", all(w in txt for w in ["My profile", "Notifications", "Phone alerts", "always on", "Language", "Log out"]))
    check("saved preference shown (committee roles off)", pr.evaluate("!document.querySelector('input[aria-label*=\"Committee roles\"]').checked"))
    pr.uncheck("input[aria-label*='Notices']"); time.sleep(.5)
    c = calls(pr, "notif_pref_set"); check("switching off notice alerts saves it", c and c[-1][1] == {"p_module": "notices", "p_push": False}, c)
    check("gate alerts have no switch", pr.query_selector("input[aria-label*='Gate']") is None)
    pr.evaluate("openApp('inbox')"); time.sleep(.8); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_inbox.png", full_page=True)
    check("inbox: messages with module icons, unread marks, filters", "Rent agreement ending" in txt and "Visitor at the gate" in txt and pr.evaluate("document.querySelectorAll('.shmsg.unread').length") >= 1 and "Mark all read" in txt)
    check("inbox: kept-days note", "kept for 90 days" in txt)
    pr.click(".shmsg.unread:has-text('Rent agreement ending')"); time.sleep(.6)
    check("tapping marks read and opens My flat", calls(pr, "inbox_read") and "My flat" in pr.inner_text("body"))
    pr.evaluate("openApp('profile')"); time.sleep(.8); txt = pr.inner_text("body"); pr.screenshot(path=f"{OUT}/r_profile.png", full_page=True)
    check("profile: me, people, vehicles, emergency (numbers hidden)", all(w in txt for w in ["Me", "People in E-504", "Vehicles", "GJ01AB1234", "Emergency contacts", "xxxxxx"]) and "ask the committee" in txt, txt[:700])
    # flat switcher
    two = dict(H); two["units"] = H["units"] + [dict(H["units"][0], unit="A-101", role="tenant", visitors=0, approvals=None, notices=0, dues=0, help=[])]
    pr.evaluate(f"MOCK.rpcOverride.shell_home=()=>({json.dumps(two)});Shell.load().then(()=>openApp('home'))"); time.sleep(1)
    check("several flats: switcher in the header", "E-504 ▾" in pr.inner_text(".hello"))
    pr.click(".hello .chipbtn"); time.sleep(.3); pr.click(".modal button:has-text('A-101')"); time.sleep(.6)
    check("switching to A-101 changes the needs card and is remembered", "A-101 ▾" in pr.inner_text(".hello") and "visitor(s) waiting" not in pr.inner_text("body") and pr.evaluate("localStorage.getItem('res_unit')") == "A-101")
    pr.evaluate("localStorage.setItem('res_unit','E-504');L='gu';localStorage.setItem('ev_lang','gu');openApp('home')"); time.sleep(.6); pr.screenshot(path=f"{OUT}/r_home_gu.png", full_page=True)
    check("Gujarati bar and needs card", all(w in pr.inner_text("body") for w in ["હોમ", "ચુકવણી", "બુકિંગ"]) and pr.query_selector(".shsrow .shchip") is not None)
    check("no platform name", "mygate" not in pr.content().lower())
    # ---- a resident outside the pilot: today's home, only the four event tiles ----
    p2 = page(b, "res2", (390, 844)); p2.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); p2.evaluate("openApp('home')"); time.sleep(1); p2.screenshot(path=f"{OUT}/r2_home.png", full_page=True)
    tiles = p2.evaluate("[...document.querySelectorAll('.tile .tn')].map(x=>x.textContent)")
    check("outside the pilot: no bottom bar, no needs card", not p2.is_visible("#nav") and "Needs you" not in p2.inner_text("body"))
    base = [t for t in tiles if t not in ("Notice board", "Documents", "Helpdesk", "Gate")]   # res2 is the Secretary: the committee is in the notice board / documents pilot (25-Dec decision)
    check("outside the pilot: only Events, Meal Pass, Dates, Scoreboard (+ notice board / documents for committee)", len(base) == 4 and all(any(w in t for t in base) for w in ["Sports", "Meal", "Dates", "Score"]), tiles)
    # ---- admin: switch and pilot ----
    pa = page(b, "admin", (1300, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC + "MOCK.rpcOverride.shell_settings=rec('shell_settings',{});0;")
    pa.evaluate("go('modules')"); time.sleep(1.2); txt = pa.inner_text("body"); pa.screenshot(path=f"{OUT}/a_modules.png", full_page=True)
    check("admin: App layout switch and pilot / inbox card", "📱 App layout" in txt and "Pilot flats" in txt and "Keep notifications" in txt)
    pa.fill("#shPi", "E504"); pa.evaluate("shCfgSave()"); time.sleep(.4)
    check("pilot flats checked with guidance", "Write flats like E-903" in pa.inner_text("#shCfg") and not calls(pa, "shell_settings"))
    pa.fill("#shPi", "E-504, A-101"); pa.fill("#shDy", "120"); pa.evaluate("shCfgSave()"); time.sleep(.5)
    c = calls(pa, "shell_settings"); check("saved", c and c[-1][1]["p"] == {"pilot_flats": ["E-504", "A-101"], "retention_days": 120}, c)
    check("no page errors", not errs, errs[:3])
    b.close()
finally:
    srv.terminate()
print(f"\n{sum(1 for _, c in R if c)}/{len(R)} passed")
