// Serenity Society Management — NOC applications (admin) and the inward / outward register for all applications
const NOCA = { status: "open", data: null, at: 0, poll: null, reg: null, fy: "", kind: "", dir: "" };
async function nocaLoad(force) {
  if (force || !NOCA.data || Date.now() - NOCA.at > 15000) { NOCA.data = await q(sb.rpc("noc_admin_home")); NOCA.at = Date.now(); }
  return NOCA.data;
}
const NOC_ST = { submitted: ["Waiting", "pending"], changes: ["Sent back", "pending"], approved: ["NOC issued", "approved"], rejected: ["Not granted", "rejected"], withdrawn: ["Withdrawn", ""] };
const NOC_TX = { sale: "Sale", rent: "Letting out (rent)", gift: "Transfer – gift / family", other: "Other" };
const NOC_CA = { family: "Family", bachelor: "Bachelor", live_in: "Live-in", other: "Other" };
const NOC_ASH = { na: "Not applicable", obtained: "Obtained", applied: "Applied for" };
const NOC_DK = { deed: "Sale deed / agreement", rent: "Rent agreement", id_owner: "ID – owner", id_in: "ID – purchaser / tenant", share: "Share certificate", receipt: "Maintenance receipt",
  ashant: "Ashant Dhara permission", police: "Police verification", photo: "Photo – purchaser / tenant", other: "Other" };
const nocaChip = (s) => `<span class="chip ${NOC_ST[s][1]}">${NOC_ST[s][0]}</span>`;
const nocaRs = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const nocaMon = (d) => (d ? new Date(d + "T00:00:00Z").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }) : "");
function nocaDues(d) {
  if (!d?.found) return `<span class="chip pending">No record</span>`;
  return Number(d.out) > 0 ? `<span class="chip rejected">${nocaRs(d.out)} due</span> <span class="muted">${nocaMon(d.month)}${d.days ? ` · ${d.days} days` : ""}</span>` : `<span class="chip approved">Nil</span> <span class="muted">${nocaMon(d.month)}</span>`;
}
const nocaFiltered = (rows) => rows.filter((r) => !NOCA.status || (NOCA.status === "open" ? ["submitted", "changes"].includes(r.status) : r.status === NOCA.status));

