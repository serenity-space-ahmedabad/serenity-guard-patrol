// Phase 3 – committee side: Helpdesk (complaints and service requests).
// List with filters and row actions, ticket view (assign, priority, ETA, status, internal notes, vendor WhatsApp link, vendor bill link, job card print),
// categories (default assignee, SLA per priority, sub-categories with safety flag), reports (Excel / PDF), settings (super admin).
const HD = { d: null, at: 0, f: { q: "", status: "open", cat: "", block: "", pri: "", asg: "", from: "", to: "", overdue: false }, cur: null };
const HD_ST = { new: ["New", "pending"], assigned: ["Assigned", "info"], in_progress: ["In progress", "info"], on_hold: ["On hold", "pending"], resolved: ["Resolved", "approved"], closed: ["Closed", "approved"], cancelled: ["Withdrawn", ""] };
const HD_PRI = { urgent: "🔴 Urgent", high: "🟠 High", medium: "🟡 Medium", low: "⚪ Low" };
const HD_OPEN = ["new", "assigned", "in_progress", "on_hold"];
const hdI = (t) => (typeof UIInfo !== "undefined" ? UIInfo.i(t) : ""), hdR = () => (typeof UIInfo !== "undefined" ? UIInfo.req() : '<span class="req">*</span>');
async function hdLoad(force) { if (force || !HD.d || Date.now() - HD.at > 15000) { HD.d = await q(sb.rpc("hd_admin_home")); HD.at = Date.now(); } return HD.d; }
const hdAge = (d) => { const h = Math.round((Date.now() - new Date(d)) / 36e5); return h < 24 ? `${h} h` : `${Math.round(h / 24)} d`; };
const hdPlace = (t) => (t.kind === "common" ? `${t.area || ""}${t.floor ? ", " + t.floor : ""}${t.society_wide ? " · Society" : t.area_block ? " · " + t.area_block : ""}` : t.unit);

