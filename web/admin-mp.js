// Phase 5 – committee side: Maintenance billing & payments, and accounts reports.
// Dashboard (KPIs, collection trend, ageing, blocks, payment modes, payments to confirm, owner/rented requests), flats (dues, ledger, cash voucher,
// waiver / credit / refund / reversal, reminders, statement PDF), billing run (opening balance from the uploaded statement, monthly bills, statement settling, daily books voucher),
// non-member parties, reports (register, collections, defaulters, trial balance, income & expenditure, balance sheet, day book, GST / TDS, Tally export, MIS),
// settings (rates, overrides, late fee, yearly discount, reminders, MIS emails, pilot, gateway).
const MT = { d: null, at: 0, f: { q: "", block: "", only: "due", days: "" }, rep: { from: "", to: "", tab: "register" } };
const mtI = (t) => (typeof UIInfo !== "undefined" ? UIInfo.i(t) : ""), mtR = () => (typeof UIInfo !== "undefined" ? UIInfo.req() : '<span class="req">*</span>');
const mtRs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const mtMon = (d) => (d ? new Date(String(d).slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : "–");
const mtOrd = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] || "th");
const mtToday = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
const MT_KIND = { opening: "Opening (statement)", bill: "Bill", penalty: "Late fee", payment: "Payment", credit: "Credit", waiver: "Waiver", discount: "Yearly discount", reversal: "Reversal", refund: "Refund / returned cheque", amenity: "Amenity charge" };
const MT_MODE = { cash: "Cash", cheque: "Cheque", upi: "UPI", neft: "NEFT", mygate: "Statement", gateway: "Online", adjust: "Adjustment" };
async function mtLoad(force) { if (force || !MT.d || Date.now() - MT.at > 15000) { MT.d = await q(sb.rpc("mt_admin_home")); MT.at = Date.now(); } return MT.d; }
const mtFieldErr = (error, map, top) => { const fe = bdFieldErrs(error); if (!fe.length) return false; fe.forEach((x) => bdErr(map[x.f] || Object.values(map)[0], x.m)); bdTop(top, fe.length); return true; };
const mtOff = (d) => (d.module_on ? "" : `<div class="vbav">ℹ️ The Maintenance payments switch is off – residents do not see it yet. Turn it on in Settings → Modules. ${mtI("Pilot: E-903 and committee members, until you open it to more flats in Maintenance → Settings.")}</div>`);

