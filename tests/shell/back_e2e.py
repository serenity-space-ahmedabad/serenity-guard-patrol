# Browser E2E: phone back swipe (browser history back) goes one step back inside each app; admin header has the Guards' app link. Mock backend.
import subprocess, sys, time, os
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/back"; PORT = 8897; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
def page(b, who, vw, touch=True):
    ctx = b.new_context(viewport={"width": vw[0], "height": vw[1]}, has_touch=touch, is_mobile=touch)
    pr = ctx.new_page(); pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
def back(pr): pr.evaluate("history.back()"); time.sleep(.8)
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    # ---------- residents ----------
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    url0 = pr.url
    pr.click(".tile.ic:has-text('Groups')"); time.sleep(1)
    check("resident: Groups opened", pr.is_visible("#homeBtn"))
    pr.click(".bdcard:has-text('Morning yoga')"); time.sleep(.6); t1 = pr.inner_text("#app")
    back(pr); t2 = pr.inner_text("#app")
    check("resident: back from a group goes to the group list, still in the app", "Sunday cricket" in t2 and pr.url == url0 and pr.is_visible("#homeBtn"), t2[:200])
    back(pr); check("resident: next back goes to the home screen", not pr.is_visible("#homeBtn") and pr.query_selector(".tile.ic") is not None)
    pr.click(".tile.ic:has-text('Parking')"); time.sleep(1); pr.click("button:has-text('Add a vehicle')"); time.sleep(.4)
    back(pr); check("resident: back from a form goes back one step, not out", pr.url == url0 and pr.is_visible("#homeBtn"))
    back(pr); check("resident: then home", not pr.is_visible("#homeBtn"))
    pr.tap(".tile.ic:has-text('Pets')"); time.sleep(.8); pr.evaluate("openApp('home')"); time.sleep(.5)
    back(pr); time.sleep(.2); toast = pr.evaluate("document.getElementById('toast')?.className+'|'+document.getElementById('toast')?.textContent")
    check("resident: back on home says 'swipe again to close' and stays", "show" in toast and "Swipe back again" in toast and pr.url == url0, toast)
    pr.screenshot(path=f"{OUT}/res_toast.png")
    # pop-up closes first
    pr.evaluate("""(()=>{const m=document.createElement('div');m.className='modal';m.innerHTML='<div class=box>Test <button onclick="this.closest(\\'.modal\\').remove()">Close</button></div>';document.body.appendChild(m);})()""")
    pr.tap(".modal .box"); back(pr)
    check("resident: back closes an open pop-up", pr.query_selector(".modal") is None and pr.url == url0)
    pr.evaluate("""(()=>{const m=document.createElement('div');m.className='modal';m.setAttribute('role','alertdialog');m.id='sosx';m.innerHTML='<div class=box>SOS <button>Close</button></div>';document.body.appendChild(m);})()""")
    pr.tap("#sosx .box"); back(pr); check("resident: SOS / alarm pop-ups are not closed by back", pr.query_selector("#sosx") is not None)
    # ---------- guard ----------
    pg = page(b, "guard", (390, 844)); pg.goto(f"http://localhost:{PORT}/index.html"); time.sleep(3); g0 = pg.url
    pg.evaluate("(typeof GB2!=='undefined'&&GB2&&(GB2.sos||[]).forEach(s=>g2SosSeen.add(s.id)));clearInterval(typeof g2Ring!=='undefined'?g2Ring:0);document.getElementById('g2Sos')?.remove();lang='en';renderHome()"); time.sleep(.5)
    pg.tap(".tile:has-text('Vehicles')"); time.sleep(1); check("guard: Vehicles open", pg.is_visible("#pkQ"))
    back(pg); check("guard: back returns to home tiles", not pg.is_visible("#pkQ") and pg.is_visible(".tile:has-text('Vehicles')") and pg.url == g0)
    pg.tap(".tile:has-text('Attendance')") if pg.query_selector(".tile:has-text('Attendance')") else None; time.sleep(1)
    back(pg); check("guard: back from Attendance returns home", pg.is_visible(".tile:has-text('Vehicles')"))
    # ---------- admin ----------
    pa = page(b, "admin", (390, 844)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); a0 = pa.url
    lk = pa.query_selector("header a[href='index.html']")
    check("admin: Guards' app link in the header (opens the guards' login)", lk is not None and lk.get_attribute("target") == "_blank" and "Guards" in lk.inner_text())
    check("admin: Residents' app link still there", pa.query_selector("header a[href='events.html']") is not None)
    pa.screenshot(path=f"{OUT}/admin_head_phone.png")
    first = pa.evaluate("tab"); pa.evaluate("go('hdList')"); time.sleep(1.2); pa.evaluate("go('mtHome')" ); time.sleep(1.2); third = pa.evaluate("tab")
    pa.tap("header b"); pa.evaluate("modal('<h2>Test</h2><div class=factions><button class=\"btn s\" onclick=\"closeModal()\">Cancel</button></div>')"); time.sleep(.3)
    back(pa); check("admin: back closes the open form first", pa.query_selector(".modal") is None and pa.evaluate("tab") == third)
    back(pa); check("admin: next back goes to the page opened before", pa.evaluate("tab") == "hdList", pa.evaluate("tab"))
    back(pa); check("admin: and again to the first page", pa.evaluate("tab") == first, pa.evaluate("tab")); check("admin: never left the page", pa.url == a0)
    # typing in a search box that redraws the page keeps the focus (keyboard stays open); the search icon stays
    pa.evaluate("go('rsFlats')"); time.sleep(1.5)
    box = "input[aria-label='Search flats']"
    check("flats search: search icon shown", "srchi" in (pa.get_attribute(box, "class") or ""))
    pa.tap(box)
    for ch in "E-90": pa.keyboard.type(ch); time.sleep(.9)
    st = pa.evaluate("(()=>{const a=document.activeElement;return [a&&a.getAttribute('aria-label'),a&&a.value,a&&a.selectionStart]})()")
    check("flats search: still focused after each letter, all letters kept, cursor at the end", st[0] == "Search flats" and st[1] == "E-90" and st[2] == 4, st)
    check("flats search: icon still there after the page redrew", "srchi" in (pa.get_attribute(box, "class") or ""))
    pa.tap("header b"); time.sleep(.3); pa.evaluate("go('rsFlats')"); time.sleep(1.2)
    check("flats search: tapping elsewhere is respected (focus not pulled back)", pa.evaluate("document.activeElement?.getAttribute('aria-label')") != "Search flats")
    # reopening the app starts on the home page
    pa.evaluate("go('mtHome')"); time.sleep(1); pa.reload(); time.sleep(3)
    check("admin: reopening starts on the home page, not the last page", pa.evaluate("tab") == "csHome", pa.evaluate("tab"))
    pr.evaluate("openApp('pets')"); time.sleep(.8); pr.reload(); time.sleep(3)
    check("resident: reopening starts on the home screen", pr.evaluate("APP") == "home" and not pr.is_visible("#homeBtn"), pr.evaluate("APP"))
    pd = page(b, "admin", (1300, 900), touch=False); pd.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pd.screenshot(path=f"{OUT}/admin_head_desk.png", clip={"x":0,"y":0,"width":1300,"height":80})
    check("no page errors", not errs, errs[:3])
    b.close()
finally:
  srv.terminate()
print(f"{sum(1 for _, c in R if c)}/{len(R)} passed")
