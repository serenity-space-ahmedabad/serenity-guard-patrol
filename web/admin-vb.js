// Serenity Society Management — function booking of common areas and the club house hall (admin): month board, applications in first-come order, decisions, deposits & refunds, settings & rules
const VBA = { status: "", venue: "", block: "", month: "", data: null, at: 0, poll: null };
async function vbaLoad(force) {
  if (force || !VBA.data || Date.now() - VBA.at > 15000) { VBA.data = await q(sb.rpc("vb_admin_home")); VBA.at = Date.now(); }
  return VBA.data;
}
const VB_ST = { submitted: ["Waiting", "pending"], changes: ["Sent back", "pending"], approved: ["Approved", "approved"], rejected: ["Rejected", "rejected"],
  withdrawn: ["Withdrawn", ""], cancelled: ["Cancelled", ""], completed: ["Completed", "approved"] };
const VB_SLOT = { day: "Day", night: "Night", full: "Full day & night" };
const VB_OCC = { birthday: "Birthday", anniversary: "Anniversary", wedding: "Wedding function", religious: "Katha / puja", gettogether: "Get-together", besnu: "Besnu (no food)", besnu_food: "Besnu with food", meeting: "Meeting", other: "Other" };
const VB_FOOD = { none: "No food", packed: "Packed food", caterer: "Caterer (cooked)", cook: "Cooking on site" };
const VB_SOUND = { none: "No sound", speaker: "Speaker / mic", dj: "DJ / band" };
const vbaRs = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const vbaPlace = (r) => (r.places && r.places.length ? r.places.map((p) => p.venue_name).join(" + ") : r.venue_key === "other" ? `Other: ${r.venue_other || ""}` : r.venue_name);
const vbaPl = (r) => (r.places && r.places.length ? r.places : [r]);
const vbaSnd = (r) => (r.sound === "none" ? "" : `${r.sound_from ? String(r.sound_from).slice(0, 5) + "–" : "till "}${String(r.sound_until).slice(0, 5)}`);
const vbaChip = (s) => `<span class="chip ${VB_ST[s][1]}">${VB_ST[s][0]}</span>`;
const vbaClash = (a, b) => a === "full" || b === "full" || a === b;
function vbaFiltered(rows) {
  return rows.filter((r) => (!VBA.status || (VBA.status === "open" ? ["submitted", "changes", "approved"].includes(r.status) : r.status === VBA.status))
    && (!VBA.venue || vbaPl(r).some((p) => p.venue_key === VBA.venue)) && (!VBA.block || r.block === VBA.block));
}
function vbaFilters(view) {
  const d = VBA.data, o = (l, k, opts) => `<div><label>${l}</label><select onchange="VBA.${k}=this.value;go('${view}')"><option value="">All</option>${opts.map(([v, x]) => `<option value="${esc(v)}" ${VBA[k] === v ? "selected" : ""}>${esc(x)}</option>`).join("")}</select></div>`;
  return `<div class="card"><div class="row">
    ${o("Status", "status", [["open", "Open (waiting, sent back, approved)"], ...Object.entries(VB_ST).map(([k, [l]]) => [k, l])])}
    ${o("Place", "venue", [...d.cfg.venues.map((v) => [v.k, v.name]), ["other", "Other place"]])}
    ${o("Block", "block", "ABCDEFGHI".split("").map((b) => [b, b]))}
    <button class="btn s" data-ro="ok" onclick="Object.assign(VBA,{status:'',venue:'',block:''});go('${view}')">Clear</button>
    <button class="btn s" data-ro="ok" onclick="vbaLoad(true).then(()=>go('${view}'))">↻ Refresh</button>
    <span class="muted" style="align-self:center">Live · updated ${fmtDateTime(d.server_now || new Date())}</span></div></div>`;
}
function vbaLive(view) {
  clearInterval(VBA.poll);
  VBA.poll = setInterval(async () => { if (tab !== view || document.hidden || document.querySelector(".modal")) return; const b = JSON.stringify(VBA.data?.bookings); await vbaLoad(true); if (JSON.stringify(VBA.data.bookings) !== b) go(view); }, 60000);
}

