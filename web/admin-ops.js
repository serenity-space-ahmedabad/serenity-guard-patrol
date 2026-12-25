// Phase 8 – committee side: Staff attendance (day board, roster, monthly sheet vs agency bill, staff list), Vendors, Purchases
// (request → quotations → approval by amount → PO with outward no. → received → vendor bill), Assets (register, service, QR stickers), Store (stock, issue, report), Settings.
const OP = { d: null, at: 0, day: null, wk: null, month: null, pf: "open", af: { cat: "", st: "", q: "" }, rep: null, cur: null };
const OP_PR = { draft: ["Draft", ""], pending: ["Waiting for approval", "pending"], approved: ["Approved", "approved"], rejected: ["Rejected", "rejected"], ordered: ["PO issued", "info"], received: ["Received", "info"], billed: ["Billed", "approved"], cancelled: ["Cancelled", ""] };
const OP_CODE = { P: ["P", "Present", "approved"], L: ["L", "Late", "pending"], H: ["½", "Half day", "pending"], A: ["A", "Absent", "rejected"], LV: ["LV", "Leave", "info"], O: ["O", "Off", ""], X: ["X", "Extra duty (off day)", "approved"], "": ["·", "–", ""] };
const OP_FLAG = { SAME_PHOTO: "🔁 Same photo as before", FAR: "📍 Away from society", NO_GPS: "📵 No location", OFF_DAY: "➕ Off-day duty", MANUAL: "✍️ Corrected" };
const OP_SVC = { service: "🔧 Service", repair: "🛠️ Repair", breakdown: "⛔ Breakdown", amc_visit: "📋 AMC visit", inspection: "🔍 Inspection", licence: "📜 Licence / certificate renewed", other: "📦 Other" };
const OP_AST = { working: ["Working", "approved"], repair: ["Under repair", "pending"], standby: ["Standby", "info"], retired: ["Retired", ""] };
const OP_DUE = { amc: "AMC", warranty: "Warranty", licence: "Licence", service: "Service" };
const OP_DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const OP_ROLES = [["chairman", "Chairman"], ["secretary", "Secretary"], ["treasurer", "Treasurer"], ["facility", "Facility manager"], ["accountant", "Accountant"]];
async function opLoad(force) { if (force || !OP.d || Date.now() - OP.at > 10000) { OP.d = await q(sb.rpc("op_admin_home")); OP.at = Date.now(); } return OP.d; }
const opOff = (d) => (d.module_on ? "" : `<div class="vbav">ℹ️ The "Staff, vendors & assets" switch is off – the guard phone does not show the attendance and store tiles yet. Committee screens here work already. Turn it on in Settings → Modules.</div>`);
const opCat = (list, k) => (list.find((x) => x[0] === k) || [k, k])[1];
const opDate = (d) => (d ? fmtDate(d) : "–");
const opT = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "–");
const opChip = (code) => { const c = OP_CODE[code] || OP_CODE[""]; return `<span class="chip ${c[2]}" title="${c[1]}">${c[0]}</span>`; };
const opDueChip = (x) => `<span class="chip ${x.days < 0 ? "rejected" : x.days <= 7 ? "pending" : "info"}">${OP_DUE[x.k]} ${x.days < 0 ? "ended " + -x.days + "d ago" : x.days === 0 ? "ends today" : "in " + x.days + "d"}</span>`;
const opV = (el, id) => { const x = el.querySelector("#of_" + id); return !x ? undefined : x.type === "checkbox" ? x.checked : x.value; };
async function opDo(rpc, args, el, okMsg) {
  el?.querySelectorAll(".inv").forEach((x) => bdErr(x.id, ""));
  const { data, error } = await sb.rpc(rpc, args);
  if (error) { const fe = bdFieldErrs(error); if (el && fe.length) { fe.forEach((x) => bdErr(el.querySelector("#of_" + x.f) ? "of_" + x.f : el.querySelector("[id^=of_]")?.id, x.m)); bdTop("ofTop", fe.length); return null; } toast(friendly(error), "err"); return null; }
  if (okMsg) toast(okMsg); OP.at = 0; return data ?? true;
}
// form field: [name, label, type, extra] → html with *, info icon, the field id "of_<name>"
function opF(f, v) {
  const [n, label, type = "text", x = {}] = f, val = v ?? x.def ?? "";
  const lab = `<label for="of_${n}">${label}${x.req ? " " + mtR() : ""}${x.info ? " " + mtI(x.info) : ""}</label>`;
  if (type === "check") return `<label class="chk"><input type="checkbox" id="of_${n}" ${val ? "checked" : ""}> ${label}${x.info ? " " + mtI(x.info) : ""}</label>`;
  if (type === "select") return `<div data-f>${lab}<select id="of_${n}">${x.blank !== false ? `<option value="">${x.blank || "– choose –"}</option>` : ""}${x.opts.map(([k, l]) => `<option value="${esc(k)}" ${String(val) === String(k) ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
  if (type === "area") return `<div data-f>${lab}<textarea id="of_${n}" rows="${x.rows || 3}" maxlength="${x.max || 2000}" placeholder="${esc(x.ph || "")}">${esc(val)}</textarea></div>`;
  return `<div data-f>${lab}<input id="of_${n}" type="${type}" value="${esc(val)}" placeholder="${esc(x.ph || "")}" ${x.min !== undefined ? `min="${x.min}"` : ""} ${x.step ? `step="${x.step}"` : ""} maxlength="${x.max || 200}"></div>`;
}
const opG = (a, b) => `<div class="g2">${a}${b || "<div></div>"}</div>`;
const opFormHead = (t, sub) => `<div class="bdform"><h3 style="margin-top:0">${t}</h3><p class="muted"><span class="req">*</span> = required${sub ? " · " + sub : ""}</p><div id="ofTop"></div>`;
const opBtns = (go = "Save") => `<div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="ofGo">${go}</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`;
async function opUpload(file, folder) {
  if (!file) return null;
  if (file.size > 10 * 1048576) { toast("File is larger than 10 MB.", "err"); return false; }
  const blob = (file.type.startsWith("image/") && typeof UICam !== "undefined" && (await UICam.shrink(file, 1600))) || file;
  const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
  const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`;
  const { error } = await sb.storage.from("ops").upload(path, blob, { contentType: ext === "pdf" ? "application/pdf" : ext === "png" ? "image/png" : "image/jpeg" });
  if (error) { toast(friendly(error), "err"); return false; }
  return path;
}
async function opOpen(bucket, path) { const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 600); if (error) return toast(friendly(error), "err"); window.open(data.signedUrl, "_blank", "noopener"); }

// ---------- overview ----------
VIEWS.opHome = async (m) => {
  const d = await opLoad(true), k = d.kpi;
  const toApp = d.prs.filter((r) => r.my_slot), low = d.items.filter((i) => i.active && Number(i.stock) < Number(i.min_level));
  const due = d.assets.filter((a) => a.status !== "retired" && a.due.length);
  const vdue = d.vendors.filter((v) => v.active && [v.contract_to, v.amc_to].some((x) => x && Math.abs((new Date(x) - new Date(d.today)) / 864e5) <= 30));
  const card = (ic, n, l, go, cls = "") => `<button class="card ${cls}" style="text-align:left;cursor:pointer;min-width:150px;flex:1" onclick="go('${go}')"><div style="font-size:26px">${ic}</div><div style="font-size:26px;font-weight:800">${n}</div><div class="muted">${l}</div></button>`;
  m.innerHTML = `${opOff(d)}<div class="row" style="gap:10px;flex-wrap:wrap">
      ${card("🕘", `${k.present}/${k.expected}`, "Staff on duty today", "opAtt")}${card("⏰", k.late, "Late today", "opAtt", k.late ? "warn" : "")}
      ${card("🔁", k.flags, "Photo / location flags (7 days)", "opAtt", k.flags ? "warn" : "")}${card("🧹", `${k.hk_today ?? "–"}/${k.hk_required}`, "Housekeeping present", "hkAttendance")}
      ${card("✋", k.to_approve, "Purchases for you to approve", "opBuy", k.to_approve ? "warn" : "")}${card("🛒", k.open_po, "Orders in progress", "opBuy")}
      ${card("📦", k.low_stock, "Items below minimum", "opStore", k.low_stock ? "warn" : "")}${card("🏷️", k.due30, "AMC / warranty / licence in 30 days", "opAssets", k.due30 ? "warn" : "")}
      ${card("⛔", k.expired, "AMC / licence ended", "opAssets", k.expired ? "warn" : "")}${card("🏢", k.vendor_due, "Vendor contracts ending ±30 days", "opVendors")}</div>
    ${toApp.length ? `<div class="card"><h3>✋ Waiting for your approval</h3>${mtTbl(toApp, [["no", "No."], ["title", "What", (v) => `<b>${esc(v)}</b>`], ["amount", "Amount", (v) => mtRs(v)], ["requested_by_name", "Asked by"], ["id", "", (v) => `<button class="btn xs" onclick="opPr('${v}')">Open</button>`]])}</div>` : ""}
    <div class="g2"><div class="card"><h3>📦 Low stock</h3>${low.length ? mtTbl(low, [["name", "Item"], ["stock", "In stock", (v, r) => `${v} ${esc(r.unit)}`], ["min_level", "Minimum"]]) : `<div class="empty">All items above minimum.</div>`}</div>
      <div class="card"><h3>🏷️ Due soon</h3>${due.length || vdue.length ? `${due.map((a) => `<div style="margin:4px 0"><a href="#" onclick="opAsset('${a.id}');return false">${esc(a.code)} ${esc(a.name)}</a> ${a.due.map(opDueChip).join(" ")}</div>`).join("")}
        ${vdue.map((v) => `<div style="margin:4px 0">🏢 ${esc(v.name)}: ${v.contract_to ? "contract " + opDate(v.contract_to) : ""} ${v.amc_to ? "AMC " + opDate(v.amc_to) : ""}</div>`).join("")}` : `<div class="empty">Nothing in the next 30 days.</div>`}</div></div>
    <div class="card"><h3>🕑 Recent changes</h3>${d.log.length ? mtTbl(d.log.slice(0, 15), [["at", "When", (v) => fmtDateTime(v)], ["by_name", "By"], ["obj", "What"], ["action", "Action"], ["note", "Note"]]) : `<div class="empty">Nothing yet.</div>`}</div>`;
};

// ---------- attendance: day board ----------
VIEWS.opAtt = async (m) => {
  const d0 = await opLoad(); OP.day = OP.day || d0.today;
  const d = await q(sb.rpc("op_att_day", { p_day: OP.day }));
  const fl = (a) => (a?.flags || []).map((f) => `<span class="chip ${f === "SAME_PHOTO" || f === "FAR" ? "rejected" : ""}" title="${OP_FLAG[f] || f}">${(OP_FLAG[f] || f).split(" ")[0]}</span>`).join(" ");
  m.innerHTML = `${opOff(d0)}<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center"><h3 style="margin:0">🕘 Staff attendance ${mtI("Guards and in-house staff check in and out with a selfie on the guard phone. The phone's location and a picture fingerprint are saved: the same photo used again, or a check-in away from the society, is flagged.")}</h3>
      <div class="row" style="gap:6px"><button class="btn s xs" onclick="opDay(-1)">◀</button><input type="date" id="opDayI" value="${OP.day}" max="${d0.today}" onchange="OP.day=this.value;go('opAtt')"><button class="btn s xs" onclick="opDay(1)">▶</button></div></div>
    ${d.hk ? `<div class="vbav">🧹 Housekeeping (supervisor's group photo): <b>${d.hk.present}</b> present of ${d.hk.required} needed${d.hk.flags?.length ? " · " + d.hk.flags.join(", ") : ""}. <a href="#" onclick="go('hkAttendance');return false">Open housekeeping attendance</a></div>` : `<div class="muted">🧹 No housekeeping group photo for this day.</div>`}
    ${d.rows.length ? `<table class="btable"><thead><tr><th>Name</th><th>Shift</th><th>Mark</th><th>In</th><th>Out</th><th>Late / OT</th><th>Flags</th><th></th></tr></thead><tbody>
      ${d.rows.map((r) => { const a = r.att; return `<tr><td><b>${esc(r.name)}</b><div class="muted" style="font-size:12px">${esc(r.role_title || (r.kind === "guard" ? "Guard" : "Staff"))}${r.agency ? " · " + esc(r.agency) : ""}</div></td><td style="font-size:13px">${esc(r.shift || "Off")}</td><td>${opChip(r.code)}</td>
        <td>${a?.in_at ? `${opT(a.in_at)}${a.in_photo ? ` <button class="btn s xs" data-ro="ok" onclick="opOpen('patrol-media','${a.in_photo}')">📷</button>` : ""}${a.in_dist != null ? `<div class="muted" style="font-size:11px">${a.in_dist} m away</div>` : ""}` : "–"}</td>
        <td>${a?.out_at ? `${opT(a.out_at)}${a.out_photo ? ` <button class="btn s xs" data-ro="ok" onclick="opOpen('patrol-media','${a.out_photo}')">📷</button>` : ""}` : "–"}</td>
        <td style="font-size:13px">${a ? `${a.late_min ? `⏰ ${a.late_min} min` : ""}${a.early_min ? ` ⬅ ${a.early_min} min early` : ""}${a.ot_min ? ` ➕ ${(a.ot_min / 60).toFixed(1)} h OT` : ""}` : ""}</td>
        <td>${fl(a)}${a?.fix_reason ? `<div class="muted" style="font-size:11px">✍️ ${esc(a.fix_reason)} – ${esc(a.fixed_by || "")}</div>` : ""}</td>
        <td>${d0.can_edit ? `<button class="btn s xs" onclick="opFix('${r.staff_id}','${esc(r.name)}')">✍️ Correct</button>` : ""}</td></tr>`; }).join("")}</tbody></table>` : `<div class="empty">No staff yet. Add them in the Staff list tab.</div>`}
    <p class="muted" style="font-size:12.5px">Marks: ${Object.entries(OP_CODE).filter(([k]) => k).map(([, c]) => `${c[0]} = ${c[1]}`).join(" · ")}</p></div>`;
};
function opDay(n) { const t = new Date(OP.day + "T12:00:00"); t.setDate(t.getDate() + n); const s = t.toISOString().slice(0, 10); if (s > OP.d.today) return; OP.day = s; go("opAtt"); }
function opFix(id, name) {
  const el = modal(`${opFormHead("✍️ Correct attendance – " + esc(name), "the reason is saved with your name")}
    ${opG(opF(["day", "Date", "date", { req: true }], OP.day), opF(["mark", "Mark", "select", { opts: [["P", "Present"], ["H", "Half day"], ["A", "Absent"], ["LV", "Leave"]], blank: "– from the times –", info: "Choose a mark, or leave it and enter the times." }]))}
    ${opG(opF(["in_at", "Check-in time", "datetime-local"]), opF(["out_at", "Check-out time", "datetime-local"]))}
    ${opF(["reason", "Reason", "area", { req: true, rows: 2, ph: "e.g. Phone was not working, guard on duty seen by Secretary" }])}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const iso = (v) => (v ? v + ":00+05:30" : null);
    if (await opDo("op_att_fix", { p: { staff_id: id, day: opV(el, "day"), mark: opV(el, "mark"), in_at: iso(opV(el, "in_at")), out_at: iso(opV(el, "out_at")), reason: opV(el, "reason") } }, el, "Saved ✓")) { closeModal(); go("opAtt"); }
  };
}