// ---------- list ----------
VIEWS.hdList = async (m) => {
  const d = await hdLoad(true), F = HD.f, c = d.counts;
  m.innerHTML = `${d.module_on ? "" : `<div class="vbav">ℹ️ The Helpdesk switch is off – residents do not see it yet. Turn it on in Settings → Modules. ${hdI("Pilot: E-903 and committee members, until you open it to more flats in Helpdesk settings.")}</div>`}
    <div class="achero" style="margin-bottom:12px">
      ${[["Open", c.open, "", "open"], ["Overdue", c.overdue, c.overdue ? "bad" : "", "overdue"], ["Not assigned", c.unassigned, c.unassigned ? "pend" : "", "new"], ["Escalated", c.escalated, "", "esc"], ["Waiting for flat to confirm", c.resolved_wait, "", "resolved"],
         ["Fixed in time", c.sla_pct == null ? "–" : c.sla_pct + "%", "", ""], ["Rating", c.rating == null ? "–" : c.rating + "★", "", ""]].map(([l, v, cls, k]) =>
        `<button class="card hdk ${cls}" ${k ? `onclick="hdQuick('${k}')"` : "disabled"}><div class="muted" style="font-size:12px">${l}</div><div style="font-size:22px;font-weight:800">${v}</div></button>`).join("")}</div>
    <div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div style="flex:2;min-width:170px"><label for="hdQ">Search</label><input id="hdQ" value="${esc(F.q)}" placeholder="No., flat, text, person" oninput="HD.f.q=this.value;hdDraw()"></div>
      <div><label for="hdS">Status</label><select id="hdS" onchange="HD.f.status=this.value;hdDraw()"><option value="">All</option><option value="open" ${F.status === "open" ? "selected" : ""}>Open (all)</option>${Object.entries(HD_ST).map(([k, [l]]) => `<option value="${k}" ${F.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label for="hdC">Category</label><select id="hdC" onchange="HD.f.cat=this.value;hdDraw()"><option value="">All</option>${d.cats.map((x) => `<option value="${x.id}" ${F.cat === x.id ? "selected" : ""}>${x.icon} ${esc(x.name)}</option>`).join("")}</select></div>
      <div><label for="hdB">Block</label><select id="hdB" onchange="HD.f.block=this.value;hdDraw()"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${F.block === b ? "selected" : ""}>${b}</option>`).join("")}<option value="society" ${F.block === "society" ? "selected" : ""}>Society areas</option></select></div>
      <div><label for="hdP">Priority</label><select id="hdP" onchange="HD.f.pri=this.value;hdDraw()"><option value="">All</option>${Object.entries(HD_PRI).map(([k, l]) => `<option value="${k}" ${F.pri === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label for="hdA">Assigned to</label><select id="hdA" onchange="HD.f.asg=this.value;hdDraw()"><option value="">Anyone</option><option value="-" ${F.asg === "-" ? "selected" : ""}>Not assigned</option>${[...new Set(d.tickets.filter((t) => t.assignee).map((t) => t.assignee.name))].sort().map((n) => `<option ${F.asg === n ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div>
      <div><label for="hdF">From</label><input id="hdF" type="date" value="${F.from}" onchange="HD.f.from=this.value;hdDraw()"></div>
      <div><label for="hdT">To</label><input id="hdT" type="date" value="${F.to}" onchange="HD.f.to=this.value;hdDraw()"></div>
      <label class="chk" style="min-height:40px"><input type="checkbox" id="hdO" ${F.overdue ? "checked" : ""} onchange="HD.f.overdue=this.checked;hdDraw()"> ⏰ Overdue only</label>
      <button class="btn s" data-ro="ok" onclick="hdXlsx()">⬇️ Excel</button></div></div>
    <div class="card" id="hdTbl"></div>`;
  hdDraw();
};
function hdQuick(k) { Object.assign(HD.f, { status: k === "overdue" || k === "esc" ? "open" : k, overdue: k === "overdue", esc: k === "esc" }); go("hdList"); }
function hdRows() {
  const F = HD.f, s = F.q.trim().toLowerCase();
  return HD.d.tickets.filter((t) => {
    const at = (t.created_at || "").slice(0, 10);
    if (s && !`${t.no} ${t.unit} ${t.description} ${t.area || ""} ${t.raised_by || ""} ${t.assignee?.name || ""} ${t.cat_name} ${t.sub_name || ""}`.toLowerCase().includes(s)) return false;
    if (F.status === "open" ? !HD_OPEN.includes(t.status) : F.status && t.status !== F.status) return false;
    if (F.cat && t.category !== F.cat) return false;
    if (F.block === "society" ? !t.society_wide : F.block && (t.area_block || t.block) !== F.block) return false;
    if (F.pri && t.priority !== F.pri) return false;
    if (F.asg === "-" ? t.assignee : F.asg && t.assignee?.name !== F.asg) return false;
    if (F.from && at < F.from) return false; if (F.to && at > F.to) return false;
    if (F.overdue && !t.overdue) return false; if (F.esc && t.level < 2) return false;
    return true;
  });
}
function hdDraw() {
  const el = document.getElementById("hdTbl"); if (!el) return;
  const rows = hdRows(), ed = HD.d.can_edit;
  el.innerHTML = `<div class="muted" style="margin-bottom:6px">${rows.length} complaint(s)</div>` + (rows.length ? `<table class="btable"><thead><tr><th>No. · raised</th><th>Complaint</th><th>Place</th><th>Priority ${hdI("Safety items (lift stuck, fire, leakage, sparking) are urgent automatically. Changing the priority resets the time to fix.")}</th><th>Status</th><th>Assigned to</th><th>Actions</th></tr></thead><tbody>
    ${rows.map((t) => { const st = HD_ST[t.status] || [t.status, ""];
      return `<tr class="${t.overdue ? "hdlate" : ""}"><td><b class="mono" style="font-size:12.5px">${esc(t.no)}</b><div class="muted" style="font-size:12px">${fmtDate(t.created_at)} · ${hdAge(t.created_at)}</div></td>
        <td>${t.safety ? "🚨 " : ""}<b>${esc(t.cat_name)}</b> – ${esc(t.sub_name || "")}<div class="muted" style="font-size:12.5px">${esc(t.description.slice(0, 90))}${t.description.length > 90 ? "…" : ""}</div>${t.metoo ? `<div class="muted" style="font-size:12px">👍 ${t.metoo} more flat(s)</div>` : ""}${t.reopened ? `<div class="muted" style="font-size:12px">↩️ reopened ${t.reopened}×</div>` : ""}</td>
        <td style="font-size:13px">${esc(hdPlace(t))}<div class="muted">${esc(t.unit)}</div></td>
        <td style="font-size:13px">${HD_PRI[t.priority]}${HD_OPEN.includes(t.status) ? `<div class="${t.overdue ? "" : "muted"}" style="font-size:12px;${t.overdue ? "color:#dc2626;font-weight:700" : ""}">⏰ ${fmtDateTime(t.due_at)}</div>` : ""}${t.level > 1 ? `<div class="muted" style="font-size:12px">⏫ level ${t.level}</div>` : ""}</td>
        <td><span class="chip ${st[1]}">${st[0]}</span>${t.rating ? `<div class="muted" style="font-size:12px">${"★".repeat(t.rating)}</div>` : ""}</td>
        <td style="font-size:13px">${t.assignee ? esc(t.assignee.name) : '<span class="chip pending">Not assigned</span>'}</td>
        <td><div class="row" style="gap:4px;flex-wrap:wrap"><button class="btn s xs" data-ro="ok" onclick="hdView('${t.id}')">👁 View</button>
          ${ed && HD_OPEN.includes(t.status) ? `<button class="btn s xs" onclick="hdView('${t.id}','assign')">👷 Assign</button>` : ""}
          <button class="btn s xs" data-ro="ok" onclick="hdJob('${t.id}')">🖨️ Job card</button></div></td></tr>`; }).join("")}</tbody></table>`
    : `<div class="empty">No complaints match these filters.</div>`);
  tidy(el);
}
function hdXlsx() {
  const rows = hdRows(), out = [["No.", "Raised", "Flat", "Raised by", "Type", "Category", "Sub-category", "Place", "Priority", "Status", "Assigned to", "Fix by", "Overdue", "Level", "Me too", "Resolved", "Closed", "Rating", "Description"]];
  rows.forEach((t) => out.push([t.no, fmtDateTime(t.created_at), t.unit, t.raised_by || "", t.kind === "common" ? "Common area" : "Flat", t.cat_name, t.sub_name || "", hdPlace(t), t.priority, (HD_ST[t.status] || [t.status])[0],
    t.assignee?.name || "", fmtDateTime(t.due_at), t.overdue ? "Yes" : "", t.level, t.metoo, t.resolved_at ? fmtDateTime(t.resolved_at) : "", t.closed_at ? fmtDateTime(t.closed_at) : "", t.rating || "", t.description]));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(out), "Complaints"); XLSX.writeFile(wb, `Helpdesk_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
async function hdJob(id) { const t = await q(sb.rpc("hd_admin_get", { p_id: id })); AppPrint.job(t); }

// ---------- one ticket ----------
async function hdView(id, focus) {
  const t = await q(sb.rpc("hd_admin_get", { p_id: id })); HD.cur = t;
  const d = HD.d || (await hdLoad()), ed = d.can_edit && HD_OPEN.includes(t.status), A = d.assignees;
  const opt = (k, label) => (A[k] || []).length ? `<optgroup label="${label}">${A[k].map((x) => `<option value="${k}|${x.id}" ${t.assignee && t.assignee.kind === k && t.assignee.id === String(x.id) ? "selected" : ""}>${esc(x.name)}${x.sub ? " – " + esc(x.sub) : ""}</option>`).join("")}</optgroup>` : "";
  const st = HD_ST[t.status] || [t.status, ""];
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${t.safety ? "🚨 " : ""}${esc(t.no)} · ${esc(t.cat_name)} – ${esc(t.sub_name || "")}</h3>
    <div class="row" style="gap:6px;flex-wrap:wrap"><span class="chip ${st[1]}">${st[0]}</span><span class="chip">${HD_PRI[t.priority]}</span>${t.overdue ? `<span class="chip bad">⏰ overdue</span>` : ""}${t.level > 1 ? `<span class="chip">⏫ level ${t.level}</span>` : ""}</div>
    <p style="white-space:pre-wrap">${esc(t.description)}</p>
    <table class="btable" style="font-size:13.5px"><tbody>
      <tr><td>Flat · raised by</td><td>${esc(t.unit)} · ${esc(t.raised_by || "")} · ${fmtDateTime(t.created_at)}${t.dues ? ` <span class="chip pending">Dues ₹${Number(t.dues).toLocaleString("en-IN")}</span>` : ""}</td></tr>
      <tr><td>Place</td><td>${esc(hdPlace(t))}${t.visit_pref ? ` · best time: ${esc(t.visit_pref)}` : ""}</td></tr>
      <tr><td>Time to fix</td><td>${t.sla_hours} h · target ${fmtDateTime(t.due_at)}${t.eta ? ` · ETA ${fmtDateTime(t.eta)}` : ""}</td></tr>
      ${t.metoo ? `<tr><td>Me too</td><td>👍 ${t.metoo}: ${esc((t.metoo_units || []).join(", "))}</td></tr>` : ""}
      ${t.resolution ? `<tr><td>Done</td><td>${esc(t.resolution)} · ${fmtDateTime(t.resolved_at)}</td></tr>` : ""}
      ${t.rating ? `<tr><td>Rating</td><td>${"★".repeat(t.rating)}${t.rating_note ? " – " + esc(t.rating_note) : ""}</td></tr>` : ""}
      <tr><td>Vendor bill ${hdI("Link the vendor's bill from the Billing module, so the cost of this repair can be traced.")}</td><td>${t.bill ? `${esc(t.bill.vendor || "")} ${esc(t.bill.no || "")} (${esc(t.bill.status)}) ${d.can_edit ? `<button class="btn s xs" onclick="hdLinkBill('${t.id}',null)">Unlink</button>` : ""}` : d.can_edit ? `<button class="btn s xs" onclick="hdPickBill('${t.id}')">🔗 Link a bill</button>` : "–"}</td></tr>
      <tr><td>Committee task ${hdI("When committee tasks are built (Phase 7), this links the complaint to a task. For now, write the task reference.")}</td><td>${esc(t.task_ref || "–")} ${d.can_edit ? `<button class="btn s xs" onclick="hdTask('${t.id}')">✏️</button>` : ""}</td></tr></tbody></table>
    ${t.media.length || t.before_photo || t.after_photo ? `<div class="row" style="gap:6px;flex-wrap:wrap;margin:8px 0">${t.media.map((x, i) => `<button class="btn s xs" onclick="hdFile('${esc(x.path)}')">${x.type === "video" ? "🎬 Video" : "🖼️ Photo " + (i + 1)}</button>`).join("")}${t.before_photo ? `<button class="btn s xs" onclick="hdFile('${esc(t.before_photo)}')">📷 Before</button>` : ""}${t.after_photo ? `<button class="btn s xs" onclick="hdFile('${esc(t.after_photo)}')">📷 After</button>` : ""}</div>` : ""}
    ${ed ? `<div class="card" id="hdAsgBox" style="margin:10px 0"><h4 style="margin:0 0 6px">👷 Assign ${hdI("Our guards and housekeeping supervisor see it in their app. Housekeeping workers' complaints go to the supervisor. Vendors get a WhatsApp link to see it and mark it done with a photo – no login.")}</h4>
      <div class="grid2"><div data-f><label for="hdAs">Who will fix it ${hdR()}</label><select id="hdAs"><option value="">– choose –</option>${opt("staff", "Our staff (app login)")}${opt("worker", "Housekeeping workers")}${opt("vendor", "Vendors")}${opt("member", "Committee")}</select></div>
        <div data-f><label for="hdPr">Priority</label><select id="hdPr">${Object.entries(HD_PRI).map(([k, l]) => `<option value="${k}" ${t.priority === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div data-f><label for="hdEt">Expected by (ETA) ${hdI("Shown to the flat. Optional.")}</label><input id="hdEt" type="datetime-local"></div></div>
      <div id="hdAsTop"></div><div class="row" style="gap:6px;flex-wrap:wrap"><button class="btn" onclick="hdAssign('${t.id}')">💾 Save</button>
        ${t.assignee?.kind === "vendor" ? `<button class="btn s" onclick="hdWa('${t.id}')">📲 Send WhatsApp link</button>` : ""}</div></div>
      <div class="row" style="gap:6px;flex-wrap:wrap;margin:6px 0">${t.status !== "in_progress" ? `<button class="btn s" onclick="hdWork('${t.id}','start')">▶ Mark in progress</button>` : ""}
        <button class="btn s" onclick="hdWork('${t.id}','hold')">⏸ On hold</button><button class="btn s" onclick="hdWork('${t.id}','resolve')">✅ Mark resolved</button></div>` : ""}
    <h4 style="margin:12px 0 4px">💬 Updates</h4><div class="hdthread">${t.thread.map((x) => `<div class="hdmsg ${x.who}${x.internal ? " internal" : ""}"><small>${esc(x.by || "")} · ${fmtDateTime(x.at)}${x.internal ? " · 🔒 internal" : ""}</small><div>${esc(x.body)}</div></div>`).join("")}</div>
    ${d.can_edit && t.status !== "cancelled" ? `<div data-f style="margin-top:8px"><label for="hdMsgA">Message</label><textarea id="hdMsgA" rows="2" maxlength="1000" placeholder="Visible to the flat unless you tick internal"></textarea></div>
      <div class="row" style="gap:8px;align-items:center"><label class="chk"><input type="checkbox" id="hdInt"> 🔒 Internal note (committee only)</label><button class="btn s" onclick="hdMsg('${t.id}')">Send</button></div>` : ""}
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn s" data-ro="ok" onclick="hdJob('${t.id}')">🖨️ Job card</button><button class="btn s" onclick="this.closest('.modal').remove()">Close</button></div></div>`);
  if (focus === "assign") el.querySelector("#hdAs")?.focus();
}
async function hdFile(p) { const { data } = await sb.storage.from("helpdesk").createSignedUrl(p, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); }
const hdClose = () => document.querySelectorAll(".modal").forEach((x) => x.remove());
async function hdAssign(id) {
  const v = document.getElementById("hdAs").value, et = document.getElementById("hdEt").value; bdErr("hdAs", "");
  if (!v) { bdErr("hdAs", "Choose who will fix it."); return bdTop("hdAsTop", 1); }
  const [kind, aid] = v.split("|");
  const { error } = await sb.rpc("hd_assign", { p_id: id, p: { assignee: { kind, id: aid }, priority: document.getElementById("hdPr").value, eta: et ? new Date(et + ":00+05:30").toISOString() : null } });
  if (error) { if (error.hint === "hdAssignee") { bdErr("hdAs", E(error)); return bdTop("hdAsTop", 1); } return toast(friendly(error), "err"); }
  toast("Saved ✓"); hdClose(); await hdLoad(true); if (document.getElementById("hdTbl")) hdDraw(); hdView(id);
}
async function hdWa(id) {
  const r = await q(sb.rpc("hd_vendor_msg", { p_id: id, p_base: location.origin + location.pathname.replace(/[^/]*$/, "") }));
  if (!r.phone) toast("The vendor has no mobile number in Billing → Vendors. The message is copied – paste it in WhatsApp.", "err");
  try { await navigator.clipboard?.writeText(r.text); } catch (_) {}
  window.open(`https://wa.me/${r.phone || ""}?text=${encodeURIComponent(r.text)}`, "_blank", "noopener");
}
function hdWork(id, action) {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${action === "start" ? "▶ Mark in progress" : action === "hold" ? "⏸ Put on hold" : "✅ Mark resolved"}</h3>
    <p class="muted"><span class="req">*</span> = required</p>
    ${action === "hold" ? `<div data-f><label for="hwR">Reason ${hdR()} ${hdI("The flat sees this reason.")}</label><textarea id="hwR" rows="2" maxlength="300" placeholder="e.g. Waiting for spare part from the lift company"></textarea></div>` : ""}
    ${action === "resolve" ? `<div data-f><label for="hwN">What was done ${hdR()}</label><textarea id="hwN" rows="2" maxlength="300" placeholder="e.g. Vendor replaced the door sensor"></textarea></div><p class="muted" style="font-size:12.5px">Staff and vendors must add before/after photos; the committee can resolve with a note (for example, when a vendor fixed it without the app).</p>` : ""}
    ${action !== "resolve" ? `<div data-f><label for="hwE">Expected by (ETA)</label><input id="hwE" type="datetime-local"></div>` : ""}
    <div id="hwTop"></div><div class="row" style="gap:8px;margin-top:10px"><button class="btn" id="hwGo">Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div></div>`);
  el.querySelector("#hwGo").onclick = async () => {
    const p = { action }, R = el.querySelector("#hwR"), N = el.querySelector("#hwN"), Et = el.querySelector("#hwE"); let bad = 0;
    if (R) { bdErr("hwR", ""); if (R.value.trim().length < 5) { bdErr("hwR", "Write why it is on hold (at least 5 letters)."); bad++; } p.reason = R.value.trim(); }
    if (N) { bdErr("hwN", ""); if (N.value.trim().length < 3) { bdErr("hwN", "Write what was done."); bad++; } p.note = N.value.trim(); }
    if (Et?.value) p.eta = new Date(Et.value + ":00+05:30").toISOString();
    if (bad) return bdTop("hwTop", bad);
    const { error } = await sb.rpc("hd_work", { p_id: id, p });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr(x.f === "note" ? "hwN" : "hwR", x.m)); return bdTop("hwTop", fe.length); } return toast(friendly(error), "err"); }
    toast("Saved ✓"); hdClose(); await hdLoad(true); if (document.getElementById("hdTbl")) hdDraw(); hdView(id);
  };
}
async function hdMsg(id) {
  const b = document.getElementById("hdMsgA").value.trim(); bdErr("hdMsgA", "");
  if (b.length < 2) return bdErr("hdMsgA", "Write a message first.");
  const { error } = await sb.rpc("hd_comment", { p_id: id, p_body: b, p_photo: null, p_internal: document.getElementById("hdInt").checked });
  if (error) return toast(friendly(error), "err"); hdClose(); hdView(id);
}
async function hdPickBill(id) {
  const bills = await q(sb.rpc("hd_bills_pick"));
  const el = modal(`<h3 style="margin-top:0">🔗 Link a vendor bill</h3>${bills.length ? `<div data-f><label for="hbS">Bill</label><select id="hbS" style="width:100%">${bills.map((b) => `<option value="${b.id}">${esc(b.vendor || "–")} · ${esc(b.no || "no number")} · ${esc(b.month || "")} · ${esc(b.status)}</option>`).join("")}</select></div>
    <div class="row" style="gap:8px;margin-top:10px"><button class="btn" onclick="hdLinkBill('${id}',document.getElementById('hbS').value)">Link</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>` : `<p>No vendor bills yet. Add the bill in 🧾 Billing first.</p><button class="btn s" onclick="this.closest('.modal').remove()">Close</button>`}`);
}
async function hdLinkBill(id, bill) { await q(sb.rpc("hd_link", { p_id: id, p: { bill_id: bill } })); hdClose(); hdView(id); }
async function hdTask(id) {
  const v = prompt("Committee task reference (e.g. TASK-12 or a short note). Leave empty to remove.", HD.cur?.task_ref || ""); if (v === null) return;
  await q(sb.rpc("hd_link", { p_id: id, p: { task_ref: v } })); hdClose(); hdView(id);
}

// ---------- categories ----------
VIEWS.hdCats = async (m) => {
  const d = await hdLoad(true), can = MYROLE?.is_super || canEditMod?.("helpdesk");
  m.innerHTML = `<div class="card"><div class="row"><h3 style="flex:1;margin:0">🗂️ Categories ${hdI("Each category has a default person (auto-assigned when a resident raises it), a priority and the time to fix. Sub-categories marked 🚨 are safety items: always urgent, never blocked for defaulters.")}</h3>
      ${can ? `<button class="btn" onclick="hdCat()">➕ New category</button>` : ""}</div>
    <table class="btable" style="margin-top:10px"><thead><tr><th>Category</th><th>Sub-categories</th><th>Default person</th><th>Priority</th><th>Time to fix (h) U·H·M·L</th><th></th></tr></thead><tbody>
    ${d.cats.map((c) => { const sla = c.sla || d.cfg.sla; return `<tr class="${c.active ? "" : "muted"}"><td>${c.icon} <b>${esc(c.name)}</b>${c.name_gu ? `<div class="muted">${esc(c.name_gu)}</div>` : ""}${c.dept ? `<div class="muted" style="font-size:12px">${esc(c.dept)}</div>` : ""}</td>
      <td style="font-size:13px">${c.subcats.map((s) => (s.safety ? "🚨 " : "") + esc(s.en)).join(" · ")}</td><td style="font-size:13px">${c.assignee ? esc(c.assignee.name) : '<span class="muted">– (committee assigns)</span>'}</td>
      <td>${HD_PRI[c.priority]}</td><td style="font-size:13px">${sla.urgent} · ${sla.high} · ${sla.medium} · ${sla.low}${c.sla ? "" : ' <span class="muted">(default)</span>'}</td>
      <td>${can ? `<button class="btn s xs" onclick="hdCat('${c.id}')">✏️ Edit</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
  tidy(m);
};
function hdCat(id) {
  const d = HD.d, c = d.cats.find((x) => x.id === id) || { id: "", name: "", icon: "🛠️", subcats: [{ k: "", en: "", gu: "" }], priority: "medium", active: true, sort: 100 }, A = d.assignees;
  const opt = (k, label) => (A[k] || []).length ? `<optgroup label="${label}">${A[k].map((x) => `<option value="${k}|${x.id}" ${c.assignee && c.assignee.kind === k && c.assignee.id === String(x.id) ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</optgroup>` : "";
  const sla = c.sla || {};
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit category" : "➕ New category"}</h3><p class="muted"><span class="req">*</span> = required</p>
    <div class="grid2"><div data-f><label for="hcId">Code ${hdR()} ${hdI("Short code in small letters, e.g. intercom. Cannot be changed later.")}</label><input id="hcId" maxlength="30" value="${esc(c.id)}" ${id ? "disabled" : ""}></div>
      <div data-f><label for="hcIc">Icon</label><input id="hcIc" maxlength="4" value="${esc(c.icon)}"></div>
      <div data-f><label for="hcN">Name (English) ${hdR()}</label><input id="hcN" maxlength="60" value="${esc(c.name)}"></div>
      <div data-f><label for="hcG">નામ (ગુજરાતી)</label><input id="hcG" maxlength="60" value="${esc(c.name_gu || "")}"></div>
      <div data-f><label for="hcD">Department</label><input id="hcD" maxlength="40" value="${esc(c.dept || "")}" placeholder="e.g. Maintenance"></div>
      <div data-f><label for="hcP">Priority</label><select id="hcP">${Object.entries(HD_PRI).map(([k, l]) => `<option value="${k}" ${c.priority === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div data-f><label for="hcA">Default person ${hdI("Auto-assigned when a resident raises this category. Leave empty for the committee to assign.")}</label><select id="hcA"><option value="">– committee assigns –</option>${opt("staff", "Our staff")}${opt("worker", "Housekeeping workers")}${opt("vendor", "Vendors")}${opt("member", "Committee")}</select></div>
      <div data-f><label class="chk" style="margin-top:22px"><input type="checkbox" id="hcAct" ${c.active ? "checked" : ""}> Active (residents can choose it)</label></div></div>
    <div data-f id="hcSla"><label>Time to fix in hours (optional, else the society default) ${hdI("Urgent · High · Medium · Low. Between 1 and 720 hours. Leave all empty to use the default from Helpdesk settings.")}</label>
      <div class="row" style="gap:6px">${["urgent", "high", "medium", "low"].map((k) => `<input id="hcS_${k}" type="number" min="1" max="720" style="width:84px" placeholder="${d.cfg.sla[k]}" value="${sla[k] || ""}" aria-label="${k}">`).join("")}</div></div>
    <div data-f id="hcSubs"><label>Sub-categories ${hdR()} ${hdI("Tick 🚨 for safety items: always urgent and never blocked for defaulters.")}</label>
      <div id="hcSubList">${c.subcats.map((s) => hdSubRow(s)).join("")}</div><button class="btn s xs" type="button" onclick="document.getElementById('hcSubList').insertAdjacentHTML('beforeend', hdSubRow({}))">➕ Add</button></div>
    <div id="hcTop"></div><div class="row" style="gap:8px;margin-top:10px"><button class="btn" id="hcGo">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div></div>`);
  el.querySelector("#hcGo").onclick = async () => {
    const v = (x) => el.querySelector("#" + x).value.trim(), a = v("hcA"), s = {}; let any = false;
    ["urgent", "high", "medium", "low"].forEach((k) => { const n = v("hcS_" + k); if (n) { any = true; s[k] = +n; } });
    const subs = [...el.querySelectorAll(".hcsub")].map((r) => ({ k: r.dataset.k || "", en: r.querySelector(".en").value.trim(), gu: r.querySelector(".gu").value.trim(), safety: r.querySelector(".sf").checked })).filter((x) => x.en || x.gu);
    const p = { id: id || v("hcId"), icon: v("hcIc"), name: v("hcN"), name_gu: v("hcG"), dept: v("hcD"), priority: v("hcP"), active: el.querySelector("#hcAct").checked, subcats: subs, sort: c.sort,
      sla: any ? { urgent: s.urgent || d.cfg.sla.urgent, high: s.high || d.cfg.sla.high, medium: s.medium || d.cfg.sla.medium, low: s.low || d.cfg.sla.low } : null,
      assignee: a ? { kind: a.split("|")[0], id: a.split("|")[1] } : null };
    ["hcId", "hcN", "hcA"].forEach((x) => bdErr(x, "")); el.querySelectorAll("#hcSla .ferr, #hcSubs .ferr").forEach((x) => x.remove());
    const { error } = await sb.rpc("hd_cat_save", { p });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => { if (x.f === "sla" || x.f === "subcats") el.querySelector(x.f === "sla" ? "#hcSla" : "#hcSubs").insertAdjacentHTML("beforeend", `<div class="ferr" role="alert">⚠ ${esc(x.m)}</div>`); else bdErr({ id: "hcId", name: "hcN", assignee: "hcA" }[x.f] || "hcN", x.m); }); return bdTop("hcTop", fe.length); } return toast(friendly(error), "err"); }
    toast("Saved ✓"); hdClose(); go("hdCats");
  };
}
const hdSubRow = (s) => `<div class="row hcsub" data-k="${esc(s.k || "")}" style="gap:6px;margin-bottom:4px"><input class="en" maxlength="60" placeholder="English" value="${esc(s.en || "")}" style="flex:1"><input class="gu" maxlength="60" placeholder="ગુજરાતી" value="${esc(s.gu || "")}" style="flex:1"><label class="chk"><input type="checkbox" class="sf" ${s.safety ? "checked" : ""}> 🚨</label></div>`;

// ---------- reports ----------
VIEWS.hdRep = async (m) => {
  const to = new Date().toISOString().slice(0, 10), from = HD.rf || new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end"><div><label for="hrF">From</label><input id="hrF" type="date" value="${from}"></div><div><label for="hrT">To</label><input id="hrT" type="date" value="${HD.rt || to}"></div>
    <button class="btn" onclick="HD.rf=hrF.value;HD.rt=hrT.value;go('hdRep')">Show</button><button class="btn s" data-ro="ok" onclick="hdRepX()">⬇️ Excel</button><button class="btn s" data-ro="ok" onclick="window.print()">🖨️ PDF</button></div></div><div id="hrOut"></div>`;
  const r = await q(sb.rpc("hd_report", { p_from: from, p_to: HD.rt || to })); HD.rep = r;
  const tbl = (t, rows) => `<div class="card"><h3>${t}</h3><table class="btable"><thead><tr><th></th><th>Complaints</th><th>Open</th><th>Fixed in time</th><th>Avg. hours to fix</th><th>Rating</th></tr></thead><tbody>
    ${rows.map((x) => `<tr><td>${esc(x.k)}</td><td>${x.n}</td><td>${x.open}</td><td>${x.sla == null ? "–" : x.sla + "%"}</td><td>${x.hrs ?? "–"}</td><td>${x.rating ?? "–"}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">–</td></tr>`}</tbody></table></div>`;
  document.getElementById("hrOut").innerHTML = `<div class="achero">${[["Complaints", r.total], ["Still open", r.open], ["Fixed in time (SLA met)", r.sla_pct == null ? "–" : r.sla_pct + "%"], ["Avg. hours to fix", r.avg_hours ?? "–"], ["Avg. rating", r.rating == null ? "–" : r.rating + "★"]]
      .map(([l, v]) => `<div class="card"><div class="muted" style="font-size:12px">${l}</div><div style="font-size:22px;font-weight:800">${v}</div></div>`).join("")}</div>
    <div class="card"><h3>Open complaints by age ${hdI("How long the complaints that are still open have been waiting.")}</h3><div class="row" style="gap:16px;flex-wrap:wrap">${[["Under 1 day", r.age.d0_1], ["1–3 days", r.age.d1_3], ["3–7 days", r.age.d3_7], ["Over 7 days", r.age.d7]].map(([l, v]) => `<div><div class="muted" style="font-size:12px">${l}</div><b style="font-size:20px">${v}</b></div>`).join("")}</div></div>
    ${tbl("By category", r.by.category)}${tbl("By block", r.by.block)}${tbl("By person / vendor", r.by.assignee)}`;
  tidy(document.getElementById("hrOut"));
};
function hdRepX() {
  const r = HD.rep; if (!r) return; const wb = XLSX.utils.book_new(), head = ["", "Complaints", "Open", "Fixed in time %", "Avg. hours", "Rating"];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["From", r.from, "To", r.to], ["Complaints", r.total], ["Open", r.open], ["Fixed in time %", r.sla_pct], ["Avg. hours", r.avg_hours], ["Rating", r.rating]]), "Summary");
  [["category", "By category"], ["block", "By block"], ["assignee", "By person"]].forEach(([k, n]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...r.by[k].map((x) => [x.k, x.n, x.open, x.sla, x.hrs, x.rating])]), n));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([["No.", "Raised", "Flat", "Category", "Sub", "Status", "Assigned", "Resolved", "Rating"], ...r.rows.map((t) => [t.no, fmtDateTime(t.created_at), t.unit, t.cat_name, t.sub_name || "", t.status, t.assignee?.name || "", t.resolved_at ? fmtDateTime(t.resolved_at) : "", t.rating || ""])]), "Complaints");
  XLSX.writeFile(wb, `Helpdesk_report_${r.from}_${r.to}.xlsx`);
}

// ---------- settings (super admin) ----------
VIEWS.hdSet = async (m) => {
  const d = await hdLoad(true), c = d.cfg, roles = [["assignee", "The person assigned"], ["block_rep", "Block representative"], ["secretary", "Secretary"], ["chairman", "Chairman"], ["helpdesk", "Helpdesk manager"], ["treasurer", "Treasurer"], ["facility", "Facility manager"]];
  m.innerHTML = `<div class="card bdform"><h3 style="margin-top:0">⚙️ Helpdesk settings ${hdI("Only the super admin can change these. Changes apply to new complaints; open ones keep their time to fix.")}</h3><p class="muted"><span class="req">*</span> = required</p>
    <div data-f id="hsSla"><label>Default time to fix (hours) ${hdR()} ${hdI("Chairman's decision 25-Dec-2026: Urgent 8 · High 48 · Medium 72 · Low 168 (7 days). A category can override these.")}</label>
      <div class="row" style="gap:8px;flex-wrap:wrap">${["urgent", "high", "medium", "low"].map((k) => `<div><label for="hs_${k}" style="font-size:12px">${HD_PRI[k]}</label><input id="hs_${k}" type="number" min="1" max="720" style="width:96px" value="${c.sla[k]}"></div>`).join("")}</div></div>
    <div data-f id="hsLv"><label>Escalation – who is alerted when the time to fix is crossed ${hdI("Level 1 gets the complaint. Each time the time to fix passes, it moves one level up and that person gets a push. Block-scoped roles get only their block.")}</label>
      ${[0, 1, 2, 3].map((i) => `<div class="row" style="gap:6px;margin-bottom:4px"><span style="width:70px">Level ${i + 1}</span><select id="hsL${i}"><option value="">– none –</option>${roles.map(([k, l]) => `<option value="${k}" ${c.levels[i] === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>`).join("")}</div>
    <div class="grid2"><div data-f><label for="hsRo">Days the flat may reopen ${hdR()}</label><input id="hsRo" type="number" min="1" max="60" value="${c.reopen_days}"></div>
      <div data-f><label class="chk" style="margin-top:22px"><input type="checkbox" id="hsDef" ${c.block_defaulters ? "checked" : ""}> Pause new flat complaints for defaulters ${hdI("Off by default. Safety items (lift, fire, leakage, electrical hazard) and common-area complaints are never blocked.")}</label></div>
      <div data-f><label for="hsDd">Defaulter = dues overdue for at least (days)</label><input id="hsDd" type="number" min="1" max="720" value="${c.defaulter_days}"></div></div>
    <div data-f><label for="hsAr">Society-wide areas (one per line) ${hdI("Shown to residents as suggestions for common-area complaints. Complaints about these are visible to every block.")}</label><textarea id="hsAr" rows="4">${esc((c.society_areas || []).join("\n"))}</textarea></div>
    <div class="grid2"><div data-f><label for="hsPf">Pilot flats ${hdI("Committee members always see the Helpdesk. Write flats like E-903, separated by commas.")}</label><input id="hsPf" value="${esc((c.pilot_flats || []).join(", "))}"></div>
      <div data-f><label class="chk" style="margin-top:22px"><input type="checkbox" id="hsAll" ${c.pilot_all ? "checked" : ""}> Open to all flats</label></div></div>
    <div id="hsTop"></div><button class="btn" id="hsGo" style="margin-top:8px">💾 Save settings</button></div>`;
  document.getElementById("hsGo").onclick = async () => {
    const v = (x) => document.getElementById(x).value;
    const p = { sla: Object.fromEntries(["urgent", "high", "medium", "low"].map((k) => [k, +v("hs_" + k)])), levels: [0, 1, 2, 3].map((i) => v("hsL" + i)).filter(Boolean),
      reopen_days: +v("hsRo"), block_defaulters: document.getElementById("hsDef").checked, defaulter_days: +v("hsDd"), society_areas: v("hsAr").split("\n").map((x) => x.trim()).filter(Boolean),
      pilot_flats: v("hsPf").split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean), pilot_all: document.getElementById("hsAll").checked };
    ["hs_urgent", "hs_high", "hs_medium", "hs_low", "hsRo", "hsDd", "hsPf", "hsL0"].forEach((x) => bdErr(x, ""));
    const { error } = await sb.rpc("hd_settings", { p });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr({ sla_urgent: "hs_urgent", sla_high: "hs_high", sla_medium: "hs_medium", sla_low: "hs_low", reopen_days: "hsRo", defaulter_days: "hsDd", pilot_flats: "hsPf", levels: "hsL0" }[x.f] || "hsRo", x.m)); return bdTop("hsTop", fe.length); } return toast(friendly(error), "err"); }
    toast("Saved ✓"); go("hdSet");
  };
};
