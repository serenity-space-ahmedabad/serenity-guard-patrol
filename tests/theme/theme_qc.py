# Glass theme QC: opens every admin tab and every residents' screen (mobile + desktop) on the mock site,
# and checks for JS errors, failed loads, sideways scrolling, dark-on-dark text, leftover white panels, fonts, pilot gating.
import json, subprocess, sys, time, os
from playwright.sync_api import sync_playwright
SITE = "/home/claude/uitest/site"; PORT = 8841; OUT = "/home/claude/uitest/themeqc"; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", SITE], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
P = F = 0; probs = []
def check(name, ok, info=""):
    global P, F
    if ok: P += 1
    else: F += 1; probs.append(f"FAIL {name} {str(info)[:300]}")
SCAN = """(theme) => {
  const lum = (c) => { const m = c.match(/[\\d.]+/g); if (!m) return [1,0]; const [r,g,b,a] = m.map(Number); return [(0.2126*r+0.7152*g+0.0722*b)/255, a===undefined?1:a]; };
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width>0 && r.height>0 && s.visibility!=='hidden' && s.display!=='none' && +s.opacity>0.05; };
  const dark = [], white = [];
  for (const e of document.querySelectorAll('#main *, main *, .modal *')) {
    if (!vis(e)) continue; const s = getComputedStyle(e);
    const own = [...e.childNodes].some(n => n.nodeType===3 && n.textContent.trim().length>1);
    if (own && !e.closest('svg,canvas,.qr,img,[data-light]')) { const [l] = lum(s.color);
        let p = e, bl = null; while (p) { const [L,a] = lum(getComputedStyle(p).backgroundColor); const bi = getComputedStyle(p).backgroundImage; if (a > 0.5) { bl = L; break; } if (bi && bi !== 'none' && bi.startsWith('linear') && p !== document.body && p !== document.documentElement) { const cs = bi.match(/rgba?\\([^)]*\\)/g) || []; const v = cs.map(lum).filter(([,a]) => a > 0.35); if (v.length) { bl = v.reduce((t,[L]) => t + L, 0) / v.length; break; } } p = p.parentElement; }
        if (theme === 'dark' && l < 0.28 && (bl === null || bl < 0.5)) dark.push((e.className||e.tagName)+': '+e.textContent.trim().slice(0,40));
        if (theme === 'light' && l > 0.82 && (bl === null || bl > 0.75)) dark.push((e.className||e.tagName)+': '+e.textContent.trim().slice(0,40)); }
    const [bl, ba] = lum(s.backgroundColor); const r = e.getBoundingClientRect();
    if (theme === 'dark' && bl > 0.85 && ba > 0.8 && r.width*r.height > 6000 && !e.closest('.qr,[data-light]') && e.tagName!=='IMG' && e.tagName!=='CANVAS') {
      const txt = e.innerText?.trim().slice(0,40) || ''; if (!e.querySelector('canvas,img,svg') || txt) white.push((e.className||e.tagName)+': '+txt); }
  }
  return { dark: dark.slice(0,6), nd: dark.length, white: white.slice(0,6), nw: white.length,
    over: document.documentElement.scrollWidth - innerWidth, couldnt: /Could not load|Something went wrong/i.test(document.body.innerText) };
}"""
THEME = "light"
def page(b, who, vw):
    ctx = b.new_context(viewport={"width": vw[0], "height": vw[1]}); pr = ctx.new_page(); pr._errs = []; pr._bad = []; pr._theme = THEME
    pr.on("pageerror", lambda e: pr._errs.append(str(e)[:200]))
    pr.on("console", lambda m: m.type == "error" and "Failed to load resource" not in m.text and pr._errs.append("console:" + m.text[:200]))
    pr.on("response", lambda r: r.status >= 400 and "localhost" in r.url and not r.url.endswith("favicon.ico") and pr._bad.append(f"{r.status} {r.url}"))
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();localStorage.setItem('mock_who','{who}');localStorage.setItem('ui_theme','{THEME}')"); return pr
def scan(pr, name, shot=True):
    time.sleep(1.2); s = pr.evaluate(SCAN, pr._theme)
    check(f"{name}: no JS errors", not pr._errs, pr._errs); pr._errs.clear()
    check(f"{name}: no failed files", not pr._bad, pr._bad); pr._bad.clear()
    check(f"{name}: no sideways scroll", s["over"] <= 1, s["over"])
    check(f"{name}: text readable (contrast)", s["nd"] == 0, s["dark"])
    check(f"{name}: no leftover white panels", s["nw"] == 0, s["white"])
    check(f"{name}: no load failure message", not s["couldnt"])
    if shot: pr.screenshot(path=f"{OUT}/{THEME}_{name.replace(' ','_').replace('/','-')}.png")
