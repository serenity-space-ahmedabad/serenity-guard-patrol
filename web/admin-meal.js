// Serenity Society Management — 🍽️ Meal Pass for the committee (module "mealpass")
// Events & sessions, bookings (desk booking, cash/UPI/waived), UPI payments, food counter scanner,
// printed passes (8 per A4) and caterer reports.
const MP_MEALS = ["Snacks", "Breakfast", "Lunch", "Dinner", "Hi-Tea"];
const MP_ST = { pending: ["To pay", "due"], paid: ["Paid", "ok"], cancelled: ["Cancelled", "missed"] };
let MPS = { event: "", status: "", block: "", q: "", pay: "submitted", session: localStorage.getItem("mp_counter_session") || "" };
let MPC = null;   // { events, sessions }
async function mpLoad() {
  const [events, sessions] = await Promise.all([q(sb.from("mp_events").select("*").order("open_date", { ascending: false })), q(sb.from("mp_sessions").select("*").order("date").order("sort"))]);
  MPC = { events, sessions, flats: MPC?.flats || (await q(sb.from("society_flats").select("block, flat").order("block").limit(5000))) };
  if (!MPS.event || !events.some((e) => e.id === MPS.event)) MPS.event = events[0]?.id || "";
  return MPC;
}
const mpFlatOpts = (blk, sel) => { const fl = (MPC.flats || []).filter((f) => f.block === blk).map((f) => f.flat).sort((a, b) => a - b); return fl.length ? fl.map((f) => `<option ${f === sel ? "selected" : ""}>${f}</option>`).join("") : ""; };
const mpReason = (msg) => { const r = prompt(msg); if (r === null) return null; if (!r.trim()) { toast("Please write the reason to continue.", "err"); return null; } return r.trim(); };
const MP_MODE = { cash: "Cash", upi: "UPI", other: "Other", waived: "Waived" };
const mpEv = (id) => MPC.events.find((e) => e.id === id) || {};
const mpSessOf = (eid) => MPC.sessions.filter((s) => s.event_id === eid);
const mpSessTxt = (s) => `${fmtDate(s.date + "T12:00:00+05:30")} · ${esc(s.label || s.meal)}${s.time_text ? ` · ${esc(s.time_text)}` : ""}`;
const mpEvPick = (back, all) => `<div><label>Event</label><select onchange="MPS.event=this.value;go('${back}')">${all ? `<option value="">All</option>` : ""}${MPC.events.map((e) => `<option value="${e.id}" ${MPS.event === e.id ? "selected" : ""}>${esc(e.icon)} ${esc(e.name)}${e.published ? "" : " (draft)"}</option>`).join("")}</select></div>`;
async function mpBookingsOf(eid) {
  const rows = await phMask(await q(sb.from("mp_bookings").select(`${PH_COLS.mp_bookings}, mp_booking_sessions(session_id)`).eq("event_id", eid).order("created_at", { ascending: false })));
  return rows;
}

