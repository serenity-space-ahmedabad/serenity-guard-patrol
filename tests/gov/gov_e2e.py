# Browser E2E: Phase 7 — residents (tile, polls list, vote with validation, election info + nomination, meeting notice + RSVP)
# and committee (polls list, new poll form validation, poll report, meetings, attendance, minutes, task board, new task validation, task view, approve, settings). Mock backend.
import subprocess, sys, time, os, json
from playwright.sync_api import sync_playwright
OUT = "/home/claude/uitest/gv"; PORT = 8891; os.makedirs(OUT, exist_ok=True)
srv = subprocess.Popen([sys.executable, "-m", "http.server", str(PORT), "-d", "/home/claude/uitest/site"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
R, errs = [], []
def check(n, c, info=""): R.append((n, bool(c))); print(("PASS " if c else "FAIL ") + n + (f"  [{info}]" if info and not c else ""))
REC = """window.__rpc=[];const rec=(n,r)=>(a)=>{window.__rpc.push([n,JSON.parse(JSON.stringify(a||{}))]);return typeof r==='function'?r(a):r;};
const fe=(list)=>{const e=new Error('Please correct the '+list.length+' field(s) marked in red.');e.hint='bFields';e.details=JSON.stringify(list);throw e;};
MOCK.rpcOverride.gv_vote=rec('gv_vote',{ok:true,changed:false});MOCK.rpcOverride.gv_nominate=rec('gv_nominate',{id:'n1',status:'pending'});MOCK.rpcOverride.gv_rsvp_set=rec('gv_rsvp_set',(a)=>({answer:a.p_answer}));
MOCK.rpcOverride.gv_poll_save=rec('gv_poll_save',(a)=>{if(!a.p.closes_at)fe([{f:'closes_at',m:'Choose when voting closes.'}]);return {id:'p9',no:'SS/PL/2026-27/0009'};});
MOCK.rpcOverride.gv_poll_act=rec('gv_poll_act',{status:'open'});MOCK.rpcOverride.gv_meeting_save=rec('gv_meeting_save',{id:'m9',no:'SS/MT/2026-27/0009'});MOCK.rpcOverride.gv_meeting_act=rec('gv_meeting_act',{status:'notified'});
MOCK.rpcOverride.gv_attendance_save=rec('gv_attendance_save',{present:2,need:3,met:false});MOCK.rpcOverride.gv_minutes_save=rec('gv_minutes_save',(a)=>{if((a.p.minutes||'').length<20)fe([{f:'minutes',m:'Write the minutes (at least 20 letters).'}]);return {minutes_status:'draft'};});
MOCK.rpcOverride.gv_task_save=rec('gv_task_save',(a)=>{if(a.p.amount<0)fe([{f:'amount',m:'Enter the expected spending (0 if none).'}]);return {id:'t9',no:'SS/TK/2026-27/0009'};});
MOCK.rpcOverride.gv_task_move=rec('gv_task_move',(a)=>({status:a.p_status}));MOCK.rpcOverride.gv_task_approve=rec('gv_task_approve',{approval:'approved'});MOCK.rpcOverride.gv_task_comment=rec('gv_task_comment',{ok:true});
MOCK.rpcOverride.gv_settings=rec('gv_settings',(a)=>{if(a.p.spend_limit<0)fe([{f:'spend_limit',m:'Enter the amount.'}]);return {ok:true};});0;"""
def page(b, who, vw):
    pr = b.new_context(viewport={"width": vw[0], "height": vw[1]}).new_page()
    pr.on("pageerror", lambda e: errs.append(f"{who}:{e}")); pr.on("dialog", lambda d: d.accept("Painter comes on Monday morning") if d.type == "prompt" else d.accept())
    pr.goto(f"http://localhost:{PORT}/sw.js"); pr.evaluate(f"localStorage.clear();sessionStorage.clear();localStorage.setItem('mock_who','{who}')"); return pr
calls = lambda pr, n: [c for c in pr.evaluate("window.__rpc") if c[0] == n]
try:
  with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    pr = page(b, "res", (390, 844)); pr.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3); pr.evaluate(REC)
    check("home: Polls & meetings tile with a badge", pr.query_selector(".tile.ic:has-text('Polls') .tb") is not None)
    check("needs-you chip for open votes / RSVP", pr.query_selector(".shchip:has-text('Polls')") is not None)
    pr.click(".tile.ic:has-text('Polls')"); time.sleep(1); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_list.png", full_page=True)
    check("lists open polls, nominations and meetings", all(x in t for x in ["Open for voting", "Nominations open", "Meetings", "CCTV", "Annual General Meeting"]))
    pr.click(".bdcard:has-text('CCTV')"); time.sleep(.6); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_poll.png", full_page=True)
    check("poll page: who votes, anonymity, results timing", "One vote per flat – the owner votes" in t and "not shown to anyone" in t and "Results update live" in t)
    pr.click("#gvGo"); time.sleep(.4); check("vote without choice: error", "Choose an option" in pr.inner_text("#gv_form"))
    pr.click(".gvopt >> nth=0"); pr.click("#gvGo"); time.sleep(.8)
    c = calls(pr, "gv_vote"); check("vote sent with one choice and the flat", c and len(c[-1][1]["p_choices"]) == 1 and c[-1][1]["p_unit"], c[-1:] if c else c)
    check("live results shown", "Results" in pr.inner_text("#app"))
    pr.evaluate("Gov.go('list')"); time.sleep(.5); pr.click(".bdcard:has-text('representative')"); time.sleep(.6); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_election.png", full_page=True)
    check("election: secret ballot note, officer, stand for election", "Secret ballot" in t and "Election officer" in t and "Stand for election" in t)
    pr.click("#gv_nom button"); time.sleep(.6); check("nomination sent", len(calls(pr, "gv_nominate")) == 1)
    pr.evaluate("Gov.go('list')"); time.sleep(.5); pr.click(".bdcard:has-text('Annual General')"); time.sleep(.6); t = pr.inner_text("#app"); pr.screenshot(path=f"{OUT}/r_meeting.png", full_page=True)
    check("meeting: agenda and RSVP", "Agenda" in t and "Accounts 2025-26" in t and "Will you come?" in t)
    pr.click(".chipbtn:has-text('Maybe')"); time.sleep(.6); check("RSVP sent", calls(pr, "gv_rsvp_set")[-1][1]["p_answer"] == "maybe")
    pr.evaluate("L='gu';Gov.go('list')"); time.sleep(.5); check("Gujarati", "મતદાન" in pr.inner_text("#app"))
    p3 = page(b, "res3", (390, 844)); p3.goto(f"http://localhost:{PORT}/events.html"); time.sleep(3)
    check("other flats: no Polls tile (pilot E-903 only)", p3.query_selector(".tile.ic:has-text('Polls')") is None)
    # ---------- committee ----------
    pa = page(b, "admin", (1280, 900)); pa.goto(f"http://localhost:{PORT}/admin.html"); time.sleep(3); pa.evaluate(REC)
    check("admin: Committee & polls section", pa.query_selector("#secs button[data-pk='gv']") is not None)
    pa.evaluate("go('gvTasks')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_tasks.png", full_page=True)
    check("task board columns with tasks, spending chip, overdue", all(x in t for x in ["New", "In progress", "Verified", "Repaint E block staircase", "to approve"]) and pa.query_selector(".gvcard.late") is not None)
    pa.click("main button:has-text('New task')"); time.sleep(.4); pa.click("#gtGo"); time.sleep(.3)
    check("new task empty: title marked", "inv" in (pa.get_attribute("#gt_title", "class") or ""))
    pa.fill("#gt_title", "Fix terrace door lock"); pa.fill("#gt_amount", "-1"); pa.click("#gtGo"); time.sleep(.6)
    check("server error on spending shown on the field", "inv" in (pa.get_attribute("#gt_amount", "class") or ""))
    pa.fill("#gt_amount", "1200"); pa.click("#gtGo"); time.sleep(.6); check("task saved", calls(pa, "gv_task_save")[-1][1]["p"]["amount"] == 1200 and pa.query_selector(".modal") is None)
    pa.evaluate("go('gvTasks')"); time.sleep(1); pa.click(".gvcard:has-text('Repaint')"); time.sleep(.5); t = pa.inner_text(".modal")
    check("task view: spending approval buttons and history", "Approve spending" in t and "History" in t, t[:400])
    pa.click(".modal button:has-text('Approve spending')"); time.sleep(.6); check("approve spending", calls(pa, "gv_task_approve")[-1][1]["p_ok"] is True)
    pa.evaluate("go('gvTasks')"); time.sleep(1); pa.click(".gvcard:has-text('lift cameras')"); time.sleep(.5); pa.click(".modal button:has-text('Waiting')"); time.sleep(.6)
    check("move to waiting with a note", calls(pa, "gv_task_move")[-1][1]["p_note"] == "Painter comes on Monday morning")
    pa.evaluate("closeModal();go('gvPolls')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_polls.png", full_page=True)
    check("polls list with turnout and status", "Voting open" in t and "Nominations" in t and "CCTV" in t)
    pa.click("main button:has-text('New poll')"); time.sleep(.4); pa.fill("#gp_title", "Test question for residents"); pa.fill("#gp_options", "A\nB"); pa.click("#gpGo"); time.sleep(.6)
    check("new poll: server error on close date shown on field", "inv" in (pa.get_attribute("#gp_closes_at", "class") or ""))
    pa.fill("#gp_closes_at", "2027-01-10T18:00"); pa.click("#gpGo"); time.sleep(.6)
    c = calls(pa, "gv_poll_save")[-1][1]["p"]; check("poll saved with options and +05:30 time", c["options"] == ["A", "B"] and c["closes_at"].endswith("+05:30"), c)
    pa.evaluate("go('gvPolls')"); time.sleep(1); pa.click("main button:has-text('New election')"); time.sleep(.4); t = pa.inner_text(".modal")
    check("election form: posts, nominations, officer, secret-ballot note", all(x in t for x in ["Posts & candidates", "nominations", "Election officer", "Secret ballot"])); pa.evaluate("closeModal()")
    pa.click("main button:has-text('View') >> nth=0"); time.sleep(.8); t = pa.inner_text(".modal"); check("poll report: results / who voted", "Who has voted" in t and "Result sheet" in t)
    pa.click(".modal button:has-text('Result sheet')"); time.sleep(.5); check("result sheet PDF", "RESULT" in pa.inner_text("#prtOv").upper()); pa.click("#prtOv button:has-text('Close')"); pa.evaluate("closeModal()")
    pa.evaluate("go('gvMeet')"); time.sleep(1.2); t = pa.inner_text("main"); pa.screenshot(path=f"{OUT}/a_meet.png", full_page=True)
    check("meetings with RSVP counts and quorum", "Annual General Meeting 2027" in t and "✓ 1" in t)
    pa.click("main button:has-text('Attendance') >> nth=0"); time.sleep(.4); pa.fill("#gaList", "Kiran Shah, E-903\nNeel Desai, E-501"); pa.click("#gaGo"); time.sleep(.6)
    check("attendance saved, quorum told", calls(pa, "gv_attendance_save") and len(calls(pa, "gv_attendance_save")[-1][1]["p_list"]) >= 2)
    pa.evaluate("go('gvMeet')"); time.sleep(1); pa.click("main button:has-text('Minutes') >> nth=0"); time.sleep(.4); pa.fill("#gn_minutes", "short"); pa.click("#gnGo"); time.sleep(.6)
    check("minutes too short: marked", "inv" in (pa.get_attribute("#gn_minutes", "class") or ""))
    pa.fill("#gn_minutes", "The committee discussed the lift AMC and gym equipment."); pa.fill(".ga_t >> nth=0", "Call lift AMC vendor"); pa.select_option(".ga_o >> nth=0", index=1); pa.click("#gnGo"); time.sleep(.6)
    c = calls(pa, "gv_minutes_save")[-1][1]["p"]; check("minutes saved with an action point and owner", c["actions"][0]["title"] == "Call lift AMC vendor" and c["actions"][0]["owner_user"])
    pa.click("main button:has-text('Call a meeting')"); time.sleep(.4); t = pa.inner_text(".modal"); check("call meeting form: agenda, quorum", "Agenda" in t and "Quorum" in t); pa.evaluate("closeModal()")
    pa.evaluate("go('gvSet')"); time.sleep(1); pa.fill("#gs_spend_limit", "-5"); pa.click("main button:has-text('Save')"); time.sleep(.6)
    check("settings: spending limit error on field", "inv" in (pa.get_attribute("#gs_spend_limit", "class") or ""))
    b.close()
finally:
    srv.terminate()
check("no page errors", not errs, errs[:3])
print(f"\nGV E2E: {sum(1 for _, ok in R if ok)}/{len(R)} passed")