VIEWS.nocApps = async (m) => {
  const d = await nocaLoad(), rows = nocaFiltered(d.apps), all = d.apps;
  const n = (s) => all.filter((r) => r.status === s).length;
  m.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${n("submitted")}</div><div class="l">Waiting for decision</div></div><div class="kpi"><div class="v">${n("changes")}</div><div class="l">Sent back to resident</div></div>
      <div class="kpi"><div class="v">${n("approved")}</div><div class="l">NOCs issued</div></div><div class="kpi"><div class="v">${n("rejected")}</div><div class="l">Not granted</div></div></div>
    <div class="card"><div class="row"><div><label>Status</label><select onchange="NOCA.status=this.value;go('nocApps')">${[["open", "Open (waiting, sent back)"], ["", "All"], ...Object.entries(NOC_ST).map(([k, [l]]) => [k, l])].map(([v, l]) => `<option value="${v}" ${NOCA.status === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <button class="btn s" data-ro="ok" onclick="nocaLoad(true).then(()=>go('nocApps'))">↻ Refresh</button><button class="btn s" data-ro="ok" onclick="nocaCsv()">⬇ CSV</button>
      <span class="muted" style="align-self:center">Live · updated ${fmtDateTime(d.server_now || new Date())} · NOC valid ${d.cfg.validity_days} days</span></div></div>
    <div class="card"><h3>📄 NOC applications (${rows.length})</h3>
    ${rows.length ? `<table class="btable"><thead><tr><th>Inward / outward</th><th>Flat</th><th>For</th><th>Purchaser / tenant</th><th>Maintenance now</th><th>Docs</th><th>Applied</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><span class="mono">${esc(r.inward_no || "")}</span>${r.outward_no ? `<div class="mono muted">${esc(r.outward_no)}</div>` : ""}</td><td><b>${esc(r.block)}-${esc(r.flat)}</b><div class="muted">${esc(r.owner_name)}</div></td>
        <td>${esc(NOC_TX[r.txn_type])}${r.txn_type === "rent" ? `<div class="muted">${fmtDate(r.rent_from)} – ${fmtDate(r.rent_to)}</div>` : ""}</td>
        <td>${esc(r.in_name)}<div class="muted">${r.unit_use === "business" ? `Business: ${esc(r.business || "")}` : `${esc(NOC_CA[r.coming_as] || "")} · ${r.adults || 0}+${r.children || 0}`}</div></td>
        <td>${nocaDues(r.dues_now)}</td><td>${(r.docs || []).length}</td><td>${fmtDateTime(r.created_at)}</td><td>${nocaChip(r.status)}</td>
        <td><button class="btn s xs" data-ro="ok" onclick="nocaOpen('${r.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No NOC applications here.</div>`}</div>`;
  clearInterval(NOCA.poll);
  NOCA.poll = setInterval(async () => { if (tab !== "nocApps" || document.hidden || document.querySelector(".modal") || document.getElementById("prtOv")) return; const b = JSON.stringify(NOCA.data?.apps); await nocaLoad(true); if (JSON.stringify(NOCA.data.apps) !== b) go("nocApps"); }, 60000);
};
function nocaCsv() {
  const rows = nocaFiltered(NOCA.data.apps);
  csv(`noc-applications-${NOCA.data.today}.csv`, [["NOC", "Inward No.", "Outward No.", "Block", "Flat", "Transaction", "Owner", "Owner mobile", "Purchaser / tenant", "Mobile", "Occupation", "Coming as", "Adults", "Children",
    "Business", "Rent from", "Rent to", "Deal date", "Ashant Dhara", "Documents", "Dues when applied", "Dues now", "Status", "Transfer fee", "Fee receipt", "Treasurer note", "Issued on", "Valid until", "Committee note", "Applied", "Decided by"],
    ...rows.map((r) => [r.app_no, r.inward_no, r.outward_no || "", r.block, r.flat, NOC_TX[r.txn_type], r.owner_name, r.owner_mobile, r.in_name, r.in_mobile, r.in_occupation, NOC_CA[r.coming_as] || "", r.adults ?? "", r.children ?? "",
      r.business || "", r.rent_from || "", r.rent_to || "", r.deal_date || "", NOC_ASH[r.ashant], (r.docs || []).map((x) => NOC_DK[x.k]).join("; "), r.dues_out ?? "", r.dues_now?.found ? r.dues_now.out : "no record",
      NOC_ST[r.status][0], r.transfer_fee ?? "", r.fee_ref || "", r.dues_note || "", r.issued_on || "", r.valid_until || "", r.committee_note || "", fmtDateTime(r.created_at), r.decided_by_name || ""])]);
}
async function nocaOpen(id) {
  const d = NOCA.data, r = d.apps.find((x) => x.id === id); if (!r) return;
  const row = (l, v) => `<tr><td class="muted" style="width:38%">${l}</td><td>${v || "–"}</td></tr>`, ed = canEditMod("noc") && r.status === "submitted", dn = r.dues_now || {};
  const duesBad = !dn.found || Number(dn.out) > 0;
  const act = ed ? `<h4 style="margin:14px 0 6px">Committee decision</h4>
      <div class="row"><div><label>Transfer fee (₹) – 0 if none</label><input id="nocFee" type="number" min="0" step="1" value="${r.txn_type === "rent" ? 0 : Number(d.cfg.default_transfer_fee || 0)}" style="width:140px"></div>
        <div style="flex:1;min-width:200px"><label>Fee receipt no. / UPI ref (if fee &gt; 0)</label><input id="nocFeeRef" maxlength="60"></div></div>
      ${duesBad ? `<div class="card" style="margin:10px 0;padding:10px 12px;border:2px solid #f59e0b"><b>⚠ ${dn.found ? `Maintenance ${nocaRs(dn.out)} pending as per the ${nocaMon(dn.month)} statement.` : "No maintenance record found for this unit."}</b>
          <div class="muted" style="margin:4px 0">The NOC can be issued only after dues are cleared. If the member has paid after the last upload, the treasurer confirms here.</div>
          <label style="display:flex;gap:8px;align-items:center;font-weight:700;color:inherit"><input type="checkbox" id="nocDuesOk" style="width:20px;height:20px"> Treasurer confirms all dues are cleared</label>
          <input id="nocDuesNote" maxlength="200" placeholder="e.g. Paid ₹2,500 on 24-Dec by UPI 412345678901 – Sachin Patel" style="width:100%;margin-top:6px"></div>` : `<p class="muted" style="margin:8px 0">✅ No maintenance pending as per the ${nocaMon(dn.month)} statement.</p>`}
      <label style="margin-top:10px">Note to the resident (needed to send back or reject; printed on the NOC if issued)</label><textarea id="nocNote" rows="3" style="width:100%"></textarea>
      <div class="row" style="margin-top:10px"><button class="btn g" onclick="nocaDecide('${r.id}','approved',this)">✅ Issue NOC</button><button class="btn s" onclick="nocaDecide('${r.id}','changes',this)">↩ Send back for changes</button><button class="btn d" onclick="nocaDecide('${r.id}','rejected',this)">✖ Reject</button></div>` : "";
  const el = modal(`<h3 style="margin-top:0">📄 NOC #${r.app_no} · ${esc(r.block)}-${esc(r.flat)} ${nocaChip(r.status)}</h3>
    <table>${row("Inward / outward", `<span class="mono">${esc(r.inward_no)}</span>${r.outward_no ? ` · <span class="mono">${esc(r.outward_no)}</span>` : ""}`)}
      ${row("Transaction", `<b>${esc(NOC_TX[r.txn_type])}</b>${r.txn_other ? ` – ${esc(r.txn_other)}` : ""}${r.txn_type === "rent" ? ` · ${fmtDate(r.rent_from)} – ${fmtDate(r.rent_to)}` : r.deal_date ? ` · expected ${fmtDate(r.deal_date)}` : ""}`)}
      ${row("Owner / applicant", `<b>${esc(r.owner_name)}</b> · ${esc(r.owner_mobile || "–")}${r.owner_mobile ? phShow("noc_owner", r.id, r.owner_name, "noc") : ""}${r.owner_email ? ` · ${esc(r.owner_email)}` : ""}${r.co_owners ? `<div class="muted">Co-owners: ${esc(r.co_owners)}</div>` : ""}${r.share_cert_no ? `<div class="muted">Share cert.: ${esc(r.share_cert_no)}</div>` : ""}${r.owner_new_address ? `<div class="muted">New address: ${esc(r.owner_new_address)}</div>` : ""}`)}
      ${row("Purchaser / tenant", `<b>${esc(r.in_name)}</b> · ${esc(r.in_mobile || "–")}${r.in_mobile ? phShow("noc_in", r.id, r.in_name, "noc") : ""}${r.in_email ? ` · ${esc(r.in_email)}` : ""}<div class="muted">${esc(r.in_address)}</div>`)}
      ${row("Background", [r.in_occupation, r.in_workplace, r.in_native && `native: ${r.in_native}`, r.in_religion && `religion: ${r.in_religion}`].filter(Boolean).map(esc).join(" · "))}
      ${r.unit_use === "business" ? row("Business in the shop", esc(r.business)) : row("Coming as", `${r.coming_as === "bachelor" && r.txn_type === "rent" ? '<span class="chip rejected">Bachelor</span>' : esc(NOC_CA[r.coming_as] || "")}${r.coming_other ? ` – ${esc(r.coming_other)}` : ""} · ${r.adults} adults, ${r.children || 0} children${r.members ? `<div class="muted">${esc(r.members)}</div>` : ""}`)}
      ${row("Ashant Dhara", esc(NOC_ASH[r.ashant]) + (r.ashant_note ? ` – ${esc(r.ashant_note)}` : ""))}
      ${row("Maintenance", `Now: ${nocaDues(dn)}<div class="muted">When applied: ${r.dues_out == null ? "no record" : nocaRs(r.dues_out)}${r.dues_month ? ` (${nocaMon(r.dues_month)})` : ""}</div>`)}
      ${row("Declarations", `Accepted online ${fmtDateTime(r.declared_at)}`)}
      ${r.status === "approved" ? row("NOC", `Issued ${fmtDate(r.issued_on)} · valid until <b>${fmtDate(r.valid_until)}</b> · transfer fee ${nocaRs(r.transfer_fee)}${r.fee_ref ? ` (${esc(r.fee_ref)})` : ""}${r.dues_note ? `<div class="muted">Treasurer: ${esc(r.dues_note)}</div>` : ""}<div class="muted">By ${esc(r.decided_by_name || "")}</div>`) : ""}
      ${r.committee_note ? row("Committee note", esc(r.committee_note)) : ""}</table>
    <h4 style="margin:12px 0 6px">📎 Documents (${(r.docs || []).length})</h4><div id="nocDocs">${(r.docs || []).map((x) => `<div style="margin:4px 0">${/\.pdf$/i.test(x.path) ? "📄" : "🖼️"} <b>${esc(NOC_DK[x.k] || x.k)}</b> · <a href="#" data-npath="${esc(x.path)}" onclick="nocaDoc(this);return false">${esc(x.name || "open")}</a></div>`).join("") || '<p class="muted">None</p>'}</div>
    <details><summary class="muted">History</summary>${(r.log || []).map((l) => `<div class="muted" style="font-size:13px">${fmtDateTime(l.at)} · ${esc(l.action)} · ${esc(l.by_name || "")}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
    ${act}<div class="row" style="margin-top:12px"><button class="btn s" data-ro="ok" onclick="nocaPrint('${r.id}')">🖨️ Print / PDF (EN · HI · GU)</button><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`);
  return el;
}
async function nocaDoc(a) {
  const w = window.open("", "_blank");
  const { data, error } = await sb.storage.from("noc").createSignedUrl(a.dataset.npath, 600);
  if (error || !data?.signedUrl) { w?.close(); return toast("Could not open the document.", "err"); }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}
async function nocaPrint(id) { let r = NOCA.data?.apps.find((x) => x.id === id); if (r) r = await phPrint("noc", r); if (r) AppPrint.noc(r, { letterhead: NOCA.data.letterhead, validity: NOCA.data.cfg.validity_days }); }
async function nocaDecide(id, dcs, btn) {
  const note = document.getElementById("nocNote")?.value.trim() || "", fee = document.getElementById("nocFee")?.value ?? "", ref = document.getElementById("nocFeeRef")?.value.trim() || "";
  const dok = document.getElementById("nocDuesOk"), dnote = document.getElementById("nocDuesNote")?.value.trim() || "";
  if (dcs !== "approved" && !note) return toast("Please write a note for the resident.", "err");
  if (dcs === "approved") {
    if (fee === "" || Number(fee) < 0) return toast("Please enter the transfer fee (0 if none).", "err");
    if (Number(fee) > 0 && ref.length < 3) return toast("Please enter the receipt number or UPI reference of the transfer fee.", "err");
    if (dok && (!dok.checked || dnote.length < 5)) return toast("Dues are not clear as per the last statement. Tick the treasurer's confirmation and write the payment details.", "err");
    if (!confirm("Issue the NOC now? It gets the next outward number and cannot be edited afterwards.")) return;
  }
  if (dcs === "rejected" && !confirm("Reject this application? A rejection letter with an outward number is created and the resident sees your note.")) return;
  btn.disabled = true;
  let res;
  try { res = await q(sb.rpc("noc_decide", { p_id: id, p: { decision: dcs, note, transfer_fee: fee, fee_ref: ref, dues_ok: !!dok?.checked, dues_note: dnote } })); } finally { btn.disabled = false; }
  document.querySelector(".modal")?.remove();
  toast(dcs === "approved" ? `NOC issued ✓ ${res?.outward_no || ""}` : dcs === "rejected" ? `Rejected · ${res?.outward_no || ""}` : "Sent back to the resident");
  await nocaLoad(true); go(tab);
  if (dcs !== "changes") nocaPrint(id);
}

VIEWS.nocSettings = async (m) => {
  const d = await nocaLoad(true), c = d.cfg, lh = d.letterhead || {};
  m.innerHTML = `<div class="card"><h3>⚙️ NOC settings</h3>
    <div class="row"><div><label>NOC valid for (days)</label><input id="nsV" type="number" min="15" max="365" value="${c.validity_days}" style="width:120px"></div>
      <div><label>Default transfer fee for a sale (₹)</label><input id="nsF" type="number" min="0" step="1" value="${Number(c.default_transfer_fee)}" style="width:150px"></div>
      <div><label>Documents per application</label><input id="nsD" type="number" min="3" max="20" value="${c.max_docs}" style="width:100px"></div></div>
    <p class="muted">The transfer fee is entered for each NOC when it is issued (rule 1.3: as decided by the society); this is only the starting value. Letting out has no transfer fee.</p>
    <button class="btn" onclick="nocaSave(this)">Save</button></div>
    <div class="card"><h3>🧾 Letterhead and numbers</h3>
      <p><b>${esc(lh.name || "")}</b><br>${esc(lh.name_gu || "")}<br>${esc(lh.address || "")} · Reg. No. ${esc(lh.reg_no || "")}</p>
      <p class="muted">Inward number when a resident applies, outward number when the committee issues its letter (approval / NOC or rejection). One series per form, restarting each April:
        <span class="mono">${esc(lh.prefix || "SS")}/NOC/IN/2026-27/001</span>, <span class="mono">${esc(lh.prefix || "SS")}/HALL/OUT/…</span>, <span class="mono">${esc(lh.prefix || "SS")}/EV/IN/…</span></p>
      <p class="muted">Pilot: NOC is visible only to flats ${esc((c.pilot_flats || []).join(", "))}.</p></div>`;
};
async function nocaSave(btn) {
  btn.disabled = true;
  try { await q(sb.rpc("noc_settings", { p: { validity_days: document.getElementById("nsV").value, default_transfer_fee: document.getElementById("nsF").value, max_docs: document.getElementById("nsD").value } })); toast("Saved ✓"); }
  finally { btn.disabled = false; }
  await nocaLoad(true);
}

// ---------- inward / outward register (NOC, Function booking, EV) ----------
const curFy = () => { const p = new Date(Date.now() + 330 * 60000), y = p.getUTCFullYear(), s = p.getUTCMonth() >= 3 ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };
const REG_K = { NOC: "📄 NOC", HALL: "🎉 Function booking", EV: "🔌 EV charging" };
const REG_ST = { submitted: "Waiting", changes: "Sent back", approved: "Approved / issued", rejected: "Rejected", withdrawn: "Withdrawn", cancelled: "Cancelled", completed: "Completed" };
VIEWS.appReg = async (m) => {
  if (!NOCA.fy) NOCA.fy = curFy();
  const g = (NOCA.reg = await q(sb.rpc("app_register_list", { p_fy: NOCA.fy })));
  const fys = [...new Set([NOCA.fy, curFy(), ...(g.fys || [])])].sort().reverse();
  const rows = g.rows.filter((r) => (!NOCA.kind || r.kind === NOCA.kind) && (!NOCA.dir || r.dir === NOCA.dir)).sort((a, b) => (a.at < b.at ? 1 : -1));
  const kinds = [...new Set(g.rows.map((r) => r.kind))];
  const cnt = (k, dir) => g.rows.filter((r) => r.kind === k && r.dir === dir).length;
  m.innerHTML = `<div class="card"><div class="row">
      <div><label>Financial year</label><select onchange="NOCA.fy=this.value;go('appReg')">${fys.map((f) => `<option ${f === NOCA.fy ? "selected" : ""}>${f}</option>`).join("")}</select></div>
      <div><label>Form</label><select onchange="NOCA.kind=this.value;go('appReg')"><option value="">All</option>${Object.keys(REG_K).map((k) => `<option value="${k}" ${NOCA.kind === k ? "selected" : ""}>${REG_K[k]}</option>`).join("")}</select></div>
      <div><label>Inward / outward</label><select onchange="NOCA.dir=this.value;go('appReg')"><option value="">Both</option><option value="IN" ${NOCA.dir === "IN" ? "selected" : ""}>📥 Inward</option><option value="OUT" ${NOCA.dir === "OUT" ? "selected" : ""}>📤 Outward</option></select></div>
      <button class="btn s" data-ro="ok" onclick="regCsv()">⬇ CSV</button></div></div>
    <div class="kpis">${(kinds.length ? kinds : ["NOC"]).map((k) => `<div class="kpi"><div class="v">${cnt(k, "IN")} / ${cnt(k, "OUT")}</div><div class="l">${REG_K[k]} · inward / outward</div></div>`).join("")}</div>
    <div class="card"><h3>📒 Inward / outward register · FY ${esc(NOCA.fy)} (${rows.length})</h3>
    ${rows.length ? `<table class="btable"><thead><tr><th>Number</th><th>Form</th><th></th><th>Flat</th><th>Subject</th><th>Date</th><th>Status now</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td><b class="mono">${esc(r.no)}</b></td><td>${REG_K[r.kind]}</td><td>${r.dir === "IN" ? "📥 Inward" : "📤 Outward"}</td><td>${esc(r.unit || "")}</td><td>${esc(r.subject || "")}</td>
        <td>${fmtDateTime(r.at)}</td><td>${esc(REG_ST[r.status] || r.status || "")}</td><td><button class="btn s xs" data-ro="ok" onclick="regOpen('${r.kind}','${r.ref_id}')">Open</button></td></tr>`).join("")}</tbody></table>`
      : `<div class="empty">No numbers given in FY ${esc(NOCA.fy)} yet.</div>`}</div>`;
};
function regCsv() {
  const g = NOCA.reg; if (!g) return;
  csv(`inward-outward-register-${g.fy}.csv`, [["Number", "Form", "Inward/Outward", "Serial", "Flat", "Subject", "Date", "Status now"],
    ...g.rows.filter((r) => (!NOCA.kind || r.kind === NOCA.kind) && (!NOCA.dir || r.dir === NOCA.dir)).map((r) => [r.no, r.kind, r.dir === "IN" ? "Inward" : "Outward", r.seq, r.unit || "", r.subject || "", fmtDateTime(r.at), REG_ST[r.status] || r.status || ""])]);
}
async function regOpen(kind, id) {
  if (kind === "NOC") { await nocaLoad(true); return nocaOpen(id); }
  if (kind === "HALL" && typeof vbaOpen === "function") { await vbaLoad(true); return vbaOpen(id); }
  if (kind === "EV" && typeof evaOpen === "function") { await evaLoad(true); return evaOpen(id); }
}