// ---------- shifts & roster ----------
VIEWS.opRoster = async (m) => {
  const d0 = await opLoad(true); const r = await q(sb.rpc("op_roster_get", { p_from: OP.wk || d0.today })); OP.wk = r.from; OP.ros = r;
  const shOpt = d0.shifts.filter((s) => s.active);
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center"><h3 style="margin:0">🗓️ Roster – week of ${opDate(r.from)} ${mtI("Each person follows their usual shift and weekly off from the Staff list. Change a day here to swap shifts or give an off day. 'Usual' removes the change.")}</h3>
      <div class="row" style="gap:6px"><button class="btn s xs" onclick="opWk(-7)">◀ Week</button><button class="btn s xs" onclick="opWk(7)">Week ▶</button>${d0.can_edit ? `<button class="btn s xs" onclick="opCopyWk()">📋 Copy to next week</button>` : ""}</div></div>
    ${r.rows.length ? `<table class="btable" id="opRos"><thead><tr><th>Name</th>${r.days.map((x) => `<th>${OP_DOW[new Date(x + "T12:00:00").getDay()]} ${x.slice(8)}</th>`).join("")}</tr></thead><tbody>
      ${r.rows.map((p) => `<tr><td><b>${esc(p.name)}</b></td>${r.days.map((x) => { const c = p.cells[x]; return `<td><select data-s="${p.staff_id}" data-d="${x}" style="min-width:92px;${c.override ? "border:2px solid #f59e0b" : ""}" ${d0.can_edit ? "" : "disabled"}>
        <option value="" ${!c.override ? "selected" : ""}>Usual${!c.override ? ` (${c.shift ? esc(shOpt.find((s) => s.id === c.shift)?.name || "?") : "off"})` : ""}</option>
        ${shOpt.map((s) => `<option value="${s.id}" ${c.override && c.shift === s.id ? "selected" : ""}>${esc(s.name)}</option>`).join("")}<option value="off" ${c.override && !c.shift ? "selected" : ""}>Off</option></select></td>`; }).join("")}</tr>`).join("")}</tbody></table>
      ${d0.can_edit ? `<button class="btn" style="margin-top:10px" onclick="opRosSave()">💾 Save roster</button>` : ""}` : `<div class="empty">No staff yet.</div>`}</div>
    <div class="card"><div class="row" style="justify-content:space-between"><h3 style="margin:0">⏱️ Shifts</h3>${d0.can_edit ? `<button class="btn s" onclick="opShift()">➕ Shift</button>` : ""}</div>
      ${mtTbl(d0.shifts, [["name", "Shift", (v, s) => `<b>${esc(v)}</b>${s.active ? "" : ' <span class="chip">not used</span>'}`], ["starts", "Starts", (v) => v.slice(0, 5)], ["ends", "Ends", (v, s) => v.slice(0, 5) + (s.ends <= s.starts ? " (next day)" : "")], ["id", "", (v) => (d0.can_edit ? `<button class="btn s xs" onclick="opShift('${v}')">✏️</button>` : "")]])}
      <p class="muted" style="font-size:12.5px">Late after ${d0.cfg.grace_min} min grace · overtime counted after ${d0.cfg.ot_after_min} min past shift end (Settings).</p></div>`;
};
function opWk(n) { const t = new Date(OP.wk + "T12:00:00"); t.setDate(t.getDate() + n); OP.wk = t.toISOString().slice(0, 10); go("opRoster"); }
async function opRosSave() {
  const rows = {}; document.querySelectorAll("#opRos select").forEach((s) => { const c = OP.ros.rows.find((r) => r.staff_id === s.dataset.s).cells[s.dataset.d]; const was = c.override ? (c.shift || "off") : "";
    if (s.value !== was) (rows[s.dataset.s] ||= {})[s.dataset.d] = s.value; });
  const list = Object.entries(rows).map(([staff_id, cells]) => ({ staff_id, cells }));
  if (!list.length) return toast("No changes.");
  if (await opDo("op_roster_save", { p: { rows: list } }, null, "Roster saved ✓")) go("opRoster");
}
async function opCopyWk() {
  const t = new Date(OP.wk + "T12:00:00"); t.setDate(t.getDate() + 7); const to = t.toISOString().slice(0, 10);
  if (!confirm(`Copy this week's changes to the week of ${opDate(to)}? Changes already made there are replaced.`)) return;
  if (await opDo("op_roster_save", { p: { copy_from: OP.wk, to } }, null, "Copied ✓")) { OP.wk = to; go("opRoster"); }
}
function opShift(id) {
  const s = OP.d.shifts.find((x) => x.id === id) || { active: true };
  const el = modal(`${opFormHead(id ? "✏️ Edit shift" : "➕ New shift", "a shift may end the next morning")}${opF(["name", "Name", "text", { req: true, ph: "e.g. Night" }], s.name)}
    ${opG(opF(["starts", "Starts", "time", { req: true }], s.starts?.slice(0, 5)), opF(["ends", "Ends", "time", { req: true }], s.ends?.slice(0, 5)))}${id ? opF(["active", "In use", "check"], s.active) : ""}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => { if (await opDo("op_shift_save", { p: { id: id || null, name: opV(el, "name"), starts: opV(el, "starts"), ends: opV(el, "ends"), active: id ? opV(el, "active") : true } }, el, "Saved ✓")) { closeModal(); go("opRoster"); } };
}

// ---------- monthly sheet ----------
VIEWS.opSheet = async (m) => {
  const d0 = await opLoad(); OP.month = OP.month || d0.today.slice(0, 7);
  const s = await q(sb.rpc("op_att_sheet", { p_month: OP.month + "-01" })); OP.sheet = s;
  const sum = (r) => r.kind === "hk" ? `${r.present} P, ${r.half} ½` : `${r.present}${r.late ? ` (${r.late} late)` : ""} P · ${r.half} ½ · ${r.absent} A · ${r.leave} LV${r.extra ? ` · ${r.extra} X` : ""}${r.ot_hours ? ` · ${r.ot_hours} h OT` : ""}`;
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;flex-wrap:wrap;gap:8px;align-items:center"><h3 style="margin:0">📄 Monthly attendance sheet ${mtI("Use it to check the agency and salary bills: our amount comes from the days worked and the pay set for each person (housekeeping: the supervisor's daily group photo × the rate per person-day).")}</h3>
      <div class="row" style="gap:6px"><input type="month" id="opMon" value="${OP.month}" onchange="OP.month=this.value;go('opSheet')"><button class="btn s xs" data-ro="ok" onclick="opSheetXlsx()">⬇️ Excel</button><button class="btn s xs" data-ro="ok" onclick="opSheetPrint()">🖨️ Print</button></div></div>
    ${s.groups.length ? `<table class="btable"><thead><tr><th>Bill head</th><th>Our amount</th><th>Bills entered</th><th>Difference</th></tr></thead><tbody>${s.groups.map((g) => { const diff = Number(g.billed) - Number(g.computed);
      return `<tr><td>${g.icon} <b>${esc(g.name)}</b></td><td>${mtRs(g.computed)}</td><td>${g.bills.length ? mtRs(g.billed) + ` <span class="muted">(${g.bills.map((b) => esc(b.bill_no || "no number")).join(", ")})</span>` : '<span class="muted">No bill yet</span>'}</td>
        <td>${g.bills.length ? `<span class="chip ${Math.abs(diff) < 1 ? "approved" : diff > 0 ? "rejected" : "info"}">${diff > 0 ? "Billed ₹" + Math.round(diff).toLocaleString("en-IN") + " more" : diff < 0 ? "Billed ₹" + Math.round(-diff).toLocaleString("en-IN") + " less" : "Matches"}</span>` : ""}</td></tr>`; }).join("")}</tbody></table>` : ""}
    ${s.hk_short_days ? `<div class="vbav">🧹 Housekeeping was short of the ${s.hk_required} required staff on <b>${s.hk_short_days}</b> day(s) this month.</div>` : ""}
    <div style="overflow-x:auto"><table class="btable opgrid" style="font-size:12px"><thead><tr><th>Name</th><th>Amount</th><th>Summary</th>${s.days.map((x) => `<th style="padding:3px">${x.slice(8)}</th>`).join("")}<th>Pay</th></tr></thead><tbody>
      ${s.rows.map((r) => `<tr><td style="white-space:nowrap"><b>${esc(r.name)}</b><div class="muted" style="font-size:11px">${r.kind === "hk" ? "Housekeeping" : esc(r.agency || (r.kind === "guard" ? "Guard" : "Society staff"))}</div></td>
        <td><b>${mtRs(r.amount)}</b></td><td style="white-space:nowrap;font-size:11.5px">${sum(r)}</td>${s.days.map((x) => `<td style="padding:2px;text-align:center">${r.codes[x] ? opChip(r.codes[x]) : ""}</td>`).join("")}
        <td style="font-size:11px;white-space:nowrap">${mtRs(r.rate)}/${r.basis}${r.leave_deduct ? `<br>−${mtRs(r.leave_deduct)}/day off` : ""}</td></tr>`).join("")}</tbody></table></div></div>`;
};
async function opSheetXlsx() {
  await loadXlsx(); const s = OP.sheet;
  const rows = [["Name", "Type", ...s.days.map((x) => x.slice(8)), "Present", "Late", "Half", "Absent", "Leave", "Extra", "OT hours", "Rate", "Basis", "Amount"],
    ...s.rows.map((r) => [r.name, r.kind === "hk" ? "Housekeeping" : r.agency || r.kind, ...s.days.map((x) => (OP_CODE[r.codes[x]] || [""])[0].replace("·", "")), r.present, r.late || 0, r.half, r.absent || 0, r.leave || 0, r.extra || 0, r.ot_hours || 0, r.rate, r.basis, r.amount])];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Attendance");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Bill head", "Our amount", "Billed", "Difference"], ...s.groups.map((g) => [g.name, g.computed, g.billed, g.billed - g.computed])]), "Bill check");
  XLSX.writeFile(wb, `Staff_attendance_${OP.month}.xlsx`);
}
function opSheetPrint() {
  const s = OP.sheet, mon = new Date(s.month + "T12:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
  AppPrint.report({ title: "Staff attendance – " + mon, sub: "Guards and society staff: selfie check-in · Housekeeping: supervisor's daily group photo", sign: true,
    tables: [{ title: "Bill check", cols: ["Bill head", "Our amount", "Billed", "Difference"], num: [0, 1, 1, 1], rows: s.groups.map((g) => [g.name, mtRs(g.computed), mtRs(g.billed), mtRs(g.billed - g.computed)]) },
      { title: "Days worked", cols: ["Name", "Present", "Late", "Half", "Absent", "Leave", "Extra", "OT h", "Amount"], num: [0, 1, 1, 1, 1, 1, 1, 1, 1],
        rows: s.rows.map((r) => [r.name, r.present, r.late || 0, r.half, r.absent ?? "–", r.leave ?? "–", r.extra || 0, r.ot_hours || 0, mtRs(r.amount)]) }],
    note: "P present · L late · ½ half day · A absent · LV leave · O off · X duty on an off day." });
}

// ---------- staff list ----------
VIEWS.opStaff = async (m) => {
  const d = await opLoad(true);
  m.innerHTML = `${opOff(d)}<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">👷 Staff list ${mtI("Guards and society staff who check in with a selfie. Housekeeping workers stay in Housekeeping → Workers (their supervisor marks them with a group photo).")}</h3>${d.can_edit ? `<button class="btn" onclick="opStaffF()">➕ Add person</button>` : ""}</div>
    ${d.staff.length ? mtTbl(d.staff, [["name", "Name", (v, s) => `<b>${esc(v)}</b>${s.active ? "" : ' <span class="chip">left</span>'}<div class="muted" style="font-size:12px">${esc(s.role_title || (s.kind === "guard" ? "Guard" : "Society staff"))}</div>`],
      ["login", "Checks in from", (v) => (v ? `🔑 own login ${esc(v)}` : "📱 guard phone (kiosk)")], ["agency", "Agency / head", (v, s) => `${esc(v || "In-house")}<div class="muted" style="font-size:12px">${esc(s.head || "–")}</div>`],
      ["shift_id", "Usual shift", (v, s) => `${esc(d.shifts.find((x) => x.id === v)?.name || "–")}${s.week_off != null ? ` · off ${OP_DOW[s.week_off]}` : ""}`],
      ["rate", "Pay", (v, s) => `${mtRs(v)} / ${s.pay_basis}${Number(s.leave_deduct) ? `<div class="muted" style="font-size:12px">−${mtRs(s.leave_deduct)} per day off</div>` : ""}`],
      ["id", "", (v) => (d.can_edit ? `<button class="btn s xs" onclick="opStaffF('${v}')">✏️ Edit</button>` : "")]]) : `<div class="empty">No staff yet.</div>`}</div>`;
};
function opStaffF(id) {
  const d = OP.d, s = d.staff.find((x) => x.id === id) || { kind: "guard", pay_basis: "month", active: true, rate: 0, leave_deduct: 0 };
  const el = modal(`${opFormHead(id ? "✏️ Edit " + esc(s.name) : "➕ Add person")}
    ${opG(opF(["name", "Name", "text", { req: true }], s.name), opF(["name_gu", "Name in Gujarati"], s.name_gu))}
    ${opG(opF(["kind", "Type", "select", { req: true, blank: false, opts: [["guard", "Guard"], ["society", "Society staff (gardener, pool, office…)"]] }], s.kind), opF(["role_title", "Job title", "text", { ph: "e.g. Gardener" }], s.role_title))}
    ${opG(opF(["guard_id", "Own login (guard app)", "select", { blank: "No login – checks in on the guard phone", opts: d.logins.map((g) => [g.id, `${g.code} – ${g.name}`]), info: "With an own login the person can check in only from it. Without one, they choose their name on the guard phone and take a selfie." }], s.guard_id),
          opF(["phone_last4", "Mobile – last 4 digits", "text", { max: 4, ph: "1234" }], s.phone_last4))}
    ${opG(opF(["head_id", "Bill head", "select", { opts: d.heads.map((h) => [h.id, h.icon + " " + h.name]), info: "Where this person's cost goes – used to check the agency or salary bill in the monthly sheet." }], s.head_id), opF(["agency", "Agency", "text", { ph: "Leave empty for in-house" }], s.agency))}
    ${opG(opF(["shift_id", "Usual shift", "select", { opts: d.shifts.filter((x) => x.active).map((x) => [x.id, `${x.name} ${x.starts.slice(0, 5)}–${x.ends.slice(0, 5)}`]) }], s.shift_id), opF(["week_off", "Weekly off", "select", { blank: "No weekly off", opts: OP_DOW.map((x, i) => [i, x]) }], s.week_off))}
    ${opG(opF(["pay_basis", "Paid", "select", { req: true, blank: false, opts: [["month", "Per month"], ["day", "Per day worked"], ["shift", "Per shift worked"]] }], s.pay_basis), opF(["rate", "Rate (₹)", "number", { min: 0 }], s.rate))}
    ${opG(opF(["leave_deduct", "Deduction per day off (₹)", "number", { min: 0, info: "Monthly pay only: taken off for each absent or leave day (half for a half day). In-house guards: ₹550." }], s.leave_deduct), opF(["joined_on", "Joined on", "date", { info: "Days before this are not counted as absent." }], s.joined_on))}
    ${id ? opF(["active", "Still working here", "check"], s.active) : ""}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const p = { id: id || null }; ["name", "name_gu", "kind", "role_title", "guard_id", "phone_last4", "head_id", "agency", "shift_id", "week_off", "pay_basis", "rate", "leave_deduct", "joined_on"].forEach((k) => (p[k] = opV(el, k)));
    p.active = id ? opV(el, "active") : true;
    if (await opDo("op_staff_save", { p }, el, "Saved ✓")) { closeModal(); go("opStaff"); }
  };
}

// ---------- vendors ----------
VIEWS.opVendors = async (m) => {
  const d = await opLoad(true); const t = d.today;
  const end = (x, l) => (x ? `<span class="chip ${x < t ? "rejected" : (new Date(x) - new Date(t)) / 864e5 <= 30 ? "pending" : ""}">${l} ${opDate(x)}</span>` : "");
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">🏢 Vendors ${mtI("One vendor list for the whole app: Billing uses the same list. Contract and AMC end dates get reminders 30 and 7 days before.")}</h3>
      <div class="row" style="gap:6px"><input id="opVq" placeholder="🔍 Search" oninput="opVfilter(this.value)" style="max-width:200px">${d.can_edit ? `<button class="btn" onclick="opVendor()">➕ Vendor</button>` : ""}</div></div>
    <table class="btable" id="opVt"><thead><tr><th>Vendor</th><th>Contact</th><th>GSTIN / PAN</th><th>Contract / AMC</th><th>Spent this FY</th><th></th></tr></thead><tbody>
      ${d.vendors.map((v) => `<tr data-q="${esc((v.name + " " + (v.category || "") + " " + (v.services || "")).toLowerCase())}"><td><b>${esc(v.name)}</b>${v.active ? "" : ' <span class="chip">not used</span>'}<div class="muted" style="font-size:12px">${esc(v.category || "")}${v.services ? " · " + esc(v.services) : ""}</div></td>
        <td style="font-size:13px">${esc(v.contact_name || "")}${v.phone ? `<div>📞 ${esc(v.phone)}</div>` : ""}${v.email ? `<div>✉️ ${esc(v.email)}</div>` : ""}</td><td class="mono" style="font-size:12px">${esc(v.gstin || "–")}<br>${esc(v.pan || "")}</td>
        <td>${end(v.contract_to, "Contract")} ${end(v.amc_to, "AMC")}${v.assets ? `<div class="muted" style="font-size:12px">${v.assets} asset(s) under AMC</div>` : ""}</td><td>${mtRs(v.spend)}</td>
        <td>${d.can_edit ? `<button class="btn s xs" onclick="opVendor('${v.id}')">✏️ Edit</button>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
};
function opVfilter(s) { s = s.toLowerCase(); document.querySelectorAll("#opVt tbody tr").forEach((tr) => (tr.style.display = tr.dataset.q.includes(s) ? "" : "none")); }
function opVendor(id) {
  const d = OP.d, v = d.vendors.find((x) => x.id === id) || { active: true };
  const el = modal(`${opFormHead(id ? "✏️ " + esc(v.name) : "➕ New vendor", "bank details are shown masked")}
    ${opG(opF(["name", "Vendor name", "text", { req: true }], v.name), opF(["category", "Category", "text", { ph: "e.g. Electrical, Plumbing, Security" }], v.category))}
    ${opF(["services", "Services / items supplied"], v.services)}
    ${opG(opF(["contact_name", "Contact person"], v.contact_name), opF(["phone", "Mobile", "tel", { max: 14 }], v.phone))}
    ${opG(opF(["email", "Email", "email"], v.email), opF(["head_id", "Usual bill head", "select", { opts: d.heads.map((h) => [h.id, h.icon + " " + h.name]) }], v.head_id))}
    ${opF(["address", "Address", "area", { rows: 2 }], v.address)}
    ${opG(opF(["gstin", "GSTIN", "text", { max: 15, ph: "24ABCDE1234F1Z5" }], v.gstin), opF(["pan", "PAN", "text", { max: 10, ph: "ABCDE1234F" }], v.pan))}
    <h4>🏦 Bank (for payments)</h4>${opG(opF(["bank_holder", "Account name"], v.bank_holder), opF(["bank_name", "Bank"], v.bank_name))}
    ${opG(opF(["bank_account", "Account number", "text", { max: 18, ph: v.bank_last4 ? `Unchanged (xxxx${v.bank_last4})` : "", info: "Leave empty to keep the saved number." }], ""), opF(["bank_ifsc", "IFSC", "text", { max: 11, ph: "SBIN0001234" }], v.bank_ifsc))}
    ${v.bank_last4 && id ? `<button class="btn s xs" type="button" onclick="opBank('${id}')">👁 Show full account number</button>` : ""}
    <h4>📄 Contract & AMC</h4>${opG(opF(["contract_from", "Contract from", "date"], v.contract_from), opF(["contract_to", "Contract until", "date"], v.contract_to))}
    ${opG(opF(["amc_from", "AMC from", "date"], v.amc_from), opF(["amc_to", "AMC until", "date"], v.amc_to))}${opG(opF(["amc_amount", "AMC amount (₹ per year)", "number", { min: 0 }], v.amc_amount), "")}
    ${opF(["notes", "Notes", "area", { rows: 2 }], v.notes)}${id ? opF(["active", "In use", "check"], v.active) : ""}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const p = { id: id || null }; ["name", "category", "services", "contact_name", "phone", "email", "head_id", "address", "gstin", "pan", "bank_holder", "bank_name", "bank_account", "bank_ifsc", "contract_from", "contract_to", "amc_from", "amc_to", "amc_amount", "notes"].forEach((k) => (p[k] = opV(el, k)));
    p.active = id ? opV(el, "active") : true;
    if (await opDo("op_vendor_save", { p }, el, "Saved ✓")) { closeModal(); go("opVendors"); }
  };
}
async function opBank(id) {
  const why = prompt("Why do you need the full account number? (saved in the log)"); if (why === null) return;
  const { data, error } = await sb.rpc("op_vendor_bank", { p_id: id, p_reason: why });
  if (error) return toast(bdFieldErrs(error)[0]?.m || friendly(error), "err");
  alert("Account number: " + (data.bank_account || "–"));
}

// ---------- purchases ----------
VIEWS.opBuy = async (m) => {
  const d = await opLoad(true), c = d.cfg;
  const F = { open: (r) => !["billed", "cancelled", "rejected"].includes(r.status) || (r.status === "billed" && !r.paid), mine: (r) => !!r.my_slot, done: (r) => r.status === "billed", all: () => true };
  const list = d.prs.filter(F[OP.pf] || F.open);
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">🛒 Purchases ${mtI("Request → quotations → approval by amount → purchase order (outward number) → received (inward number, stock added) → vendor bill in Billing → payment in Accounts.")}</h3>
      ${d.can_edit ? `<button class="btn" onclick="opPrF()">➕ New purchase request</button>` : ""}</div>
    <div class="vbav" style="font-size:13px">✋ Approval: ${c.slabs.map((s, i) => `${s.upto ? `up to ${mtRs(s.upto)}` : `above ${mtRs(c.slabs[i - 1]?.upto || 0)}`} → ${s.roles.map((r) => opCat(OP_ROLES, r)).join(s.all ? " + " : " or ")}`).join(" · ")} · 📑 ${c.quotes_need} quotations above ${mtRs(c.quotes_over)}. Nobody approves their own request.</div>
    <div class="row" style="gap:6px;margin:8px 0;flex-wrap:wrap">${[["open", "Open"], ["mine", `For me to approve (${d.kpi.to_approve})`], ["done", "Billed"], ["all", "All"]].map(([k, l]) => `<button class="btn ${OP.pf === k ? "" : "s"} xs" data-ro="ok" onclick="OP.pf='${k}';go('opBuy')">${l}</button>`).join("")}</div>
    ${list.length ? `<table class="btable"><thead><tr><th>No.</th><th>What</th><th>Amount</th><th>Vendor</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((r) => { const ch = r.quotes.find((x) => x.chosen); return `<tr><td class="mono" style="font-size:12px">${esc(r.no)}${r.po_no ? `<br>${esc(r.po_no)}` : ""}</td><td><b>${esc(r.title)}</b><div class="muted" style="font-size:12px">${r.kind === "service" ? "🛠️ Service" : "📦 Goods"} · ${esc(r.head || "")} · ${esc(r.requested_by_name || "")}</div></td>
        <td>${mtRs(r.amount ?? ch?.total ?? r.est_amount)}</td><td>${esc(ch?.vendor || "–")}<div class="muted" style="font-size:12px">${r.quotes.length} quote(s)</div></td>
        <td><span class="chip ${OP_PR[r.status][1]}">${OP_PR[r.status][0]}</span>${r.paid ? ' <span class="chip approved">Paid</span>' : ""}${r.status === "pending" ? `<div class="muted" style="font-size:12px">Waiting: ${(r.waiting_for || []).map((x) => opCat(OP_ROLES, x)).join(", ")}</div>` : ""}</td>
        <td><button class="btn ${r.my_slot ? "" : "s"} xs" data-ro="ok" onclick="opPr('${r.id}')">${r.my_slot ? "✋ Review" : "Open"}</button></td></tr>`; }).join("")}</tbody></table>` : `<div class="empty">Nothing here.</div>`}</div>`;
};
function opPrF(id) {
  const d = OP.d, r = d.prs.find((x) => x.id === id) || { kind: "goods", items: [{ name: "", qty: 1, unit: "nos", rate: "" }] };
  const line = (it = {}) => `<div class="row oplines" style="gap:6px;margin-bottom:6px"><input placeholder="Item / work" value="${esc(it.name || "")}" style="flex:3"><input type="number" min="0" step="0.01" placeholder="Qty" value="${it.qty ?? ""}" style="flex:1;min-width:60px">
    <input placeholder="Unit" value="${esc(it.unit || "nos")}" style="flex:1;min-width:60px"><input type="number" min="0" step="0.01" placeholder="Est. rate ₹" value="${it.rate || ""}" style="flex:1;min-width:80px"><button class="btn s xs" type="button" onclick="this.parentElement.remove()">✖</button></div>`;
  const el = modal(`${opFormHead(id ? "✏️ Edit " + esc(r.no) : "➕ New purchase request", "add quotations after saving")}
    ${opF(["title", "What is needed", "text", { req: true, ph: "e.g. LED bulbs for B block staircase" }], r.title)}
    ${opG(opF(["kind", "Type", "select", { req: true, blank: false, opts: [["goods", "📦 Goods"], ["service", "🛠️ Service / work"]] }], r.kind), opF(["head_id", "Expense head", "select", { req: true, opts: d.heads.map((h) => [h.id, h.icon + " " + h.name]), info: "The vendor bill is made under this head in Billing." }], r.head_id))}
    ${opF(["details", "Why / details", "area", { rows: 2 }], r.details)}
    <div data-f><label for="of_items">Lines ${mtR()} ${mtI("The estimated rate is only for the estimate; the quotation decides the amount.")}</label><div id="of_items">${(r.items.length ? r.items : [{}]).map(line).join("")}</div>
      <button class="btn s xs" type="button" onclick="this.previousElementSibling.insertAdjacentHTML('beforeend', opPrLine())">➕ Line</button></div>
    ${opG(opF(["need_by", "Needed by", "date"], r.need_by), opF(["quotes_skip", "Why fewer quotations (if any)", "text", { info: `Needed only when there are fewer than ${d.cfg.quotes_need} quotations above ${mtRs(d.cfg.quotes_over)} – e.g. only the AMC vendor may do this work.` }], r.quotes_skip))}${opBtns()}`);
  window.opPrLine = () => line();
  el.querySelector("#ofGo").onclick = async () => {
    const items = [...el.querySelectorAll(".oplines")].map((x) => { const i = x.querySelectorAll("input"); return { name: i[0].value, qty: i[1].value, unit: i[2].value, rate: i[3].value }; }).filter((x) => x.name || x.qty);
    const p = { id: id || null, items }; ["title", "kind", "head_id", "details", "need_by", "quotes_skip"].forEach((k) => (p[k] = opV(el, k)));
    const x = await opDo("op_pr_save", { p }, el, "Saved ✓"); if (x) { closeModal(); await opLoad(true); opPr(x.id); }
  };
}
async function opPr(id) {
  const d = await opLoad(), r = d.prs.find((x) => x.id === id); if (!r) return;
  OP.cur = r; const ed = d.can_edit, ch = r.quotes.find((x) => x.chosen);
  const need = (r.amount ?? ch?.total ?? r.est_amount) > d.cfg.quotes_over ? d.cfg.quotes_need : 1;
  const steps = ["draft", "pending", "approved", "ordered", "received", "billed"], si = steps.indexOf(r.status);
  modal(`<div class="bdform"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap"><h3 style="margin:0">🛒 ${esc(r.title)}</h3><span class="chip ${OP_PR[r.status][1]}">${OP_PR[r.status][0]}</span></div>
    <p class="muted">${esc(r.no)} · ${r.kind === "service" ? "Service" : "Goods"} · ${esc(r.head || "")} · asked by ${esc(r.requested_by_name || "")} on ${opDate(r.created_at)}${r.need_by ? " · needed by " + opDate(r.need_by) : ""}</p>
    ${si >= 0 ? `<div class="row" style="gap:4px;flex-wrap:wrap;font-size:12px">${["Request", "Approval", "Approved", "PO", "Received", "Bill"].map((l, i) => `<span class="chip ${i < si ? "approved" : i === si ? "info" : ""}">${i < si ? "✓ " : ""}${l}</span>`).join("→")}</div>` : ""}
    ${r.reason ? `<div class="vbav">💬 ${esc(r.reason)}</div>` : ""}${r.details ? `<p>${esc(r.details)}</p>` : ""}
    ${mtTbl(r.items, [["name", "Item / work"], ["qty", "Qty", (v, x) => `${v} ${esc(x.unit)}`], ["rate", "Est. rate", (v) => (Number(v) ? mtRs(v) : "–")]])}<p class="muted">Estimate ${mtRs(r.est_amount)}</p>
    <h4>📑 Quotations <span class="muted" style="font-weight:400">(${r.quotes.length} of ${need} needed${r.quotes_skip ? " · reason for fewer: " + esc(r.quotes_skip) : ""})</span></h4>
    <div id="of_quotes"></div><div id="of_chosen"></div>
    ${r.quotes.length ? mtTbl(r.quotes, [["vendor", "Vendor", (v, q) => `${q.chosen ? "✅ " : ""}<b>${esc(v)}</b>${q.note ? `<div class="muted" style="font-size:12px">${esc(q.note)}</div>` : ""}`], ["amount", "Amount", (v) => mtRs(v)], ["gst", "GST", (v) => mtRs(v)], ["total", "Total", (v) => `<b>${mtRs(v)}</b>`],
      ["valid_till", "Valid till", (v) => opDate(v)], ["id", "", (v, q) => `${q.file_path ? `<button class="btn s xs" data-ro="ok" onclick="opOpen('ops','${q.file_path}')">📎</button>` : ""}${ed && r.status === "draft" ? `${q.chosen ? "" : `<button class="btn xs" onclick="opQAct('${v}','choose')">Choose</button>`}<button class="btn s xs" onclick="opQuote('${v}')">✏️</button><button class="btn s xs" onclick="opQAct('${v}','delete')">🗑</button>` : ""}`]]) : `<div class="muted">No quotations yet.</div>`}
    ${ed && r.status === "draft" ? `<button class="btn s xs" onclick="opQuote()">➕ Add quotation</button>` : ""}
    ${r.slab ? `<h4>✋ Approval – ${mtRs(r.amount)} needs ${r.slab.roles.map((x) => opCat(OP_ROLES, x)).join(r.slab.all ? " + " : " or ")}</h4>${r.approvals.length ? r.approvals.map((a) => `<div>✅ ${esc(a.name)} (${esc(opCat(OP_ROLES, a.role) || a.role)}) · ${fmtDateTime(a.at)}${a.note ? " · " + esc(a.note) : ""}</div>`).join("") : '<div class="muted">No approvals yet.</div>'}` : ""}
    ${r.po_no ? `<h4>📤 Purchase order</h4><div><b>${esc(r.po_no)}</b> · ${opDate(r.po_date)}${r.delivery_by ? " · deliver by " + opDate(r.delivery_by) : ""} <button class="btn s xs" data-ro="ok" onclick="opPoPrint()">🖨️ Print PO</button></div>` : ""}
    ${r.grn_no ? `<h4>📥 Received</h4><div><b>${esc(r.grn_no)}</b> · ${opDate(r.received_on)} · ${esc(r.received_note || "")} – ${esc(r.received_by_name || "")}</div>` : ""}
    ${r.bill_id ? `<h4>🧾 Bill</h4><div>Bill made in Billing (${esc(r.bill_status || "")})${r.paid ? " · <b>paid</b>" : ""}. <a href="#" onclick="closeModal();go('bills');return false">Open Billing</a></div>` : ""}
    <div class="row" style="gap:6px;margin-top:14px;flex-wrap:wrap">
      ${ed && r.status === "draft" ? `<button class="btn s" onclick="opPrF('${r.id}')">✏️ Edit request</button><button class="btn" onclick="opPrAct('submit')">📨 Send for approval</button>` : ""}
      ${r.my_slot ? `<button class="btn" onclick="opPrAct('approve')">✅ Approve as ${esc(opCat(OP_ROLES, r.my_slot) || "super admin")}</button><button class="btn s" onclick="opPrAct('return')">↩️ Send back</button><button class="btn s" onclick="opPrAct('reject')">❌ Reject</button>` : ""}
      ${ed && r.status === "approved" ? `<button class="btn" onclick="opOrder()">📤 Issue purchase order</button>` : ""}
      ${ed && r.status === "ordered" ? `<button class="btn" onclick="opReceive()">📥 Mark received</button>` : ""}
      ${ed && r.status === "received" ? `<button class="btn" onclick="opBill()">🧾 Make the vendor bill</button>` : ""}
      ${ed && ["draft", "pending", "approved", "ordered", "rejected"].includes(r.status) ? `<button class="btn s" onclick="opPrAct('cancel')">✖ Cancel request</button>` : ""}
      <button class="btn s" onclick="closeModal()">Close</button></div></div>`);
}
async function opReopen() { closeModal(); await opLoad(true); if (OP.cur) opPr(OP.cur.id); }
async function opPrAct(a) {
  let p = {};
  if (["return", "reject", "cancel"].includes(a)) { const n = prompt(a === "cancel" ? "Reason for cancelling:" : a === "reject" ? "Reason for rejecting (the requester sees it):" : "What should be changed? (the requester sees it)"); if (n === null) return; p.note = n; }
  if (a === "approve") { const n = prompt("Note with your approval (optional):"); if (n === null) return; p.note = n; }
  const { error } = await sb.rpc("op_pr_act", { p_id: OP.cur.id, p_action: a, p });
  if (error) { const fe = bdFieldErrs(error); if (fe.length) { const box = document.querySelector(".modal #of_quotes"); if (box) box.innerHTML = fe.map((x) => `<div class="ferr" role="alert">⚠ ${esc(x.m)}</div>`).join(""); return toast(fe[0].m, "err"); } return toast(friendly(error), "err"); }
  toast({ submit: "Sent for approval ✓", approve: "Approved ✓", return: "Sent back ✓", reject: "Rejected", cancel: "Cancelled" }[a]); OP.at = 0; opReopen();
}
function opQuote(qid) {
  const r = OP.cur, x = r.quotes.find((y) => y.id === qid) || {};
  const el = modal(`${opFormHead(qid ? "✏️ Edit quotation" : "➕ Quotation for " + esc(r.no), "photo or PDF of the quotation is best")}
    ${opF(["vendor_id", "Vendor", "select", { req: true, opts: OP.d.vendors.filter((v) => v.active).map((v) => [v.id, v.name]), info: "New vendor? Add it in the Vendors tab first." }], x.vendor_id)}
    ${opG(opF(["amount", "Amount before GST (₹)", "number", { req: true, min: 0, step: "0.01" }], x.amount), opF(["gst", "GST (₹)", "number", { min: 0, step: "0.01" }], x.gst ?? 0))}
    ${opG(opF(["valid_till", "Valid till", "date"], x.valid_till), opF(["delivery_days", "Delivery in (days)", "number", { min: 0 }], x.delivery_days))}
    ${opF(["note", "Note", "text", { ph: "e.g. includes installation" }], x.note)}
    <div data-f><label for="of_file">Quotation file (photo / PDF, up to 10 MB)</label><input type="file" id="of_file" accept="image/*,application/pdf"></div>${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const f = el.querySelector("#of_file").files[0]; const path = await opUpload(f, "quotes/" + r.id); if (path === false) return;
    const p = { pr_id: r.id, id: qid || null, file_path: path }; ["vendor_id", "amount", "gst", "valid_till", "delivery_days", "note"].forEach((k) => (p[k] = opV(el, k)));
    if (await opDo("op_quote_save", { p }, el, "Saved ✓")) opReopen();
  };
}
async function opQAct(qid, k) {
  if (k === "delete" && !confirm("Remove this quotation?")) return;
  if (await opDo("op_quote_save", { p: { pr_id: OP.cur.id, id: qid, [k]: true } }, null, k === "choose" ? "Chosen ✓" : "Removed")) opReopen();
}
function opOrder() {
  const r = OP.cur, ch = r.quotes.find((x) => x.chosen);
  const el = modal(`${opFormHead("📤 Purchase order", "it gets the next outward number")}<p>To <b>${esc(ch?.vendor || "")}</b> for <b>${mtRs(ch?.total)}</b> (incl. GST ${mtRs(ch?.gst)}).</p>
    ${opF(["delivery_by", "Deliver / complete by", "date"], "")}${opF(["terms", "Terms printed on the PO", "area", { rows: 4 }], OP.d.cfg.po_terms)}${opBtns("Issue PO")}`);
  el.querySelector("#ofGo").onclick = async () => { const x = await opDo("op_pr_act", { p_id: r.id, p_action: "order", p: { delivery_by: opV(el, "delivery_by"), terms: opV(el, "terms") } }, el, "PO issued ✓"); if (x) { OP.cur = x; opReopen(); opPoPrint(x); } };
}
function opPoPrint(x) {
  const r = x || OP.cur, ch = r.quotes.find((q) => q.chosen), v = OP.d.vendors.find((y) => y.id === ch?.vendor_id) || {};
  AppPrint.report({ title: "Purchase order " + r.po_no, sub: `Date ${opDate(r.po_date)} · Our ref. ${r.no}${r.delivery_by ? " · Deliver by " + opDate(r.delivery_by) : ""}`, sign: true,
    tables: [{ title: "To", cols: ["Vendor", "Details"], rows: [[v.name || ch?.vendor || "", [v.address, v.phone && "Mobile " + v.phone, v.gstin && "GSTIN " + v.gstin].filter(Boolean).join(" · ")]] },
      { title: r.title, cols: ["#", "Item / work", "Quantity"], num: [0, 0, 1], rows: r.items.map((it, i) => [i + 1, it.name, `${it.qty} ${it.unit}`]) },
      { title: "Amount (as per your quotation)", cols: ["", "₹"], num: [0, 1], rows: [["Amount", mtRs(ch?.amount)], ["GST", mtRs(ch?.gst)], { bold: true, c: ["Total", mtRs(ch?.total)] }, ["In words", AppPrint.words ? AppPrint.words(Number(ch?.total || 0)) : ""]] },
      { title: "Terms", cols: ["Terms"], rows: (r.po_terms || "").split("\n").filter(Boolean).map((t) => [t]) }],
    note: "Please quote the PO number on your bill. Approved by: " + r.approvals.map((a) => `${a.name} (${opCat(OP_ROLES, a.role) || a.role})`).join(", ") });
}
function opReceive() {
  const r = OP.cur, items = OP.d.items.filter((i) => i.active);
  const el = modal(`${opFormHead("📥 Mark received – " + esc(r.po_no), "gets an inward number")}
    ${opF(["received_on", "Received on", "date", { req: true }], OP.d.today)}${opF(["note", "What was received / work done", "area", { req: true, rows: 2, ph: "e.g. 20 bulbs received in good condition" }])}
    ${r.kind === "goods" ? `<h4>📦 Add to the store (optional)</h4><p class="muted" style="font-size:12.5px">Pick the store item for each line that goes into stock.</p>
      ${r.items.map((it, i) => `<div class="row oprcv" style="gap:6px;margin-bottom:6px;align-items:center"><span style="flex:2">${esc(it.name)}</span><select style="flex:2"><option value="">– not stocked –</option>${items.map((s) => `<option value="${s.id}" ${s.name.toLowerCase() === it.name.toLowerCase() ? "selected" : ""}>${esc(s.name)} (${esc(s.unit)})</option>`).join("")}</select>
        <input type="number" min="0" step="0.01" value="${it.qty}" style="flex:1;min-width:60px" aria-label="Quantity"><input type="number" min="0" step="0.01" value="${it.rate || ""}" placeholder="Rate ₹" style="flex:1;min-width:70px" aria-label="Rate"></div>`).join("")}` : ""}
    <div data-f><label for="of_photo">Delivery photo (optional)</label><input type="file" id="of_photo" accept="image/*"></div>${opBtns("Save")}`);
  el.querySelector("#ofGo").onclick = async () => {
    const photo = await opUpload(el.querySelector("#of_photo").files[0], "received/" + r.id); if (photo === false) return;
    const stock = [...el.querySelectorAll(".oprcv")].map((x) => ({ item_id: x.querySelector("select").value, qty: x.querySelectorAll("input")[0].value, rate: x.querySelectorAll("input")[1].value })).filter((x) => x.item_id);
    if (await opDo("op_pr_act", { p_id: r.id, p_action: "receive", p: { received_on: opV(el, "received_on"), note: opV(el, "note"), photo, stock } }, el, "Received ✓")) opReopen();
  };
}
function opBill() {
  const r = OP.cur, ch = r.quotes.find((x) => x.chosen);
  const el = modal(`${opFormHead("🧾 Vendor bill for " + esc(r.po_no), "it is saved as a draft bill in Billing for approval and payment")}
    ${opG(opF(["bill_no", "Vendor's bill number", "text", { req: true }]), opF(["bill_date", "Bill date", "date", { req: true }], OP.d.today))}
    ${opG(opF(["amount", "Amount before GST (₹)", "number", { min: 0, step: "0.01", info: "Defaults to the approved quotation." }], ch?.amount), opF(["gst", "GST (₹)", "number", { min: 0, step: "0.01" }], ch?.gst))}
    <div data-f><label for="of_file">Bill copy (photo / PDF)</label><input type="file" id="of_file" accept="image/*,application/pdf"></div>${opBtns("Make bill")}`);
  el.querySelector("#ofGo").onclick = async () => {
    const amt = Number(opV(el, "amount")); if (ch && amt > Number(ch.amount) && !confirm(`The bill (${mtRs(amt)}) is more than the approved quotation (${mtRs(ch.amount)}). Continue?`)) return;
    const f = el.querySelector("#of_file").files[0]; let path = null;
    if (f) { const ext = f.type === "application/pdf" ? "pdf" : "jpg", pth = `po/${r.id}_${Date.now()}.${ext}`; const up = await sb.storage.from("bills").upload(pth, f, { contentType: f.type }); if (up.error) return toast(friendly(up.error), "err"); path = pth; }
    if (await opDo("op_pr_act", { p_id: r.id, p_action: "bill", p: { bill_no: opV(el, "bill_no"), bill_date: opV(el, "bill_date"), amount: opV(el, "amount"), gst: opV(el, "gst"), file_path: path } }, el, "Draft bill made in Billing ✓")) opReopen();
  };
}

// ---------- assets ----------
VIEWS.opAssets = async (m) => {
  const d = await opLoad(true), cats = d.cfg.asset_cats, f = OP.af;
  const list = d.assets.filter((a) => (!f.cat || a.category === f.cat) && (!f.st || (f.st === "due" ? a.due.length : a.status === f.st)) && (!f.q || (a.code + " " + a.name + " " + a.location + " " + (a.serial_no || "")).toLowerCase().includes(f.q.toLowerCase())));
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">🏷️ Assets ${mtI("Lifts, pumps, DG, solar, CCTV, gym equipment, furniture… Each gets a QR sticker; scanning it opens the asset with its service history. Reminders go 30 and 7 days before AMC, warranty, licence and service dates.")}</h3>
      <div class="row" style="gap:6px">${d.can_edit ? `<button class="btn" onclick="opAssetF()">➕ Asset</button>` : ""}<button class="btn s" data-ro="ok" onclick="opQr()">🏷️ Print QR stickers</button><button class="btn s" data-ro="ok" onclick="opAssetXlsx()">⬇️ Excel</button></div></div>
    <div class="row" style="gap:6px;margin:8px 0;flex-wrap:wrap"><input placeholder="🔍 Code, name, place, serial" value="${esc(f.q)}" onchange="OP.af.q=this.value;go('opAssets')" style="max-width:220px">
      <select onchange="OP.af.cat=this.value;go('opAssets')"><option value="">All categories</option>${cats.map(([k, l]) => `<option value="${k}" ${f.cat === k ? "selected" : ""}>${l}</option>`).join("")}</select>
      <select onchange="OP.af.st=this.value;go('opAssets')"><option value="">Any status</option><option value="due" ${f.st === "due" ? "selected" : ""}>⏰ Due in 30 days</option>${Object.entries(OP_AST).map(([k, [l]]) => `<option value="${k}" ${f.st === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
    ${list.length ? `<table class="btable"><thead><tr><th><input type="checkbox" data-ro="ok" onchange="document.querySelectorAll('.opqa').forEach(x=>x.checked=this.checked)" aria-label="Select all"></th><th>Asset</th><th>Where</th><th>AMC</th><th>Due</th><th>Status</th><th></th></tr></thead><tbody>
      ${list.map((a) => `<tr><td><input type="checkbox" class="opqa" data-ro="ok" value="${a.id}" aria-label="Select ${esc(a.code)}"></td><td><span class="mono" style="font-size:12px">${esc(a.code)}</span><br><b>${esc(a.name)}</b><div class="muted" style="font-size:12px">${esc(opCat(cats, a.category))}${a.make ? " · " + esc(a.make) : ""}${a.model ? " " + esc(a.model) : ""}</div></td>
        <td style="font-size:13px">${esc(a.location)}${a.block ? ` · ${esc(a.block)}` : ""}</td><td style="font-size:13px">${esc(a.amc_vendor || "–")}${a.amc_to ? `<div class="muted">until ${opDate(a.amc_to)}</div>` : ""}</td>
        <td>${a.due.map(opDueChip).join(" ") || "–"}</td><td><span class="chip ${OP_AST[a.status][1]}">${OP_AST[a.status][0]}</span></td><td><button class="btn s xs" data-ro="ok" onclick="opAsset('${a.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No assets match.</div>`}</div>`;
};
async function opAsset(id, token) {
  const a = token ? await q(sb.rpc("op_asset_by_qr", { p_token: token })) : await q(sb.rpc("op_asset_get", { p_id: id })); const d = await opLoad(); OP.asset = a;
  const row = (l, v) => (v ? `<tr><td class="muted" style="width:40%">${l}</td><td>${v}</td></tr>` : "");
  modal(`<div class="bdform"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap"><h3 style="margin:0">🏷️ ${esc(a.name)}</h3><span class="chip ${OP_AST[a.status][1]}">${OP_AST[a.status][0]}</span></div>
    <p class="muted">${esc(a.code)} · ${esc(opCat(d.cfg.asset_cats, a.category))} · ${esc(a.location)}${a.block ? " · " + esc(a.block) + " block" : ""}</p>${a.due.length ? `<p>${a.due.map(opDueChip).join(" ")}</p>` : ""}
    <table class="btable" style="font-size:13.5px"><tbody>${row("Make / model", esc([a.make, a.model].filter(Boolean).join(" ")))}${row("Serial no.", esc(a.serial_no || ""))}${row("Purchased", a.purchase_date ? opDate(a.purchase_date) + (a.cost ? " · " + mtRs(a.cost) : "") : "")}
      ${row("Warranty until", a.warranty_until ? opDate(a.warranty_until) : "")}${row("AMC", a.amc_vendor ? `${esc(a.amc_vendor)} · ${opDate(a.amc_from)} → ${opDate(a.amc_to)}${a.amc_amount ? " · " + mtRs(a.amc_amount) : ""}` : "")}
      ${row("Licence / certificate", a.licence_until ? `${esc(a.licence_no || "")} until ${opDate(a.licence_until)}` : "")}${row("Service", a.service_every_days ? `every ${a.service_every_days} days · last ${opDate(a.last_service)} · next ${opDate(a.next_service)}` : "")}
      ${row("Spent on service", mtRs(a.service_cost))}${row("Notes", esc(a.notes || ""))}</tbody></table>
    ${a.photo_path ? `<button class="btn s xs" data-ro="ok" onclick="opOpen('ops','${a.photo_path}')">🖼️ Photo</button>` : ""}
    <h4>🔧 Service history</h4>${a.history.length ? mtTbl(a.history, [["on_date", "Date", (v) => opDate(v)], ["kind", "What", (v) => OP_SVC[v] || v], ["note", "Details", (v, s) => `${esc(v)}${s.down_hours ? `<div class="muted" style="font-size:12px">down ${s.down_hours} h</div>` : ""}`], ["vendor", "Vendor", (v) => esc(v || "–")], ["cost", "Cost", (v) => mtRs(v)], ["file_path", "", (v) => (v ? `<button class="btn s xs" data-ro="ok" onclick="opOpen('ops','${v}')">📎</button>` : "")]]) : `<div class="muted">No service entries yet.</div>`}
    <div class="row" style="gap:6px;margin-top:12px;flex-wrap:wrap">${d.can_edit ? `<button class="btn" onclick="opSvc()">➕ Service / repair entry</button><button class="btn s" onclick="opAssetF('${a.id}')">✏️ Edit</button>` : ""}<button class="btn s" data-ro="ok" onclick="opQr(['${a.id}'])">🏷️ QR sticker</button><button class="btn s" onclick="closeModal()">Close</button></div></div>`);
}
function opAssetF(id) {
  const d = OP.d, a = d.assets.find((x) => x.id === id) || { status: "working" };
  closeModal();
  const el = modal(`${opFormHead(id ? "✏️ " + esc(a.code) : "➕ New asset")}
    ${opG(opF(["name", "Name", "text", { req: true, ph: "e.g. E block lift" }], a.name), opF(["category", "Category", "select", { req: true, opts: d.cfg.asset_cats }], a.category))}
    ${opG(opF(["location", "Where", "text", { req: true, ph: "e.g. E block lift room" }], a.location), opF(["block", "Block", "text", { max: 2, ph: "A–I or empty" }], a.block))}
    ${opG(opF(["make", "Make"], a.make), opF(["model", "Model"], a.model))}${opG(opF(["serial_no", "Serial no."], a.serial_no), opF(["status", "Status", "select", { blank: false, opts: Object.entries(OP_AST).map(([k, [l]]) => [k, l]) }], a.status))}
    ${opG(opF(["purchase_date", "Purchase date", "date"], a.purchase_date), opF(["cost", "Cost (₹)", "number", { min: 0 }], a.cost))}${opG(opF(["warranty_until", "Warranty until", "date"], a.warranty_until), "")}
    <h4>📋 AMC</h4>${opG(opF(["amc_vendor_id", "AMC vendor", "select", { opts: d.vendors.filter((v) => v.active).map((v) => [v.id, v.name]) }], a.amc_vendor_id), opF(["amc_amount", "AMC amount (₹ / year)", "number", { min: 0 }], a.amc_amount))}
    ${opG(opF(["amc_from", "AMC from", "date"], a.amc_from), opF(["amc_to", "AMC until", "date"], a.amc_to))}
    <h4>📜 Licence / certificate & service</h4>${opG(opF(["licence_no", "Licence / certificate no.", "text", { info: "Lift licence, fire NOC, pressure vessel certificate…" }], a.licence_no), opF(["licence_until", "Valid until", "date"], a.licence_until))}
    ${opG(opF(["service_every_days", "Service every (days)", "number", { min: 7, info: "Optional. The next service date moves forward with each service / AMC visit entry." }], a.service_every_days), "")}
    ${opF(["notes", "Notes", "area", { rows: 2 }], a.notes)}<div data-f><label for="of_photo">Photo</label><input type="file" id="of_photo" accept="image/*"></div>${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const photo = await opUpload(el.querySelector("#of_photo").files[0], "assets"); if (photo === false) return;
    const p = { id: id || null, photo_path: photo }; ["name", "category", "location", "block", "make", "model", "serial_no", "status", "purchase_date", "cost", "warranty_until", "amc_vendor_id", "amc_amount", "amc_from", "amc_to", "licence_no", "licence_until", "service_every_days", "notes"].forEach((k) => (p[k] = opV(el, k)));
    const x = await opDo("op_asset_save", { p }, el, "Saved ✓"); if (x) { closeModal(); await opLoad(true); go("opAssets"); opAsset(x.id); }
  };
}
function opSvc() {
  const a = OP.asset; closeModal();
  const el = modal(`${opFormHead("➕ Service entry – " + esc(a.name))}${opG(opF(["on_date", "Date", "date", { req: true }], OP.d.today), opF(["kind", "What was done", "select", { req: true, opts: Object.entries(OP_SVC) }], "service"))}
    ${opF(["note", "Details", "area", { req: true, rows: 2, ph: "e.g. Ropes greased, brake checked" }])}${opG(opF(["vendor_id", "Vendor", "select", { opts: OP.d.vendors.filter((v) => v.active).map((v) => [v.id, v.name]) }], a.amc_vendor_id), opF(["cost", "Cost (₹)", "number", { min: 0 }], 0))}
    ${opG(opF(["down_hours", "Out of order for (hours)", "number", { min: 0, step: "0.5" }]), opF(["licence_until", "New licence valid until", "date", { info: "Only for a licence / certificate renewal." }]))}
    ${opF(["new_status", "Status after this", "select", { blank: "– no change –", opts: Object.entries(OP_AST).map(([k, [l]]) => [k, l]) }])}
    <div data-f><label for="of_file">Report / bill (photo / PDF)</label><input type="file" id="of_file" accept="image/*,application/pdf"></div>${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const fp = await opUpload(el.querySelector("#of_file").files[0], "service/" + a.id); if (fp === false) return;
    const p = { asset_id: a.id, file_path: fp }; ["on_date", "kind", "note", "vendor_id", "cost", "down_hours", "licence_until", "new_status"].forEach((k) => (p[k] = opV(el, k)));
    if (await opDo("op_service_save", { p }, el, "Saved ✓")) { closeModal(); go("opAssets"); opAsset(a.id); }
  };
}
function opQr(ids) {
  const sel = ids || [...document.querySelectorAll(".opqa:checked")].map((x) => x.value);
  const list = OP.d.assets.filter((a) => (sel.length ? sel.includes(a.id) : true) && a.status !== "retired");
  if (!list.length) return toast("No assets to print.", "err");
  const base = (typeof SSP !== "undefined" && SSP.publicUrl ? SSP.publicUrl("admin.html") : location.origin + location.pathname.replace(/[^/]*$/, "") + "admin.html") + "?ast=";
  const cards = list.map((a) => { const x = qrcode(0, "M"); x.addData(base + a.qr_token); x.make();
    return `<div class="c"><div class="q">${x.createSvgTag({ cellSize: 4, margin: 1, scalable: true })}</div><div class="t"><div class="h">SERENITY SPACE</div><div class="n">${esc(a.name)}</div><div class="k">${esc(a.code)}</div><div class="l">${esc(a.location)}</div><div class="f">Scan for service history · Do not remove</div></div></div>`; }).join("");
  const w = window.open("", "_blank");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Asset QR stickers</title><style>@page{size:A4;margin:8mm}body{margin:0;font-family:system-ui,"Noto Sans Gujarati",sans-serif}
    .w{display:grid;grid-template-columns:repeat(2,1fr);gap:4mm}.c{border:1.5px dashed #94a3b8;border-radius:3mm;padding:3mm;display:flex;gap:3mm;align-items:center;height:38mm;page-break-inside:avoid}
    .q svg{width:32mm;height:32mm}.h{font-size:8pt;font-weight:800;letter-spacing:1px;color:#1f3864}.n{font-size:12pt;font-weight:800}.k{font:700 10pt monospace}.l{font-size:8.5pt;color:#334155}.f{font-size:7pt;color:#64748b;margin-top:1mm}
  </style></head><body><div class="w">${cards}</div><script>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}
async function opAssetXlsx() {
  await loadXlsx(); const d = OP.d;
  const rows = [["Code", "Name", "Category", "Location", "Block", "Make", "Model", "Serial", "Purchased", "Cost", "Warranty until", "AMC vendor", "AMC from", "AMC until", "AMC amount", "Licence until", "Next service", "Status"],
    ...d.assets.map((a) => [a.code, a.name, opCat(d.cfg.asset_cats, a.category), a.location, a.block || "", a.make || "", a.model || "", a.serial_no || "", a.purchase_date || "", a.cost || "", a.warranty_until || "", a.amc_vendor || "", a.amc_from || "", a.amc_to || "", a.amc_amount || "", a.licence_until || "", a.next_service || "", OP_AST[a.status][0]])];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Assets"); XLSX.writeFile(wb, "Asset_register.xlsx");
}

// ---------- store ----------
VIEWS.opStore = async (m) => {
  const d = await opLoad(true), cats = d.cfg.item_cats;
  OP.rep = OP.rep || { from: d.today.slice(0, 8) + "01", to: d.today };
  const r = await q(sb.rpc("op_stock_report", { p_from: OP.rep.from, p_to: OP.rep.to })); OP.repd = r;
  const mx = Math.max(1, ...r.monthly.map((x) => Number(x.value)));
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">📦 Store ${mtI("Cleaning material, bulbs, chlorine, spares. Items marked 'supervisor issues' can be given out by the housekeeping supervisor from the staff app. An alert goes when an item falls below its minimum.")}</h3>
      ${d.can_edit ? `<div class="row" style="gap:6px"><button class="btn" onclick="opMoveF('in')">➕ Stock in</button><button class="btn s" onclick="opMoveF('out')">➖ Issue</button><button class="btn s" onclick="opMoveF('count')">🔢 Stock count</button><button class="btn s" onclick="opItem()">🆕 Item</button></div>` : ""}</div>
    <table class="btable"><thead><tr><th>Item</th><th>In stock</th><th>Minimum</th><th>Last rate</th><th>Place</th><th></th></tr></thead><tbody>
      ${d.items.map((i) => `<tr><td><b>${esc(i.name)}</b>${i.active ? "" : ' <span class="chip">not used</span>'}<div class="muted" style="font-size:12px">${esc(i.code)} · ${esc(opCat(cats, i.category))}${i.hk_issue ? " · 🧹 supervisor issues" : ""}</div></td>
        <td><b>${Number(i.stock)}</b> ${esc(i.unit)} ${Number(i.stock) < Number(i.min_level) ? '<span class="chip rejected">Low</span>' : ""}</td><td>${Number(i.min_level)}</td><td>${i.last_rate ? mtRs(i.last_rate) : "–"}</td><td>${esc(i.place || "")}</td>
        <td>${d.can_edit ? `<button class="btn s xs" onclick="opItem('${i.id}')">✏️</button>` : ""}</td></tr>`).join("")}</tbody></table></div>
    <div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">📊 Consumption</h3>
      <div class="row" style="gap:6px"><input type="date" value="${OP.rep.from}" onchange="OP.rep.from=this.value;go('opStore')" aria-label="From"><input type="date" value="${OP.rep.to}" onchange="OP.rep.to=this.value;go('opStore')" aria-label="To"><button class="btn s xs" data-ro="ok" onclick="opStoreXlsx()">⬇️ Excel</button></div></div>
      <div class="row" style="gap:6px;align-items:flex-end;height:110px;margin:10px 0">${r.monthly.map((x) => `<div style="flex:1;text-align:center;font-size:11px"><div style="background:var(--acc,#0ea5e9);border-radius:6px 6px 0 0;height:${Math.round((Number(x.value) / mx) * 80)}px" title="${mtRs(x.value)}"></div>${new Date(x.month + "T12:00:00").toLocaleDateString("en-IN", { month: "short" })}<br>${mtRs(x.value)}</div>`).join("")}</div>
      ${mtTbl(r.items.filter((i) => Number(i.in) || Number(i.out) || Number(i.adjust) || Number(i.closing)), [["name", "Item"], ["opening", "Opening", (v, i) => `${Number(v)} ${esc(i.unit)}`], ["in", "In", (v) => Number(v)], ["out", "Out", (v) => Number(v)], ["adjust", "Count +/−", (v) => Number(v)], ["closing", "Closing", (v) => `<b>${Number(v)}</b>`], ["out_value", "Value used", (v) => mtRs(v)]])}
      ${r.by_person.length ? `<h4>Given to</h4>${mtTbl(r.by_person, [["to", "Person / place", (v) => esc(v || "–")], ["n", "Times"], ["value", "Value", (v) => mtRs(v)]])}` : ""}
      <h4>Movements</h4>${r.moves.length ? mtTbl(r.moves.slice(0, 200), [["at", "When", (v) => fmtDateTime(v)], ["item", "Item"], ["kind", "", (v) => ({ in: "➕ In", out: "➖ Out", count: "🔢 Count" })[v]], ["qty", "Qty", (v, x) => `${Number(v)} ${esc(x.unit)}`], ["issued_to", "To", (v, x) => esc(v || x.note || "")], ["purpose", "For", (v, x) => esc([v, x.block].filter(Boolean).join(" · "))], ["stock_after", "Stock after", (v) => Number(v)], ["by_name", "By"]]) : `<div class="empty">No movements in these dates.</div>`}</div>`;
};
function opItem(id) {
  const d = OP.d, i = d.items.find((x) => x.id === id) || { category: "cleaning", unit: "pc", min_level: 0, active: true };
  const el = modal(`${opFormHead(id ? "✏️ " + esc(i.name) : "🆕 New store item")}${opG(opF(["name", "Name", "text", { req: true }], i.name), opF(["name_gu", "Name in Gujarati", "text", { info: "Shown to the housekeeping supervisor." }], i.name_gu))}
    ${opG(opF(["category", "Category", "select", { req: true, opts: d.cfg.item_cats }], i.category), opF(["unit", "Unit", "text", { req: true, ph: "litre, kg, pc, box" }], i.unit))}
    ${opG(opF(["min_level", "Minimum stock", "number", { min: 0, step: "0.01", info: "An alert goes to the committee when stock falls below this." }], i.min_level), opF(["place", "Kept at", "text", { ph: "e.g. Store room, club house" }], i.place))}
    ${id ? "" : opG(opF(["opening", "Opening stock", "number", { min: 0, step: "0.01" }], 0), opF(["rate", "Rate (₹ per unit)", "number", { min: 0, step: "0.01" }]))}
    ${opF(["hk_issue", "Housekeeping supervisor may issue this item from the staff app", "check"], i.hk_issue)}${id ? opF(["active", "In use", "check"], i.active) : ""}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const p = { id: id || null }; ["name", "name_gu", "category", "unit", "min_level", "place", "opening", "rate", "hk_issue"].forEach((k) => (p[k] = opV(el, k))); p.active = id ? opV(el, "active") : true;
    if (await opDo("op_item_save", { p }, el, "Saved ✓")) { closeModal(); go("opStore"); }
  };
}
function opMoveF(kind) {
  const d = OP.d, T = { in: ["➕ Stock in", "Quantity received"], out: ["➖ Issue from the store", "Quantity given"], count: ["🔢 Stock count", "Counted stock (actual)"] }[kind];
  const el = modal(`${opFormHead(T[0])}${opF(["item_id", "Item", "select", { req: true, opts: d.items.filter((i) => i.active).map((i) => [i.id, `${i.name} – ${Number(i.stock)} ${i.unit} in stock`]) }])}
    ${opG(opF(["qty", T[1], "number", { req: true, min: 0, step: "0.01" }]), kind === "in" ? opF(["rate", "Rate (₹ per unit)", "number", { min: 0, step: "0.01" }]) : kind === "out" ? opF(["issued_to", "Given to", "text", { req: true, ph: "Name / vendor" }]) : "")}
    ${kind === "out" ? opG(opF(["purpose", "For", "text", { ph: "e.g. B block staircase" }]), opF(["block", "Block", "text", { max: 2 }])) : ""}
    ${opF(["note", kind === "count" ? "Reason for the difference" : "Note", "text", { req: kind === "count" }])}${opBtns()}`);
  el.querySelector("#ofGo").onclick = async () => {
    const p = { kind }; ["item_id", "qty", "rate", "issued_to", "purpose", "block", "note"].forEach((k) => (p[k] = opV(el, k)));
    const x = await opDo("op_move", { p }, el, "Saved ✓"); if (x) { if (x.low) toast("⚠ This item is now below its minimum.", "err"); closeModal(); go("opStore"); }
  };
}
async function opStoreXlsx() {
  await loadXlsx(); const r = OP.repd;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["Item", "Unit", "Opening", "In", "Out", "Count +/-", "Closing", "Value used"], ...r.items.map((i) => [i.name, i.unit, i.opening, i.in, i.out, i.adjust, i.closing, i.out_value])]), "Stock");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["When", "Item", "Type", "Qty", "Unit", "To", "For", "Block", "Stock after", "By", "Note"], ...r.moves.map((m) => [fmtDateTime(m.at), m.item, m.kind, m.qty, m.unit, m.issued_to || "", m.purpose || "", m.block || "", m.stock_after, m.by_name || "", m.note || ""])]), "Movements");
  XLSX.writeFile(wb, `Store_${OP.rep.from}_${OP.rep.to}.xlsx`);
}

// ---------- settings (super admin) ----------
VIEWS.opSet = async (m) => {
  const d = await opLoad(true), c = d.cfg;
  const slab = (s, i) => `<div class="row opslab" style="gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px;padding:8px;border:1px solid var(--line,#e2e8f0);border-radius:10px">
    <span>Up to ₹</span><input type="number" min="0" value="${s.upto ?? ""}" placeholder="no limit" style="width:110px" aria-label="Upper limit">
    ${OP_ROLES.map(([k, l]) => `<label class="chk"><input type="checkbox" value="${k}" ${s.roles.includes(k) ? "checked" : ""}> ${l}</label>`).join("")}
    <select aria-label="How many approve"><option value="1" ${!s.all ? "selected" : ""}>any one of them</option><option value="all" ${s.all ? "selected" : ""}>all of them</option></select><button class="btn s xs" type="button" onclick="this.parentElement.remove()">✖</button></div>`;
  m.innerHTML = `<div class="card bdform"><h3>⚙️ Staff, vendors & assets – settings</h3><div id="ofTop"></div>
    <h4>✋ Purchase approval by amount ${mtI("Slabs from small to large; the last one has no upper limit. 'All of them' needs each ticked role (two different people).")}</h4><div id="of_slabs">${c.slabs.map(slab).join("")}</div>
    <button class="btn s xs" type="button" onclick="document.getElementById('of_slabs').insertAdjacentHTML('beforeend', opSlabRow())">➕ Slab</button>
    ${opG(opF(["quotes_over", "Quotations needed above (₹)", "number", { min: 0 }], c.quotes_over), opF(["quotes_need", "How many quotations", "number", { min: 1 }], c.quotes_need))}
    <h4>🕘 Attendance</h4>${opG(opF(["grace_min", "Late after (minutes of grace)", "number", { min: 0 }], c.grace_min), opF(["ot_after_min", "Overtime counted after (minutes)", "number", { min: 0 }], c.ot_after_min))}
    ${opG(opF(["geo_lat", "Society latitude", "text", { info: "Check-ins farther than the distance below are flagged. Leave empty to only record the location." }], c.geo_lat), opF(["geo_lng", "Society longitude"], c.geo_lng))}
    ${opG(opF(["geo_radius", "Allowed distance (metres)", "number", { min: 50 }], c.geo_radius), `<div style="align-self:end"><button class="btn s xs" type="button" onclick="opHere()">📍 Use this device's location</button></div>`)}
    ${opG(opF(["photo_bits", "Same-photo sensitivity (0–16)", "number", { min: 0, info: "How alike two selfies must be to be flagged as the same photo. 4 is a good start." }], c.photo_bits), opF(["hk_rate_day", "Housekeeping rate per person-day (₹)", "number", { min: 0, info: "Empty = from the Housekeeping rate list in Billing." }], c.hk_rate_day))}
    <h4>⏰ Reminders & PO</h4>${opF(["remind_days", "Remind before end dates (days, comma separated)", "text"], (c.remind_days || []).join(", "))}${opF(["po_terms", "Standard PO terms", "area", { rows: 4 }], c.po_terms)}
    <button class="btn" onclick="opSetSave()">💾 Save settings</button>${c.updated_at ? `<p class="muted">Last saved ${fmtDateTime(c.updated_at)} by ${esc(c.updated_by_name || "")}</p>` : ""}</div>`;
  window.opSlabRow = () => slab({ upto: null, roles: [], all: false });
};
function opHere() { navigator.geolocation?.getCurrentPosition((p) => { document.getElementById("of_geo_lat").value = p.coords.latitude.toFixed(6); document.getElementById("of_geo_lng").value = p.coords.longitude.toFixed(6); toast("Location filled ✓"); }, () => toast("Location not available on this device.", "err"), { enableHighAccuracy: true, timeout: 15000 }); }
async function opSetSave() {
  const m = document.getElementById("main");
  const slabs = [...m.querySelectorAll(".opslab")].map((x) => { const sel = x.querySelector("select").value; const roles = [...x.querySelectorAll("input[type=checkbox]:checked")].map((c) => c.value);
    return { upto: x.querySelector("input[type=number]").value === "" ? null : +x.querySelector("input[type=number]").value, roles, all: sel === "all", need: sel === "all" ? roles.length : 1 }; });
  const p = { slabs, remind_days: opV(m, "remind_days").split(/[ ,]+/).filter(Boolean).map(Number).filter((n) => n >= 0 && n <= 365) };
  ["quotes_over", "quotes_need", "grace_min", "ot_after_min", "geo_lat", "geo_lng", "geo_radius", "photo_bits", "hk_rate_day", "po_terms"].forEach((k) => (p[k] = opV(m, k)));
  if (await opDo("op_settings", { p }, m, "Settings saved ✓")) go("opSet");
}
// a scanned asset sticker opens admin.html?ast=<token>
(() => { const t = new URLSearchParams(location.search).get("ast"); if (!t) return; let n = 0;
  const tryOpen = () => { if (typeof SECTIONS !== "undefined" && SECTIONS.some((s) => s.k === "ops")) { go("opAssets").then(() => opAsset(null, t)); } else if (n++ < 20) setTimeout(tryOpen, 700); };
  setTimeout(tryOpen, 900); })();