// small SVG bar chart: billed vs collected per month
function mtBars(rows) {
  if (!rows.length) return `<div class="empty">No bills yet.</div>`;
  const W = 640, H = 190, pad = 28, max = Math.max(1, ...rows.flatMap((r) => [Number(r.billed || 0), Number(r.collected || 0)])), bw = (W - pad * 2) / rows.length;
  const y = (v) => H - 24 - (Number(v || 0) / max) * (H - 44);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Billed and collected by month" style="width:100%;height:auto">
    ${rows.map((r, i) => { const x = pad + i * bw; return `<rect x="${x + bw * 0.12}" y="${y(r.billed)}" width="${bw * 0.34}" height="${H - 24 - y(r.billed)}" rx="3" fill="#60a5fa"><title>Billed ${mtRs(r.billed)}</title></rect>
      <rect x="${x + bw * 0.5}" y="${y(r.collected)}" width="${bw * 0.34}" height="${H - 24 - y(r.collected)}" rx="3" fill="#34d399"><title>Collected ${mtRs(r.collected)}</title></rect>
      <text x="${x + bw / 2}" y="${H - 8}" text-anchor="middle" font-size="11" fill="currentColor" opacity=".7">${mtMon(r.month).slice(0, 3)}</text>`; }).join("")}</svg>
    <div class="muted" style="font-size:12.5px"><span style="color:#60a5fa">■</span> Billed &nbsp; <span style="color:#34d399">■</span> Collected</div>`;
}
const mtSeg = (parts) => { const tot = parts.reduce((s, p) => s + Number(p[1] || 0), 0) || 1;
  return `<div style="display:flex;height:14px;border-radius:99px;overflow:hidden;background:var(--line)">${parts.map(([l, v, c]) => `<span title="${esc(l)} ${mtRs(v)}" style="width:${(Number(v || 0) / tot) * 100}%;background:${c}"></span>`).join("")}</div>
    <div class="row" style="gap:10px;flex-wrap:wrap;font-size:12.5px;margin-top:6px">${parts.map(([l, v, c]) => `<span><span style="color:${c}">■</span> ${esc(l)} ${mtRs(v)}</span>`).join("")}</div>`; };

// ---------- dashboard ----------
VIEWS.mtHome = async (m) => {
  const d = await mtLoad(true), k = d.kpi, a = d.ageing;
  m.innerHTML = `${mtOff(d)}
    <div class="achero" style="margin-bottom:12px">${[["Billed this month", mtRs(k.billed), ""], ["Collected this month", mtRs(k.collected), ""], ["Outstanding", mtRs(k.outstanding), k.outstanding > 0 ? "pend" : ""],
      ["Advance held", mtRs(k.advance), ""], ["Defaulters", `${k.defaulters} / ${k.units}`, k.defaulters ? "bad" : ""], ["Payments to confirm", k.pending, k.pending ? "pend" : ""],
      ["Late fee this month", mtRs(k.penalty), ""], ["Yearly payers (this FY)", k.yearly, ""]].map(([l, v, c]) =>
      `<div class="card hdk ${c}"><div class="muted" style="font-size:12px">${l}</div><div style="font-size:21px;font-weight:800">${v}</div></div>`).join("")}</div>
    ${d.intimations.length ? `<div class="card" style="border:2px solid #f59e0b"><h3>💳 Payments to confirm (${d.intimations.length}) ${mtI("Residents reported these. Check the UTR / cheque in the bank statement, then confirm (a receipt is made and the flat is told) or reject with a reason.")}</h3>
      <table class="btable"><thead><tr><th>Flat</th><th>Amount</th><th>How · reference</th><th>Paid on</th><th>By</th><th>Actions</th></tr></thead><tbody>
      ${d.intimations.map((i) => `<tr><td><b>${esc(i.block)}-${esc(i.flat)}</b>${i.yearly ? ' <span class="chip">🎁 yearly</span>' : ""}</td><td><b>${mtRs(i.amount)}</b></td><td>${MT_MODE[i.mode] || i.mode}${i.ref ? ` · <span class="mono">${esc(i.ref)}</span>` : ""}${i.note ? `<div class="muted" style="font-size:12px">${esc(i.note)}</div>` : ""}</td>
        <td>${fmtDate(i.paid_on)}</td><td style="font-size:13px">${esc(i.by_name || "")}<div class="muted">${fmtDateTime(i.created_at)}</div></td>
        <td><div class="row" style="gap:4px;flex-wrap:wrap">${i.photo_path ? `<button class="btn s xs" data-ro="ok" onclick="mtPhoto('${esc(i.photo_path)}')">🖼️ Photo</button>` : ""}
          ${d.can_entry ? `<button class="btn xs" onclick="mtVerify('${i.id}',true)">✅ Confirm</button><button class="btn s xs" onclick="mtVerify('${i.id}',false)">✖ Reject</button>` : ""}</div></td></tr>`).join("")}</tbody></table></div>` : ""}
    ${d.occ.length ? `<div class="card"><h3>🔑 Owner / rented status requests ${mtI("The new rate applies from the next bill. Rented flats pay ₹200 more.")}</h3><table class="btable"><thead><tr><th>Flat</th><th>Now → asked</th><th>By</th><th>Note</th><th>Actions</th></tr></thead><tbody>
      ${d.occ.map((o) => `<tr><td><b>${esc(o.unit)}</b></td><td>${esc(o.now)} → <b>${esc(o.want)}</b></td><td>${esc(o.by || "")}<div class="muted">${fmtDateTime(o.at)}</div></td><td>${esc(o.note || "")}</td>
        <td><button class="btn xs" onclick="mtOcc('${o.id}',true)">✅ Approve</button> <button class="btn s xs" onclick="mtOcc('${o.id}',false)">✖ Reject</button></td></tr>`).join("")}</tbody></table></div>` : ""}
    <div class="acgrid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px">
      <div class="card"><h3>📈 Billed vs collected – last 12 months</h3>${mtBars(d.trend)}</div>
      <div class="card"><h3>⏳ Ageing of dues ${mtI("Days since the oldest unpaid bill's due date.")}</h3>${mtSeg([["1–30 days", a.a0_30, "#fbbf24"], ["31–60", a.a31_60, "#fb923c"], ["61–90", a.a61_90, "#f43f5e"], ["90+", a.a90, "#be123c"]])}
        <div class="muted" style="font-size:12.5px;margin-top:6px">${a.d0_30} · ${a.d31_60} · ${a.d61_90} · ${a.d90} flats</div>
        <h3 style="margin-top:14px">💳 Collections this FY by mode</h3>${mtSeg(Object.entries(d.modes || {}).map(([k2, v], i) => [MT_MODE[k2] || k2, v, ["#34d399", "#60a5fa", "#a78bfa", "#f472b6", "#fbbf24", "#94a3b8", "#22d3ee"][i % 7]]))}</div></div>
    <div class="card"><h3>🏢 Block-wise</h3><table class="btable"><thead><tr><th>Block</th><th>Units</th><th>Outstanding</th><th>Defaulters</th></tr></thead><tbody>
      ${d.blocks.map((b) => `<tr><td><b>${esc(b.block)}</b></td><td>${b.units}</td><td>${mtRs(b.due)}</td><td>${b.defaulters ? `<button class="btn s xs" data-ro="ok" onclick="MT.f.block='${esc(b.block)}';MT.f.only='def';go('mtFlats')">${b.defaulters} ›</button>` : "0"}</td></tr>`).join("")}</tbody></table></div>`;
};
async function mtPhoto(p) { const { data } = await sb.storage.from("mpay").createSignedUrl(p, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); }
async function mtVerify(id, ok) {
  if (ok) { const { data, error } = await sb.rpc("mt_verify", { p_id: id, p_ok: true, p_reason: null }); if (error) return toast(friendly(error), "err"); toast(`Confirmed ✓ Receipt ${data.receipt}`); return go("mtHome"); }
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">✖ Reject payment</h3><div id="mvTop"></div><div data-f><label for="mvR">Reason ${mtR()} ${mtI("The flat sees this reason. e.g. UTR not found in the bank statement.")}</label><textarea id="mvR" rows="2" maxlength="300"></textarea></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="mvGo">Reject</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#mvGo").onclick = async () => { const r = el.querySelector("#mvR").value.trim(); bdErr("mvR", ""); if (r.length < 5) { bdErr("mvR", "Write the reason (at least 5 letters)."); return bdTop("mvTop", 1); }
    const { error } = await sb.rpc("mt_verify", { p_id: id, p_ok: false, p_reason: r }); if (error) return toast(friendly(error), "err"); closeModal(); go("mtHome"); };
}
async function mtOcc(id, ok) {
  const r = ok ? null : prompt("Reason for rejecting (the owner sees it):"); if (!ok && (r || "").trim().length < 5) return toast("Write a reason of at least 5 letters.", "err");
  const { error } = await sb.rpc("mt_occ_decide", { p_id: id, p_ok: ok, p_reason: r }); if (error) return toast(friendly(error), "err"); go("mtHome");
}

// ---------- flats ----------
VIEWS.mtFlats = async (m) => {
  const d = await mtLoad(true), F = MT.f;
  m.innerHTML = `${mtOff(d)}<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div style="flex:2;min-width:150px"><label for="mtQ">Search flat</label><input id="mtQ" value="${esc(F.q)}" placeholder="e.g. E-903" oninput="MT.f.q=this.value;mtDraw()"></div>
      <div><label for="mtB">Block</label><select id="mtB" onchange="MT.f.block=this.value;mtDraw()"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${F.block === b ? "selected" : ""}>${b}</option>`).join("")}<option value="SHOP" ${F.block === "SHOP" ? "selected" : ""}>Shops</option></select></div>
      <div><label for="mtO">Show</label><select id="mtO" onchange="MT.f.only=this.value;mtDraw()">${[["", "All flats"], ["due", "With dues"], ["def", "Defaulters (past due date)"], ["adv", "With advance"]].map(([v, l]) => `<option value="${v}" ${F.only === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label for="mtD">Overdue more than (days) ${mtI("Days since the oldest unpaid bill's due date.")}</label><input id="mtD" type="number" min="0" style="width:110px" value="${esc(F.days)}" oninput="MT.f.days=this.value;mtDraw()"></div>
      <button class="btn s" data-ro="ok" onclick="mtXlsx()">⬇️ Excel</button>${d.can_entry ? `<button class="btn s" onclick="mtRemindShown()">🔔 Remind all shown</button><button class="btn" onclick="mtCash()">➕ Cash / cheque entry</button>` : ""}</div></div>
    <div class="card" id="mtTbl"></div>`;
  mtDraw();
};
function mtRows() {
  const F = MT.f, s = F.q.trim().toUpperCase().replace(/\s/g, "");
  return MT.d.flats.filter((x) => (!s || x.unit.includes(s)) && (!F.block || x.block === F.block)
    && (F.only === "due" ? x.due > 0 : F.only === "def" ? x.due > 0 && x.days > 0 : F.only === "adv" ? x.advance > 0 : true) && (!F.days || x.days > Number(F.days)));
}
function mtDraw() {
  const el = document.getElementById("mtTbl"); if (!el) return; const rows = mtRows(), d = MT.d;
  el.innerHTML = `<div class="muted" style="margin-bottom:6px">${rows.length} unit(s) · due ${mtRs(rows.reduce((s, x) => s + Number(x.due || 0), 0))}</div>` + (rows.length ? `<table class="btable"><thead><tr><th>Flat</th><th>Type · status</th><th>Monthly</th><th>Due</th><th>Advance</th><th>Overdue</th><th>Statement ${mtI("Outstanding in the latest uploaded maintenance statement, for comparison while both run together.")}</th><th>Actions</th></tr></thead><tbody>
    ${rows.map((x) => `<tr><td><b>${esc(x.unit)}</b>${x.app_settles ? ' <span class="chip">app pays</span>' : ""}</td><td style="font-size:13px">${esc(x.bhk)} · ${esc(x.status)}</td><td>${mtRs(x.rate)}</td>
      <td><b class="${x.due > 0 ? "" : "muted"}">${mtRs(x.due)}</b></td><td>${x.advance > 0 ? mtRs(x.advance) : "–"}</td><td>${x.days > 0 ? `<span class="chip ${x.days > 90 ? "bad" : "pending"}">${x.days} d</span>` : "–"}</td>
      <td class="muted">${x.mygate == null ? "–" : mtRs(x.mygate)}</td>
      <td><div class="row" style="gap:4px;flex-wrap:wrap"><button class="btn s xs" data-ro="ok" onclick="mtFlat('${esc(x.unit)}')">📒 Ledger</button>${d.can_entry ? `<button class="btn s xs" onclick="mtCash('${esc(x.unit)}')">➕ Payment</button>${x.due > 0 ? `<button class="btn s xs" onclick="mtRemind(['${esc(x.unit)}'])">🔔</button>` : ""}` : ""}</div></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No units match these filters.</div>`);
  tidy(el);
}
async function mtXlsx() {
  await loadXlsx(); const out = [["Flat", "Type", "Status", "Monthly", "Due", "Advance", "Overdue days", "Statement outstanding"]];
  mtRows().forEach((x) => out.push([x.unit, x.bhk, x.status, Number(x.rate), Number(x.due), Number(x.advance), x.days, x.mygate == null ? "" : Number(x.mygate)]));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(out), "Dues"); XLSX.writeFile(wb, `Maintenance_dues_${mtToday()}.xlsx`);
}
async function mtRemind(units) { const { data, error } = await sb.rpc("mt_remind_now", { p_units: units }); if (error) return toast(friendly(error), "err"); toast(`Reminder sent to ${data.sent} flat(s) ✓`); }
function mtRemindShown() { const u = mtRows().filter((x) => x.due > 0).map((x) => x.unit); if (!u.length) return toast("No flat with dues in this list.", "err"); if (confirm(`Send a reminder to ${u.length} flat(s)?`)) mtRemind(u); }
async function mtFlat(unit) {
  const f = await q(sb.rpc("mt_flat", { p_unit: unit })), d = MT.d || (await mtLoad()); let run = 0;
  MT.flatCur = { unit: f.unit, entries: f.entries, balance: f.balance };
  const rows = f.entries.map((e) => { run += Number(e.amount); return `<tr class="${e.reversed ? "muted" : ""}"><td>${fmtDate(e.created_at)}</td><td>${MT_KIND[e.kind] || e.kind}${e.month ? " · " + mtMon(e.month) : ""}${e.reversed ? " (reversed)" : ""}<div class="muted" style="font-size:12px">${esc(e.doc_no || "")}${e.mode ? " · " + (MT_MODE[e.mode] || e.mode) : ""}${e.ref ? " · " + esc(e.ref) : ""}</div><div class="muted" style="font-size:12px">${esc(e.note || "")}</div></td>
    <td style="text-align:right">${e.amount > 0 ? mtRs(e.amount) : ""}</td><td style="text-align:right">${e.amount < 0 ? mtRs(-e.amount) : ""}</td><td style="text-align:right">${mtRs(Math.abs(run))} ${run > 0 ? "Dr" : run < 0 ? "Cr" : ""}</td>
    <td>${d.can_admin && !e.reversed && e.kind !== "reversal" ? `<button class="btn s xs" onclick="mtReverse('${e.id}','${esc(unit)}')">↩ Reverse</button>` : ""}${e.kind === "payment" && e.doc_no && !e.reversed ? ` <button class="btn s xs" data-ro="ok" onclick="mtReceipt('${e.id}')">🧾</button>` : ""}</td></tr>`; }).join("");
  modal(`<h3 style="margin-top:0">📒 ${esc(f.unit)} · ${esc(f.flat?.bhk || "")} · ${esc(f.flat?.status || "")}</h3>
    <div class="row" style="gap:8px;flex-wrap:wrap"><span class="chip ${f.dues.due > 0 ? "pending" : "approved"}">Due ${mtRs(f.dues.due)}</span>${f.dues.advance > 0 ? `<span class="chip">Advance ${mtRs(f.dues.advance)}</span>` : ""}<span class="chip">Monthly ${mtRs(f.rate)}</span>
      <span class="chip">Statement ${f.mygate?.out == null ? "–" : mtRs(f.mygate.out)} (${f.mygate?.month ? mtMon(f.mygate.month) : "–"})</span></div>
    <div class="row" style="gap:6px;flex-wrap:wrap;margin:10px 0">${d.can_entry ? `<button class="btn xs" onclick="closeModal();mtCash('${esc(unit)}')">➕ Payment</button>` : ""}${d.can_admin ? `<button class="btn s xs" onclick="closeModal();mtAdjust('${esc(unit)}')">✏️ Waiver / credit / refund</button>` : ""}
      <button class="btn s xs" data-ro="ok" onclick="AppPrint.ledger(MT.flatCur)">📄 Statement PDF</button></div>
    <table class="btable" style="font-size:13px"><thead><tr><th>Date</th><th>Details</th><th>Charged</th><th>Paid</th><th>Balance</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="6" class="muted">No entries yet.</td></tr>`}</tbody></table>
    ${f.reminders.length ? `<p class="muted" style="font-size:12.5px">🔔 Reminders: ${f.reminders.slice(0, 6).map((r) => `${fmtDate(r.at)} (${esc(r.kind)})`).join(", ")}</p>` : ""}
    ${f.log.length ? `<details><summary class="muted">History of changes (${f.log.length})</summary>${f.log.map((l) => `<div style="font-size:12.5px">${fmtDateTime(l.at)} · ${esc(l.by_name || "")} · ${esc(l.action)} · ${esc(l.note || "")}</div>`).join("")}</details>` : ""}
    <div style="margin-top:12px"><button class="btn s" onclick="closeModal()">Close</button></div>`);
}
const mtReceipt = (id) => { const c = MT.flatCur, e = c.entries.find((x) => x.id === id); if (e) AppPrint.receipt({ ...e, at: e.created_at, unit: c.unit, balance: c.balance }); };
function mtCash(unit) {
  const d = MT.d, parties = (d?.parties || []).filter((p) => p.active);
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">➕ Record a payment received</h3><p class="muted"><span class="req">*</span> = required · a receipt number is given at once and the flat is told.</p><div id="mcTop"></div>
    <div class="g2"><div data-f><label for="mcU">Flat ${mtR()} ${mtI("Write like E-903 or SHOP-12. For a non-member party (instructor, vendor) choose it on the right instead.")}</label><input id="mcU" value="${esc(unit || "")}" placeholder="E-903"></div>
      <div data-f><label for="mcP">or non-member party</label><select id="mcP"><option value="">–</option>${parties.map((p) => `<option value="${p.id}">${esc(p.name)} (${esc(p.kind)})</option>`).join("")}</select></div></div>
    <div class="g2"><div data-f><label for="mcA">Amount (₹) ${mtR()}</label><input id="mcA" type="number" min="1" step="1" inputmode="decimal"></div>
      <div data-f><label for="mcM">How paid ${mtR()}</label><select id="mcM"><option value="">Choose</option>${["cash", "cheque", "upi", "neft"].map((k) => `<option value="${k}">${MT_MODE[k]}</option>`).join("")}</select></div></div>
    <div class="g2"><div data-f><label for="mcR">Reference ${mtR()} ${mtI("Cash: the book receipt / voucher number. Cheque: cheque number. UPI: the 12-digit UTR. NEFT: the bank reference.")}</label><input id="mcR" maxlength="40"></div>
      <div data-f><label for="mcD">Date received ${mtR()}</label><input id="mcD" type="date" max="${mtToday()}" value="${mtToday()}"></div></div>
    <div class="g2"><div data-f><label for="mcB">Received by ${mtR()}</label><input id="mcB" maxlength="60" value="${esc((typeof me !== "undefined" && (MYROLE?.name || me?.email)) || "")}"></div><div data-f><label for="mcN">Note</label><input id="mcN" maxlength="200"></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="mcGo">Save & make receipt</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#mcGo").onclick = async () => {
    const v = (id) => el.querySelector("#" + id).value; ["mcU", "mcA", "mcM", "mcR", "mcD", "mcB"].forEach((x) => bdErr(x, ""));
    const p = { unit: v("mcU"), party_id: v("mcP") || null, amount: Number(v("mcA")), mode: v("mcM"), ref: v("mcR"), paid_on: v("mcD"), received_by: v("mcB"), note: v("mcN") };
    let bad = 0; if (!p.party_id && !/^[A-Za-z]+-?\d+$/.test(p.unit.trim())) { bdErr("mcU", "Write the flat like E-903, or choose a party."); bad++; }
    if (!(p.amount > 0)) { bdErr("mcA", "Enter the amount received."); bad++; } if (!p.mode) { bdErr("mcM", "Choose how it was paid."); bad++; }
    if (!p.ref.trim()) { bdErr("mcR", "Write the receipt / cheque / UTR number."); bad++; } if (p.received_by.trim().length < 2) { bdErr("mcB", "Write who received it."); bad++; }
    if (bad) return bdTop("mcTop", bad);
    const { data, error } = await sb.rpc("mt_cash_voucher", { p });
    if (error) { if (mtFieldErr(error, { unit: "mcU", amount: "mcA", mode: "mcM", ref: "mcR", paid_on: "mcD", received_by: "mcB" }, "mcTop")) return; return toast(friendly(error), "err"); }
    closeModal(); toast(`Saved ✓ Receipt ${data.receipt}`); MT.at = 0; if (["mtFlats", "mtHome", "mtParties"].includes(tab)) go(tab);
  };
}
function mtAdjust(unit) {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">✏️ Waiver, credit or refund – ${esc(unit)}</h3><p class="muted">Entries are never deleted: each change is a new line with your name and the reason. <span class="req">*</span> = required</p><div id="maTop"></div>
    <div data-f><label for="maK">Type ${mtR()} ${mtI("Waiver: cancels late fees (up to what was charged). Credit: reduces dues (e.g. committee concession). Refund / returned cheque: adds the amount back as due.")}</label><select id="maK"><option value="">Choose</option><option value="waiver">Waive late fee</option><option value="credit">Credit to the flat</option><option value="refund">Refund / returned cheque</option></select></div>
    <div data-f><label for="maA">Amount (₹) ${mtR()}</label><input id="maA" type="number" min="1"></div>
    <div data-f><label for="maR">Reason ${mtR()}</label><textarea id="maR" rows="2" maxlength="300" placeholder="e.g. Committee meeting of 05-Jan approved waiver"></textarea></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="maGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#maGo").onclick = async () => {
    const v = (id) => el.querySelector("#" + id).value; ["maK", "maA", "maR"].forEach((x) => bdErr(x, ""));
    let bad = 0; if (!v("maK")) { bdErr("maK", "Choose the type."); bad++; } if (!(Number(v("maA")) > 0)) { bdErr("maA", "Enter the amount."); bad++; } if (v("maR").trim().length < 5) { bdErr("maR", "Write the reason (at least 5 letters)."); bad++; }
    if (bad) return bdTop("maTop", bad);
    const { error } = await sb.rpc("mt_adjust", { p: { unit, kind: v("maK"), amount: Number(v("maA")), reason: v("maR") } });
    if (error) { if (mtFieldErr(error, { kind: "maK", amount: "maA", reason: "maR", unit: "maK" }, "maTop")) return; return toast(friendly(error), "err"); }
    closeModal(); MT.at = 0; mtFlat(unit);
  };
}
function mtReverse(id, unit) {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">↩ Reverse this entry</h3><p class="muted">A mirror entry is added; the original stays visible, marked reversed.</p><div id="mrTop"></div>
    <div data-f><label for="mrR">Reason ${mtR()}</label><textarea id="mrR" rows="2" maxlength="300"></textarea></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="mrGo">Reverse</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#mrGo").onclick = async () => { const r = el.querySelector("#mrR").value.trim(); bdErr("mrR", ""); if (r.length < 5) { bdErr("mrR", "Write the reason (at least 5 letters)."); return bdTop("mrTop", 1); }
    const { error } = await sb.rpc("mt_adjust", { p: { kind: "reverse", entry_id: id, reason: r } }); if (error) { if (mtFieldErr(error, { reason: "mrR" }, "mrTop")) return; return toast(friendly(error), "err"); }
    closeModal(); MT.at = 0; mtFlat(unit); };
}

// ---------- billing run ----------
VIEWS.mtBill = async (m) => {
  const d = await mtLoad(true), c = d.cfg, ad = d.can_admin, nm = new Date(Date.now() + 5.5 * 3600e3); nm.setUTCDate(1);
  const months = [0, 1].map((k) => { const x = new Date(Date.UTC(nm.getUTCFullYear(), nm.getUTCMonth() + k, 1)); return x.toISOString().slice(0, 10); }).filter((x) => x >= c.start_month);
  m.innerHTML = `${mtOff(d)}${ad ? "" : `<div class="vbav">👁 Only the Treasurer, Chairman or super admin can run billing. You can see the previews.</div>`}
    <div class="card"><h3>1️⃣ Opening balance from the maintenance statement ${mtI("Done once per flat, before the first app bill. It takes the outstanding (or advance) from the latest maintenance statement uploaded in Accounts → Member dues.")}</h3>
      <p class="muted">App bills start from <b>${mtMon(c.start_month)}</b>. Flats in the pilot get their statement balance as an opening line.</p>
      <div class="row" style="gap:8px"><button class="btn s" data-ro="ok" onclick="mtOpening(false)">👁 Preview</button>${ad ? `<button class="btn" onclick="mtOpening(true)">Post opening balances</button>` : ""}</div><div id="mtOpOut"></div></div>
    <div class="card"><h3>2️⃣ Monthly bills ${mtI("Bills every pilot flat at its rate (owner / rented, per-flat concession) and every non-member party with a monthly amount. A flat is never billed twice for a month.")}</h3>
      <div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div><label for="mtBm">Month</label><select id="mtBm">${months.map((x) => `<option value="${x}">${mtMon(x)}</option>`).join("")}</select></div>
        <button class="btn s" data-ro="ok" onclick="mtGen(false)" ${months.length ? "" : "disabled"}>👁 Preview</button>${ad ? `<button class="btn" onclick="mtGen(true)" ${months.length ? "" : "disabled"}>Post bills</button>` : ""}</div>
      ${months.length ? "" : `<p class="muted">Billing starts ${mtMon(c.start_month)}.</p>`}<div id="mtGenOut"></div>
      <p class="muted" style="font-size:12.5px">Due by the ${mtOrd(c.due_day)}. Late fee ${c.penalty_mode === "flat" ? mtRs(c.penalty_amt) + " a month" : c.penalty_mode === "slab" ? "by slab " + (c.penalty_slabs || []).map(mtRs).join(" → ") : c.penalty_pct + "% of dues a month"}${c.penalty_cap ? `, up to ${mtRs(c.penalty_cap)}` : ", no cap"} – charged by the system after the due date.</p></div>
    <div class="card"><h3>3️⃣ Settle from a maintenance statement ${mtI("While the old billing and the app run together: payments shown in the uploaded statement are added to the app ledger. Payments already recorded in the app for that month are subtracted, so nothing is counted twice. Flats switched to app payments are skipped.")}</h3>
      <div class="row" style="gap:8px;align-items:flex-end;flex-wrap:wrap"><div><label for="mtUp">Statement</label><select id="mtUp">${d.uploads.filter((u) => u.month >= c.start_month).map((u) => `<option value="${u.id}">${mtMon(u.month)} · ${esc(u.file || "")}</option>`).join("") || `<option value="">No statement for ${mtMon(c.start_month)} or later yet</option>`}</select></div>
        <button class="btn s" data-ro="ok" onclick="mtSync(false)">👁 Compare</button>${ad ? `<button class="btn" onclick="mtSync(true)">Apply statement payments</button>` : ""}</div><div id="mtSyncOut"></div></div>
    <div class="card"><h3>4️⃣ Books – daily summary voucher ${mtI("Every night the system posts yesterday's bills, late fees, receipts, waivers and discounts as ONE journal voucher in Accounts → Vouchers, for the Treasurer to review. Statement payments and opening balances are not posted again – they reach the books through the bank statement.")}</h3>
      <p class="muted">Automatic posting is <b>${c.books_auto ? "on" : "off"}</b>. You can also post a day now.</p>
      <div class="row" style="gap:8px;align-items:flex-end"><div><label for="mtBd">Day</label><input id="mtBd" type="date" max="${mtToday()}" value="${mtToday()}"></div>${ad ? `<button class="btn" onclick="mtBooks()">Post to books</button>` : ""}</div><div id="mtBkOut"></div></div>`;
};
const mtTbl = (rows, cols) => `<table class="btable" style="font-size:13px;margin-top:8px"><thead><tr>${cols.map(([, l]) => `<th>${l}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${cols.map(([k, , f]) => `<td>${f ? f(r[k], r) : esc(r[k] ?? "")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
async function mtOpening(post) {
  if (post && !confirm("Post opening balances for all pilot flats? This is done once per flat.")) return;
  const { data, error } = await sb.rpc("mt_opening", { p_post: post }); if (error) return toast(friendly(error), "err");
  document.getElementById("mtOpOut").innerHTML = `<p><b>${data.count}</b> flat(s)${post ? " posted ✓" : " – preview"}</p>` + mtTbl(data.rows.slice(0, 300), [["unit", "Flat"], ["statement", "Statement", (v) => mtMon(v)], ["amount", "Opening", (v) => (v < 0 ? `${mtRs(-v)} advance` : mtRs(v))]]);
  MT.at = 0;
}
async function mtGen(post) {
  const mm = document.getElementById("mtBm").value; if (post && !confirm(`Post maintenance bills for ${mtMon(mm)}?`)) return;
  const { data, error } = await sb.rpc("mt_generate", { p_month: mm, p_post: post }); if (error) return toast(friendly(error), "err");
  document.getElementById("mtGenOut").innerHTML = `<p><b>${data.count}</b> bill(s) · <b>${mtRs(data.total)}</b>${post ? " posted ✓" : " – preview (nothing saved)"}</p>` + mtTbl(data.rows.slice(0, 300), [["unit", "Flat / party"], ["type", "Type"], ["amount", "Amount", mtRs]]);
  MT.at = 0;
}
async function mtSync(post) {
  const id = document.getElementById("mtUp").value; if (!id) return toast("Upload the maintenance statement in Accounts → Member dues first.", "err");
  const { data, error } = await sb.rpc("mt_mygate_sync", { p_upload: id, p_post: post }); if (error) return toast(friendly(error), "err");
  document.getElementById("mtSyncOut").innerHTML = `<p>${mtMon(data.month)} · ${post ? `<b>${data.applied}</b> flat(s) updated ✓` : "preview"}${data.review ? ` · <span class="chip pending">${data.review} to review</span> ${mtI("The app has more payments than the statement for these flats – check that the same payment was not entered in both.")}` : ""}</p>`
    + mtTbl(data.rows, [["unit", "Flat"], ["mygate_received", "Statement received", mtRs], ["app_received", "Already in app", mtRs], ["apply", "To add", (v, r) => (r.app_settles ? '<span class="muted">app pays – skipped</span>' : mtRs(v))], ["review", "Check", (v) => (v ? "⚠" : "")]]);
  MT.at = 0;
}
async function mtBooks() {
  const day = document.getElementById("mtBd").value; const { data, error } = await sb.rpc("mt_post_books", { p_day: day }); if (error) return toast(friendly(error), "err");
  document.getElementById("mtBkOut").innerHTML = data.posted ? `<div class="vbav ok">✓ Voucher <b>${esc(data.voucher)}</b> with ${data.entries} entries. See Accounts → Vouchers.</div>` : `<div class="vbav">${esc(data.reason)}</div>`;
}

// ---------- non-member parties ----------
VIEWS.mtParties = async (m) => {
  const d = await mtLoad(true);
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">🧾 Non-member dues ${mtI("Shops billed separately, gym / yoga instructors, vendors renting space. Each gets a monthly bill (its own invoice series) and pays by the same receipts.")}</h3>
    ${d.can_admin ? `<button class="btn" onclick="mtParty()">➕ Add party</button>` : ""}</div>
    ${d.parties.length ? mtTbl(d.parties, [["name", "Name", (v, r) => `<b>${esc(v)}</b>${r.active ? "" : ' <span class="chip">inactive</span>'}`], ["kind", "Type"], ["amount", "Monthly", mtRs], ["ledger_code", "Income account"], ["mobile", "Mobile"], ["balance", "Balance", (v) => (v > 0 ? `<b>${mtRs(v)}</b> due` : v < 0 ? `${mtRs(-v)} advance` : "–")],
      ["id", "Actions", (v) => `${d.can_entry ? `<button class="btn s xs" onclick="mtCash();setTimeout(()=>{document.getElementById('mcP').value='${v}';document.getElementById('mcU').value=''},30)">➕ Payment</button>` : ""} ${d.can_admin ? `<button class="btn s xs" onclick="mtParty('${v}')">✏️ Edit</button>` : ""}`]]) : `<div class="empty">No non-member parties yet.</div>`}</div>`;
};
function mtParty(id) {
  const p = (MT.d.parties || []).find((x) => x.id === id) || { kind: "instructor", amount: 0, ledger_code: "4110", bill_type: "other", active: true };
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit party" : "➕ New non-member party"}</h3><p class="muted"><span class="req">*</span> = required</p><div id="mpaTop"></div>
    <div data-f><label for="mpaN">Name ${mtR()}</label><input id="mpaN" maxlength="80" value="${esc(p.name || "")}"></div>
    <div class="g2"><div data-f><label for="mpaK">Type ${mtR()}</label><select id="mpaK">${["shop", "instructor", "vendor", "other"].map((k) => `<option ${p.kind === k ? "selected" : ""}>${k}</option>`).join("")}</select></div>
      <div data-f><label for="mpaA">Monthly amount (₹) ${mtR()} ${mtI("0 if you bill only now and then.")}</label><input id="mpaA" type="number" min="0" value="${esc(p.amount)}"></div></div>
    <div class="g2"><div data-f><label for="mpaL">Income account ${mtR()}</label><select id="mpaL">${[["4040", "Gym fees"], ["4100", "Advertisement / tower / rent"], ["4020", "Maintenance – shops"], ["4110", "Other income"]].map(([c, l]) => `<option value="${c}" ${p.ledger_code === c ? "selected" : ""}>${c} ${l}</option>`).join("")}</select></div>
      <div data-f><label for="mpaB">Invoice series ${mtI("Amenity (SS/AB/…) for gym, yoga, hall users; Other (SS/OB/…) for the rest.")}</label><select id="mpaB"><option value="amenity" ${p.bill_type === "amenity" ? "selected" : ""}>Amenity</option><option value="other" ${p.bill_type === "other" ? "selected" : ""}>Other</option></select></div></div>
    <div class="g2"><div data-f><label for="mpaM">Mobile</label><input id="mpaM" inputmode="numeric" maxlength="14" placeholder="${esc(p.mobile || "10 digits")}"></div><div data-f><label for="mpaE">Email</label><input id="mpaE" type="email" value="${esc(p.email || "")}"></div></div>
    ${id ? `<label class="chk"><input type="checkbox" id="mpaX" ${p.active ? "checked" : ""}> Active (billed every month)</label>` : ""}
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="mpaGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#mpaGo").onclick = async () => {
    const v = (x) => el.querySelector("#" + x)?.value; ["mpaN", "mpaK", "mpaA", "mpaM", "mpaL"].forEach((x) => bdErr(x, ""));
    let bad = 0; if ((v("mpaN") || "").trim().length < 2) { bdErr("mpaN", "Write the name."); bad++; } if (!(Number(v("mpaA")) >= 0) || v("mpaA") === "") { bdErr("mpaA", "Monthly amount (0 if billed now and then)."); bad++; }
    if (v("mpaM") && !/^(\+?91)?[6-9]\d{9}$/.test(v("mpaM").replace(/\D/g, ""))) { bdErr("mpaM", "Mobile must be 10 digits."); bad++; }
    if (bad) return bdTop("mpaTop", bad);
    const { error } = await sb.rpc("mt_master", { p: { type: "party", id: id || null, name: v("mpaN"), kind: v("mpaK"), amount: Number(v("mpaA")), ledger_code: v("mpaL"), bill_type: v("mpaB"), mobile: v("mpaM"), email: v("mpaE"), active: id ? el.querySelector("#mpaX").checked : true } });
    if (error) { if (mtFieldErr(error, { name: "mpaN", kind: "mpaK", amount: "mpaA", mobile: "mpaM", ledger_code: "mpaL" }, "mpaTop")) return; return toast(friendly(error), "err"); }
    closeModal(); MT.at = 0; go("mtParties");
  };
}

// ---------- reports ----------
const MT_REPS = [["register", "📜 Register"], ["collect", "💳 Collections"], ["defaulters", "⚠️ Defaulters"], ["tb", "⚖️ Trial balance"], ["ie", "📈 Income & expenditure"], ["bs", "🏦 Balance sheet"], ["day", "📅 Day book"], ["tax", "🧾 GST / TDS"], ["tally", "📤 Tally export"], ["mis", "📊 Monthly MIS"]];
VIEWS.mtRep = async (m) => {
  const R = MT.rep, t = mtToday(); if (!R.to) { R.to = t; const y = Number(t.slice(0, 4)) - (Number(t.slice(5, 7)) < 4 ? 1 : 0); R.from = `${y}-04-01`; }
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div><label for="mtRf">From</label><input id="mtRf" type="date" value="${R.from}"></div><div><label for="mtRt">To ${mtI("Trial balance and balance sheet are as on this date.")}</label><input id="mtRt" type="date" value="${R.to}"></div>
      <button class="btn s" data-ro="ok" onclick="MT.rep.from=document.getElementById('mtRf').value;MT.rep.to=document.getElementById('mtRt').value;go('mtRep')">Show</button></div>
    <div class="bdchips" role="tablist" style="margin-top:10px">${MT_REPS.map(([k, l]) => `<button role="tab" aria-selected="${R.tab === k}" class="${R.tab === k ? "on" : ""}" data-ro="ok" onclick="MT.rep.tab='${k}';go('mtRep')">${l}</button>`).join("")}</div></div>
    <div class="card" id="mtRepOut"><div class="empty">Loading…</div></div>`;
  const out = document.getElementById("mtRepOut");
  try { const rep = await mtBuild(R.tab, R.from, R.to); MT.cur = rep;
    out.innerHTML = `<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">${esc(rep.title)}</h3><div class="row" style="gap:6px">
        ${rep.xml ? `<button class="btn s" data-ro="ok" onclick="mtTallyDl()">⬇️ Tally XML</button>` : ""}<button class="btn s" data-ro="ok" onclick="mtRepXlsx()">⬇️ Excel</button><button class="btn s" data-ro="ok" onclick="AppPrint.report(MT.cur)">🖨️ PDF</button>
        ${R.tab === "defaulters" ? `<button class="btn s" onclick="go('ntcNew')">✉️ Write a notice</button>` : ""}</div></div>
      <p class="muted">${esc(rep.sub)}</p>${rep.tables.map((tb) => `${tb.title ? `<h4>${esc(tb.title)}</h4>` : ""}<div style="overflow:auto"><table class="gtable" style="width:100%;font-size:13px"><thead><tr>${tb.cols.map((c, i) => `<th style="${tb.num?.[i] ? "text-align:right" : ""}">${esc(c)}</th>`).join("")}</tr></thead>
        <tbody>${tb.rows.map((r) => `<tr${r.bold ? ' style="font-weight:800"' : ""}>${(r.c || r).map((v, i) => `<td style="${tb.num?.[i] ? "text-align:right" : ""}">${esc(v)}</td>`).join("")}</tr>`).join("") || `<tr><td colspan="${tb.cols.length}" class="muted">Nothing in this period.</td></tr>`}</tbody></table></div>`).join("")}
      ${rep.note ? `<p class="muted" style="font-size:12.5px">${esc(rep.note)}</p>` : ""}`;
  } catch (e) { out.innerHTML = `<div class="empty">Could not build the report: ${esc(friendly(e))}</div>`; }
};
const mtN = (n) => Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function mtBuild(k, from, to) {
  const per = `${fmtDate(from)} to ${fmtDate(to)}`, title = MT_REPS.find((x) => x[0] === k)[1].replace(/^\S+\s/, "");
  if (["register", "collect"].includes(k)) {
    const r = await q(sb.rpc("mt_reports", { p_from: from, p_to: to }));
    if (k === "register") return { title: "Maintenance register", sub: per, tables: [{ cols: ["Date", "Flat / party", "Type", "Month", "Doc. no.", "Mode · ref", "Charged", "Paid", "Voucher", "By"], num: [0, 0, 0, 0, 0, 0, 1, 1],
      rows: r.entries.map((e) => [fmtDate(e.at), e.unit, MT_KIND[e.kind] + (e.reversed ? " (reversed)" : ""), e.month ? mtMon(e.month) : "", e.doc_no || "", `${MT_MODE[e.mode] || ""}${e.ref ? " " + e.ref : ""}`, e.amount > 0 ? mtN(e.amount) : "", e.amount < 0 ? mtN(-e.amount) : "", e.voucher || "", e.by || ""]) }] };
    const pay = r.entries.filter((e) => e.kind === "payment" && !e.reversed), by = {};
    pay.forEach((e) => { by[e.mode] = (by[e.mode] || 0) - Number(e.amount); });
    return { title: "Collections", sub: per, tables: [{ title: "By mode", cols: ["Mode", "Receipts", "Amount"], num: [0, 1, 1], rows: [...Object.entries(by).map(([m2, v]) => [MT_MODE[m2] || m2, pay.filter((e) => e.mode === m2).length, mtN(v)]), { c: ["Total", pay.length, mtN(pay.reduce((s, e) => s - Number(e.amount), 0))], bold: true }] },
      { title: "Receipts", cols: ["Date", "Receipt no.", "Flat / party", "Mode", "Reference", "Amount"], num: [0, 0, 0, 0, 0, 1], rows: pay.map((e) => [fmtDate(e.paid_on || e.at), e.doc_no, e.unit, MT_MODE[e.mode] || e.mode, e.ref || "", mtN(-e.amount)]) },
      { title: "Payments reported by residents", cols: ["Date", "Flat", "Amount", "Mode", "Ref.", "Status", "Reason"], num: [0, 0, 1], rows: r.intimations.map((i) => [fmtDate(i.created_at), `${i.block}-${i.flat}`, mtN(i.amount), MT_MODE[i.mode] || i.mode, i.ref || "", i.status, i.reason || ""]) }] };
  }
  if (k === "defaulters") { const d = await mtLoad(true), rows = d.flats.filter((x) => x.due > 0 && x.days > 0).sort((a, b) => b.days - a.days);
    return { title: "Defaulters", sub: `As on ${fmtDate(mtToday())} · ${rows.length} flat(s) · ${mtRs(rows.reduce((s, x) => s + x.due, 0))}`, note: "Bye-law: ₹100 per month late fee (Suchi Patrak 1.1). Amenity blocking and notices follow the committee's decision.",
      tables: [{ cols: ["Flat", "Type", "Status", "Due", "Overdue days", "Statement"], num: [0, 0, 0, 1, 1, 1], rows: rows.map((x) => [x.unit, x.bhk, x.status, mtN(x.due), x.days, x.mygate == null ? "" : mtN(x.mygate)]) }] }; }
  if (k === "mis") { const d = await mtLoad(true), kp = d.kpi;
    return { title: "Monthly MIS", sub: `${mtMon(d.month)} · emailed to the committee on the ${mtOrd(d.cfg.mis_day)}${(d.cfg.mis_emails || []).length ? "" : " (no emails set yet – Settings)"}`, sign: true,
      tables: [{ title: "Maintenance", cols: ["Item", "Value"], num: [0, 1], rows: [["Billed this month", mtN(kp.billed)], ["Collected this month", mtN(kp.collected)], ["Outstanding", mtN(kp.outstanding)], ["Advance held", mtN(kp.advance)], ["Defaulters", `${kp.defaulters} of ${kp.units}`], ["Late fee charged", mtN(kp.penalty)], ["Late fee waived (all time)", mtN(kp.waived)], ["Yearly payers this FY", kp.yearly], ["Payments waiting to confirm", kp.pending]] },
        { title: "Ageing", cols: ["Days", "Flats", "Amount"], num: [0, 1, 1], rows: [["1–30", d.ageing.d0_30, mtN(d.ageing.a0_30)], ["31–60", d.ageing.d31_60, mtN(d.ageing.a31_60)], ["61–90", d.ageing.d61_90, mtN(d.ageing.a61_90)], ["90+", d.ageing.d90, mtN(d.ageing.a90)]] },
        { title: "Block-wise", cols: ["Block", "Units", "Outstanding", "Defaulters"], num: [0, 1, 1, 1], rows: d.blocks.map((b) => [b.block, b.units, mtN(b.due), b.defaulters]) }] }; }
  const a = await q(sb.rpc("acc_reports", { p_from: from, p_to: to })), L = a.ledgers;
  const close = (l) => Number(l.opening) + Number(l.before_dr) - Number(l.before_cr) + Number(l.dr) - Number(l.cr);   // + = debit balance
  if (k === "tb") { let td = 0, tc = 0; const rows = L.map((l) => { const b = close(l); if (b > 0) td += b; else tc -= b; return { l, b }; }).filter((x) => Math.abs(x.b) > 0.004).map(({ l, b }) => [l.code, l.name, l.grp, b > 0 ? mtN(b) : "", b < 0 ? mtN(-b) : ""]);
    return { title: "Trial balance", sub: `As on ${fmtDate(to)}`, sign: true, tables: [{ cols: ["Code", "Account", "Group", "Debit", "Credit"], num: [0, 0, 0, 1, 1], rows: [...rows, { c: ["", "Total", "", mtN(td), mtN(tc)], bold: true }] }],
      note: Math.abs(td - tc) < 0.01 ? "Debits equal credits ✓" : `Difference ${mtN(td - tc)} – check opening balances.` }; }
  if (k === "ie") { const inc = L.filter((l) => l.grp === "income").map((l) => [l.code, l.name, Number(l.cr) - Number(l.dr)]).filter((x) => x[2]), exp = L.filter((l) => l.grp === "expense").map((l) => [l.code, l.name, Number(l.dr) - Number(l.cr)]).filter((x) => x[2]);
    const ti = inc.reduce((s, x) => s + x[2], 0), te = exp.reduce((s, x) => s + x[2], 0);
    return { title: "Income & expenditure account", sub: per, sign: true, tables: [{ title: "Expenditure", cols: ["Code", "Head", "Amount"], num: [0, 0, 1], rows: [...exp.map((x) => [x[0], x[1], mtN(x[2])]), { c: ["", "Total expenditure", mtN(te)], bold: true }] },
      { title: "Income", cols: ["Code", "Head", "Amount"], num: [0, 0, 1], rows: [...inc.map((x) => [x[0], x[1], mtN(x[2])]), { c: ["", "Total income", mtN(ti)], bold: true }] },
      { cols: ["", "Result"], num: [0, 1], rows: [{ c: [ti >= te ? "Surplus (income over expenditure)" : "Deficit (expenditure over income)", mtN(Math.abs(ti - te))], bold: true }] }] }; }
  if (k === "bs") {
    const fy = `${Number(to.slice(0, 4)) - (Number(to.slice(5, 7)) < 4 ? 1 : 0)}-04-01`, a2 = fy === from ? a : await q(sb.rpc("acc_reports", { p_from: fy, p_to: to }));
    const L2 = a2.ledgers, bal = (l) => close(l), surplus = L2.filter((l) => l.grp === "income").reduce((s, l) => s + Number(l.cr) - Number(l.dr), 0) - L2.filter((l) => l.grp === "expense").reduce((s, l) => s + Number(l.dr) - Number(l.cr), 0);
    const side = (g, sign) => { const m2 = {}; L2.filter((l) => g.includes(l.grp)).forEach((l) => { const v = sign * bal(l); if (Math.abs(v) < 0.005) return; (m2[l.sub || l.grp] = m2[l.sub || l.grp] || []).push([l.name, v]); }); return m2; };
    const liab = side(["liability", "equity"], -1), asset = side(["asset"], 1), rowsOf = (m2) => Object.entries(m2).flatMap(([s, xs]) => [{ c: [s, ""], bold: true }, ...xs.map(([n, v]) => ["   " + n, mtN(v)])]);
    const tl = Object.values(liab).flat().reduce((s, x) => s + x[1], 0) + surplus, ta = Object.values(asset).flat().reduce((s, x) => s + x[1], 0);
    return { title: "Balance sheet", sub: `As on ${fmtDate(to)} (co-operative society format)`, sign: true,
      tables: [{ title: "Funds & liabilities", cols: ["", "Amount"], num: [0, 1], rows: [...rowsOf(liab), ["   Surplus / (deficit) this year", mtN(surplus)], { c: ["Total", mtN(tl)], bold: true }] },
        { title: "Property & assets", cols: ["", "Amount"], num: [0, 1], rows: [...rowsOf(asset), { c: ["Total", mtN(ta)], bold: true }] }],
      note: Math.abs(tl - ta) < 0.01 ? "Both sides agree ✓" : `Sides differ by ${mtN(tl - ta)} – usually opening balances not yet entered in Accounts.` }; }
  if (k === "day") return { title: "Day book", sub: per, tables: [{ cols: ["Date", "Voucher", "Type", "Narration / party", "Account", "Debit", "Credit"], num: [0, 0, 0, 0, 0, 1, 1],
    rows: a.vouchers.flatMap((v) => (v.lines || []).map((l, i) => [i ? "" : fmtDate(v.vdate), i ? "" : v.vno, i ? "" : v.vtype, i ? "" : `${v.narration || ""}${v.party ? " · " + v.party : ""}`, `${l.code} ${l.name}${l.unit ? " (" + l.unit + ")" : ""}`, l.dr ? mtN(l.dr) : "", l.cr ? mtN(l.cr) : ""])) }] };
  if (k === "tax") { const tx = a.taxes, g = tx.reduce((s, x) => s + Number(x.gst), 0), t2 = tx.reduce((s, x) => s + Number(x.tds), 0);
    return { title: "GST & TDS on vendor bills", sub: per, note: "The society is not GST-registered: GST on vendor bills is a cost (input credit is not claimed). TDS deducted must be deposited by the 7th of the next month and shown in the quarterly return.",
      tables: [{ cols: ["Bill date", "Vendor", "PAN", "GSTIN", "Bill no.", "GST", "TDS", "Status"], num: [0, 0, 0, 0, 0, 1, 1], rows: [...tx.map((x) => [fmtDate(x.bill_date || x.month), x.vendor || "", x.pan || "", x.gstin || "", x.bill_no || "", mtN(x.gst), mtN(x.tds), x.status]), { c: ["", "Total", "", "", "", mtN(g), mtN(t2), ""], bold: true }] }] }; }
  if (k === "tally") { const vs = a.vouchers, xe = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]));
    const TV = { receipt: "Receipt", payment: "Payment", journal: "Journal", contra: "Contra" };
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<ENVELOPE><HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER><BODY><IMPORTDATA><REQUESTDESC><REPORTNAME>Vouchers</REPORTNAME></REQUESTDESC><REQUESTDATA>\n`
      + vs.map((v) => `<TALLYMESSAGE xmlns:UDF="TallyUDF"><VOUCHER VCHTYPE="${TV[v.vtype] || "Journal"}" ACTION="Create"><DATE>${v.vdate.replace(/-/g, "")}</DATE><VOUCHERTYPENAME>${TV[v.vtype] || "Journal"}</VOUCHERTYPENAME><VOUCHERNUMBER>${xe(v.vno)}</VOUCHERNUMBER><NARRATION>${xe(v.narration)}</NARRATION>`
        + (v.lines || []).map((l) => `<ALLLEDGERENTRIES.LIST><LEDGERNAME>${xe(l.name)}</LEDGERNAME><ISDEEMEDPOSITIVE>${l.dr ? "Yes" : "No"}</ISDEEMEDPOSITIVE><AMOUNT>${l.dr ? -Number(l.dr) : Number(l.cr)}</AMOUNT></ALLLEDGERENTRIES.LIST>`).join("") + `</VOUCHER></TALLYMESSAGE>`).join("\n")
      + `\n</REQUESTDATA></IMPORTDATA></BODY></ENVELOPE>`;
    return { title: "Tally export", sub: `${per} · ${vs.length} voucher(s)`, xml, note: "Import in Tally: Gateway of Tally → Import → Vouchers, choose this XML. Ledger names in Tally must match the account names here (create them once).",
      tables: [{ cols: ["Date", "Voucher", "Type", "Narration", "Amount"], num: [0, 0, 0, 0, 1], rows: vs.map((v) => [fmtDate(v.vdate), v.vno, v.vtype, v.narration || "", mtN((v.lines || []).reduce((s, l) => s + Number(l.dr || 0), 0))]) }] }; }
}
async function mtRepXlsx() {
  const r = MT.cur; if (!r) return; await loadXlsx(); const wb = XLSX.utils.book_new();
  r.tables.forEach((t, i) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([t.cols, ...t.rows.map((x) => x.c || x)]), (t.title || r.title).slice(0, 28) + (r.tables.length > 1 && !t.title ? " " + (i + 1) : "")));
  XLSX.writeFile(wb, `${r.title.replace(/[^\w]+/g, "_")}_${MT.rep.to}.xlsx`);
}
function mtTallyDl() { const r = MT.cur; if (!r?.xml) return; const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([r.xml], { type: "application/xml" })); a.download = `Tally_vouchers_${MT.rep.from}_${MT.rep.to}.xml`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }

// ---------- settings ----------
VIEWS.mtSet = async (m) => {
  const d = await mtLoad(true), c = d.cfg, ad = d.can_admin;
  const rate = (u, o) => d.rates.filter((r) => r.unit_type === u && r.occupancy === o).sort((a, b) => b.from_month.localeCompare(a.from_month))[0];
  m.innerHTML = `${ad ? "" : `<div class="vbav">👁 Only the Treasurer, Chairman or super admin can change these.</div>`}
    <div class="card bdform" id="mtSetF"><h3>⚙️ Billing rules</h3><p class="muted"><span class="req">*</span> = required</p><div id="msTop"></div>
      <div class="g2"><div data-f><label for="ms_due_day">Due day of the month ${mtR()} ${mtI("Bills are due by this date. The late fee starts the day after (plus grace days).")}</label><input id="ms_due_day" type="number" min="1" max="28" value="${c.due_day}"></div>
        <div data-f><label for="ms_grace_days">Grace days ${mtI("Extra days after the due date before the late fee.")}</label><input id="ms_grace_days" type="number" min="0" max="30" value="${c.grace_days}"></div></div>
      <div class="g2"><div data-f><label for="ms_penalty_mode">Late fee type ${mtR()} ${mtI("Flat: same amount each month (bye-law: ₹100). Slab: grows each month unpaid. Percent: % of the unpaid amount each month.")}</label><select id="ms_penalty_mode">${[["flat", "Flat ₹ per month"], ["slab", "Slab (grows each month)"], ["pct", "% of dues per month"]].map(([k, l]) => `<option value="${k}" ${c.penalty_mode === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div data-f><label for="ms_penalty_amt">Flat late fee (₹)</label><input id="ms_penalty_amt" type="number" min="0" value="${c.penalty_amt}"></div></div>
      <div class="g2"><div data-f><label for="ms_penalty_slabs">Slabs (₹, comma separated) ${mtI("Month 1, month 2, month 3 and after. e.g. 100, 200, 300")}</label><input id="ms_penalty_slabs" value="${esc((c.penalty_slabs || []).join(", "))}"></div>
        <div data-f><label for="ms_penalty_pct">Percent per month</label><input id="ms_penalty_pct" type="number" min="0" max="24" step="0.5" value="${c.penalty_pct}"></div></div>
      <div class="g2"><div data-f><label for="ms_penalty_cap">Late fee cap per flat (₹) ${mtI("Leave empty for no cap (committee decision).")}</label><input id="ms_penalty_cap" type="number" min="0" value="${c.penalty_cap ?? ""}"></div><div></div></div>
      <h4>🎁 Yearly payment discount</h4>
      <div class="g2"><div data-f><label for="ms_yearly_disc_pct">Discount % ${mtR()}</label><input id="ms_yearly_disc_pct" type="number" min="0" max="25" step="0.5" value="${c.yearly_disc_pct}"></div>
        <label class="chk" style="align-self:end"><input type="checkbox" id="ms_disc_needs_clear" ${c.disc_needs_clear ? "checked" : ""}> Only if old dues are paid with it</label></div>
      <div class="g2"><div data-f><label for="ms_disc_from">Window from (MM-DD) ${mtR()}</label><input id="ms_disc_from" value="${esc(c.disc_from)}" placeholder="04-01"></div><div data-f><label for="ms_disc_to">Window to (MM-DD) ${mtR()}</label><input id="ms_disc_to" value="${esc(c.disc_to)}" placeholder="04-30"></div></div>
      <h4>🔔 Reminders & MIS</h4>
      <div class="g2"><div data-f><label for="ms_rb">Days before due ${mtI("A push reminder to flats with dues.")}</label><input id="ms_rb" type="number" min="0" max="15" value="${c.remind?.before ?? 3}"></div>
        <div data-f><label for="ms_ra">Days after due (comma separated)</label><input id="ms_ra" value="${esc((c.remind?.after || []).join(", "))}"></div></div>
      <div class="g2"><div data-f><label for="ms_mis_emails">MIS emails (comma separated) ${mtI("The monthly MIS goes to these addresses on the MIS day.")}</label><input id="ms_mis_emails" value="${esc((c.mis_emails || []).join(", "))}"></div>
        <div data-f><label for="ms_mis_day">MIS day</label><input id="ms_mis_day" type="number" min="1" max="28" value="${c.mis_day}"></div></div>
      <h4>👥 Who uses it</h4>
      <div data-f><label for="ms_pilot_flats">Pilot flats ${mtI("Committee members' flats are always included. Add flats like E-903, A-101.")}</label><input id="ms_pilot_flats" value="${esc((c.pilot_flats || []).join(", "))}"></div>
      <label class="chk"><input type="checkbox" id="ms_pilot_all" ${c.pilot_all ? "checked" : ""}> Open to all flats</label>
      <div data-f><label for="ms_app_settle_flats">Flats that pay only in the app ${mtI("These flats are no longer settled from uploaded statements.")}</label><input id="ms_app_settle_flats" value="${esc((c.app_settle_flats || []).join(", "))}"></div>
      <label class="chk"><input type="checkbox" id="ms_app_settles_all" ${c.app_settles_all ? "checked" : ""}> All flats pay only in the app (old billing stopped)</label>
      <label class="chk"><input type="checkbox" id="ms_books_auto" ${c.books_auto ? "checked" : ""}> Post the daily summary voucher to the books automatically</label>
      <label class="chk"><input type="checkbox" id="ms_gateway_on" ${c.gateway_on ? "checked" : ""}> Online card / net-banking payment (${esc(c.gateway_name)}) ${mtI("Switched off. Before turning on, the super admin adds the gateway keys as Supabase secrets. Residents pay about 2% fee; UPI with UTR stays free.")}</label>
      ${ad ? `<button class="btn" style="margin-top:12px" onclick="mtSaveSet()">Save rules</button>` : ""}<p class="muted" style="font-size:12px">Last saved ${c.updated_at ? fmtDateTime(c.updated_at) + " by " + esc(c.updated_by_name || "") : "–"}</p></div>
    <div class="card"><h3>💰 Monthly rates ${mtI("A new rate starts from a month you choose; old bills keep their rate.")}</h3>
      ${mtTbl([["2BHK", "owner"], ["3BHK", "owner"], ["2BHK", "rented"], ["3BHK", "rented"], ["SHOP", "owner"], ["SHOP", "rented"]].map(([u, o]) => ({ u, o, r: rate(u, o) })), [["u", "Unit"], ["o", "Occupancy"], ["r", "Rate", (r) => (r ? mtRs(r.amount) : "–")], ["r", "From", (r) => (r ? mtMon(r.from_month) : "")]])}
      ${ad ? `<button class="btn s" style="margin-top:8px" onclick="mtRate()">➕ New rate from a month</button>` : ""}</div>
    <div class="card"><h3>🏷️ Per-flat concessions ${mtI("A committee-approved monthly amount for one flat (e.g. senior citizen, under repair). Wins over the normal rate.")}</h3>
      ${d.overrides.length ? mtTbl(d.overrides, [["block", "Flat", (v, r) => `${esc(v)}-${esc(r.flat)}`], ["amount", "Monthly", mtRs], ["from_month", "From", mtMon], ["to_month", "To", (v) => (v ? mtMon(v) : "–")], ["reason", "Reason"], ["id", "", (v) => (ad ? `<button class="btn s xs" onclick="mtOvDel('${v}')">Remove</button>` : "")]]) : `<p class="muted">None.</p>`}
      ${ad ? `<button class="btn s" style="margin-top:8px" onclick="mtOv()">➕ Add concession</button>` : ""}</div>`;
};
async function mtSaveSet() {
  const v = (id) => document.getElementById(id), list = (id) => v(id).value.split(",").map((s) => s.trim()).filter(Boolean);
  const ids = ["ms_due_day", "ms_penalty_mode", "ms_penalty_amt", "ms_penalty_pct", "ms_yearly_disc_pct", "ms_disc_from", "ms_disc_to", "ms_mis_emails", "ms_pilot_flats", "ms_app_settle_flats", "ms_gateway_on", "ms_penalty_slabs"]; ids.forEach((x) => bdErr(x, ""));
  let bad = 0; ["ms_disc_from", "ms_disc_to"].forEach((x) => { if (!/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(v(x).value.trim())) { bdErr(x, "Write as MM-DD, e.g. 04-01."); bad++; } });
  const slabs = list("ms_penalty_slabs").map(Number); if (slabs.some((n) => !(n >= 0))) { bdErr("ms_penalty_slabs", "Numbers only, e.g. 100, 200, 300"); bad++; }
  if (bad) return bdTop("msTop", bad);
  const p = { due_day: Number(v("ms_due_day").value), grace_days: Number(v("ms_grace_days").value || 0), penalty_mode: v("ms_penalty_mode").value, penalty_amt: Number(v("ms_penalty_amt").value), penalty_slabs: slabs, penalty_pct: Number(v("ms_penalty_pct").value),
    penalty_cap: v("ms_penalty_cap").value, yearly_disc_pct: Number(v("ms_yearly_disc_pct").value), disc_from: v("ms_disc_from").value.trim(), disc_to: v("ms_disc_to").value.trim(), disc_needs_clear: v("ms_disc_needs_clear").checked,
    remind: { before: Number(v("ms_rb").value || 0), on_due: true, after: list("ms_ra").map(Number).filter((n) => n > 0) }, mis_emails: list("ms_mis_emails"), mis_day: Number(v("ms_mis_day").value),
    pilot_flats: list("ms_pilot_flats").map((s) => s.toUpperCase()), pilot_all: v("ms_pilot_all").checked, app_settle_flats: list("ms_app_settle_flats").map((s) => s.toUpperCase()), app_settles_all: v("ms_app_settles_all").checked,
    books_auto: v("ms_books_auto").checked, gateway_on: v("ms_gateway_on").checked };
  const { error } = await sb.rpc("mt_settings", { p });
  if (error) { if (mtFieldErr(error, Object.fromEntries(ids.map((x) => [x.slice(3), x])), "msTop")) return; return toast(friendly(error), "err"); }
  toast("Saved ✓"); MT.at = 0; go("mtSet");
}
function mtRate() {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">➕ New monthly rate</h3><p class="muted"><span class="req">*</span> = required · needs the committee's resolution.</p><div id="mrtTop"></div>
    <div class="g2"><div data-f><label for="mrtU">Unit type ${mtR()}</label><select id="mrtU"><option>2BHK</option><option>3BHK</option><option>SHOP</option></select></div><div data-f><label for="mrtO">Occupancy ${mtR()}</label><select id="mrtO"><option value="owner">Owner lives</option><option value="rented">Rented</option></select></div></div>
    <div class="g2"><div data-f><label for="mrtA">Amount (₹ / month) ${mtR()}</label><input id="mrtA" type="number" min="0"></div><div data-f><label for="mrtF">From month ${mtR()}</label><input id="mrtF" type="month" min="${mtToday().slice(0, 7)}"></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="mrtGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#mrtGo").onclick = async () => { const v = (x) => el.querySelector("#" + x).value; ["mrtA", "mrtF"].forEach((x) => bdErr(x, ""));
    let bad = 0; if (v("mrtA") === "" || !(Number(v("mrtA")) >= 0)) { bdErr("mrtA", "Enter the monthly amount."); bad++; } if (!v("mrtF")) { bdErr("mrtF", "Choose the month it starts."); bad++; } if (bad) return bdTop("mrtTop", bad);
    const { error } = await sb.rpc("mt_master", { p: { type: "rate", unit_type: v("mrtU"), occupancy: v("mrtO"), amount: Number(v("mrtA")), from_month: v("mrtF") + "-01" } });
    if (error) { if (mtFieldErr(error, { unit_type: "mrtU", amount: "mrtA", from_month: "mrtF" }, "mrtTop")) return; return toast(friendly(error), "err"); }
    closeModal(); MT.at = 0; go("mtSet"); };
}
function mtOv() {
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">➕ Per-flat concession</h3><p class="muted"><span class="req">*</span> = required</p><div id="movTop"></div>
    <div class="g2"><div data-f><label for="movU">Flat ${mtR()}</label><input id="movU" placeholder="E-903"></div><div data-f><label for="movA">Monthly amount (₹) ${mtR()}</label><input id="movA" type="number" min="0"></div></div>
    <div class="g2"><div data-f><label for="movF">From month</label><input id="movF" type="month" value="${mtToday().slice(0, 7)}"></div><div data-f><label for="movT">To month (optional)</label><input id="movT" type="month"></div></div>
    <div data-f><label for="movR">Committee's reason ${mtR()}</label><textarea id="movR" rows="2" maxlength="300"></textarea></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="movGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#movGo").onclick = async () => { const v = (x) => el.querySelector("#" + x).value; ["movU", "movA", "movR"].forEach((x) => bdErr(x, ""));
    let bad = 0; if (!/^[A-Za-z]+-?\d+$/.test(v("movU").trim())) { bdErr("movU", "Write the flat like E-903."); bad++; } if (v("movA") === "") { bdErr("movA", "Enter the monthly amount."); bad++; } if (v("movR").trim().length < 5) { bdErr("movR", "Write the reason."); bad++; }
    if (bad) return bdTop("movTop", bad);
    const { error } = await sb.rpc("mt_master", { p: { type: "override", unit: v("movU"), amount: Number(v("movA")), reason: v("movR"), from_month: v("movF") ? v("movF") + "-01" : null, to_month: v("movT") ? v("movT") + "-01" : null } });
    if (error) { if (mtFieldErr(error, { unit: "movU", amount: "movA", reason: "movR" }, "movTop")) return; return toast(friendly(error), "err"); }
    closeModal(); MT.at = 0; go("mtSet"); };
}
async function mtOvDel(id) { if (!confirm("Remove this concession? Future bills use the normal rate.")) return; const { error } = await sb.rpc("mt_master", { p: { type: "override", remove: id } }); if (error) return toast(friendly(error), "err"); MT.at = 0; go("mtSet"); }
