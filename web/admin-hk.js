// Serenity Space — Housekeeping for the committee: today, check work (met / partly / not met), attendance & bill, monthly score, task list, workers
const HK_FREQ = { daily: "Daily", weekly: "Weekly", biweekly: "Every 2 weeks", monthly: "Monthly", quarterly: "Every 3 months", halfyearly: "Every 6 months", yearly: "Yearly" };
const HK_ST = { DONE: "✅ Done", PARTIAL: "🌗 Partly done", NOT_DONE: "❌ Not done" };
const HK_RV = { MET: "✅ Met expectation", PARTLY_MET: "🌗 Partly met", NOT_MET: "❌ Not met" };
const HK_FL = { SAME_PHOTO: "Photo looks like another photo", LATE: "Attendance photo late", SHORT_STAFF: "Less staff than required" };
const hkFlags = (fl) => (fl || []).map((f) => `<span class="flag f">${HK_FL[f] || f}</span>`).join("");
let HKA = { days: 7, filter: "unreviewed" };
const hkSign = async (p) => { if (!p) return null; const { data } = await sb.storage.from("patrol-media").createSignedUrl(p, 900); return data?.signedUrl || null; };
const hkSetting = async (k, d) => (await q(sb.from("app_settings").select("value").eq("key", k).maybeSingle()))?.value ?? d;

// ---------- Today ----------
VIEWS.hk = async (m) => {
  const [t, workers] = await Promise.all([sb.rpc("hk_today").then((r) => { if (r.error) throw r.error; return r.data; }), q(sb.from("hk_workers").select("*"))]);
  const att = t.attendance, wById = Object.fromEntries(workers.map((w) => [w.id, w]));
  const day = await q(sb.from("hk_attendance_days").select("*").eq("day", t.date).maybeSingle());
  const photo = day?.photo_path ? await hkSign(day.photo_path) : null;
  const groups = [["Daily", ["daily"]], ["Weekly / 2-weekly", ["weekly", "biweekly"]], ["Monthly", ["monthly"]], ["3 / 6 / 12 months", ["quarterly", "halfyearly", "yearly"]]];
  const cnt = (fs) => { const ts = t.tasks.filter((x) => fs.includes(x.frequency)); const tot = ts.reduce((a, x) => a + x.items.length, 0);
    const done = ts.reduce((a, x) => a + x.items.filter((i) => i.status === "DONE").length, 0); return { tot, done }; };
  const lastDay = t.tasks.filter((x) => x.frequency !== "daily" && x.days_left <= 1 && x.items.some((i) => i.status !== "DONE"));
  const { count: toCheck } = await sb.from("hk_task_logs").select("id", { count: "exact", head: true }).is("reviewed_at", null);
  m.innerHTML = `<div class="kpis">
      <div class="kpi ${!att?.taken_at ? "kr" : Number(att.present) < t.required ? "ka" : "kg"}"><div class="v">${att?.taken_at ? Number(att.present) : "–"}/${t.required}</div><div class="l">Workers present today ${att?.taken_at ? "· photo " + fmtTime(att.taken_at) : "· no photo yet (due " + t.deadline + ")"}</div></div>
      ${groups.map(([l, fs]) => { const c = cnt(fs); return c.tot ? `<div class="kpi ${c.done === c.tot ? "kg" : ""}"><div class="v">${c.done}/${c.tot}</div><div class="l">${l} work done (this period)</div></div>` : ""; }).join("")}
      <div class="kpi ${toCheck ? "ka" : ""}" style="cursor:pointer" onclick="go('hkReview')"><div class="v">${toCheck || 0}</div><div class="l">Work photos to check</div></div>
    </div>
    <div class="grid2">
      <div class="card"><h3>Attendance · ${fmtDate(t.date + "T12:00:00+05:30")}</h3>
        ${att?.taken_at ? `${photo ? `<img class="media" src="${photo}" style="max-height:260px;object-fit:cover">` : ""}
          <div style="margin:8px 0">${hkFlags(att.flags)}</div>
          <div style="display:flex;flex-wrap:wrap;gap:6px">${Object.entries(att.marks || {}).map(([id, s]) => `<span class="chip ${s === "P" ? "ok" : "review"}">${s === "H" ? "🌓 " : ""}${esc(wById[id]?.name || "?")}${wById[id]?.kind === "guest" ? " (guest)" : ""}</span>`).join("")}</div>`
        : `<div class="empty">Attendance photo not taken yet. It is due by ${t.deadline}.</div>`}</div>
      <div class="card"><h3>Due soon – last day of the period</h3>
        ${lastDay.length ? `<table>${lastDay.map((x) => `<tr><td>${x.icon} ${esc(x.name)}</td><td>${HK_FREQ[x.frequency]}</td><td>${x.items.filter((i) => i.status !== "DONE").map((i) => i.block || "").join(" ")}</td>
          <td><span class="chip missed">${x.days_left === 0 ? "today" : "tomorrow"}</span></td></tr>`).join("")}</table>` : `<div class="empty">Nothing urgent 👍</div>`}</div>
    </div>
    <div class="card"><h3>Today's daily work</h3><table><thead><tr><th>Task</th>${t.blocks.map((b) => `<th style="text-align:center">${b}</th>`).join("")}<th style="text-align:center">Whole society</th></tr></thead><tbody>
      ${t.tasks.filter((x) => x.frequency === "daily").map((x) => `<tr><td>${x.icon} ${esc(x.name)}</td>
        ${x.per_block ? x.items.map((i) => `<td style="text-align:center">${hkDot(i.status)}</td>`).join("") + "<td></td>" : t.blocks.map(() => "<td></td>").join("") + `<td style="text-align:center">${hkDot(x.items[0].status)}</td>`}</tr>`).join("")}
    </tbody></table><p class="help">✅ done · 🌗 partly · ❌ not done · ⬜ not yet</p></div>`;
};
const hkDot = (s) => (s === "DONE" ? "✅" : s === "PARTIAL" ? "🌗" : s === "NOT_DONE" ? "❌" : "⬜");