with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome")
    for THEME in ("light", "dark"):
        secs = None
        for vw, tag in [((390, 844), "m"), ((1280, 900), "d")]:
            pr = page(b, "admin", vw); pr.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3)
            check(f"{THEME} {tag} admin: fonts Doto+Outfit loaded", pr.evaluate("document.fonts.ready.then(()=>document.fonts.check('400 16px Outfit') && (document.fonts.check('900 20px Doto') || ![...document.querySelectorAll('body *')].some(e=>e.offsetParent&&getComputedStyle(e).fontFamily.includes('Doto'))))"))
            check(f"{THEME} {tag} admin: UIX loaded", pr.evaluate("typeof UIX==='object' && typeof UIX.rings==='function'"))
            tabs = pr.evaluate("SECTIONS_FOR().flatMap(s=>s.tabs.map(t=>t[0]))")
            for t in tabs:
                pr.evaluate(f"go('{t}')"); scan(pr, f"{THEME} {tag} admin {t}", shot=(tag == 'm'))
            pr.evaluate("go('accDash')"); time.sleep(1.5)
            check(f"{THEME} {tag} accDash: rings + forecast + cash card", pr.evaluate("!!document.querySelector('.ringhero .uix-rings svg circle') && /Year-end forecast/.test(document.body.innerText) && !!document.getElementById('bkCash')"))
            pr.evaluate("go('evcDash')"); time.sleep(1.5)
            check(f"{THEME} {tag} evcDash: 4 gauges", pr.evaluate("document.querySelectorAll('.uix-g svg').length") == 4)
            pr.context.close()
        for vw, tag in [((390, 844), "m"), ((1280, 900), "d")]:
            pr = page(b, "res", vw); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
            scan(pr, f"{THEME} {tag} res home")
            check(f"{THEME} {tag} res: page opens in the saved theme", pr.evaluate("document.documentElement.dataset.theme") == THEME)
            sk = pr.evaluate("(()=>{const d=document.createElement('div');d.className='sk';document.body.appendChild(d);const s=getComputedStyle(d);const r=[s.backgroundImage,s.backgroundColor];d.remove();return r})()")
            check(f"{THEME} {tag} res: loading placeholder is glass, not a white bar", "rgba" in sk[0] and ("0.6" in sk[0] if THEME == "light" else "0.035" in sk[0]), sk)
            pr.click("#thmBtn"); time.sleep(0.3)
            flip = pr.evaluate("[document.documentElement.dataset.theme, localStorage.getItem('ui_theme'), document.querySelector('#thmBtn').textContent, document.querySelector('meta[name=theme-color]').content]")
            check(f"{THEME} {tag} res: theme button switches and remembers", flip[0] != THEME and flip[1] == flip[0], flip)
            pr.reload(); time.sleep(2.5); check(f"{THEME} {tag} res: choice kept after reload", pr.evaluate("document.documentElement.dataset.theme") == flip[0])
            pr.click("#thmBtn"); time.sleep(0.3)
            check(f"{THEME} {tag} res home: amount due shown (big number, or Needs-you line in the new layout)", pr.evaluate("(()=>{if(typeof Shell!=='undefined'&&Shell.on()){return dueTotal()===0||document.body.innerText.includes(dueTotal().toLocaleString('en-IN'))}const v=document.querySelector('.bignum .v');return !!v && v.textContent.replace(/[^0-9]/g,'')===String(dueTotal())})()"))
            check(f"{THEME} {tag} res home: pilot tiles visible (incl. Applications)", pr.evaluate("['openApp(\\'acc\\')','openApp(\\'apps\\')','openApp(\\'gate\\')'].every(s=>[...document.querySelectorAll('.tile')].some(t=>(t.getAttribute('onclick')||'').includes(s)))"))
            pr.evaluate("toggleLang()"); time.sleep(0.8); check(f"{THEME} {tag} res home gu: Gujarati amount label", any(w in pr.inner_text("body") for w in ["ભરવાનું બાકી", "ભરવાના બાકી"])); scan(pr, f"{THEME} {tag} res home gu"); pr.evaluate("toggleLang()")
            for a, tb in [("events", "sports"), ("events", "culture"), ("events", "mine"), ("events", "sched"), ("events", "dates"), ("meal", None), ("gate", None), ("acc", None), ("apps", None), ("noc", None), ("evc", None), ("vb", None), ("score", None), ("notices", None), ("staff", None), ("board", None), ("docs", None), ("helpdesk", None), ("helpdesk", "new"), ("myflat", None), ("pay", None), ("bookings", None), ("more", None), ("inbox", None), ("profile", None)]:
                pr.evaluate(f"openApp('{a}'{',' + repr(tb) if tb else ''})"); time.sleep(0.5)
                if tb and a != "helpdesk": pr.evaluate(f"go('{tb}')")
                scan(pr, f"{THEME} {tag} res {a}{'-'+tb if tb else ''}", shot=(tag == 'm'))
                if a == "events":
                    nb = pr.evaluate("(()=>{const n=document.querySelector('nav.bn');if(!n||n.style.display==='none')return null;const r=n.getBoundingClientRect();return {l:r.left,r:innerWidth-r.right,b:innerHeight-r.bottom,rad:getComputedStyle(n).borderTopLeftRadius}})()")
                    check(f"{THEME} {tag} res {tb}: floating tab bar", nb and nb["l"] >= 10 and nb["b"] >= 8 and nb["rad"] != "0px", nb)
                    # last item not hidden behind the bar
                    check(f"{THEME} {tag} res {tb}: page bottom clears tab bar", pr.evaluate("(()=>{document.documentElement.style.scrollBehavior='auto';scrollTo({top:1e6,behavior:'instant'});const n=document.querySelector('nav.bn').getBoundingClientRect();const m=document.querySelector('main');const kids=[...m.querySelectorAll(':scope > *')].filter(e=>e.getBoundingClientRect().height>0);const last=kids[kids.length-1];return !last||last.getBoundingClientRect().bottom<=n.top+2})()"))
            pr.evaluate("MyFlat.go('move');MyFlat.set('kind','out')"); time.sleep(0.4); scan(pr, f"{THEME} {tag} res myflat-move", shot=(tag == 'm'))
            pr.evaluate("document.getElementById('mfGo').click()"); time.sleep(0.4); scan(pr, f"{THEME} {tag} res myflat-move-errors", shot=(tag == 'm'))
            pr.evaluate("MyFlat.go('join')"); time.sleep(0.4); scan(pr, f"{THEME} {tag} res myflat-join", shot=(tag == 'm'))
            pr.evaluate("openApp('noc')"); time.sleep(0.4); pr.evaluate("Noc.edit()"); scan(pr, f"{THEME} {tag} res noc-form", shot=(tag == 'm'))
            pr.evaluate("openApp('vb')"); time.sleep(0.4); pr.evaluate("Vb.edit()"); scan(pr, f"{THEME} {tag} res vb-form", shot=(tag == 'm'))
            check(f"{THEME} {tag} res vb-form: pay ₹3,500 to the society account, ₹5,000 deposit to the block representative", pr.evaluate("(()=>{const t=document.querySelector('.vbsum')?.innerText||'';return /3,500/.test(t)&&/5,000/.test(t)&&!/8,500/.test(t)&&/block representative/.test(t)})()"))
            pr.evaluate("Vb.set('occasion','besnu')"); time.sleep(0.3)
            check(f"{THEME} {tag} res vb-form: besnu without food is free", pr.evaluate("/₹0/.test(document.querySelector('.vbsum')?.innerText||'') && !document.getElementById('vbfRef')"))
            pr.evaluate("Vb.go('rules')"); scan(pr, f"{THEME} {tag} res vb-rules", shot=(tag == 'm'))
            check(f"{THEME} {tag} res vb-rules: 10 pm sound rule and deposit shown", pr.evaluate("/10:00 pm/.test(document.body.innerText) && /5,000/.test(document.body.innerText)"))
            pr.evaluate("Vb.go('home')"); time.sleep(0.4)
            check(f"{THEME} {tag} res vb: calendar and own bookings", pr.evaluate("document.querySelectorAll('.vbd').length >= 28 && /#/.test(document.body.innerText)"))
            pr.evaluate("openApp('home')"); pr.context.close()
            pr = page(b, "res2", vw); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
            scan(pr, f"{THEME} {tag} res2 home")
            check(f"{THEME} {tag} res2: Budget / Applications tiles hidden (Gate allowed: committee pilot)", pr.evaluate("!['openApp(\\'acc\\')','openApp(\\'apps\\')','openApp(\\'evc\\')','openApp(\\'vb\\')'].some(s=>[...document.querySelectorAll('.tile')].some(t=>(t.getAttribute('onclick')||'').includes(s)))"))
            pr.context.close()

    b.close()
srv.terminate()
print("\n".join(probs)); print(f"THEME QC: {P}/{P+F} passed")