// =====================================================================
// 📋 Bookings
// =====================================================================
VIEWS.mpBook = async (m) => {
  await mpLoad();
  if (!MPC.events.length) return (m.innerHTML = `<div class="empty">No meal event yet. Create one in <b>Events & menu</b>.</div>`);
  const e = mpEv(MPS.event), ss = mpSessOf(e.id);
  const [all, checks] = await Promise.all([mpBookingsOf(e.id), q(sb.from("mp_checkins").select("booking_id, session_id, person_no").in("session_id", ss.map((s) => s.id).concat(["00000000-0000-0000-0000-000000000000"])))]);
  const qq = MPS.q.toLowerCase();
  const rows = all.filter((b) => (!MPS.status || b.status === MPS.status) && (!MPS.block || b.block === MPS.block) && (!qq || `${b.pass_no} ${b.name} ${b.mobile} ${b.block}-${b.flat}`.toLowerCase().includes(qq)));
  const live = all.filter((b) => b.status !== "cancelled"), persons = live.reduce((a, b) => a + b.adults + b.children, 0);
  const due = live.filter((b) => b.status === "pending").reduce((a, b) => a + Number(b.amount), 0), got = live.filter((b) => b.status === "paid").reduce((a, b) => a + Number(b.amount), 0);
  window._mpRows = { rows, e, ss };
  m.innerHTML = `<div class="card"><div class="row">${mpEvPick("mpBook")}
      <div><label>Status</label><select onchange="MPS.status=this.value;go('mpBook')"><option value="">All</option>${Object.entries(MP_ST).map(([k, [l]]) => `<option value="${k}" ${MPS.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Block</label><select onchange="MPS.block=this.value;go('mpBook')"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${MPS.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>Search</label><input value="${esc(MPS.q)}" placeholder="pass / name / last 4 digits of mobile / flat" onchange="MPS.q=this.value;go('mpBook')"></div>
      <span style="flex:1"></span><button class="btn g" id="mpBulkBtn" style="display:none" onclick="mpPaidDlg(null)">₹ Mark selected paid</button><button class="btn" onclick="mpDesk()">➕ Desk booking</button><button class="btn s" onclick="mpPrint()">🖨️ Print passes</button><button class="btn s" onclick="mpExport()">⬇️ Excel</button></div></div>
    <div class="kpis"><div class="kpi"><div class="v">${live.length}</div><div class="l">Bookings</div></div><div class="kpi"><div class="v">${persons}${e.capacity ? ` / ${e.capacity}` : ""}</div><div class="l">Persons booked</div></div>
      <div class="kpi ka"><div class="v">₹${due}</div><div class="l">To collect</div></div><div class="kpi kg"><div class="v">₹${got}</div><div class="l">Received</div></div></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th><input type="checkbox" title="Select all unpaid" onchange="document.querySelectorAll('.mpSel').forEach((x)=>x.checked=this.checked);mpSelCount()"></th><th>Pass</th><th>Flat · name</th><th>Persons</th><th>Sessions</th><th class="r">Amount</th><th>Status</th><th>Food given</th><th></th></tr></thead><tbody>
      ${rows.map((b) => { const n = b.adults + b.children, mySess = b.mp_booking_sessions.map((x) => x.session_id), giv = checks.filter((c) => c.booking_id === b.id).length;
        return `<tr><td>${b.status === "pending" ? `<input type="checkbox" class="mpSel" value="${b.id}" onchange="mpSelCount()">` : ""}</td><td data-l="Pass" style="font-family:monospace">${esc(b.pass_no)}${b.by_committee ? '<br><small class="muted">desk</small>' : ""}</td>
          <td data-l="Flat"><b>${esc(b.block)}-${esc(b.flat)}</b> ${esc(b.name)}<br><small class="muted">${esc(b.mobile || "")}${b.mobile ? phShow("mp_booking", b.id, b.name, "mealpass") : ""} · ${fmtDateTime(b.created_at)}</small></td>
          <td data-l="Persons">${b.adults} A${b.children ? ` + ${b.children} C` : ""}</td>
          <td data-l="Sessions" style="font-size:12px">${ss.filter((s) => mySess.includes(s.id)).map((s) => esc(s.label || s.meal)).join(", ")}${b.is_package ? " 🎁" : ""}</td>
          <td class="r" data-l="Amount">₹${Number(b.amount)}${Number(b.late_fee) ? `<br><small class="muted">incl. late ₹${Number(b.late_fee)}</small>` : ""}</td>
          <td data-l="Status"><span class="chip ${MP_ST[b.status][1]}">${MP_ST[b.status][0]}</span>${b.pay_mode ? `<br><small>${MP_MODE[b.pay_mode] || b.pay_mode}${b.pay_ref ? " · " + esc(b.pay_ref) : ""}${b.collected_name ? " · by " + esc(b.collected_name) : ""}${b.pay_note ? "<br>" + esc(b.pay_note) : ""}</small>` : ""}${b.cancel_note ? `<br><small>${esc(b.cancel_note)}</small>` : ""}${b.refund_status === "due" ? `<br><span class="chip due">Refund due ₹${Number(b.amount)}</span>` : b.refund_status === "paid" ? `<br><small>↩️ refunded · ${esc(b.refund_note || "")}</small>` : b.refund_status === "none" ? `<br><small>no refund · ${esc(b.refund_note || "")}</small>` : ""}</td>
          <td data-l="Given">${b.status === "paid" ? `${giv} / ${n * mySess.length}` : "–"}</td>
          <td>${b.status === "pending" ? `<button class="btn xs g" onclick="mpPaidDlg('${b.id}')">₹ Mark paid</button> ` : ""}${b.status === "paid" && !giv ? `<button class="btn s xs" onclick="mpUndo('${b.id}')">Undo paid</button> ` : ""}${b.status !== "cancelled" ? `<button class="btn s xs" onclick="mpCancelB('${b.id}')">Cancel</button>` : ""}${b.refund_status === "due" ? `<button class="btn xs" onclick="mpRefund('${b.id}')">↩️ Refund</button> ` : ""}${b.status === "cancelled" && b.refund_status !== "paid" ? `<button class="btn s xs" onclick="mpRestore('${b.id}')">Restore</button>` : ""}</td></tr>`; }).join("")}</tbody></table>`
      : `<div class="empty">No bookings here yet. Residents book from the residents' app → 🍽️ Meal Pass.</div>`}</div>`;
};
function mpSelCount() { const n = document.querySelectorAll(".mpSel:checked").length, b = document.getElementById("mpBulkBtn"); if (b) { b.style.display = n ? "" : "none"; b.textContent = `₹ Mark ${n} selected paid`; } }
function mpPaidDlg(id) {
  const ids = id ? [id] : [...document.querySelectorAll(".mpSel:checked")].map((x) => x.value); if (!ids.length) return;
  const amt = (window._mpRows?.rows || []).filter((b) => ids.includes(b.id)).reduce((a, b) => a + Number(b.amount), 0);
  window._mpPayIds = ids;
  modal(`<h2>Mark paid${ids.length > 1 ? ` · ${ids.length} bookings` : ""} · ₹${amt}</h2><div class="fgrid"><div><label>Mode</label><select id="mpPm" onchange="document.getElementById('mpCw').style.display=this.value==='cash'?'':'none'"><option value="cash">Cash</option><option value="upi">UPI</option><option value="other">Other (cheque / bank transfer)</option><option value="waived">Waived (free)</option></select></div>
    <div id="mpCw"><label>Cash collected by</label><input id="mpPc" placeholder="${esc(MYROLE?.name || "your name")}"></div>
    <div><label>Receipt / UPI / cheque no. (optional)</label><input id="mpPr"></div><div><label>Note (needed for Other and Waived)</label><input id="mpPn" placeholder="e.g. Cheque 004512, HDFC · or reason for waiving"></div></div>
    <div class="factions"><button class="btn s" onclick="closeModal()">Close</button><button class="btn g" onclick="mpPaid()">Save</button></div>`);
}
async function mpPaid() {
  const v = (k) => document.getElementById(k).value.trim(), ids = window._mpPayIds, a = { p_mode: v("mpPm"), p_ref: v("mpPr") || null, p_note: v("mpPn") || null, p_collected: v("mpPc") || null };
  if ((a.p_mode === "other" || a.p_mode === "waived") && !a.p_note) return toast("Please write a note (cheque no., bank, or reason for waiving) to continue.", "err");
  const r = ids.length === 1 ? await q(sb.rpc("mp_mark_paid", { p_booking: ids[0], ...a })) : await q(sb.rpc("mp_mark_paid_bulk", { p_bookings: ids, ...a }));
  closeModal(); toast(ids.length === 1 ? "Marked paid" : `${r.count} bookings marked paid`); go("mpBook");
}
async function mpUndo(id) { const r = mpReason("Why set this booking back to unpaid? (kept in the audit log)"); if (!r) return; await q(sb.rpc("mp_undo_paid", { p_booking: id, p_reason: r })); toast("Set back to unpaid"); go("mpBook"); }
async function mpCancelB(id) { const r = mpReason("Reason for cancelling (shown in the list and kept in the audit log)"); if (!r) return; const x = await q(sb.rpc("mp_cancel", { p_booking: id, p_note: r })); toast(x.refund_due ? "Cancelled · refund due" : "Cancelled"); go("mpBook"); }
async function mpRestore(id) { const r = mpReason("Why restore this booking?"); if (!r) return; await q(sb.rpc("mp_restore", { p_booking: id, p_reason: r })); toast("Restored"); go("mpBook"); }
function mpRefund(id) {
  const b = (window._mpRows?.rows || []).find((x) => x.id === id) || {};
  modal(`<h2>Refund · ${esc(b.pass_no || "")} · ₹${Number(b.amount || 0)}</h2><p class="help">${esc(b.block)}-${esc(b.flat)} · ${esc(b.name)} · paid by ${MP_MODE[b.pay_mode] || b.pay_mode || "?"}</p>
    <div class="fgrid"><div><label>Result</label><select id="rfP"><option value="1">Money returned</option><option value="0">No refund (decided by committee)</option></select></div><div><label>How / why</label><input id="rfN" placeholder="e.g. Cash returned by Sachin on 20-Jan · UPI ref …"></div></div>
    <div class="factions"><button class="btn s" onclick="closeModal()">Close</button><button class="btn g" onclick="mpRefundSave('${id}')">Save</button></div>`);
}
async function mpRefundSave(id) { const n = document.getElementById("rfN").value.trim(); if (!n) return toast("Write how the money was returned (or why not)", "err"); await q(sb.rpc("mp_record_refund", { p_booking: id, p_paid: document.getElementById("rfP").value === "1", p_note: n })); closeModal(); toast("Refund recorded"); go("mpBook"); }
function mpDesk() {
  const e = mpEv(MPS.event), ss = mpSessOf(e.id);
  modal(`<h2>Desk booking · ${esc(e.name)}</h2><p class="help">For residents without the app. Links to the resident's account automatically when block, flat and mobile match their profile.</p>
    <div class="fgrid"><div><label>Block</label><select id="dkB" onchange="const o=mpFlatOpts(this.value);document.getElementById('dkFw').innerHTML=o?'<select id=dkF>'+o+'</select>':'<input id=dkF inputmode=numeric>'">${"ABCDEFGHI".split("").map((b) => `<option>${b}</option>`).join("")}</select></div><div><label>Flat</label><span id="dkFw">${mpFlatOpts("A") ? `<select id="dkF">${mpFlatOpts("A")}</select>` : `<input id="dkF" inputmode="numeric">`}</span></div>
      <div><label>Name on pass</label><input id="dkN"></div><div><label>Mobile</label><input id="dkM" inputmode="tel"></div>
      <div><label>Adults</label><input id="dkA" type="number" min="0" max="20" value="1"></div><div><label>Children</label><input id="dkC" type="number" min="0" max="20" value="0"></div></div>
    <label style="margin-top:10px">Sessions</label>${ss.map((s) => `<label style="display:flex;gap:8px;align-items:center;margin:4px 0"><input type="checkbox" class="dkS" value="${s.id}" checked ${e.kind === "single" ? "disabled" : ""}> ${mpSessTxt(s)}</label>`).join("")}
    <div class="factions"><button class="btn s" onclick="closeModal()">Close</button><button class="btn" onclick="mpDeskSave()">Book</button></div>`);
}
async function mpDeskSave() {
  const v = (k) => document.getElementById(k).value.trim(), sess = [...document.querySelectorAll(".dkS")].filter((x) => x.checked).map((x) => x.value);
  const r = await q(sb.rpc("mp_book", { p_event: MPS.event, p_sessions: sess, p_adults: Number(v("dkA")) || 0, p_children: Number(v("dkC")) || 0, p_name: v("dkN"), p_mobile: v("dkM"), p_block: v("dkB"), p_flat: v("dkF") }));
  closeModal(); toast(`Booked ${r.pass_no} · ₹${r.amount}`); go("mpBook");
}
async function mpExport() {
  const { rows, ss } = window._mpRows; await loadXlsx();
  const out = [["Pass no", "Block", "Flat", "Name", "Mobile", "Adults", "Children", "Sessions", "Amount", "Late fee", "Status", "Pay mode", "Pay ref", "Pay note", "Cash collected by", "Marked paid by", "Refund", "Desk booking", "Booked at"]];
  rows.forEach((b) => out.push([b.pass_no, b.block, b.flat, b.name, b.mobile, b.adults, b.children, ss.filter((s) => b.mp_booking_sessions.some((x) => x.session_id === s.id)).map((s) => s.label || s.meal).join(", "),
    Number(b.amount), Number(b.late_fee), b.status, b.pay_mode || "", b.pay_ref || "", b.pay_note || "", b.collected_name || "", b.paid_by_name || "", b.refund_status ? `${b.refund_status} ${b.refund_note || ""}` : "", b.by_committee ? "Yes" : "", fmtDateTime(b.created_at)]));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(out), "Bookings"); XLSX.writeFile(wb, `Serenity_Space_MealPass_${mpEv(MPS.event).code}.xlsx`);
}
// printed passes: one card per person, 8 per A4 page (paid bookings in the current list)
function mpPrint() {
  const { rows, e, ss } = window._mpRows, paid = rows.filter((b) => b.status === "paid");
  if (!paid.length) return toast("No paid bookings in this list", "err");
  const qr = (t) => { const x = qrcode(0, "M"); x.addData(t); x.make(); return x.createSvgTag({ cellSize: 4, margin: 1, scalable: true }); };
  const cards = paid.flatMap((b) => { const n = b.adults + b.children, sess = ss.filter((s) => b.mp_booking_sessions.some((x) => x.session_id === s.id));
    return Array.from({ length: n }, (_, k) => `<div class="c"><div class="h">${esc(e.icon)} ${esc(e.name)}</div><div class="q">${qr(`SSMP:${b.token}:${k + 1}`)}</div>
      <div class="f">${esc(b.block)}-${esc(b.flat)} · ${esc(b.name)}</div><div>Person ${k + 1} of ${n} · ${k < b.adults ? "Adult" : "Child"}</div>
      <div class="s">${sess.map((s) => `${fmtDate(s.date + "T12:00:00+05:30")} ${esc(s.label || s.meal)}`).join(" · ")}</div><div class="n">${esc(b.pass_no)}</div></div>`); });
  const w = window.open("", "_blank");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Meal passes ${esc(e.code)}</title><style>@page{size:A4;margin:8mm}body{margin:0;font:11px system-ui,sans-serif}
    .g{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:68mm;gap:4mm}.c{border:1.5px dashed #16a34a;border-radius:4mm;padding:3mm;text-align:center;display:flex;flex-direction:column;gap:1mm;break-inside:avoid}
    .h{font-weight:800;font-size:13px;color:#166534}.q svg{width:36mm;height:36mm}.f{font-weight:700;font-size:12px}.s{color:#555}.n{font-family:monospace;font-weight:700}</style></head>
    <body><div class="g">${cards.join("")}</div><script>window.onload=()=>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}

// =====================================================================
// 💳 Payments (UPI)
// =====================================================================
VIEWS.mpPay = async (m) => {
  await mpLoad();
  const [pays, profs] = await Promise.all([q(sb.from("mp_payments").select("*").order("submitted_at", { ascending: MPS.pay === "submitted" })), q(sb.from("ev_profiles").select(PH_COLS.ev_profiles)).then(phMask)]);
  const prof = Object.fromEntries(profs.map((p) => [p.user_id, p])), ids = [...new Set(pays.flatMap((y) => y.booking_ids))];
  const bks = ids.length ? (await Promise.all(chunkE(ids, 80).map((c) => q(sb.from("mp_bookings").select("id, event_id, pass_no, adults, children, amount").in("id", c))))).flat() : [];
  const bk = Object.fromEntries(bks.map((b) => [b.id, b])), now = Date.now(), H = (y) => (now - new Date(y.submitted_at)) / 36e5;
  const wait = pays.filter((y) => y.status === "submitted"), late = wait.filter((y) => H(y) > 48), conf = pays.filter((y) => y.status === "confirmed");
  const rows = pays.filter((y) => !MPS.pay || y.status === MPS.pay);
  m.innerHTML = `<div class="kpis"><div class="kpi ${wait.length ? "ka" : ""}"><div class="v">${wait.length}</div><div class="l">Waiting to check · ₹${wait.reduce((a, y) => a + Number(y.amount), 0)}</div></div>
      <div class="kpi ${late.length ? "kr" : "kg"}"><div class="v">${late.length}</div><div class="l">Older than 48 hours</div></div>
      <div class="kpi kg"><div class="v">₹${conf.reduce((a, y) => a + Number(y.amount), 0)}</div><div class="l">Confirmed (${conf.length})</div></div></div>
    <div class="card"><div class="row"><div><label>Show</label><select onchange="MPS.pay=this.value;go('mpPay')">${[["submitted", "Waiting to check"], ["confirmed", "Confirmed"], ["rejected", "Rejected"], ["", "All"]].map(([k, l]) => `<option value="${k}" ${MPS.pay === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <span style="flex:1"></span><div class="help" style="max-width:520px">Match each payment with the society bank statement by amount and 12-digit reference, then <b>Confirm</b> – the resident's QR passes appear at once. Residents were told within <b>48 hours</b>.</div></div></div>
    ${await payCfgCard("mpPay")}
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Sent</th><th>Resident</th><th class="r">Amount</th><th>Reference</th><th>Screenshot</th><th>Bookings</th><th></th></tr></thead><tbody>
      ${rows.map((y) => { const b = prof[y.user_id] || {}, h = H(y);
        return `<tr><td data-l="Sent">${fmtDateTime(y.submitted_at)}<br>${y.status === "submitted" ? `<span class="chip ${h > 48 ? "missed" : h > 24 ? "due" : ""}">${h < 1 ? "just now" : Math.floor(h) + " h ago"}${h > 48 ? " · late" : ""}</span>` : `<span class="chip ${y.status === "confirmed" ? "ok" : "missed"}">${y.status}</span>${y.note ? `<br><small>${esc(y.note)}</small>` : ""}`}</td>
          <td data-l="Resident"><b>${esc(b.name || "?")}</b><br><small>${esc(b.block || "")}-${esc(b.flat || "")} · ${esc(b.mobile || "")}${b.mobile ? phShow("ev_profile", b.user_id, b.name, "mealpass") : ""}</small></td>
          <td class="r" data-l="Amount"><b>₹${Number(y.amount)}</b></td><td data-l="Reference" style="font-family:monospace">${esc(y.ref)}</td>
          <td data-l="Screenshot">${y.proof_path ? `<button class="btn s xs" onclick="evShowProof('${esc(y.proof_path)}')">🖼️ View</button>` : "–"}</td>
          <td data-l="Bookings" style="font-size:12px">${y.booking_ids.map((id) => { const x = bk[id]; return x ? `${esc(mpEv(x.event_id).icon || "")} ${esc(x.pass_no)} · ${x.adults + x.children} persons · ₹${Number(x.amount)}` : "?"; }).join("<br>")}</td>
          <td>${y.status === "submitted" ? `<button class="btn xs" onclick="mpPayDecide('${y.id}',true)">✅ Confirm</button> <button class="btn s xs" onclick="mpPayDecide('${y.id}',false)">✕ Reject</button>` : ""}</td></tr>`; }).join("")}</tbody></table>`
      : `<div class="empty">${MPS.pay === "submitted" ? "No payments waiting. 🎉" : "Nothing here."}</div>`}</div>`;
};
async function mpPayDecide(id, ok) {
  let note = null;
  if (!ok) { note = prompt("Reason for rejecting (the resident will see this), e.g. Amount not received in bank account"); if (!note) return; }
  else if (!confirm("Confirm this payment? The bookings will be marked paid and the QR passes released.")) return;
  await q(sb.rpc("mp_pay_decide", { p_pay: id, p_ok: ok, p_note: note })); toast(ok ? "Payment confirmed" : "Payment rejected"); go("mpPay");
}

// =====================================================================
// 📷 Food counter – scan the resident's QR (phone or printed pass)
// =====================================================================
let MPSCAN = null;
VIEWS.mpCounter = async (m) => {
  await mpLoad(); mpStopCam();
  const ist = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const ss = MPC.sessions.filter((s) => MPC.events.some((e) => e.id === s.event_id)).sort((a, b) => (a.date === ist ? -1 : 0) - (b.date === ist ? -1 : 0) || a.date.localeCompare(b.date));
  if (!MPS.session || !ss.some((s) => s.id === MPS.session)) MPS.session = (ss.find((s) => s.date === ist) || ss.find((s) => s.date >= ist) || ss[0] || {}).id || "";
  m.innerHTML = `<div class="card"><div class="row"><div style="min-width:280px"><label>Serving now</label><select onchange="MPS.session=this.value;localStorage.setItem('mp_counter_session',this.value);go('mpCounter')">
      ${ss.map((s) => `<option value="${s.id}" ${MPS.session === s.id ? "selected" : ""}>${s.date === ist ? "TODAY · " : ""}${esc(mpEv(s.event_id).name)} · ${mpSessTxt(s)}</option>`).join("")}</select></div>
      <button class="btn g" onclick="mpStartCam()">📷 Start scanner</button><button class="btn s" onclick="mpStopCam()">⏹ Stop</button>
      <div><label>Or type pass no.</label><input id="mpManual" placeholder="RD27-E504-ABCDE" onkeydown="if(event.key==='Enter')mpScan(this.value)"></div></div>
      <p class="help">Point the camera at the resident's QR. A <b>person QR</b> gives food to that person; the <b>family QR</b> shows everyone so you can tick who is served; a <b>group QR</b> gives food to every person on all its passes at once. Works with phone screens and printed passes. Serving without scanning a QR (typed pass no.) asks for a reason.</p></div>
    <div class="card" id="mpCamBox" style="display:none;text-align:center"><video id="mpVid" playsinline muted style="width:100%;max-width:480px;border-radius:12px;background:#000"></video><canvas id="mpCv" style="display:none"></canvas></div>
    <div id="mpRes"></div><div class="card"><h3>Served in this session</h3><div id="mpCount" class="muted">…</div></div>`;
  mpCountRefresh();
};
async function mpCountRefresh() {
  const el = document.getElementById("mpCount"); if (!el || !MPS.session) return;
  const s = MPC.sessions.find((x) => x.id === MPS.session), bk = await q(sb.from("mp_bookings").select("id, adults, children, status, mp_booking_sessions!inner(session_id)").eq("mp_booking_sessions.session_id", MPS.session).eq("status", "paid"));
  const { count } = await sb.from("mp_checkins").select("booking_id", { count: "exact", head: true }).eq("session_id", MPS.session);
  const total = bk.reduce((a, b) => a + b.adults + b.children, 0);
  el.innerHTML = `<b style="font-size:22px;color:var(--text)">${count || 0}</b> of ${total} paid persons served · ${esc(s?.label || s?.meal || "")}`;
}
async function mpStartCam() {
  mpStopCam(); const box = document.getElementById("mpCamBox"), vid = document.getElementById("mpVid"); box.style.display = "";
  try { MPSCAN = { stream: await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" } } }), last: "", lastAt: 0 }; }
  catch (e) { box.style.display = "none"; return toast("Camera not available: " + e.message, "err"); }
  vid.srcObject = MPSCAN.stream; await vid.play();
  MPSCAN.det = ("BarcodeDetector" in window) ? new BarcodeDetector({ formats: ["qr_code"] }) : null;
  const cv = document.getElementById("mpCv"), ctx = cv.getContext("2d", { willReadFrequently: true });
  const loop = async () => {
    if (!MPSCAN || !document.getElementById("mpVid")) return mpStopCam();
    let val = null;
    try { if (MPSCAN.det) { const r = await MPSCAN.det.detect(vid); val = r[0]?.rawValue || null; } else throw 0; }
    catch (_) { MPSCAN.det = null; const w = 480, h = Math.round(w * vid.videoHeight / vid.videoWidth) || 640; cv.width = w; cv.height = h; ctx.drawImage(vid, 0, 0, w, h); val = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" })?.data || null; }
    if (val && (val !== MPSCAN.last || Date.now() - MPSCAN.lastAt > 4000)) { MPSCAN.last = val; MPSCAN.lastAt = Date.now(); await mpScan(val); }
    setTimeout(loop, 180);
  };
  loop();
}
function mpStopCam() { if (MPSCAN?.stream) MPSCAN.stream.getTracks().forEach((t) => t.stop()); MPSCAN = null; const b = document.getElementById("mpCamBox"); if (b) b.style.display = "none"; }
const MP_RES = { given: ["✅ Give food", "#16a34a", "#dcfce7"], already_given: ["⛔ Already given", "#b91c1c", "#fee2e2"], unpaid: ["💳 Not paid", "#b45309", "#fef3c7"], cancelled: ["⛔ Cancelled", "#b91c1c", "#fee2e2"],
  wrong_session: ["⚠️ Not for this session", "#b45309", "#fef3c7"], not_found: ["❓ Not a valid pass", "#b91c1c", "#fee2e2"], booking: ["👨‍👩‍👧 Family pass", "#1d4ed8", "#dbeafe"] };
async function mpScan(code) {
  if (!MPS.session) return toast("Please choose the meal session first.", "err");
  if (/^SSMG:/.test(code || "")) { const g = await q(sb.rpc("mp_scan_group", { p_code: code.trim(), p_session: MPS.session })); mpShowGroup(g); if (navigator.vibrate) navigator.vibrate(g.dishes ? 60 : [80, 60, 80]); return mpCountRefresh(); }
  if (!code || (!/^SSMP:/.test(code) && !/^[A-Z0-9]{2,8}-[A-I][0-9]{1,4}-[A-Z0-9]{5}$/i.test(code.trim()))) { mpShow({ result: "not_found" }); return; }
  const r = await q(sb.rpc("mp_scan", { p_code: code.trim(), p_session: MPS.session })); r.scanned = /^SSMP:/.test(code); MPS.lastCode = code.trim(); mpShow(r);
  if (navigator.vibrate) navigator.vibrate(r.result === "given" ? 60 : [80, 60, 80]);
  mpCountRefresh();
}
function mpShow(r) {
  const [label, fg, bg] = MP_RES[r.result] || MP_RES.not_found, n = (r.adults || 0) + (r.children || 0), given = (r.given || []).map((g) => g.person_no);
  const el = document.getElementById("mpRes"); if (!el) return;
  el.innerHTML = `<div class="card" data-keep style="border:3px solid ${fg};background:${bg}"><div style="font-size:30px;font-weight:800;color:${fg}">${label}</div>
    ${r.pass_no ? `<div style="font-size:18px;margin-top:4px"><b>${esc(r.flat)}</b> · ${esc(r.name)} · <span style="font-family:monospace">${esc(r.pass_no)}</span></div>
      <div class="muted">${esc(r.event || "")} · ${r.adults} adults${r.children ? ` + ${r.children} children` : ""}${r.person ? ` · person ${r.person}` : ""}</div>` : ""}
    ${r.status === "paid" && r.result !== "wrong_session" && n ? `<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px">${Array.from({ length: n }, (_, k) => { const i = k + 1, g = given.includes(i);
      return `<button class="btn ${g ? "s" : "g"}" onclick="mpGive('${r.booking_id}',[${i}],${!g},${!!r.scanned})">${g ? "✓" : "🍽️"} ${i} ${i <= r.adults ? "A" : "C"}</button>`; }).join("")}
      ${given.length < n ? `<button class="btn" onclick="mpGive('${r.booking_id}',[${Array.from({ length: n }, (_, k) => k + 1).filter((i) => !given.includes(i)).join(",")}],true,${!!r.scanned})">Give all remaining (${n - given.length})</button>` : ""}</div>
      <p class="help">Tap a number to mark that person served (tap again to undo).</p>` : ""}</div>`;
}
async function mpGive(bid, persons, on, scanned) {
  let reason = null;
  if (!on) { reason = mpReason("Why undo 'food given'? (kept in the audit log)"); if (!reason) return; }
  else if (!scanned) { reason = mpReason("The QR was not scanned. Reason for serving (e.g. phone battery dead, ID checked)"); if (!reason) return; }
  await q(sb.rpc("mp_give", { p_booking: bid, p_session: MPS.session, p_persons: persons, p_given: on, p_reason: reason, p_scanned: !!scanned && on }));
  const keep = MPS.lastCode && /^SSMP:.*:0$/.test(MPS.lastCode) ? MPS.lastCode : (await q(sb.from("mp_bookings").select("pass_no").eq("id", bid).single())).pass_no;
  await mpScan(keep);
}
function mpShowGroup(g) {
  const el = document.getElementById("mpRes"); if (!el) return; const ps = g.passes || [], ok = g.dishes > 0;
  if (g.result === "not_found" || !ps.length) return mpShow({ result: "not_found" });
  el.innerHTML = `<div class="card" style="border:3px solid ${ok ? "#16a34a" : "#b91c1c"};background:${ok ? "#dcfce7" : "#fee2e2"}"><div style="font-size:30px;font-weight:800;color:${ok ? "#16a34a" : "#b91c1c"}">${ok ? `✅ Give ${g.dishes} plates` : "⛔ Nothing to give"}</div>
    <div class="muted">👥 Group QR · ${ps.length} passes</div><table class="btable" style="margin-top:8px"><tbody>${ps.map((p) => `<tr><td><b>${esc(p.flat)}</b> ${esc(p.name)}<br><small style="font-family:monospace">${esc(p.pass_no)}</small></td><td class="r">${p.given_now ? `<b>${p.given_now}</b> now` : ""}</td><td>${(MP_RES[p.result] || MP_RES.not_found)[0]}</td></tr>`).join("")}</tbody></table></div>`;
}

// =====================================================================
// 🏠 Overview – one screen for the treasurer and the chairman
// =====================================================================
VIEWS.mpHome = async (m) => {
  await mpLoad();
  if (!MPC.events.length) return (m.innerHTML = `<div class="empty">No meal event yet. Create one in <b>Events & menu</b>.</div>`);
  const e = mpEv(MPS.event), ss = mpSessOf(e.id), all = await mpBookingsOf(e.id), live = all.filter((b) => b.status !== "cancelled");
  const ist = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), today = ss.filter((s) => s.date === ist);
  const [pays, served] = await Promise.all([q(sb.from("mp_payments").select("amount, status").eq("status", "submitted")), today.length ? q(sb.from("mp_checkins").select("session_id").in("session_id", today.map((s) => s.id))) : []]);
  const sum = (a, f) => a.reduce((x, b) => x + f(b), 0), paid = live.filter((b) => b.status === "paid"), mode = (k) => sum(paid.filter((b) => b.pay_mode === k), (b) => Number(b.amount));
  const refunds = all.filter((b) => b.refund_status === "due"), persons = sum(live, (b) => b.adults + b.children);
  m.innerHTML = `<div class="card"><div class="row">${mpEvPick("mpHome")}<span style="flex:1"></span><span class="chip ${e.published ? "ok" : ""}">${e.published ? "Published" : "Draft"}</span>
      <span class="muted">Booking ${fmtDate(e.open_date + "T12:00:00+05:30")} – ${fmtDate(e.close_date + "T12:00:00+05:30")}</span></div></div>
    <div class="kpis"><div class="kpi"><div class="v">${live.length}</div><div class="l">Bookings</div></div><div class="kpi"><div class="v">${persons}${e.capacity ? ` / ${e.capacity}` : ""}</div><div class="l">Persons</div></div>
      <div class="kpi kg"><div class="v">₹${sum(paid, (b) => Number(b.amount))}</div><div class="l">Collected</div></div><div class="kpi ka"><div class="v">₹${sum(live.filter((b) => b.status === "pending"), (b) => Number(b.amount))}</div><div class="l">Still to collect (${live.filter((b) => b.status === "pending").length})</div></div>
      <div class="kpi ${pays.length ? "ka" : ""}"><div class="v">${pays.length}</div><div class="l">UPI to check · ₹${sum(pays, (y) => Number(y.amount))}</div></div><div class="kpi ${refunds.length ? "kr" : ""}"><div class="v">${refunds.length}</div><div class="l">Refunds due · ₹${sum(refunds, (b) => Number(b.amount))}</div></div></div>
    <div class="card"><h3>💰 Collected by mode</h3><table class="btable"><tbody>${Object.entries(MP_MODE).map(([k, l]) => `<tr><td>${l}</td><td class="r">${paid.filter((b) => b.pay_mode === k).length} bookings</td><td class="r"><b>₹${mode(k)}</b></td></tr>`).join("")}</tbody></table>
      <p class="help">Cash by collector: ${Object.entries(paid.filter((b) => b.pay_mode === "cash").reduce((a, b) => ((a[b.collected_name || "?"] = (a[b.collected_name || "?"] || 0) + Number(b.amount)), a), {})).map(([n, v]) => `<b>${esc(n)}</b> ₹${v}`).join(" · ") || "none yet"}</p></div>
    ${today.length ? `<div class="card"><h3>🍽️ Served today</h3>${today.map((s) => { const tot = sum(paid.filter((b) => b.mp_booking_sessions.some((x) => x.session_id === s.id)), (b) => b.adults + b.children);
      return `<div style="margin:6px 0">${mpSessTxt(s)} – <b>${served.filter((c) => c.session_id === s.id).length}</b> of ${tot}</div>`; }).join("")}</div>` : ""}
    ${refunds.length ? `<div class="card"><h3>↩️ Refunds due</h3><table class="btable"><tbody>${refunds.map((b) => `<tr><td><b>${esc(b.block)}-${esc(b.flat)}</b> ${esc(b.name)}<br><small style="font-family:monospace">${esc(b.pass_no)}</small></td><td class="r">₹${Number(b.amount)}</td><td>${MP_MODE[b.pay_mode] || ""}</td></tr>`).join("")}</tbody></table><p class="help">Record each refund from <b>Bookings</b> → ↩️ Refund.</p></div>` : ""}
    <div class="card"><h3>📜 Recent changes</h3><div id="mpAud" class="muted">…</div></div>`;
  const aud = await q(sb.from("mp_audit").select("*").order("at", { ascending: false }).limit(40));
  const A = { paid: "Marked paid", undo_paid: "Payment undone", cancel: "Cancelled", restore: "Restored", refund_paid: "Refund paid", refund_none: "No refund", given_without_qr: "Served without QR", not_given: "Serving undone", auto_cancel: "Auto-cancelled" };
  document.getElementById("mpAud").innerHTML = aud.length ? `<table class="btable"><tbody>${aud.map((a) => `<tr><td style="white-space:nowrap">${fmtDateTime(a.at)}</td><td><b>${A[a.action] || esc(a.action)}</b>${a.pass_no ? ` · <span style="font-family:monospace">${esc(a.pass_no)}</span>` : ""}<br><small>${esc(a.detail || "")}${a.reason ? ` · reason: ${esc(a.reason)}` : ""}</small></td><td>${esc(a.actor_name || "")}</td></tr>`).join("")}</tbody></table>` : "Nothing yet.";
};

// =====================================================================
// 📊 Reports for the caterer and the treasurer
// =====================================================================
VIEWS.mpReports = async (m) => {
  await mpLoad();
  if (!MPC.events.length) return (m.innerHTML = `<div class="empty">No meal event yet.</div>`);
  const e = mpEv(MPS.event), ss = mpSessOf(e.id), all = (await mpBookingsOf(e.id)).filter((b) => b.status !== "cancelled");
  const checks = ss.length ? await q(sb.from("mp_checkins").select("session_id").in("session_id", ss.map((s) => s.id))) : [];
  const inS = (b, s) => b.mp_booking_sessions.some((x) => x.session_id === s.id), sum = (a, f) => a.reduce((x, b) => x + f(b), 0);
  const mode = (k) => sum(all.filter((b) => b.status === "paid" && b.pay_mode === k), (b) => Number(b.amount));
  m.innerHTML = `<div class="card"><div class="row">${mpEvPick("mpReports")}<span style="flex:1"></span><button class="btn s" onclick="print()">🖨️ Print</button></div></div>
    <div class="card"><h3>🍽️ Headcount for the caterer</h3><table class="btable"><thead><tr><th>Session</th><th class="r">Adults</th><th class="r">Children</th><th class="r">Total</th><th class="r">of which paid</th><th class="r">Served</th></tr></thead><tbody>
      ${ss.map((s) => { const bs = all.filter((b) => inS(b, s)), pd = bs.filter((b) => b.status === "paid");
        return `<tr><td>${mpSessTxt(s)}</td><td class="r">${sum(bs, (b) => b.adults)}</td><td class="r">${sum(bs, (b) => b.children)}</td><td class="r"><b>${sum(bs, (b) => b.adults + b.children)}</b></td>
          <td class="r">${sum(pd, (b) => b.adults + b.children)}</td><td class="r">${checks.filter((c) => c.session_id === s.id).length}</td></tr>`; }).join("")}</tbody></table>
      <p class="help">Give the caterer the <b>Total</b> (unpaid bookings may still pay); serve only paid passes at the counter.</p></div>
    <div class="kpis"><div class="kpi kg"><div class="v">₹${mode("upi")}</div><div class="l">UPI received</div></div><div class="kpi kg"><div class="v">₹${mode("cash")}</div><div class="l">Cash received</div></div>
      <div class="kpi ka"><div class="v">₹${sum(all.filter((b) => b.status === "pending"), (b) => Number(b.amount))}</div><div class="l">Still to collect</div></div>
      <div class="kpi"><div class="v">₹${Math.round(sum(all, (b) => (b.adults + b.children) * b.mp_booking_sessions.length) * Number(e.cost || 0))}</div><div class="l">Food cost at ₹${Number(e.cost || 0)}/head</div></div></div>
    <div class="card"><h3>🏢 Block-wise</h3><table class="btable"><thead><tr><th>Block</th><th class="r">Bookings</th><th class="r">Persons</th><th class="r">Amount</th><th class="r">Received</th></tr></thead><tbody>
      ${"ABCDEFGHI".split("").map((k) => { const bs = all.filter((b) => b.block === k);
        return `<tr><td><b>${k}</b></td><td class="r">${bs.length}</td><td class="r">${sum(bs, (b) => b.adults + b.children)}</td><td class="r">₹${sum(bs, (b) => Number(b.amount))}</td><td class="r">₹${sum(bs.filter((b) => b.status === "paid"), (b) => Number(b.amount))}</td></tr>`; }).join("")}
      <tr><td><b>Total</b></td><td class="r"><b>${all.length}</b></td><td class="r"><b>${sum(all, (b) => b.adults + b.children)}</b></td><td class="r"><b>₹${sum(all, (b) => Number(b.amount))}</b></td><td class="r"><b>₹${sum(all.filter((b) => b.status === "paid"), (b) => Number(b.amount))}</b></td></tr></tbody></table></div>`;
};

// =====================================================================
// ⚙️ Events & menu
// =====================================================================
VIEWS.mpEvents = async (m) => {
  await mpLoad();
  m.innerHTML = `<div class="card"><div class="ghead"><h3>Meal events (${MPC.events.length})</h3><button class="btn" onclick="mpEditEv(null)">➕ New event</button></div>
    <p class="help">An event is one occasion (e.g. Republic Day lunch). <b>Single sitting</b> = everyone books all its sessions; <b>Choose sessions</b> = residents tick the meals they want (with an optional all-sessions package price). Residents see only <b>published</b> events, and can book between the open and close dates.</p>
    ${MPC.events.length ? `<table class="btable"><thead><tr><th>Event</th><th>Sessions</th><th>Booking</th><th class="r">Adult / child</th><th class="r">Capacity</th><th>Status</th><th></th></tr></thead><tbody>
    ${MPC.events.map((e) => `<tr class="click" onclick="mpEditEv('${e.id}')"><td>${esc(e.icon)} <b>${esc(e.name)}</b><br><small class="muted">${esc(e.code)} · ${esc(e.venue || "")}</small></td>
      <td style="font-size:12px">${mpSessOf(e.id).map(mpSessTxt).join("<br>") || "<span class='muted'>none yet</span>"}</td><td>${fmtDate(e.open_date + "T12:00:00+05:30")} – ${fmtDate(e.close_date + "T12:00:00+05:30")}</td>
      <td class="r">₹${Number(e.adult_rate)} / ₹${Number(e.child_rate)}</td><td class="r">${e.capacity || "no limit"}</td><td><span class="chip ${e.published ? "ok" : ""}">${e.published ? "Published" : "Draft"}</span></td><td>✏️</td></tr>`).join("")}</tbody></table>` : `<div class="empty">No events yet.</div>`}</div>`;
};
function mpEditEv(id) {
  const e = id ? mpEv(id) : { code: "", name: "", name_gu: "", icon: "🍽️", venue: "", venue_gu: "", notes: "", notes_gu: "", kind: "single", capacity: 0, open_date: new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), close_date: "", published: false,
    adult_rate: 0, child_rate: 0, child_note: "below 10 years", pkg_adult: 0, pkg_child: 0, late_from: "", late_extra: 0, cost: 0, cancel_paid: "no", cancel_until: "", unpaid_cancel_days: "" };
  const ss = id ? mpSessOf(id) : [{ id: "", label: "", date: "", meal: "Lunch", time_text: "" }];
  const inp = (k, l, type = "text", extra = "") => `<div><label>${l}</label><input id="me_${k}" type="${type}" value="${esc(e[k] ?? "")}" ${extra}></div>`;
  const srow = (s, i) => `<tr class="mpS" data-id="${s.id || ""}"><td><input type="date" value="${s.date || ""}" class="sD"></td><td><select class="sM">${MP_MEALS.map((x) => `<option ${s.meal === x ? "selected" : ""}>${x}</option>`).join("")}</select></td>
    <td><input class="sL" value="${esc(s.label || "")}" placeholder="e.g. Lunch – Gujarati thali"><input class="sG" value="${esc(s.label_gu || "")}" placeholder="ગુજરાતી" style="margin-top:4px"></td><td><input class="sT" value="${esc(s.time_text || "")}" placeholder="12:30 – 2:30 pm"></td><td><button class="btn s xs" onclick="this.closest('tr').remove()">✕</button></td></tr>`;
  modal(`<h2>${id ? "Edit" : "New"} meal event</h2><div class="fgrid">
      ${inp("name", "Name (English)")}${inp("name_gu", "Name (ગુજરાતી)")}${inp("code", "Short code (on passes, A–Z/0–9)", "text", 'maxlength="8" style="text-transform:uppercase"')}${inp("icon", "Icon")}
      ${inp("venue", "Venue")}${inp("venue_gu", "Venue (ગુજરાતી)")}<div><label>Type</label><select id="me_kind"><option value="single" ${e.kind === "single" ? "selected" : ""}>Single sitting (all sessions)</option><option value="multi" ${e.kind === "multi" ? "selected" : ""}>Choose sessions</option></select></div>
      ${inp("open_date", "Booking opens", "date")}${inp("close_date", "Booking closes", "date")}${inp("capacity", "Capacity (persons, 0 = no limit)", "number", 'min="0"')}${inp("cost", "Actual cost per head per session (₹, for reports)", "number", 'min="0"')}
      ${inp("adult_rate", "Adult rate per session (₹)", "number", 'min="0"')}${inp("child_rate", "Child rate per session (₹)", "number", 'min="0"')}${inp("child_note", "Who is a child")}
      ${inp("pkg_adult", "All-sessions package – adult (₹, 0 = none)", "number", 'min="0"')}${inp("pkg_child", "All-sessions package – child (₹)", "number", 'min="0"')}
      ${inp("late_from", "Late booking from (optional)", "date")}${inp("late_extra", "Late extra per person per session (₹)", "number", 'min="0"')}
      <div><label>Residents may cancel a PAID booking</label><select id="me_cancel_paid"><option value="no" ${e.cancel_paid !== "until" ? "selected" : ""}>No – contact committee</option><option value="until" ${e.cancel_paid === "until" ? "selected" : ""}>Yes, until the date below (refund due)</option></select></div>
      ${inp("cancel_until", "Paid bookings cancellable until", "date")}${inp("unpaid_cancel_days", "Auto-cancel UNPAID bookings this many days before the first session (blank = never)", "number", 'min="0" max="60"')}
      <div><label>Shown to residents</label><select id="me_published"><option value="0" ${e.published ? "" : "selected"}>No (draft)</option><option value="1" ${e.published ? "selected" : ""}>Yes – published</option></select></div></div>
    <label style="margin-top:10px">Note for residents (menu, how to collect)</label><textarea id="me_notes" rows="2" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(e.notes || "")}</textarea>
    <label style="margin-top:10px">Note in ગુજરાતી</label><textarea id="me_notes_gu" rows="2" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(e.notes_gu || "")}</textarea>
    <h3 style="margin-top:14px">Sessions / meals</h3><table class="btable"><thead><tr><th>Date</th><th>Meal</th><th>Label / menu (EN / GU)</th><th>Time</th><th></th></tr></thead><tbody id="mpSs">${ss.map(srow).join("")}</tbody></table>
    <button class="btn s" onclick="document.getElementById('mpSs').insertAdjacentHTML('beforeend', ${esc(JSON.stringify(srow({ meal: "Lunch" }, 0)))})">➕ Add session</button>
    <div class="factions">${id ? `<button class="btn d" style="margin-right:auto" onclick="mpDelEv('${id}')">Delete</button>` : ""}<button class="btn s" onclick="closeModal()">Close</button><button class="btn" onclick="mpSaveEv(${id ? `'${id}'` : "null"})">Save</button></div>`);
}
async function mpSaveEv(id) {
  const v = (k) => document.getElementById("me_" + k).value.trim(), n = (k) => Number(v(k)) || 0;
  const row = { name: v("name"), name_gu: v("name_gu") || null, code: v("code").toUpperCase(), icon: v("icon") || "🍽️", venue: v("venue") || null, venue_gu: v("venue_gu") || null, notes: v("notes") || null, notes_gu: v("notes_gu") || null, kind: v("kind"),
    open_date: v("open_date"), close_date: v("close_date"), capacity: n("capacity"), cost: n("cost"), adult_rate: n("adult_rate"), child_rate: n("child_rate"), child_note: v("child_note") || null,
    pkg_adult: n("pkg_adult"), pkg_child: n("pkg_child"), late_from: v("late_from") || null, late_extra: n("late_extra"), published: v("published") === "1",
    cancel_paid: v("cancel_paid"), cancel_until: v("cancel_until") || null, unpaid_cancel_days: v("unpaid_cancel_days") === "" ? null : n("unpaid_cancel_days") };
  if (row.cancel_paid === "until" && !row.cancel_until) return toast("Choose the date until which paid bookings can be cancelled", "err");
  if (!row.name || !/^[A-Z0-9]{2,8}$/.test(row.code) || !row.open_date || !row.close_date) return toast("Please enter the name, a short code (2–8 letters / digits) and the booking dates to continue.", "err");
  const sess = [...document.querySelectorAll("#mpSs .mpS")].map((tr, i) => ({ id: tr.dataset.id || null, date: tr.querySelector(".sD").value, meal: tr.querySelector(".sM").value, label: tr.querySelector(".sL").value.trim() || null, label_gu: tr.querySelector(".sG").value.trim() || null, time_text: tr.querySelector(".sT").value.trim() || null, sort: i }));
  if (!sess.length || sess.some((s) => !s.date)) return toast("Please add at least one session with a date to continue.", "err");
  if (row.published && !sess.length) return toast("Please add the meal sessions before publishing.", "err");
  const ev = id ? (await q(sb.from("mp_events").update(row).eq("id", id).select().single())) : await q(sb.from("mp_events").insert(row).select().single());
  const keep = sess.filter((s) => s.id).map((s) => s.id), old = mpSessOf(ev.id).filter((s) => !keep.includes(s.id));
  for (const s of old) { const { error } = await sb.from("mp_sessions").delete().eq("id", s.id); if (error) toast(`"${s.label || s.meal}" has bookings and was kept`, "err"); }
  for (const s of sess) { const { id: sid, ...r } = s; sid ? await q(sb.from("mp_sessions").update(r).eq("id", sid)) : await q(sb.from("mp_sessions").insert({ ...r, event_id: ev.id })); }
  closeModal(); toast("Saved"); MPS.event = ev.id; go("mpEvents");
}
async function mpDelEv(id) {
  if (!confirm("Delete this event? Only possible when it has no bookings.")) return;
  const { error } = await sb.from("mp_events").delete().eq("id", id);
  if (error) return toast("This event has bookings – unpublish it instead of deleting.", "err");
  closeModal(); go("mpEvents");
}