// ---------- dashboard: what needs doing + month board ----------
VIEWS.vbDash = async (m) => {
  const d = await vbaLoad(), all = d.bookings, rows = vbaFiltered(all), today = d.today;
  if (!VBA.month) VBA.month = today.slice(0, 7);
  const waiting = all.filter((r) => r.status === "submitted").sort((a, b) => a.created_at < b.created_at ? -1 : 1);
  const toSettle = all.filter((r) => r.status === "approved" && r.on_date < today);
  const refunds = all.filter((r) => ["withdrawn", "rejected", "cancelled", "completed"].includes(r.status) && Number(r.refund_due) > 0 && !r.refund_done);
  const upcoming = all.filter((r) => r.status === "approved" && r.on_date >= today).sort((a, b) => a.on_date < b.on_date ? -1 : 1);
  const held = all.filter((r) => r.status === "approved" && r.pay_ok).reduce((a, r) => a + Number(r.deposit), 0);
  const refundSum = refunds.reduce((a, r) => a + Number(r.refund_due), 0);
  const fy = today.slice(5, 7) >= "04" ? Number(today.slice(0, 4)) : Number(today.slice(0, 4)) - 1, fyFrom = `${fy}-04-01`, fyTo = `${fy + 1}-03-31`;
  const income = all.filter((r) => ["approved", "completed", "cancelled"].includes(r.status) && r.pay_ok && r.on_date >= fyFrom && r.on_date <= fyTo)
    .reduce((a, r) => a + Number(r.charge) - (r.status === "cancelled" ? Math.max(0, Number(r.refund_due) - Number(r.deposit)) : 0) + Number(r.dep_deduct), 0);
  const monthN = all.filter((r) => ["approved", "completed"].includes(r.status) && r.on_date.slice(0, 7) === today.slice(0, 7)).length;
  const line = (r, extra = "") => `<div style="display:flex;justify-content:space-between;gap:8px;align-items:center;padding:7px 0;border-bottom:1px solid var(--line)">
      <a href="#" onclick="vbaOpen('${r.id}');return false" style="min-width:0"><b>#${r.app_no} · ${esc(r.block)}-${esc(r.flat)}</b> · ${esc(vbaPlace(r))}<div class="muted" style="font-size:12.5px">${fmtDate(r.on_date)} · ${VB_SLOT[r.slot]} · ${esc(VB_OCC[r.occasion])}${extra}</div></a>${vbaChip(r.status)}</div>`;
  m.innerHTML = `${vbaFilters("vbDash")}
    <div class="uix-row">
      ${UIX.gauge({ title: "Waiting for decision", icon: "⏳", value: waiting.length, max: Math.max(5, waiting.length), text: String(waiting.length), sub: "applications", tone: waiting.length ? "warn" : "good", foot: "decide in first-come order" })}
      ${UIX.gauge({ title: "Booked this month", icon: "📅", value: monthN, max: Math.max(10, monthN), text: String(monthN), sub: "approved programs", tone: "cool", foot: `${upcoming.length} upcoming in all` })}
      ${UIX.gauge({ title: "Deposits with block reps", icon: "🔒", value: held, max: Math.max(held, 50000), text: vbaRs(held), sub: "refundable", tone: "cool", foot: `${toSettle.length} program(s) to settle` })}
      ${UIX.gauge({ title: "Booking income", icon: "💰", value: income, max: Math.max(income, 100000), text: vbaRs(income), sub: `FY ${fy}-${String(fy + 1).slice(2)}`, tone: "good", foot: `${vbaRs(refundSum)} refunds to pay` })}
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:16px">
      <div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3>⏳ Waiting – first come, first served (${waiting.length})</h3><button class="btn g xs" onclick="vbaNew()">➕ Apply for a flat</button></div>${waiting.length ? waiting.map((r) => line(r, ` · applied ${fmtDateTime(r.created_at)}${r.ahead ? ` · <b>${r.ahead} earlier for same slot</b>` : ""}${r.taken ? " · <b>slot already approved</b>" : ""}`)).join("") : `<div class="empty">Nothing waiting.</div>`}</div>
      <div class="card"><h3>🧹 After the program – settle deposit (${toSettle.length})</h3>${toSettle.length ? toSettle.map((r) => line(r, ` · deposit ${vbaRs(r.deposit)}`)).join("") : `<div class="empty">Nothing to settle.</div>`}</div>
      <div class="card"><h3>↩️ Refunds to pay (${refunds.length})</h3>${refunds.length ? refunds.map((r) => line(r, ` · <b>${vbaRs(r.refund_due)}</b>`)).join("") : `<div class="empty">No refunds pending.</div>`}</div>
      <div class="card"><h3>🎉 Upcoming approved (${upcoming.length})</h3>${upcoming.length ? upcoming.slice(0, 12).map((r) => line(r, `${r.sound !== "none" ? ` · 🔊 ${vbaSnd(r)}` : ""} · ${r.guests} guests`)).join("") : `<div class="empty">No programs booked.</div>`}</div>
    </div>
    <div class="card">${vbaMonth(rows, today)}</div>`;
  vbaLive("vbDash");
};
function vbaMonth(rows, today) {
  const [y, mo] = VBA.month.split("-").map(Number), first = new Date(Date.UTC(y, mo - 1, 1)), days = new Date(Date.UTC(y, mo, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
  const mon = first.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const show = rows.filter((r) => ["submitted", "changes", "approved", "completed"].includes(r.status) && r.on_date.slice(0, 7) === VBA.month);
  let cells = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((w) => `<span class="wk">${w}</span>`).join("");
  for (let i = 0; i < lead; i++) cells += "<span></span>";
  for (let d = 1; d <= days; d++) {
    const iso = `${VBA.month}-${String(d).padStart(2, "0")}`, ev = show.filter((r) => r.on_date === iso);
    cells += `<div class="dd ${iso < today ? "past" : ""} ${iso === today ? "today" : ""}"><b>${d}</b>${ev.map((r) => `<button class="ev ${r.status}" onclick="vbaOpen('${r.id}')" title="${esc(`${vbaPlace(r)} · ${VB_SLOT[r.slot]} · ${r.block}-${r.flat}`)}">${r.slot === "day" ? "☀️" : r.slot === "night" ? "🌙" : "🌗"} ${esc(r.block)}-${esc(r.flat)} · ${esc(vbaPlace(r))}</button>`).join("")}</div>`;
  }
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px"><h3 style="margin:0">📅 ${esc(mon)}</h3>
      <div class="row" style="margin:0"><button class="btn s xs" data-ro="ok" onclick="vbaShift(-1)">‹ Prev</button><button class="btn s xs" data-ro="ok" onclick="VBA.month='';go('vbDash')">Today</button><button class="btn s xs" data-ro="ok" onclick="vbaShift(1)">Next ›</button></div></div>
    <div class="scroll" style="overflow-x:auto"><div class="vbmon" style="min-width:560px">${cells}</div></div>
    <p class="muted" style="margin:8px 0 0">Green = approved · amber = waiting · orange = sent back. ☀️ day · 🌙 night · 🌗 full day and night. Click a booking to open it.</p>`;
}
function vbaShift(n) { const [y, m] = VBA.month.split("-").map(Number); VBA.month = new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); go("vbDash"); }

// ---------- applications ----------
VIEWS.vbApps = async (m) => {
  const d = await vbaLoad(), rows = vbaFiltered(d.bookings).slice().sort((a, b) => a.on_date === b.on_date ? (a.created_at < b.created_at ? -1 : 1) : a.on_date < b.on_date ? -1 : 1);
  m.innerHTML = `${vbaFilters("vbApps")}
    <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3>📋 Applications (${rows.length})</h3><div class="row" style="gap:6px"><button class="btn g xs" onclick="vbaNew()">➕ Apply for a flat</button><button class="btn s xs" data-ro="ok" onclick="vbaCsv()">⬇ CSV</button></div></div>
    ${rows.length ? `<table class="btable"><thead><tr><th>#</th><th>Flat</th><th>Place</th><th>Date &amp; time</th><th>Program</th><th>Guests</th><th>Sound</th><th style="text-align:right">Amount</th><th>Payment</th><th>Applied</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${r.app_no}<div class="muted mono">${esc(r.inward_no || "")}</div>${r.outward_no ? `<div class="muted mono">${esc(r.outward_no)}</div>` : ""}</td><td><b>${esc(r.block)}-${esc(r.flat)}</b><div class="muted">${esc(r.applicant_name || "")}</div></td><td>${esc(vbaPlace(r))}</td>
        <td>${fmtDate(r.on_date)}<div class="muted">${VB_SLOT[r.slot]}</div></td><td>${esc(VB_OCC[r.occasion])}${r.occasion_note ? `<div class="muted">${esc(r.occasion_note)}</div>` : ""}</td><td>${r.guests}</td>
        <td>${r.sound === "none" ? "–" : `${esc(VB_SOUND[r.sound])}<div class="muted">${vbaSnd(r)}</div>`}</td><td style="text-align:right">${vbaRs(r.total)}</td>
        <td>${Number(r.total) === 0 ? "Free" : r.pay_ok ? "✅ received" : r.pay_mode === "upi" ? `UPI ${esc(r.pay_ref || "")}` : "At office"}</td><td>${fmtDateTime(r.created_at)}${r.status === "submitted" && r.ahead ? `<div class="muted">${r.ahead} earlier</div>` : ""}</td>
        <td>${vbaChip(r.status)}</td><td><button class="btn s xs" data-ro="ok" onclick="vbaOpen('${r.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No applications match these filters.</div>`}</div>`;
  vbaLive("vbApps");
};
function vbaCsv() {
  const rows = vbaFiltered(VBA.data.bookings);
  csv(`function-bookings-${VBA.data.today}.csv`, [["Application", "Inward No.", "Outward No.", "Block", "Flat", "Applicant", "Mobile", "Owner/Tenant", "Place", "Date", "Time", "Program", "About", "Guests", "Food", "Kitchen area", "Sound", "Sound from", "Sound until", "Own pandal", "Power from block connection",
    "Charge", "Deposit", "Total", "Payment mode", "UPI ref", "Payment received", "Status", "Committee note", "Deposit deducted", "Deduction reason", "Refund due", "Refund paid", "Refund ref", "Applied", "Decided"],
    ...rows.map((r) => [r.app_no, r.inward_no || "", r.outward_no || "", r.block, r.flat, r.applicant_name, r.mobile, r.occupant, vbaPlace(r), r.on_date, VB_SLOT[r.slot], VB_OCC[r.occasion], r.occasion_note, r.guests, VB_FOOD[r.food], r.cook_area || "", VB_SOUND[r.sound], r.sound_from ? String(r.sound_from).slice(0, 5) : "",
      r.sound_until ? String(r.sound_until).slice(0, 5) : "", r.tent ? "Yes" : "No", r.extra_power ? "Yes" : "No", r.charge, r.deposit, r.total, r.pay_mode, r.pay_ref, r.pay_ok ? "Yes" : "No", VB_ST[r.status][0],
      r.committee_note, r.dep_deduct, r.dep_note, r.refund_due, r.refund_done ? "Yes" : "No", r.refund_ref, fmtDateTime(r.created_at), r.decided_at ? fmtDateTime(r.decided_at) : ""])]);
}
function vbaOpen(id) {
  const d = VBA.data, r = d.bookings.find((x) => x.id === id); if (!r) return;
  const row = (l, v) => `<tr><td class="muted" style="width:40%">${l}</td><td>${v}</td></tr>`, ed = canEditMod("venue"), tot = Number(r.total);
  const same = d.bookings.filter((x) => x.id !== r.id && vbaPl(x).some((p) => p.venue_key !== "other" && vbaPl(r).some((q) => q.venue_key === p.venue_key && (q.area_block || "") === (p.area_block || ""))) && x.on_date === r.on_date && vbaClash(x.slot, r.slot) && ["submitted", "changes", "approved", "completed"].includes(x.status))
    .sort((a, b) => a.created_at < b.created_at ? -1 : 1);
  let act = "";
  if (ed && r.status === "submitted") act = `${tot > 0 ? `<label style="display:flex;gap:8px;align-items:center;margin-top:12px;font-weight:700;color:inherit"><input type="checkbox" id="vbaPay" style="width:20px;height:20px"> Charge ${vbaRs(r.charge)} received in the society account ${r.pay_mode === "upi" ? `(UPI ref ${esc(r.pay_ref)})` : "(paid at office)"}${Number(r.deposit) > 0 ? ` and the block representative has the deposit of ${vbaRs(r.deposit)}` : ""}</label>` : ""}
      <label style="margin-top:10px">Note to the resident (needed to send back or reject)</label><textarea id="vbaNote" rows="3" style="width:100%"></textarea>
      <div class="row" style="margin-top:10px"><button class="btn g" onclick="vbaDecide('${r.id}','approved',this)">✅ Approve</button><button class="btn s" onclick="vbaDecide('${r.id}','changes',this)">↩ Send back for changes</button><button class="btn d" onclick="vbaDecide('${r.id}','rejected',this)">✖ Reject</button></div>`;
  else if (ed && r.status === "approved" && r.on_date <= d.today) act = `<h4 style="margin:14px 0 6px">🧹 Settle the deposit (${vbaRs(r.deposit)}, with the block representative)</h4>
      <div class="row"><div><label>Deduct (₹)</label><input id="vbaDed" type="number" min="0" max="${Number(r.deposit)}" step="1" value="0" style="width:120px"></div>
      <div style="flex:1;min-width:220px"><label>Reason (needed for a deduction)</label><input id="vbaDedN" maxlength="300" placeholder="e.g. cleaning done by society staff after complaint from F block"></div></div>
      <div class="row" style="margin-top:8px"><button class="btn g" onclick="vbaSettle('${r.id}',this)">Save – place checked</button></div>`;
  else if (ed && ["withdrawn", "rejected", "cancelled", "completed"].includes(r.status) && !r.refund_done && (Number(r.refund_due) > 0 || r.status === "cancelled"))
    act = `<h4 style="margin:14px 0 6px">↩️ Record the refund paid</h4><div class="row"><div><label>Amount (₹)</label><input id="vbaRA" type="number" min="0" step="1" value="${Number(r.refund_due)}" style="width:120px"></div>
      <div style="flex:1;min-width:200px"><label>Reference <span class="muted">(bank / UPI ref for the charge; e.g. "Deposit returned by block rep in cash")</span></label><input id="vbaRR" maxlength="60"></div></div>
      ${r.status === "cancelled" && Number(r.refund_due) < tot ? `<p class="muted" style="margin:6px 0">Cancelled less than 3 days before: the rules refund the deposit; the committee may refund the charge too (change the amount).</p>` : ""}
      <div class="row" style="margin-top:8px"><button class="btn" onclick="vbaRefund('${r.id}',this)">Save refund</button></div>`;
  modal(`<h3 style="margin-top:0">🏛️ Application #${r.app_no} · ${esc(r.block)}-${esc(r.flat)} ${vbaChip(r.status)}</h3>
    <table>${row("Inward / outward", `<span class="mono">${esc(r.inward_no || "–")}</span>${r.outward_no ? ` · <span class="mono">${esc(r.outward_no)}</span>` : ""}`)}
      ${row("Applicant", `${esc(r.applicant_name || "")} ${r.mobile ? `· ${esc(r.mobile)}${phShow("vb", r.id, r.applicant_name, "venue")}` : ""} (${r.occupant})`)}
      ${row(vbaPl(r).length > 1 ? `Places (${vbaPl(r).length})` : "Place", vbaPl(r).map((p) => `<b>${esc(p.venue_name || vbaPlace(r))}</b>`).join("<br>+ "))}
      ${row("Date & time", `<b>${fmtDate(r.on_date)}</b> · ${VB_SLOT[r.slot]} (${esc(d.cfg["slot_" + r.slot])})`)}
      ${row("Program", `${esc(VB_OCC[r.occasion])}${r.occasion_note ? ` – ${esc(r.occasion_note)}` : ""} · ${r.guests} guests`)}
      ${row("Food", esc(VB_FOOD[r.food]) + (r.cook_area ? `<div>🍳 Kitchen area: <b>${esc(r.cook_area)}</b></div>` : ""))}
      ${row("Sound", r.sound === "none" ? "No sound" : `${esc(VB_SOUND[r.sound])} · <b>${vbaSnd(r)}</b>`)}
      ${row("Pandal & power", [r.tent ? "Own pandal / tent" : "", r.extra_power ? `Electricity from ${r.area_block ? `${esc(r.area_block)} block's` : "the block's"} common connection` : ""].filter(Boolean).join(" · ") || "None")}
      ${row("Amount", tot > 0 ? `<b>${vbaRs(r.charge)}</b> charge (society account) + ${vbaRs(r.deposit)} deposit (block representative)` : "Free (besnu without food)")}
      ${row("Payment", tot === 0 ? "–" : `${r.pay_mode === "upi" ? `UPI · ref <b>${esc(r.pay_ref)}</b>` : "At the society office"}${r.pay_ok ? " · ✅ received" : ""}`)}
      ${row("Applied", `${fmtDateTime(r.created_at)} · rules v${r.policy_version} accepted`)}
      ${r.committee_note ? row("Committee note", esc(r.committee_note)) : ""}
      ${r.status === "completed" ? row("Deposit", Number(r.dep_deduct) > 0 ? `Deducted ${vbaRs(r.dep_deduct)} – ${esc(r.dep_note || "")}` : "Refunded in full") : ""}
      ${Number(r.refund_due) > 0 || r.refund_done ? row("Refund", `${vbaRs(r.refund_due)} ${r.refund_done ? `· ✅ paid ${fmtDateTime(r.refund_at)} · ${esc(r.refund_ref || "")}` : "· to pay"}`) : ""}</table>
    ${same.length ? `<div class="card" style="margin:10px 0;padding:10px 12px"><b>Same place and time</b> (first come, first served):${same.map((x) => `<div style="margin-top:4px">${x.created_at < r.created_at ? "⬆ earlier" : "⬇ later"} · <a href="#" onclick="this.closest('.modal').remove();vbaOpen('${x.id}');return false">#${x.app_no} ${esc(x.block)}-${esc(x.flat)}</a> · ${VB_SLOT[x.slot]} · ${vbaChip(x.status)} · ${fmtDateTime(x.created_at)}</div>`).join("")}</div>` : ""}
    <details><summary class="muted">History</summary>${(r.log || []).map((l) => `<div class="muted" style="font-size:13px">${fmtDateTime(l.at)} · ${esc(l.action)} · ${esc(l.by_name || "")}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
    ${act}<div class="row" style="margin-top:12px"><button class="btn s" data-ro="ok" onclick="vbaPrint('${r.id}')">🖨️ Print / PDF</button><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`);
}
async function vbaPrint(id) { let r = VBA.data?.bookings.find((x) => x.id === id); if (r) r = await phPrint("vb", r); if (r) AppPrint.hall(r);
}
async function vbaDecide(id, dcs, btn) {
  const note = document.getElementById("vbaNote")?.value.trim() || "", pay = document.getElementById("vbaPay");
  if (dcs !== "approved" && !note) return toast("Please write a note for the resident.", "err");
  if (dcs === "approved" && pay && !pay.checked) return toast("Please confirm the charge reached the society account and the block representative has the deposit.", "err");
  if (dcs === "rejected" && !confirm("Reject this application? The resident will see your note and the full amount becomes due for refund.")) return;
  btn.disabled = true;
  try { await q(sb.rpc("vb_decide", { p_id: id, p_decision: dcs, p_note: note || null, p_pay_ok: !!pay?.checked })); } finally { btn.disabled = false; }
  document.querySelector(".modal")?.remove(); toast({ approved: "Approved ✓", changes: "Sent back to the resident", rejected: "Rejected" }[dcs]);
  await vbaLoad(true); go(tab);
}
async function vbaSettle(id, btn) {
  const ded = Number(document.getElementById("vbaDed").value || 0), note = document.getElementById("vbaDedN").value.trim();
  if (ded > 0 && !note) return toast("Please write the reason for the deduction.", "err");
  if (!confirm(ded > 0 ? `Deduct ${vbaRs(ded)} from the deposit? The resident sees the reason.` : "Refund the deposit in full?")) return;
  btn.disabled = true;
  try { await q(sb.rpc("vb_settle", { p_id: id, p_deduct: ded, p_note: note || null })); } finally { btn.disabled = false; }
  document.querySelector(".modal")?.remove(); toast("Deposit settled ✓"); await vbaLoad(true); go(tab);
}
async function vbaRefund(id, btn) {
  const a = Number(document.getElementById("vbaRA").value || 0), ref = document.getElementById("vbaRR").value.trim();
  if (ref.length < 3) return toast("Please enter the reference: the bank / UPI reference, or who returned the deposit.", "err");
  btn.disabled = true;
  try { await q(sb.rpc("vb_refund", { p_id: id, p_amount: a, p_ref: ref })); } finally { btn.disabled = false; }
  document.querySelector(".modal")?.remove(); toast("Refund recorded ✓"); await vbaLoad(true); go(tab);
}

// ---------- settings & rules ----------
VIEWS.vbSettings = async (m) => {
  const d = await vbaLoad(true), c = d.cfg, num = (id, l, v, w = 110, step = 1) => `<div><label>${l}</label><input id="${id}" type="number" min="0" step="${step}" value="${Number(v)}" style="width:${w}px"></div>`;
  m.innerHTML = `<div class="card"><h3>⚙️ Charges and limits</h3><div class="row">
      ${num("vsD", "Day program (₹)", c.rate_day)}${num("vsN", "Night program (₹)", c.rate_night)}${num("vsF", "Full day & night (₹)", c.rate_full)}${num("vsDep", "Deposit (₹)", c.deposit)}
      <label style="display:flex;gap:6px;align-items:center;font-size:14px;color:inherit"><input type="checkbox" id="vsB" ${c.besnu_free ? "checked" : ""}> Besnu without food is free (no deposit)</label></div>
    <div class="row" style="margin-top:8px">${num("vsX", "Charge for each extra place (₹)", c.extra_place_rate ?? 0)}${num("vsP", "Places per application (1–4)", c.max_places ?? 4, 90)}</div>
    <div class="row" style="margin-top:8px">${num("vsMin", "Apply at least (days before)", c.min_days, 90)}${num("vsMax", "Bookings open (days ahead)", c.max_days, 90)}${num("vsG", "Max guests", c.max_guests, 90)}${num("vsA", "Open bookings per flat", c.active_per_flat, 90)}
      <div><label>Sound allowed until</label><input id="vsS" type="time" value="${String(c.sound_end).slice(0, 5)}" style="width:120px"></div></div>
    <div class="row" style="margin-top:8px"><div><label>Day time</label><input id="vsTD" value="${esc(c.slot_day)}" maxlength="60"></div><div><label>Night time</label><input id="vsTN" value="${esc(c.slot_night)}" maxlength="60"></div><div><label>Full day time</label><input id="vsTF" value="${esc(c.slot_full)}" maxlength="60"></div></div>
    <div class="row" style="margin-top:10px"><button class="btn" onclick="vbaSave(this)">Save</button></div>
    <p class="muted" style="margin:10px 0 0">New charges apply to applications made after the change. The charge is paid to the society account; the deposit is given to the block representative.</p></div>
    <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h3 style="margin:0">👥 Who can book: <span class="chip ${c.all_flats ? "ok" : "due"}">${c.all_flats ? "All flats" : "Pilot flats only"}</span> ${UIInfo.i("All flats: every resident whose flat is verified in Flats & residents can apply. Pilot: only the flats in the pilot list.")}</h3>
      <p class="muted" style="margin:6px 0 0">${c.all_flats ? "Every verified resident of the society can apply." : `Only residents of: <b>${esc((c.pilot_flats || []).join(", "))}</b>`}</p></div>
      ${MYROLE?.is_super ? `<button class="btn ${c.all_flats ? "s" : "g"}" onclick="vbaWho(${c.all_flats ? "false" : "true"},this)">${c.all_flats ? "Back to pilot flats only" : "Open to all flats"}</button>` : ""}</div>
    ${(() => { const h = c.venues.find((v) => v.k === "hall"); if (!h) return ""; const on = h.active !== false;
      return `<div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><div><h3 style="margin:0">🏛️ Club house hall bookings: <span class="chip ${on ? "approved" : "rejected"}">${on ? "ON – residents can apply" : "OFF – not offered"}</span></h3>
        <p class="muted" style="margin:6px 0 0">When OFF, residents don't see the hall as a choice. Bookings already approved stay as they are.</p></div>
        <button class="btn ${on ? "d" : "g"}" onclick="vbaHall(${on ? "false" : "true"},this)">${on ? "Turn OFF" : "Turn ON"}</button></div>`; })()}
    <div class="card"><h3>📍 Places</h3><p class="muted" style="margin-top:0">Residents can also choose “Other place” and describe it. Untick “Open” to stop new bookings for a place. For an area that every block has (back side, parking, road), list the blocks – residents then pick the block, and each block's area is booked separately.</p>
      <div class="scroll" style="overflow-x:auto"><table class="btable" id="vsV"><thead><tr><th>Code</th><th>Name</th><th>ગુજરાતી નામ</th><th>Type</th><th>Blocks (if per block)</th><th>Max guests</th><th>Open</th></tr></thead><tbody>
      ${c.venues.map((v) => vbaVRow(v)).join("")}</tbody></table></div>
      <div class="row" style="margin-top:8px"><button class="btn s" onclick="document.querySelector('#vsV tbody').insertAdjacentHTML('beforeend', vbaVRow({kind:'open',active:true}))">➕ Add place</button><button class="btn" onclick="vbaSaveV(this)">Save places</button></div></div>
    <div class="card"><h3>📖 Booking rules <span class="muted" style="font-weight:400">v${c.policy_version} · updated ${fmtDateTime(c.policy_updated_at)}</span></h3>
      <p class="muted" style="margin-top:0">Residents must open the rules before they can apply. Saving changed rules makes a new version; residents accept the undertaking again.</p>
      <div class="row" style="margin-bottom:8px"><button class="btn s" data-ro="ok" onclick="vbaPrev()">👁 Preview</button><button class="btn" onclick="vbaSavePol(this)">Save rules</button></div>
      <textarea id="vsPol" rows="22" style="width:100%;font-family:ui-monospace,monospace;font-size:13px">${esc(c.policy_md)}</textarea>
      <p class="muted">Formatting: # heading, ## section, - bullet, **bold**, | table | rows |.</p></div>`;
};
function vbaVRow(v) {
  return `<tr><td><input class="vk" value="${esc(v.k || "")}" maxlength="20" placeholder="short_code" style="width:110px"></td><td><input class="vn" value="${esc(v.name || "")}" maxlength="80"></td>
    <td><input class="vg" value="${esc(v.gu || "")}" maxlength="80"></td><td><select class="vt"><option value="hall" ${v.kind === "hall" ? "selected" : ""}>Indoor hall</option><option value="open" ${v.kind !== "hall" ? "selected" : ""}>Open area</option></select></td>
    <td><input class="vb" value="${esc((v.blocks || []).join(","))}" maxlength="20" placeholder="e.g. B,C,D,E,F" style="width:120px"></td>
    <td><input class="vm" type="number" min="10" max="2000" value="${v.max_guests ?? ""}" placeholder="—" style="width:90px"></td><td style="text-align:center"><input class="va" type="checkbox" ${v.active !== false ? "checked" : ""}></td></tr>`;
}
async function vbaWho(all, btn) {
  if (!confirm(all ? "Open function booking to all flats? Every verified resident will see it and can apply." : "Go back to pilot flats only? Other residents will no longer see function booking.")) return;
  btn.disabled = true; try { await q(sb.rpc("vb_set_who", { p_all: all })); toast(all ? "Open to all flats ✓" : "Pilot flats only ✓"); await vbaLoad(true); go(tab); } finally { btn.disabled = false; }
}
async function vbaHall(on, btn) {
  if (!confirm(on ? "Turn ON club house hall bookings? Residents will see the hall as a choice." : "Turn OFF club house hall bookings? Residents will no longer see the hall as a choice.")) return;
  const venues = VBA.data.cfg.venues.map((v) => (v.k === "hall" ? { ...v, active: on } : v));
  btn.disabled = true; try { await q(sb.rpc("vb_settings", { p: { venues } })); toast(on ? "Hall bookings ON" : "Hall bookings OFF"); await vbaLoad(true); go("vbSettings"); } finally { btn.disabled = false; }
}
async function vbaSave(btn) {
  const g = (id) => document.getElementById(id).value;
  const p = { rate_day: g("vsD"), rate_night: g("vsN"), rate_full: g("vsF"), deposit: g("vsDep"), besnu_free: document.getElementById("vsB").checked, extra_place_rate: g("vsX"), max_places: Number(g("vsP")), min_days: Number(g("vsMin")), max_days: Number(g("vsMax")),
    max_guests: Number(g("vsG")), active_per_flat: Number(g("vsA")), sound_end: g("vsS"), slot_day: g("vsTD"), slot_night: g("vsTN"), slot_full: g("vsTF") };
  btn.disabled = true; try { await q(sb.rpc("vb_settings", { p })); toast("Saved ✓"); await vbaLoad(true); } finally { btn.disabled = false; }
}
async function vbaSaveV(btn) {
  const venues = [...document.querySelectorAll("#vsV tbody tr")].map((tr) => {
    const v = { k: tr.querySelector(".vk").value.trim().toLowerCase(), name: tr.querySelector(".vn").value.trim(), gu: tr.querySelector(".vg").value.trim(), kind: tr.querySelector(".vt").value, active: tr.querySelector(".va").checked };
    const mx = tr.querySelector(".vm").value; if (mx) v.max_guests = Number(mx);
    const bl = tr.querySelector(".vb").value.toUpperCase().split(/[^A-I]+/).filter(Boolean); if (bl.length) v.blocks = [...new Set(bl)]; return v;
  }).filter((v) => v.k || v.name);
  btn.disabled = true; try { await q(sb.rpc("vb_settings", { p: { venues } })); toast("Places saved ✓"); await vbaLoad(true); go("vbSettings"); } finally { btn.disabled = false; }
}
function vbaPrev() { modal(`<div class="evc-doc">${EVCH.md(document.getElementById("vsPol").value)}</div><div class="row" style="margin-top:10px"><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`); }
async function vbaSavePol(btn) {
  if (!confirm("Save the rules? If the text changed, residents will need to accept the undertaking again.")) return;
  btn.disabled = true;
  try { const r = await q(sb.rpc("vb_settings", { p: { policy_md: document.getElementById("vsPol").value } })); toast(`Saved – rules v${r.policy_version}`); await vbaLoad(true); go("vbSettings"); } finally { btn.disabled = false; }
}

// ---------- committee applies on behalf of a flat ----------
// Same checks as a resident's application (server side). The member's agreement to the rules is confirmed by the committee.
let VBN = null;
function vbaNew() {
  VBN = { unit: "", name: "", people: [], open: 0, occupant: "owner", occasion: "birthday", occasion_note: "", on_date: "", slot: "night", places: [{ venue_key: "", area_block: "", venue_other: "" }],
    guests: "", food: "caterer", cook_area: "", sound: "none", sound_from: "", sound_until: "", tent: false, extra_power: false, pay_mode: "upi", pay_ref: "", und: false, err: {}, top: "" };
  const el = modal(`<div id="vbnBox"></div>`); el.querySelector(".box").style.maxWidth = "760px"; vbnDraw();
}
function vbnRead() {
  const v = (id) => document.getElementById(id), g = (id) => (v(id) ? v(id).value : undefined);
  if (!VBN || !v("vbnUnit")) return;
  Object.assign(VBN, { unit: g("vbnUnit").trim(), name: g("vbnName").trim(), occupant: g("vbnOccu"), occasion: g("vbnOcc"), occasion_note: (g("vbnNote") || "").trim(), on_date: g("vbnDate"), slot: g("vbnSlot"),
    guests: g("vbnGuests"), food: g("vbnFood") ?? VBN.food, cook_area: (g("vbnCook") ?? VBN.cook_area).trim(), sound: g("vbnSound"), sound_from: g("vbnFrom") ?? "", sound_until: g("vbnTill") ?? "",
    tent: v("vbnTent").checked, extra_power: v("vbnPower").checked, pay_mode: (document.querySelector('input[name="vbnPay"]:checked') || {}).value || VBN.pay_mode, pay_ref: (g("vbnRef") ?? "").trim(), und: v("vbnUnd").checked });
  VBN.places = VBN.places.map((p, i) => ({ venue_key: g("vbnV" + i) ?? p.venue_key, area_block: g("vbnB" + i) ?? "", venue_other: (g("vbnO" + i) ?? "").trim() }));
}
function vbnPrice() {
  const c = VBA.data.cfg, n = VBN.places.length;
  if (VBN.occasion === "besnu" && c.besnu_free) return [0, 0];
  return [Number(c["rate_" + VBN.slot]) + Number(c.extra_place_rate || 0) * Math.max(0, n - 1), Number(c.deposit)];
}
function vbnDraw() {
  const c = VBA.data.cfg, N = VBN, E = N.err, venues = c.venues.filter((v) => v.active !== false), today = VBA.data.today;
  const req = '<span class="req">*</span>', er = (k) => (E[k] ? `<div class="ferr" role="alert">⚠ ${esc(E[k])}</div>` : ""), bad = (k) => (E[k] ? ' class="inv" aria-invalid="true"' : "");
  const fld = (k, label, html, r, info) => `<div data-f id="vbnf_${k}"><label>${label}${r ? " " + req : ""}${info ? " " + UIInfo.i(info) : ""}</label>${html}${er(k)}</div>`;
  const opt = (pairs, val) => pairs.map(([k, l]) => `<option value="${esc(k)}" ${String(val) === String(k) ? "selected" : ""}>${esc(l)}</option>`).join("");
  const [chg, dep] = vbnPrice(), maxD = new Date(Date.parse(today) + c.max_days * 864e5).toISOString().slice(0, 10);
  const place = (p, i) => { const v = venues.find((x) => x.k === p.venue_key), blks = v && Array.isArray(v.blocks) ? v.blocks : [];
    return `<div style="border:1px solid var(--line);border-radius:12px;padding:10px;margin:6px 0"><div class="row" style="justify-content:space-between;align-items:center"><b>📍 Place ${i + 1}</b>${N.places.length > 1 ? `<button type="button" class="btn s xs" onclick="vbnRead();VBN.places.splice(${i},1);vbnDraw()">Remove</button>` : ""}</div>
      <div class="g2">${fld("place" + i, "Place", `<select id="vbnV${i}"${bad("place" + i)} onchange="vbnRead();VBN.places[${i}].area_block='';vbnDraw()"><option value="">– choose –</option>${opt([...venues.map((x) => [x.k, x.name]), ["other", "Other place (describe)"]], p.venue_key)}</select>`, true)}
      ${blks.length ? fld("block" + i, "Block", `<select id="vbnB${i}"${bad("block" + i)}><option value="">– choose –</option>${opt(blks.map((b) => [b, b + " block"]), p.area_block)}</select>`, true, "This place is next to more than one block. Choose which block's area.") : p.venue_key === "other" ? fld("other" + i, "Describe the place", `<input id="vbnO${i}" maxlength="120"${bad("other" + i)} value="${esc(p.venue_other)}" placeholder="e.g. lawn near the temple">`, true) : "<div></div>"}</div></div>`; };
  document.getElementById("vbnBox").innerHTML = `<h2 style="margin-top:0">➕ Apply for a flat</h2>
    <p class="muted" style="margin:0 0 6px">For a member who asks the committee to book. Same rules and checks as an application from the app. ${req} = required</p>
    ${N.top ? `<div class="robar" role="alert" style="background:var(--rbg);color:var(--red);border-color:transparent">⚠ ${esc(N.top)}</div>` : ""}
    <div class="g2">${fld("unit", "Flat or shop", `<input id="vbnUnit" maxlength="12"${bad("unit")} value="${esc(N.unit)}" placeholder="e.g. E-903" onchange="vbnFlat()">`, true, "Any flat or shop of the society, even if nobody from it is on the app. Write it as E-903 or SHOP-5.")}
      ${fld("name", "Member's name", `<input id="vbnName" maxlength="80" list="vbnPeople"${bad("name")} value="${esc(N.name)}" placeholder="Name of the member booking"><datalist id="vbnPeople">${N.people.map((x) => `<option value="${esc(x.name)}">${esc(x.role)}</option>`).join("")}</datalist>`, true, N.people.length ? "Names from Flats & residents are suggested. You can also type another name." : "")}</div>
    ${N.unit && N.open ? `<div class="muted" style="margin:-4px 0 6px">This flat already has ${N.open} open booking(s). Limit: ${c.active_per_flat}.</div>` : ""}
    <div class="g2">${fld("occupant", "The member is", `<select id="vbnOccu">${opt([["owner", "Owner"], ["tenant", "Tenant"]], N.occupant)}</select>`, true)}
      ${fld("occasion", "Program", `<select id="vbnOcc" onchange="vbnRead();if(VBN.occasion==='besnu')VBN.food='none';vbnDraw()">${opt(Object.entries(VB_OCC), N.occasion)}</select>`, true)}</div>
    ${fld("note", "About the program", `<input id="vbnNote" maxlength="300"${bad("note")} value="${esc(N.occasion_note)}" placeholder="e.g. son's 5th birthday">`, N.occasion === "other")}
    <div class="g2">${fld("date", "Date of the program", `<input id="vbnDate" type="date"${bad("date")} min="${today}" max="${maxD}" value="${esc(N.on_date)}">`, true, `At least ${c.min_days} days ahead (besnu any day), at most ${c.max_days} days ahead.`)}
      ${fld("slot", "Time", `<select id="vbnSlot" onchange="vbnRead();vbnDraw()">${opt([["day", `Day · ${c.slot_day}`], ["night", `Night · ${c.slot_night}`], ["full", `Full day & night · ${c.slot_full}`]], N.slot)}</select>`, true)}</div>
    <label style="display:block;margin-top:8px;font-weight:700">Places ${req} <span class="muted" style="font-weight:400">(up to ${c.max_places} for the same program)</span></label>
    ${N.places.map(place).join("")}
    ${N.places.length < c.max_places ? `<button type="button" class="btn s xs" onclick="vbnRead();VBN.places.push({venue_key:'',area_block:'',venue_other:''});vbnDraw()">➕ Add another place</button>` : ""}
    <div class="g2" style="margin-top:8px">${fld("guests", "Expected guests", `<input id="vbnGuests" type="number" min="1" max="${c.max_guests}" step="1"${bad("guests")} value="${esc(N.guests)}">`, true, `Up to ${c.max_guests} people.`)}
      ${N.occasion === "besnu" ? "<div></div>" : fld("food", "Food", `<select id="vbnFood"${bad("food")} onchange="vbnRead();vbnDraw()">${opt(Object.entries(VB_FOOD), N.food)}</select>`, true)}</div>
    ${N.occasion !== "besnu" && N.food === "cook" ? fld("cook", "Kitchen / cooking area", `<input id="vbnCook" maxlength="200"${bad("cook")} value="${esc(N.cook_area)}" placeholder="e.g. back parking corner, away from cars">`, true) : ""}
    <div class="g2">${fld("sound", "Sound", `<select id="vbnSound" onchange="vbnRead();vbnDraw()">${opt(Object.entries(VB_SOUND), N.sound)}</select>`, true, `No sound after ${String(c.sound_end).slice(0, 5)} (police notification).`)}<div></div></div>
    ${N.sound !== "none" ? `<div class="g2">${fld("sound_from", "Sound from", `<input id="vbnFrom" type="time" min="06:00" max="${String(c.sound_end).slice(0, 5)}"${bad("sound_from")} value="${esc(N.sound_from)}">`, true)}${fld("sound_until", "Sound until", `<input id="vbnTill" type="time" min="06:00" max="${String(c.sound_end).slice(0, 5)}"${bad("sound_until")} value="${esc(N.sound_until)}">`, true)}</div>` : ""}
    <label class="chk"><input type="checkbox" id="vbnTent" ${N.tent ? "checked" : ""}> The member will put up their own pandal / tent</label>
    <label class="chk"><input type="checkbox" id="vbnPower" ${N.extra_power ? "checked" : ""}> The member will take electricity from the block's common connection</label>
    <div class="card" style="margin:10px 0;padding:10px">${chg + dep > 0 ? `<div style="display:flex;justify-content:space-between;gap:12px"><span>Charge – to the society account</span><b>${vbaRs(chg)}</b></div><div style="display:flex;justify-content:space-between;gap:12px;margin-top:4px"><span>Refundable deposit – to the block representative</span><b>${vbaRs(dep)}</b></div>` : `<b>Besnu without food is free – nothing to pay.</b>`}</div>
    ${chg + dep > 0 ? fld("pay", "How the charge was paid", `<div class="row" style="gap:16px">${[["upi", "UPI to the society account"], ["office", "At the society office (cheque)"]].map(([k, l]) => `<label class="chk"><input type="radio" name="vbnPay" value="${k}" ${N.pay_mode === k ? "checked" : ""} onchange="vbnRead();vbnDraw()"> ${l}</label>`).join("")}</div>`, true)
      + (N.pay_mode === "upi" ? fld("pay_ref", "12-digit UPI reference (UTR)", `<input id="vbnRef" inputmode="numeric" maxlength="12"${bad("pay_ref")} value="${esc(N.pay_ref)}" placeholder="e.g. 412345678901">`, true, "From the member's UPI app, under the payment details.") : "") : ""}
    <div data-f id="vbnf_und"><label class="chk"><input type="checkbox" id="vbnUnd" ${N.und ? "checked" : ""}${bad("und")}> The member has read the booking rules (v${c.policy_version}) and agrees to the undertaking ${req}</label>${er("und")}</div>
    <div class="factions"><button class="btn s" onclick="closeModal()">Cancel</button><button class="btn g" id="vbnGo" onclick="vbnSave(this)">Send application</button></div>`;
  tidy(document.getElementById("vbnBox"));
  const first = document.querySelector("#vbnBox .inv"); if (first) first.scrollIntoView({ block: "center" });
}
async function vbnFlat() {
  vbnRead(); const u = VBN.unit; VBN.people = []; VBN.open = 0; delete VBN.err.unit;
  if (u) { const { data, error } = await sb.rpc("vb_admin_flat", { p_unit: u.toUpperCase().replace(/\s+/g, "") });
    if (error) VBN.err.unit = friendly(error);
    else if (!data.ok) VBN.err.unit = "This is not a flat or shop of the society. Write it as E-903 or SHOP-5.";
    else { VBN.unit = data.unit; VBN.people = data.people || []; VBN.open = data.open || 0; if (!VBN.name && VBN.people.length) VBN.name = VBN.people[0].name; } }
  vbnDraw();
}
async function vbnSave(btn) {
  vbnRead(); const N = VBN, c = VBA.data.cfg, E = {}, [chg, dep] = vbnPrice();
  if (!/^[A-Za-z]+-?\s*\d+$/.test(N.unit)) E.unit = "Please write the flat or shop, e.g. E-903.";
  if (N.name.length < 3) E.name = "Please write the name of the member who is booking.";
  if (N.occasion === "other" && N.occasion_note.length < 3) E.note = "Please write what the program is.";
  if (!N.on_date) E.date = "Please choose the date of the program.";
  N.places.forEach((p, i) => { const v = c.venues.find((x) => x.k === p.venue_key);
    if (!p.venue_key) E["place" + i] = "Please choose a place.";
    else if (p.venue_key === "other" && p.venue_other.length < 3) E["other" + i] = "Please describe the place.";
    else if (v && Array.isArray(v.blocks) && v.blocks.length && !p.area_block) E["block" + i] = "Please choose the block."; });
  if (!(Number(N.guests) >= 1)) E.guests = "Please enter the expected number of guests.";
  else if (Number(N.guests) > c.max_guests) E.guests = `At most ${c.max_guests} people.`;
  if (N.occasion !== "besnu" && N.food === "cook" && N.cook_area.length < 3) E.cook = "Please write where the caterer will cook.";
  if (N.sound !== "none") { if (!N.sound_from) E.sound_from = "Please give the start time."; if (!N.sound_until) E.sound_until = "Please give the end time.";
    if (N.sound_from && N.sound_until && N.sound_from >= N.sound_until) E.sound_until = "The end time must be after the start time."; }
  if (chg + dep > 0 && N.pay_mode === "upi" && !/^\d{12}$/.test(N.pay_ref.replace(/\s/g, ""))) E.pay_ref = "Please enter the 12-digit UPI reference (numbers only).";
  if (!N.und) E.und = "Please confirm that the member agrees to the rules and the undertaking.";
  N.err = E; N.top = Object.keys(E).length ? `Please correct the ${Object.keys(E).length} field(s) marked in red.` : "";
  if (N.top) return vbnDraw();
  const um = N.unit.toUpperCase().replace(/\s+/g, "").match(/^([A-Z]+)-?(\d+)$/), b = um[1], f = um[2];
  const p = { block: b, flat: f, applicant_name: N.name, occupant: N.occupant, occasion: N.occasion, occasion_note: N.occasion_note, on_date: N.on_date, slot: N.slot,
    places: N.places.map((x) => ({ venue_key: x.venue_key, area_block: x.area_block, venue_other: x.venue_other })), guests: N.guests, food: N.occasion === "besnu" ? "none" : N.food,
    cook_area: N.cook_area, sound: N.sound, sound_from: N.sound_from, sound_until: N.sound_until, tent: N.tent, extra_power: N.extra_power,
    pay_mode: chg + dep > 0 ? N.pay_mode : "none", pay_ref: N.pay_ref.replace(/\s/g, ""), undertaking: true, policy_version: c.policy_version };
  btn.disabled = true;
  const { data, error } = await sb.rpc("vb_admin_submit", { p }); btn.disabled = false;
  if (error) {
    const map = { vbUnit: "unit", vbName: "name", vbOcc: "note", vbDate: "date", vbGuests: "guests", vbCook: "cook", vbSound: "sound_until", vbPay: N.pay_mode === "upi" ? "pay_ref" : "pay", vbUnd: "und", vbBesnu: "food", vbVenue: "place0", vbBlock: "block0" };
    const k = map[error.hint]; N.err = k ? { [k]: friendly(error) } : {}; N.top = k ? "Please correct the field marked in red." : friendly(error);
    if (error.hint === "vbPolicy") { await vbaLoad(true); N.top += " The rules were just updated – please confirm again."; N.und = false; }
    return vbnDraw();
  }
  closeModal(); VBN = null; toast(`Application #${data.app_no} sent for ${p.block}-${p.flat} ✓`); await vbaLoad(true); go(tab);
}