// ---------- Check work (review) ----------
VIEWS.hkReview = async (m) => {
  const since = new Date(Date.now() - HKA.days * 864e5).toISOString();
  let qy = sb.from("hk_task_logs").select("*, hk_tasks(code,name,icon,frequency), guards(name)").gte("logged_at", since).order("logged_at", { ascending: false }).limit(300);
  if (HKA.filter === "unreviewed") qy = qy.is("reviewed_at", null);
  if (HKA.filter === "problems") qy = qy.or("status.neq.DONE,flags.cs.{SAME_PHOTO},review.eq.NOT_MET");
  const logs = await q(qy);
  const urls = await Promise.all(logs.map((l) => hkSign(l.photo_path)));
  m.innerHTML = `<div class="row" style="margin-bottom:14px">
      <div><label>Show</label><select onchange="HKA.filter=this.value;go('hkReview')">${[["unreviewed", "Not yet checked"], ["problems", "Problems only"], ["all", "Everything"]].map(([v, l]) => `<option value="${v}" ${HKA.filter === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>From last</label><select onchange="HKA.days=Number(this.value);go('hkReview')">${[1, 3, 7, 30, 90].map((d) => `<option value="${d}" ${HKA.days === d ? "selected" : ""}>${d} day${d > 1 ? "s" : ""}</option>`).join("")}</select></div>
      ${HKA.filter === "unreviewed" && logs.some((l) => l.status === "DONE" && !(l.flags || []).length) ? `<button class="btn g" onclick="hkBulkMet()">✅ Mark all clean "Done" photos as Met</button>` : ""}
      <span class="muted">${logs.length} entr${logs.length === 1 ? "y" : "ies"}</span></div>
    ${logs.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:12px">${logs.map((l, i) => `<div class="card" style="margin:0;padding:12px" id="rv_${l.id}">
      ${urls[i] ? `<a href="${urls[i]}" target="_blank"><img src="${urls[i]}" style="width:100%;height:170px;object-fit:cover;border-radius:8px"></a>` : `<div class="empty" style="height:120px">No photo</div>`}
      <div style="margin-top:8px;font-weight:700">${l.hk_tasks?.icon || ""} ${esc(l.hk_tasks?.name || "")}${l.block ? ` · <span class="chip">Block ${esc(l.block)}</span>` : ""}</div>
      <div class="muted" style="font-size:13px">${HK_FREQ[l.hk_tasks?.frequency] || ""} · ${fmtDateTime(l.logged_at)} · ${esc(l.guards?.name || "")}</div>
      <div style="margin:6px 0"><b>${HK_ST[l.status]}</b>${l.reason ? ` – ${esc(l.reason)}` : ""} ${hkFlags(l.flags)}</div>
      ${l.reviewed_at ? `<div class="chip ${l.review === "MET" ? "ok" : l.review === "NOT_MET" ? "rejected" : "review"}">${HK_RV[l.review]}</div>${l.review_note ? `<div class="muted" style="margin-top:4px">${esc(l.review_note)}</div>` : ""}
          <button class="btn s xs" style="margin-top:6px" onclick="hkUnreview('${l.id}')">Change</button>`
        : `<input id="rn_${l.id}" placeholder="Comment / reason (needed if not met)" style="width:100%;margin:4px 0">
          <div class="row" style="gap:6px"><button class="btn g xs" onclick="hkReview('${l.id}','MET')">✅ Met</button><button class="btn s xs" onclick="hkReview('${l.id}','PARTLY_MET')">🌗 Partly</button>
          <button class="btn d xs" onclick="hkReview('${l.id}','NOT_MET')">❌ Not met</button></div>`}</div>`).join("")}</div>`
      : `<div class="empty">Nothing to show.</div>`}`;
  HKA.shown = logs;
};
async function hkReview(id, v) {
  const note = (document.getElementById("rn_" + id)?.value || "").trim();
  if (v !== "MET" && !note) return toast("Please write the reason to continue.", "err");
  await q(sb.from("hk_task_logs").update({ review: v, review_note: note || null, reviewed_by: me.id, reviewed_at: new Date().toISOString() }).eq("id", id));
  const el = document.getElementById("rv_" + id); if (el && HKA.filter === "unreviewed") el.remove(); else go("hkReview");
  toast("Saved");
}
async function hkUnreview(id) { await q(sb.from("hk_task_logs").update({ review: null, review_note: null, reviewed_by: null, reviewed_at: null }).eq("id", id)); go("hkReview"); }
async function hkBulkMet() {
  const ids = (HKA.shown || []).filter((l) => !l.reviewed_at && l.status === "DONE" && !(l.flags || []).length).map((l) => l.id);
  if (!ids.length || !confirm(`Mark ${ids.length} clean "Done" entries as Met expectation? (Only do this after looking at the photos.)`)) return;
  await q(sb.from("hk_task_logs").update({ review: "MET", reviewed_by: me.id, reviewed_at: new Date().toISOString() }).in("id", ids));
  toast(`${ids.length} marked as met`); go("hkReview");
}

// ---------- Attendance & bill ----------
VIEWS.hkAttendance = async (m) => {
  HKA.month = HKA.month || todayISO().slice(0, 7);
  const ym = HKA.month, days = monthDays(ym);
  const [workers, rows, dayRows, rate, mdays, req] = await Promise.all([
    q(sb.from("hk_workers").select("*").order("kind").order("sort").order("name")),
    q(sb.from("hk_attendance").select("*").gte("day", days[0]).lte("day", days[days.length - 1])),
    q(sb.from("hk_attendance_days").select("*").gte("day", days[0]).lte("day", days[days.length - 1])),
    hkSetting("hk_rate_month", "11000"), hkSetting("hk_month_days", "30"), hkSetting("hk_required_staff", "13")]);
  const mark = {}; rows.forEach((r) => (mark[r.worker_id + r.day] = r.status));
  const dayInfo = Object.fromEntries(dayRows.map((d) => [d.day, d]));
  const used = workers.filter((w) => w.active || rows.some((r) => r.worker_id === w.id));
  const wTot = (w) => days.reduce((a, d) => a + (mark[w.id + d] === "P" ? 1 : mark[w.id + d] === "H" ? 0.5 : 0), 0);
  const dTot = (d) => used.reduce((a, w) => a + (mark[w.id + d] === "P" ? 1 : mark[w.id + d] === "H" ? 0.5 : 0), 0);
  const total = used.reduce((a, w) => a + wTot(w), 0), guestTot = used.filter((w) => w.kind === "guest").reduce((a, w) => a + wTot(w), 0);
  const perDay = Number(rate) / Number(mdays), today = todayISO();
  const short = days.filter((d) => d <= today && dayInfo[d] && dTot(d) < Number(req)).length, noPhoto = days.filter((d) => d < today && !dayInfo[d]?.photo_path).length;
  HKA.attSheet = { ym, days, used, mark, dTot, wTot, dayInfo, total, perDay };
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><div><label>Month</label><input type="month" value="${ym}" max="${today.slice(0, 7)}" onchange="if(this.value){HKA.month=this.value;go('hkAttendance')}"></div>
      <button class="btn g" onclick="hkAttExport()">⬇️ Download Excel</button></div>
    <div class="kpis">
      <div class="kpi"><div class="v">${n2(total, 1)}</div><div class="l">Person-days in ${monthLabel(ym)} (half day = ½)</div></div>
      <div class="kpi"><div class="v">${n2(guestTot, 1)}</div><div class="l">of which guest workers</div></div>
      <div class="kpi kg"><div class="v">₹${Math.round(total * perDay).toLocaleString("en-IN")}</div><div class="l">Estimated bill (₹${Number(rate).toLocaleString("en-IN")} ÷ ${mdays} × person-days)</div></div>
      <div class="kpi ${short ? "ka" : ""}"><div class="v">${short}</div><div class="l">Days with fewer than ${req} workers</div></div>
      <div class="kpi ${noPhoto ? "kr" : ""}"><div class="v">${noPhoto}</div><div class="l">Past days without attendance photo</div></div>
    </div>
    <div class="card"><h3>Attendance sheet · ${monthLabel(ym)}</h3><p class="help">P = present · ½ = half day · click a date to see that day's group photo.</p>
    <table style="min-width:1100px;font-size:12px"><thead><tr><th>Worker</th>${days.map((d) => `<th style="text-align:center;cursor:pointer;padding:4px 2px" onclick="hkDayPhoto('${d}')">${+d.slice(8)}${dayInfo[d]?.photo_path ? "<br>📷" : ""}</th>`).join("")}<th>Total</th></tr></thead><tbody>
      ${used.map((w) => `<tr><td style="white-space:nowrap">${esc(w.name)}${w.kind === "guest" ? ' <span class="chip review">guest</span>' : ""}</td>
        ${days.map((d) => `<td style="text-align:center;padding:4px 2px">${mark[w.id + d] === "P" ? "P" : mark[w.id + d] === "H" ? "½" : ""}</td>`).join("")}<td><b>${n2(wTot(w), 1)}</b></td></tr>`).join("")}
      <tr style="background:#f1f5f9;font-weight:700"><td>Total present</td>${days.map((d) => `<td style="text-align:center;padding:4px 2px;${d <= today && dayInfo[d] && dTot(d) < Number(req) ? "background:#fee2e2" : ""}">${dayInfo[d] ? n2(dTot(d), 1) : ""}</td>`).join("")}<td>${n2(total, 1)}</td></tr>
    </tbody></table></div>`;
};
async function hkDayPhoto(d) {
  const info = HKA.attSheet.dayInfo[d];
  const url = info?.photo_path ? await hkSign(info.photo_path) : null;
  modal(`<h2>Attendance · ${fmtDate(d + "T12:00:00+05:30")}</h2>${url ? `<img class="media" src="${url}">` : `<div class="empty">No photo for this day</div>`}
    <p>${info ? `Present: <b>${n2(HKA.attSheet.dTot(d), 1)}</b> · photo at ${info.taken_at ? fmtTime(info.taken_at) : "–"} ${hkFlags(info.flags)}` : ""}</p>
    <button class="btn s" onclick="closeModal()">Close</button>`);
}
async function hkAttExport() {
  await loadXlsx();
  const A = HKA.attSheet, wb = XLSX.utils.book_new();
  const rows = [["Worker", "Type", ...A.days.map((d) => +d.slice(8)), "Total days"]];
  A.used.forEach((w) => rows.push([w.name, w.kind, ...A.days.map((d) => (A.mark[w.id + d] === "P" ? 1 : A.mark[w.id + d] === "H" ? 0.5 : "")), A.wTot(w)]));
  rows.push(["Total present", "", ...A.days.map((d) => (A.dayInfo[d] ? A.dTot(d) : "")), A.total]);
  rows.push([], ["Estimated bill (₹)", "", Math.round(A.total * A.perDay)]);
  const ws = XLSX.utils.aoa_to_sheet(rows); ws["!cols"] = [{ wch: 22 }, { wch: 8 }, ...A.days.map(() => ({ wch: 4 })), { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, ws, "Attendance");
  XLSX.writeFile(wb, `Housekeeping_Attendance_${monthLabel(A.ym)}.xlsx`);
}

// ---------- Monthly score ----------
VIEWS.hkScore = async (m) => {
  HKA.month = HKA.month || todayISO().slice(0, 7);
  const ym = HKA.month, days = monthDays(ym);
  const [tasks, logs, blocksS] = await Promise.all([q(sb.from("hk_tasks").select("*").eq("active", true).order("sort")),
    q(sb.from("hk_task_logs").select("task_id,block,period_start,status,review").gte("period_start", addDays(days[0], -370)).lte("period_start", days[days.length - 1])),
    hkSetting("society_blocks", "")]);
  const blocks = blocksS.split(",").map((x) => x.trim()).filter(Boolean), today = todayISO(), endDay = days[days.length - 1] < today ? days[days.length - 1] : today;
  const rowsT = tasks.map((t) => {
    const ps = [...new Map(days.filter((d) => d <= endDay).map((d) => { const p = hkPeriodJs(t.frequency, d); return [p.start, p]; })).values()];
    const units = ps.flatMap((p) => (t.per_block ? blocks : [""]).map((b) => ({ p, b })));
    const due = units.filter((u) => u.p.end <= endDay);   // finished periods only
    const lg = (u) => logs.find((l) => l.task_id === t.id && l.block === u.b && l.period_start === u.p.start);
    const done = due.filter((u) => lg(u)?.status === "DONE").length, part = due.filter((u) => lg(u)?.status === "PARTIAL").length;
    const rev = due.map(lg).filter((l) => l?.review);
    const met = rev.filter((l) => l.review === "MET").length + rev.filter((l) => l.review === "PARTLY_MET").length * 0.5;
    const open = units.length - due.length;
    return { t, due: due.length, done, part, missed: due.length - done - part, rev: rev.length, met, open };
  });
  const sumDue = rowsT.reduce((a, r) => a + r.due, 0), sumDone = rowsT.reduce((a, r) => a + r.done + r.part * 0.5, 0);
  const sumRev = rowsT.reduce((a, r) => a + r.rev, 0), sumMet = rowsT.reduce((a, r) => a + r.met, 0);
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);
  const score = pct(sumDone, sumDue), quality = pct(sumMet, sumRev);
  m.innerHTML = `<div class="row" style="margin-bottom:14px"><div><label>Month</label><input type="month" value="${ym}" max="${today.slice(0, 7)}" onchange="if(this.value){HKA.month=this.value;go('hkScore')}"></div></div>
    <div class="kpis">
      <div class="kpi ${score == null ? "" : score >= 90 ? "kg" : score >= 75 ? "ka" : "kr"}"><div class="v">${score == null ? "–" : score + "%"}</div><div class="l">Work completed on time (done = 1, partly = ½)</div></div>
      <div class="kpi ${quality == null ? "" : quality >= 90 ? "kg" : quality >= 75 ? "ka" : "kr"}"><div class="v">${quality == null ? "–" : quality + "%"}</div><div class="l">Committee: met expectation (${sumRev} checked)</div></div>
      <div class="kpi"><div class="v">${rowsT.reduce((a, r) => a + r.missed, 0)}</div><div class="l">Jobs missed / not done</div></div>
    </div>
    <div class="card"><h3>Score by task · ${monthLabel(ym)}</h3><p class="help">Counts only periods that have ended (a weekly job is judged after its week). "Open" = period still running.</p>
    <table><thead><tr><th>Task</th><th>How often</th><th class="r">Due</th><th class="r">Done</th><th class="r">Partly</th><th class="r">Missed</th><th class="r">Open</th><th class="r">Completion</th><th class="r">Met (checked)</th></tr></thead><tbody>
    ${rowsT.map((r) => { const c = pct(r.done + r.part * 0.5, r.due), q2 = pct(r.met, r.rev);
      return `<tr><td>${r.t.icon} ${esc(r.t.name)}${r.t.per_block ? ' <span class="chip">per block</span>' : ""}</td><td>${HK_FREQ[r.t.frequency]}</td><td class="r">${r.due}</td><td class="r">${r.done}</td><td class="r">${r.part}</td>
        <td class="r" style="${r.missed ? "color:#dc2626;font-weight:700" : ""}">${r.missed}</td><td class="r muted">${r.open}</td>
        <td class="r"><b style="color:${c == null ? "" : c >= 90 ? "#16a34a" : c >= 75 ? "#d97706" : "#dc2626"}">${c == null ? "–" : c + "%"}</b></td><td class="r">${q2 == null ? "–" : q2 + "% (" + r.rev + ")"}</td></tr>`; }).join("")}
    </tbody></table></div>`;
};
function hkPeriodJs(f, d) {   // same rules as the server (financial year starts in April)
  const dt = new Date(d + "T00:00:00Z"), iso = (x) => x.toISOString().slice(0, 10), add = (x, n) => new Date(x.getTime() + n * 864e5);
  const ys = 4;
  if (f === "daily") return { start: d, end: d };
  if (f === "weekly") { const wd = (dt.getUTCDay() + 6) % 7, s = add(dt, -wd); return { start: iso(s), end: iso(add(s, 6)) }; }
  if (f === "biweekly") { const a = new Date("2024-01-01T00:00:00Z"), k = Math.floor((dt - a) / (14 * 864e5)), s = add(a, k * 14); return { start: iso(s), end: iso(add(s, 13)) }; }
  const y = dt.getUTCFullYear(), mo = dt.getUTCMonth() + 1;
  if (f === "monthly") return { start: iso(new Date(Date.UTC(y, mo - 1, 1))), end: iso(new Date(Date.UTC(y, mo, 0))) };
  const fy = mo < ys ? y - 1 : y, idx = (y * 12 + mo) - (fy * 12 + ys), len = f === "quarterly" ? 3 : f === "halfyearly" ? 6 : 12, s0 = Math.floor(idx / len) * len;
  return { start: iso(new Date(Date.UTC(fy, ys - 1 + s0, 1))), end: iso(new Date(Date.UTC(fy, ys - 1 + s0 + len, 0))) };
}

// ---------- Task list (configuration) ----------
VIEWS.hkTasks = async (m) => {
  const tasks = await q(sb.from("hk_tasks").select("*").order("sort"));
  m.innerHTML = `<div class="card"><h3>Cleaning tasks</h3>
    <p class="help">Weekly and longer tasks can be done on any day in their period – the supervisor is reminded until it is done. <b>Per block</b> = one entry for each block (${esc(await hkSetting("society_blocks", ""))}). Periods: 3 / 6 / 12 months follow the financial year (April).</p>
    <table style="min-width:1100px"><thead><tr><th>Code</th><th>Icon</th><th>Task (English)</th><th>Gujarati</th><th>Hindi</th><th>How often</th><th>Per block</th><th>Photo</th><th>Order</th><th>In use</th><th></th></tr></thead><tbody>
    ${tasks.map((t) => `<tr data-id="${t.id}"><td><input data-k="code" value="${esc(t.code)}" style="width:55px"></td><td><input data-k="icon" value="${esc(t.icon)}" style="width:44px"></td>
      <td><input data-k="name" value="${esc(t.name)}" style="width:230px"></td><td><input data-k="name_gu" value="${esc(t.name_gu || "")}" style="width:190px"></td><td><input data-k="name_hi" value="${esc(t.name_hi || "")}" style="width:170px"></td>
      <td><select data-k="frequency">${Object.entries(HK_FREQ).map(([k, l]) => `<option value="${k}" ${t.frequency === k ? "selected" : ""}>${l}</option>`).join("")}</select></td>
      <td><input type="checkbox" data-k="per_block" ${t.per_block ? "checked" : ""}></td><td><input type="checkbox" data-k="photo_required" ${t.photo_required ? "checked" : ""}></td>
      <td><input type="number" data-k="sort" value="${t.sort}" style="width:55px"></td><td><input type="checkbox" data-k="active" ${t.active ? "checked" : ""}></td>
      <td><button class="btn s xs" onclick="hkSaveTask(this)">Save</button></td></tr>`).join("")}
    </tbody></table><button class="btn s" style="margin-top:10px" onclick="hkAddTask()">+ Add task</button></div>`;
};
async function hkSaveTask(btn) {
  const [id, o] = rowVals(btn);
  if (!o.code.trim() || !o.name.trim()) return toast("Please enter the code and the task name to continue.", "err");
  await q(sb.from("hk_tasks").update({ code: o.code.trim().toUpperCase(), icon: o.icon.trim() || "🧹", name: o.name.trim(), name_gu: o.name_gu.trim() || null, name_hi: o.name_hi.trim() || null,
    frequency: o.frequency, per_block: o.per_block, photo_required: o.photo_required, sort: Number(o.sort) || 0, active: o.active }).eq("id", id));
  toast("Saved"); go("hkTasks");
}
async function hkAddTask() {
  const n = (await q(sb.from("hk_tasks").select("id"))).length + 1;
  await q(sb.from("hk_tasks").insert({ code: `T${String(n).padStart(2, "0")}`, name: "New task", frequency: "daily", sort: 900 + n }));
  toast("Added – fill the details and Save"); go("hkTasks");
}

// ---------- Workers ----------
VIEWS.hkWorkers = async (m) => {
  const ws = await q(sb.from("hk_workers").select("*").order("kind").order("sort").order("name"));
  m.innerHTML = `<div class="card"><h3>Housekeeping workers</h3>
    <p class="help">The supervisor ticks these names every morning. <b>Guests</b> are added by the supervisor for one day – make a guest <b>Regular</b> if they keep coming. Untick <b>In use</b> to hide someone who has left (their past attendance stays).</p>
    <table><thead><tr><th>Name</th><th>Gujarati</th><th>Hindi</th><th>Type</th><th>Order</th><th>In use</th><th></th></tr></thead><tbody>
    ${ws.map((w) => `<tr data-id="${w.id}"><td><input data-k="name" value="${esc(w.name)}" style="width:170px"></td><td><input data-k="name_gu" value="${esc(w.name_gu || "")}" style="width:150px"></td>
      <td><input data-k="name_hi" value="${esc(w.name_hi || "")}" style="width:150px"></td>
      <td><select data-k="kind"><option value="regular" ${w.kind === "regular" ? "selected" : ""}>Regular</option><option value="guest" ${w.kind === "guest" ? "selected" : ""}>Guest</option></select></td>
      <td><input type="number" data-k="sort" value="${w.sort}" style="width:55px"></td><td><input type="checkbox" data-k="active" ${w.active ? "checked" : ""}></td>
      <td><button class="btn s xs" onclick="hkSaveWorker(this)">Save</button></td></tr>`).join("")}
    </tbody></table>
    <div class="row" style="margin-top:12px"><div><label>New worker name</label><input id="hkNw"></div><div><label>Gujarati</label><input id="hkNwg"></div><button class="btn" onclick="hkAddWorker()">+ Add worker</button></div></div>`;
};
async function hkSaveWorker(btn) {
  const [id, o] = rowVals(btn);
  if (!o.name.trim()) return toast("Please enter the name to continue.", "err");
  await q(sb.from("hk_workers").update({ name: o.name.trim(), name_gu: o.name_gu.trim() || null, name_hi: o.name_hi.trim() || null, kind: o.kind, sort: Number(o.sort) || 0, active: o.active }).eq("id", id));
  toast("Saved"); go("hkWorkers");
}
async function hkAddWorker() {
  const name = document.getElementById("hkNw").value.trim(); if (!name) return toast("Please type the name to continue.", "err");
  await q(sb.from("hk_workers").insert({ name, name_gu: document.getElementById("hkNwg").value.trim() || null, sort: 100 }));
  toast("Added"); go("hkWorkers");
}
