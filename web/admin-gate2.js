// Phase 4 – committee side of the gate go-live: reports (entries with response time, empty-flat visits, wrong entries, monthly Excel),
// parcels, material gatepasses, SOS & incidents (+ child exit log), utility vehicles (tanker litres), and the new gate rules.
const G2 = { from: "", to: "", tab: "entries", rep: null };
const g2I = (t) => (typeof UIInfo !== "undefined" ? UIInfo.i(t) : ""), g2R = () => (typeof UIInfo !== "undefined" ? UIInfo.req() : '<span class="req">*</span>');
const G2_KIND = { guest: "🧑 Guest", delivery: "🛵 Delivery", cab: "🚕 Cab", help: "🔧 Visiting help", staff: "🧹 Daily help", group: "👷 Group / labour", vehicle: "🚗 Vehicle", other: "🚶 Other" };
const G2_SOS = { fire: "🔥 Fire", medical: "🚑 Medical", theft: "🚨 Theft", lift: "🛗 Lift stuck", other: "🆘 Other" };
const G2_GP = { owner: ["Waiting for owner", "pending"], approved: ["Approved", "approved"], rejected: ["Not approved", "rejected"], cancelled: ["Cancelled", ""], closed: ["Went out", "approved"], stopped: ["Stopped at gate", "rejected"] };
const g2Day = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const g2Sec = (s) => (s == null ? "–" : s < 60 ? `${s} s` : `${Math.round(s / 60)} min`);
VIEWS.gateReports = async (m) => {
  if (!G2.from) { G2.to = g2Day(Date.now()); G2.from = g2Day(Date.now() - 6 * 864e5); }
  m.innerHTML = `<div class="card"><div class="row" style="gap:10px;flex-wrap:wrap;align-items:flex-end">
      <div><label for="g2F">From</label><input id="g2F" type="date" value="${G2.from}"></div><div><label for="g2T">To ${g2I("Up to 3 months at a time. For a month: choose the 1st and the last day.")}</label><input id="g2T" type="date" value="${G2.to}"></div>
      <button class="btn" onclick="G2.from=g2F.value;G2.to=g2T.value;go('gateReports')">Show</button>
      <button class="btn s" onclick="const d=new Date();G2.from=g2Day(new Date(d.getFullYear(),d.getMonth(),1));G2.to=g2Day(d);go('gateReports')">This month</button>
      <button class="btn s" data-ro="ok" onclick="g2Xlsx()">⬇️ Excel (all sheets)</button></div>
    <div class="bdchips" role="tablist" style="margin-top:10px">${[["entries", "📜 Entries"], ["parcels", "📦 Parcels"], ["gatepasses", "📤 Gatepasses"], ["sos", "🆘 SOS & incidents"], ["utility", "💧 Tankers & vehicles"]].map(([k, l]) => `<button role="tab" aria-selected="${G2.tab === k}" class="${G2.tab === k ? "on" : ""}" onclick="G2.tab='${k}';g2Draw()">${l}</button>`).join("")}</div></div>
    <div id="g2Out"><div class="card muted">Loading…</div></div>`;
  G2.rep = await q(sb.rpc("gate_admin_report", { p_from: G2.from, p_to: G2.to })); g2Draw();
};
function g2Draw() {
  const r = G2.rep, el = document.getElementById("g2Out"); if (!r || !el) return;
  document.querySelectorAll(".bdchips button").forEach((b) => { const on = b.getAttribute("onclick").includes(`'${G2.tab}'`); b.classList.toggle("on", on); b.setAttribute("aria-selected", on); });
  const E2 = r.entries, vac = E2.filter((x) => x.vacant), wrong = E2.filter((x) => x.wrong), night = E2.filter((x) => x.night), off = E2.filter((x) => x.offline);
  if (G2.tab === "entries") el.innerHTML = `<div class="achero">${[["Entries", E2.length], ["Flat answered in (avg)", g2Sec(r.resp?.avg)], ["90% answered within", g2Sec(r.resp?.p90)], ["Not answered (expired)", r.resp?.expired ?? 0],
        ["Visits to empty flats", vac.length], ["Wrong entries reported", wrong.length], ["Night deliveries asked", night.length], ["Entered offline", off.length]].map(([l, v]) => `<div class="card"><div class="muted" style="font-size:12px">${l}</div><div style="font-size:22px;font-weight:800">${v}</div></div>`).join("")}</div>
    <div class="card"><h3>By type</h3><div class="row" style="gap:16px;flex-wrap:wrap">${Object.entries(r.by_kind || {}).map(([k, n]) => `<div><div class="muted" style="font-size:12px">${G2_KIND[k] || k}</div><b style="font-size:20px">${n}</b></div>`).join("")}</div></div>
    ${wrong.length ? `<div class="card" style="border:2px solid #dc2626"><h3>⚠️ Wrong entries reported by residents</h3><table class="btable"><tbody>${wrong.map((x) => `<tr><td>${fmtDateTime(x.at)}</td><td>${esc(x.unit)}</td><td>${G2_KIND[x.kind] || x.kind} · ${esc(x.name || x.company || "")}</td><td>${esc(x.wrong.note)} <span class="muted">– ${esc(x.wrong.by || "")}</span></td></tr>`).join("")}</tbody></table></div>` : ""}
    ${vac.length ? `<div class="card"><h3>🏚️ Visits to empty flats ${g2I("Flats marked vacant in Flats & residents. Check these visits.")}</h3><table class="btable"><tbody>${vac.map((x) => `<tr><td>${fmtDateTime(x.at)}</td><td>${esc(x.unit)}</td><td>${G2_KIND[x.kind] || x.kind} · ${esc(x.name || x.company || "")}</td><td>${esc(x.decided_name || "")}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <div class="card"><h3>All entries</h3><table class="btable"><thead><tr><th>Time</th><th>Type</th><th>Visitor</th><th>Flat</th><th>Status</th><th>Answered in ${g2I("Time from the guard's request to the flat's answer in the app. 📞 = the guard called the flat.")}</th><th>Allowed by</th></tr></thead><tbody>
      ${E2.slice(0, 800).map((x) => `<tr><td>${fmtDateTime(x.at)}</td><td>${G2_KIND[x.kind] || x.kind}${x.group_size ? ` (${x.group_size})` : ""}${x.night ? " 🌙" : ""}${x.offline ? " 📶" : ""}</td><td>${esc(x.name || "")} ${esc(x.company || "")}${x.vehicle ? `<div class="muted">🚗 ${esc(x.vehicle)}</div>` : ""}</td><td>${esc(x.unit)}${x.vacant ? ' <span class="chip pending">empty</span>' : ""}</td>
        <td><span class="chip">${esc(x.status)}</span>${x.wrong ? ' <span class="chip rejected">⚠️</span>' : ""}</td><td>${g2Sec(x.resp_sec)}${x.call ? " 📞" : ""}</td><td>${esc(x.decided_name || x.via || "")}</td></tr>`).join("")}</tbody></table>${E2.length > 800 ? `<p class="muted">Showing 800 of ${E2.length}; Excel has all.</p>` : ""}</div>`;
  if (G2.tab === "parcels") el.innerHTML = `<div class="card"><h3>📦 Parcels (${r.parcels.length}) · waiting: ${r.parcels.filter((p) => p.status === "waiting").length}</h3><table class="btable"><thead><tr><th>Kept</th><th>Flat</th><th>From</th><th>Status</th><th>Collected by</th><th>Guard</th></tr></thead><tbody>
      ${r.parcels.map((p) => `<tr><td>${fmtDateTime(p.created_at)}</td><td>${esc(p.block)}-${esc(p.flat)}</td><td>${esc(p.company || "")}${p.count > 1 ? " ×" + p.count : ""}</td><td><span class="chip ${p.status === "waiting" ? "pending" : "approved"}">${esc(p.status)}</span>${p.reminded_at ? ' <span class="muted">reminded</span>' : ""}</td><td>${esc(p.collected_by || "")}${p.collected_at ? `<div class="muted">${fmtDateTime(p.collected_at)}</div>` : ""}</td><td>${esc(p.guard_name || "")}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">None</td></tr>`}</tbody></table></div>`;
  if (G2.tab === "gatepasses") el.innerHTML = `<div class="card"><h3>📤 Material gatepasses (${r.gatepasses.length})</h3><table class="btable"><thead><tr><th>No.</th><th>Flat</th><th>Items</th><th>Date</th><th>Carried by</th><th>Status</th><th>Checked</th><th></th></tr></thead><tbody>
      ${r.gatepasses.map((g) => `<tr><td class="mono" style="font-size:12px">${esc(g.no)}</td><td>${esc(g.block)}-${esc(g.flat)}<div class="muted">${esc(g.by_name || "")} (${esc(g.by_role || "")})</div></td><td>${esc(g.items)}</td><td>${esc(g.carry_on)}</td><td>${esc(g.carrier || "Family")}</td>
        <td><span class="chip ${(G2_GP[g.status] || ["", ""])[1]}">${(G2_GP[g.status] || [g.status])[0]}</span>${g.reason ? `<div class="muted">${esc(g.reason)}</div>` : ""}</td><td>${g.checked_at ? fmtDateTime(g.checked_at) + " · " + esc(g.guard_name || "") : "–"}${g.guard_note ? `<div class="muted">${esc(g.guard_note)}</div>` : ""}</td>
        <td>${g.status === "owner" ? `<button class="btn s xs" onclick="g2GpDecide('${g.id}',true)">✅ Approve</button> <button class="btn s xs" onclick="g2GpDecide('${g.id}',false)">✖</button>` : ""}</td></tr>`).join("") || `<tr><td colspan="8" class="muted">None</td></tr>`}</tbody></table></div>`;
  if (G2.tab === "sos") el.innerHTML = `<div class="card"><h3>🆘 SOS & incidents (${r.sos.length})</h3><table class="btable"><thead><tr><th>Time</th><th>Flat</th><th>Type</th><th>Raised by</th><th>Guard saw it in</th><th>Closed / what happened</th></tr></thead><tbody>
      ${r.sos.map((s) => `<tr><td>${fmtDateTime(s.created_at)}</td><td>${esc(s.block)}-${esc(s.flat)}</td><td>${G2_SOS[s.kind]}${s.place ? `<div class="muted">${esc(s.place)}</div>` : ""}</td><td>${esc(s.raised_by || "")}${s.note ? `<div class="muted">${esc(s.note)}</div>` : ""}</td>
        <td>${s.ack_at ? g2Sec(Math.round((new Date(s.ack_at) - new Date(s.created_at)) / 1000)) + " · " + esc(s.ack_by || "") : '<span class="chip rejected">not yet</span>'}</td><td>${s.closed_at ? esc(s.close_note || "") + ` <span class="muted">– ${esc(s.closed_by || "")}</span>` : '<span class="chip pending">open</span>'}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">None</td></tr>`}</tbody></table></div>
    <div class="card"><h3>🧒 Child exit alerts (${r.children.length})</h3><table class="btable"><tbody>${r.children.map((c) => `<tr><td>${fmtDateTime(c.at)}</td><td>${esc(c.block)}-${esc(c.flat)}</td><td>${esc(c.name)}</td><td>${esc(c.note || "")}</td><td>${esc(c.guard_name || "")}</td></tr>`).join("") || `<tr><td class="muted">None</td></tr>`}</tbody></table></div>`;
  if (G2.tab === "utility") el.innerHTML = `<div class="achero"><div class="card"><div class="muted" style="font-size:12px">Water tanker litres ${g2I("Litres written by the guard when the tanker came in. Compare with the water plant readings and the vendor's bill.")}</div><div style="font-size:22px;font-weight:800">${Number(r.tanker_litres || 0).toLocaleString("en-IN")} L</div></div>
      <div class="card"><div class="muted" style="font-size:12px">Tankers</div><div style="font-size:22px;font-weight:800">${r.utility.filter((u) => u.kind === "tanker").length}</div></div><div class="card"><div class="muted" style="font-size:12px">Garbage / supply / other</div><div style="font-size:22px;font-weight:800">${r.utility.filter((u) => u.kind !== "tanker").length}</div></div></div>
    <div class="card"><table class="btable"><thead><tr><th>In</th><th>Out</th><th>Type</th><th>Vehicle</th><th>Vendor</th><th>Litres / qty</th><th>Guard</th></tr></thead><tbody>
      ${r.utility.map((u) => `<tr><td>${fmtDateTime(u.in_at)}</td><td>${u.out_at ? fmtTime(u.out_at) : '<span class="chip pending">inside</span>'}</td><td>${esc(u.kind)}</td><td>${esc(u.vehicle || "")}</td><td>${esc(u.vendor || "")}</td><td>${u.litres ? Number(u.litres).toLocaleString("en-IN") + " L" : esc(u.qty || "")}</td><td>${esc(u.guard_name || "")}</td></tr>`).join("") || `<tr><td colspan="7" class="muted">None</td></tr>`}</tbody></table></div>`;
  tidy(el);
}
async function g2GpDecide(id, okk) {
  let reason = null; if (!okk) { reason = prompt("Reason for not approving (the flat sees it)"); if (!reason || reason.trim().length < 5) return; }
  await q(sb.rpc("gate_gp_decide", { p_id: id, p_ok: okk, p_reason: reason })); toast("Saved ✓"); go("gateReports");
}
async function g2Xlsx() {
  const r = G2.rep; if (!r) return; await loadXlsx?.();
  const wb = XLSX.utils.book_new(), add = (n, rows) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), n);
  add("Entries", [["Time", "Type", "Name", "Company", "Mobile", "Vehicle", "Flat", "Status", "Answered in (s)", "Called", "Allowed by", "In", "Out", "Group size", "Night", "Offline", "Empty flat", "Wrong entry"],
    ...r.entries.map((x) => [fmtDateTime(x.at), (G2_KIND[x.kind] || x.kind).replace(/^\S+ /, ""), x.name || "", x.company || "", x.mobile || "", x.vehicle || "", x.unit, x.status, x.resp_sec ?? "", x.call ? "Yes" : "", x.decided_name || x.via || "",
      x.in_at ? fmtDateTime(x.in_at) : "", x.out_at ? fmtDateTime(x.out_at) : "", x.group_size || "", x.night ? "Yes" : "", x.offline ? "Yes" : "", x.vacant ? "Yes" : "", x.wrong?.note || ""])]);
  add("Parcels", [["Kept", "Flat", "From", "Count", "Status", "Collected by", "Collected at", "Guard"], ...r.parcels.map((p) => [fmtDateTime(p.created_at), `${p.block}-${p.flat}`, p.company || "", p.count, p.status, p.collected_by || "", p.collected_at ? fmtDateTime(p.collected_at) : "", p.guard_name || ""])]);
  add("Gatepasses", [["No.", "Flat", "By", "Items", "Date", "Carried by", "Status", "Checked", "Guard note"], ...r.gatepasses.map((g) => [g.no, `${g.block}-${g.flat}`, g.by_name || "", g.items, g.carry_on, g.carrier || "", g.status, g.checked_at ? fmtDateTime(g.checked_at) : "", g.guard_note || ""])]);
  add("SOS", [["Time", "Flat", "Type", "Raised by", "Place", "Note", "Seen by", "Seen at", "Closed", "What happened"], ...r.sos.map((s) => [fmtDateTime(s.created_at), `${s.block}-${s.flat}`, s.kind, s.raised_by || "", s.place || "", s.note || "", s.ack_by || "", s.ack_at ? fmtDateTime(s.ack_at) : "", s.closed_at ? fmtDateTime(s.closed_at) : "", s.close_note || ""])]);
  add("Utility vehicles", [["In", "Out", "Type", "Vehicle", "Vendor", "Litres", "Qty", "Guard"], ...r.utility.map((u) => [fmtDateTime(u.in_at), u.out_at ? fmtDateTime(u.out_at) : "", u.kind, u.vehicle || "", u.vendor || "", u.litres || "", u.qty || "", u.guard_name || ""])]);
  XLSX.writeFile(wb, `Gate_report_${G2.from}_to_${G2.to}.xlsx`);
}
// ---------- go-live rules (super admin) ----------
VIEWS.gateRules2 = async (m) => {
  const c = await q(sb.from("gate_config").select("*").eq("id", 1).single()), K = ["guest", "delivery", "cab", "help", "group", "vehicle"];
  const sel = (id, v) => `<select id="${id}">${[["required", "Required"], ["optional", "Optional"], ["off", "Off"]].map(([k, l]) => `<option value="${k}" ${v === k ? "selected" : ""}>${l}</option>`).join("")}</select>`;
  m.innerHTML = `<div class="card bdform"><h3 style="margin-top:0">🚦 Entry rules per type ${g2I("Photo: whether the guard must take a photo. Overstay: after how many minutes inside the guard and the flat get an alert.")}</h3><p class="muted"><span class="req">*</span> = required</p>
    <table class="btable"><thead><tr><th>Type</th><th>Photo</th><th>Overstay alert after (minutes) ${g2R()}</th></tr></thead><tbody>
      ${K.map((k) => `<tr><td>${G2_KIND[k]}</td><td data-f>${sel("g2P_" + k, c.photo_rules?.[k] || "optional")}</td><td data-f><input id="g2O_${k}" type="number" min="5" max="1440" value="${c.overstay_min?.[k] ?? 60}" style="max-width:120px"></td></tr>`).join("")}</tbody></table>
    <div class="grid2"><div data-f><label for="g2Cs">Show "📞 Call flat" after (seconds) ${g2R()} ${g2I("If nobody in the flat answers in the app within this time, the guard sees the call button. The phone dials; only the last 4 digits show on screen.")}</label><input id="g2Cs" type="number" min="15" max="600" value="${c.call_after_sec}"></div>
      <div data-f><label for="g2Pr">Remind the flat about a parcel after (hours) ${g2R()}</label><input id="g2Pr" type="number" min="1" max="240" value="${c.parcel_remind_hours}"></div>
      <div data-f><label class="chk" style="margin-top:22px"><input type="checkbox" id="g2Nb" ${c.night_block ? "checked" : ""}> 🌙 Night rule for deliveries ${g2I("Chairman's decision 25-Dec: no delivery entry 00:00–06:00 unless the flat approves live (app or call). Delivery passes do not work at night.")}</label></div>
      <div class="row" style="gap:8px"><div data-f><label for="g2Nf">From</label><input id="g2Nf" type="time" value="${String(c.night_from).slice(0, 5)}"></div><div data-f><label for="g2Nt">To</label><input id="g2Nt" type="time" value="${String(c.night_to).slice(0, 5)}"></div></div>
      <div data-f><label for="g2Pf">Pilot flats ${g2I("Committee members' own flats are always in the pilot (25-Dec decision). Write flats like E-903.")}</label><input id="g2Pf" value="${esc((c.pilot_flats || []).join(", "))}"></div>
      <div data-f><label class="chk" style="margin-top:22px"><input type="checkbox" id="g2Ge" ${c.guards_enabled ? "checked" : ""}> Guards see the Gate screen</label></div></div>
    <div id="g2Top"></div><button class="btn" id="g2Go">💾 Save rules</button></div>`;
  document.getElementById("g2Go").onclick = async () => {
    const v = (id) => document.getElementById(id).value;
    const p = { photo_rules: Object.fromEntries(K.map((k) => [k, v("g2P_" + k)])), overstay_min: Object.fromEntries(K.map((k) => [k, Number(v("g2O_" + k))])), call_after_sec: Number(v("g2Cs")), parcel_remind_hours: Number(v("g2Pr")),
      night_block: document.getElementById("g2Nb").checked, night_from: v("g2Nf"), night_to: v("g2Nt"), guards_enabled: document.getElementById("g2Ge").checked, pilot_flats: v("g2Pf").split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean) };
    ["g2Cs", "g2Pr", "g2Pf", ...K.map((k) => "g2O_" + k)].forEach((x) => bdErr(x, ""));
    const { error } = await sb.rpc("gate_settings2", { p });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr(x.f.startsWith("over_") ? "g2O_" + x.f.slice(5) : { call_after_sec: "g2Cs", parcel_remind_hours: "g2Pr", pilot_flats: "g2Pf" }[x.f] || "g2Cs", x.m)); return bdTop("g2Top", fe.length); } return toast(friendly(error), "err"); }
    toast("Saved ✓"); go("gateRules2");
  };
};
