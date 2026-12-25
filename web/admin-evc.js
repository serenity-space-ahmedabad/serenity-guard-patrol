// Serenity Society Management — EV charging (admin): live dashboard, applications & approval, settings & policy
const EVA = { block: "", status: "", vt: "", kw: "", supply: "", from: "", to: "", data: null, at: 0, poll: null };
const evaKey = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
async function evaLoad(force) {
  if (force || !EVA.data || Date.now() - EVA.at > 15000) { EVA.data = await q(sb.rpc("evc_admin_home")); EVA.at = Date.now(); }
  return EVA.data;
}
const evaDay = (d) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
// a charger draws power if it is already installed (and not withdrawn / rejected) or the committee approved it
const evaConnected = (r) => r.status === "approved" || (r.request_type === "existing" && ["submitted", "changes"].includes(r.status));
function evaFiltered(rows) {
  return rows.filter((r) => (!EVA.block || r.block === EVA.block) && (!EVA.status || r.status === EVA.status) && (!EVA.vt || r.vehicle_type === EVA.vt)
    && (!EVA.kw || EVCH.kwBand(Number(r.kw)) === EVA.kw) && (!EVA.supply || r.supply === EVA.supply)
    && (!EVA.from || evaDay(r.created_at) >= EVA.from) && (!EVA.to || evaDay(r.created_at) <= EVA.to));
}
function evaFilters(view) {
  const o = (id, k, opts) => `<div><label>${id}</label><select onchange="EVA.${k}=this.value;go('${view}')"><option value="">All</option>${opts.map(([v, l]) => `<option value="${v}" ${EVA[k] === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
  const blocks = "ABCDEFGHI".split("");
  return `<div class="card"><div class="row">
    ${o("Block", "block", blocks.map((b) => [b, b]))}
    ${o("Status", "status", Object.entries(EVCH.ST).map(([k, [l]]) => [k, l]))}
    ${o("Vehicle", "vt", Object.entries(EVCH.VT))}
    ${o("Charger kW", "kw", [["≤3.3", "Up to 3.3 kW"], ["3.3–7.4", "3.3 – 7.4 kW"], ["7.4–11", "7.4 – 11 kW"]])}
    ${o("Supply", "supply", Object.entries(EVCH.SUP))}
    <div><label>Submitted from</label><input type="date" value="${EVA.from}" onchange="EVA.from=this.value;go('${view}')"></div>
    <div><label>to</label><input type="date" value="${EVA.to}" onchange="EVA.to=this.value;go('${view}')"></div>
    <button class="btn s" data-ro="ok" onclick="Object.assign(EVA,{block:'',status:'',vt:'',kw:'',supply:'',from:'',to:''});go('${view}')">Clear</button>
    <button class="btn s" data-ro="ok" onclick="evaLoad(true).then(()=>go('${view}'))">↻ Refresh</button>
    <span class="muted" style="align-self:center">Live · updated ${fmtDateTime(EVA.data?.server_now || new Date())}</span></div></div>`;
}
function evaLive(view) {   // keep the page current while it is open
  clearInterval(EVA.poll);
  EVA.poll = setInterval(async () => { if (tab !== view || document.hidden || document.querySelector(".modal")) return; const before = JSON.stringify(EVA.data?.chargers); await evaLoad(true); if (JSON.stringify(EVA.data.chargers) !== before) go(view); }, 60000);
}
const evaKw = (n) => `${(Math.round(n * 10) / 10).toLocaleString("en-IN")} kW`;
const evaU = (n) => Math.round(n).toLocaleString("en-IN");

// ---------- dashboard ----------
VIEWS.evcDash = async (m) => {
  const d = await evaLoad(), all = d.chargers, rows = evaFiltered(all), con = rows.filter(evaConnected);
  const pend = rows.filter((r) => r.status === "submitted").length, back = rows.filter((r) => r.status === "changes").length;
  const kw = con.reduce((a, r) => a + Number(r.kw), 0), est = con.reduce((a, r) => a + Number(r.est_kwh), 0);
  const common = con.filter((r) => r.supply === "common"), unsafe = con.filter((r) => !(r.rccb && r.earthing && r.dedicated_circuit));
  const byBlock = "ABCDEFGHI".split("").map((b) => { const x = rows.filter((r) => r.block === b), c = x.filter(evaConnected);
    return { b, forms: x.length, appr: x.filter((r) => r.status === "approved").length, pend: x.filter((r) => r.status === "submitted").length, n: c.length, kw: c.reduce((a, r) => a + Number(r.kw), 0), est: c.reduce((a, r) => a + Number(r.est_kwh), 0) }; });
  const grp = (key, labels) => Object.entries(labels).map(([k, l]) => { const c = con.filter((r) => r[key] === k); return `<tr><td>${l}</td><td style="text-align:right">${c.length}</td><td style="text-align:right">${evaKw(c.reduce((a, r) => a + Number(r.kw), 0))}</td><td style="text-align:right">${evaU(c.reduce((a, r) => a + Number(r.est_kwh), 0))}</td></tr>`; }).join("");
  const maxKw = Math.max(1, ...byBlock.map((x) => x.kw));
  const capKw = 20 * 9, apprN = rows.filter((r) => r.status === "approved").length, safeN = con.filter((r) => r.rccb && r.earthing && r.dedicated_circuit).length;
  m.innerHTML = `${evaFilters("evcDash")}
    <div class="uix-row">
      ${UIX.gauge({ title: "Connected load", icon: "⚡", value: kw, max: capKw, text: `${Math.round(kw * 10) / 10}`, sub: `kW of ${capKw} kW*`, tone: kw > capKw * 0.8 ? "warn" : "cool", foot: "*suggested cap 20 kW × 9 blocks" })}
      ${UIX.gauge({ title: "Est. power use", icon: "🔋", value: est, max: Math.max(est, kw * 24 * 30) || 1, text: evaU(est), sub: "units / month", tone: "cool", foot: `${con.length} chargers connected` })}
      ${UIX.gauge({ title: "Approved", icon: "✅", value: apprN, max: rows.length || 1, text: `${apprN}/${rows.length}`, sub: "forms", tone: "good", foot: `${pend} waiting · ${back} sent back` })}
      ${UIX.gauge({ title: "Safety complete", icon: "🛡️", value: safeN, max: con.length || 1, text: `${con.length ? Math.round((safeN / con.length) * 100) : 0}%`, sub: "RCCB · earthing · circuit", tone: safeN < con.length ? "warn" : "good", foot: `${common.length} on common supply` })}
    </div>
    <div class="kpis"><div class="kpi"><div class="v">${rows.length}</div><div class="l">Forms</div></div>
      <div class="kpi kg"><div class="v">${con.length}</div><div class="l">Chargers connected</div></div>
      <div class="kpi"><div class="v">${evaKw(kw)}</div><div class="l">Connected load</div></div>
      <div class="kpi"><div class="v">${evaU(est)}</div><div class="l">Est. units / month</div></div>
      <div class="kpi ${pend ? "ka" : ""}" style="cursor:pointer" onclick="EVA.status='submitted';go('evcApps')"><div class="v">${pend}</div><div class="l">Waiting for decision</div></div>
      <div class="kpi ${back ? "ka" : ""}"><div class="v">${back}</div><div class="l">Sent back to resident</div></div>
      <div class="kpi ${common.length ? "kr" : ""}"><div class="v">${common.length}</div><div class="l">On common supply</div></div>
      <div class="kpi ${unsafe.length ? "kr" : ""}"><div class="v">${unsafe.length}</div><div class="l">Missing a safety item</div></div></div>
    <div class="card"><h3>🏢 By block</h3><table class="btable"><thead><tr><th>Block</th><th style="text-align:right">Forms</th><th style="text-align:right">Approved</th><th style="text-align:right">Waiting</th><th style="text-align:right">Connected</th><th style="text-align:right">Connected load</th><th style="text-align:right">Est. units / month</th><th></th></tr></thead><tbody>
      ${byBlock.map((x) => `<tr><td><b>${x.b}</b></td><td style="text-align:right">${x.forms}</td><td style="text-align:right">${x.appr}</td><td style="text-align:right">${x.pend || ""}</td><td style="text-align:right">${x.n}</td><td style="text-align:right">${evaKw(x.kw)}</td><td style="text-align:right">${evaU(x.est)}</td>
        <td style="min-width:90px"><div style="height:8px;border-radius:8px;background:#e2e8f0"><i style="display:block;height:100%;width:${(x.kw / maxKw) * 100}%;border-radius:8px;background:#059669"></i></div></td></tr>`).join("")}
      <tr style="font-weight:700"><td>Total</td><td style="text-align:right">${rows.length}</td><td style="text-align:right">${byBlock.reduce((a, x) => a + x.appr, 0)}</td><td style="text-align:right">${pend}</td><td style="text-align:right">${con.length}</td><td style="text-align:right">${evaKw(kw)}</td><td style="text-align:right">${evaU(est)}</td><td></td></tr></tbody></table>
      <p class="muted" style="margin:8px 0 0">Connected = approved, or already installed and declared (still waiting or sent back). Estimated units use the resident's own monthly figure, else kW × usual charging hours × 30 days (default ${Number(d.cfg.default_hours)} h when hours are not given) – an upper estimate.</p></div>
    <div class="grid2" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
      <div class="card"><h3>🚗 By vehicle type</h3><table><thead><tr><th>Type</th><th style="text-align:right">Chargers</th><th style="text-align:right">Load</th><th style="text-align:right">Units/month</th></tr></thead><tbody>${grp("vehicle_type", EVCH.VT)}</tbody></table></div>
      <div class="card"><h3>🔌 By supply source</h3><table><thead><tr><th>Supply</th><th style="text-align:right">Chargers</th><th style="text-align:right">Load</th><th style="text-align:right">Units/month</th></tr></thead><tbody>${grp("supply", EVCH.SUP)}</tbody></table></div>
      <div class="card"><h3>⚡ By charger size</h3><table><thead><tr><th>Rating</th><th style="text-align:right">Chargers</th><th style="text-align:right">Load</th><th style="text-align:right">Units/month</th></tr></thead><tbody>${["≤3.3", "3.3–7.4", "7.4–11"].map((b) => { const c = con.filter((r) => EVCH.kwBand(Number(r.kw)) === b); return `<tr><td>${b} kW</td><td style="text-align:right">${c.length}</td><td style="text-align:right">${evaKw(c.reduce((a, r) => a + Number(r.kw), 0))}</td><td style="text-align:right">${evaU(c.reduce((a, r) => a + Number(r.est_kwh), 0))}</td></tr>`; }).join("")}</tbody></table></div></div>
    ${common.length || unsafe.length ? `<div class="card"><h3>⚠️ Needs attention</h3>${[...new Set([...common, ...unsafe])].map((r) => `<div style="margin:6px 0"><a href="#" onclick="evaOpen('${r.id}');return false"><b>${esc(r.block)}-${esc(r.flat)}</b> #${r.app_no}</a> · ${r.supply === "common" ? '<span class="chip rejected">Common supply</span> ' : ""}${!(r.rccb && r.earthing && r.dedicated_circuit) ? `<span class="chip due">Missing: ${[!r.rccb && "RCCB", !r.earthing && "earthing", !r.dedicated_circuit && "dedicated circuit"].filter(Boolean).join(", ")}</span>` : ""}</div>`).join("")}</div>` : ""}`;
  evaLive("evcDash");
};

// ---------- applications ----------
VIEWS.evcApps = async (m) => {
  const d = await evaLoad(), rows = evaFiltered(d.chargers);
  const safe = (r) => `${r.rccb ? "✅" : "❌"}${r.earthing ? "✅" : "❌"}${r.dedicated_circuit ? "✅" : "❌"}`;
  m.innerHTML = `${evaFilters("evcApps")}
    <div class="card"><div class="ghead" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><h3>📋 Applications (${rows.length})</h3><button class="btn s xs" data-ro="ok" onclick="evaCsv()">⬇ CSV</button></div>
    ${rows.length ? `<table class="btable"><thead><tr><th>#</th><th>Flat</th><th>Applicant</th><th>Type</th><th>Vehicle</th><th>Charger</th><th>Supply</th><th>RCCB · Earth · Circuit</th><th>Est. units</th><th>Submitted</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${r.app_no}<div class="muted mono">${esc(r.inward_no || "")}</div>${r.outward_no ? `<div class="muted mono">${esc(r.outward_no)}</div>` : ""}</td><td><b>${esc(r.block)}-${esc(r.flat)}</b></td><td>${esc(r.applicant_name || "")}<div class="muted">${esc(EVCH.OCC[r.occupant])}</div></td><td>${esc(EVCH.REQ[r.request_type])}${r.installed_on ? `<div class="muted">since ${fmtDate(r.installed_on)}</div>` : ""}</td>
        <td>${esc(EVCH.VT[r.vehicle_type])}<div class="muted">${esc(r.vehicle_model)}${r.vehicle_no ? ` · ${esc(r.vehicle_no)}` : ""}</div></td><td>${Number(r.kw)} kW<div class="muted">${esc(EVCH.CT[r.charger_type])}</div></td>
        <td>${r.supply === "common" ? '<span class="chip rejected">Common</span>' : esc(EVCH.SUP[r.supply])}</td><td>${safe(r)}</td><td>${evaU(r.est_kwh)}</td><td>${fmtDate(r.created_at)}</td>
        <td><span class="chip ${EVCH.ST[r.status][1]}">${EVCH.ST[r.status][0]}</span></td><td><button class="btn s xs" data-ro="ok" onclick="evaOpen('${r.id}')">Open</button></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No forms match these filters.</div>`}</div>`;
  evaLive("evcApps");
};
function evaCsv() {
  const rows = evaFiltered(EVA.data.chargers);
  csv(`ev-chargers-${evaKey()}.csv`, [["Form", "Inward No.", "Outward No.", "Block", "Flat", "Applicant", "Mobile", "Owner/Tenant", "Request", "Vehicle type", "Vehicle", "Reg no", "Charger type", "kW", "Supply", "Installer", "Installed on",
    "Charging from", "to", "Monthly units (resident)", "Est units/month", "RCCB", "Earthing", "Dedicated circuit", "Inspection charge", "Status", "Committee note", "Submitted", "Decided"],
    ...rows.map((r) => [r.app_no, r.inward_no || "", r.outward_no || "", r.block, r.flat, r.applicant_name, r.mobile, EVCH.OCC[r.occupant], EVCH.REQ[r.request_type], EVCH.VT[r.vehicle_type], r.vehicle_model, r.vehicle_no, EVCH.CT[r.charger_type], r.kw,
      EVCH.SUP[r.supply], r.installer, r.installed_on, r.charge_from, r.charge_to, r.monthly_units, r.est_kwh, r.rccb ? "Yes" : "No", r.earthing ? "Yes" : "No", r.dedicated_circuit ? "Yes" : "No",
      r.inspection_fee, EVCH.ST[r.status][0], r.committee_note, fmtDateTime(r.created_at), r.decided_at ? fmtDateTime(r.decided_at) : ""])]);
}
async function evaOpen(id) {
  const r = EVA.data.chargers.find((x) => x.id === id); if (!r) return;
  const row = (l, v) => `<tr><td class="muted" style="width:42%">${l}</td><td>${v}</td></tr>`;
  const ed = canEditMod("evc") && r.status === "submitted";
  const el = modal(`<h3 style="margin-top:0">🔌 Form #${r.app_no} · ${esc(r.block)}-${esc(r.flat)} <span class="chip ${EVCH.ST[r.status][1]}">${EVCH.ST[r.status][0]}</span></h3>
    <table>${row("Inward / outward", `<span class="mono">${esc(r.inward_no || "–")}</span>${r.outward_no ? ` · <span class="mono">${esc(r.outward_no)}</span>` : ""}`)}
      ${row("Applicant", `${esc(r.applicant_name || "")} ${r.mobile ? `· ${esc(r.mobile)}${phShow("evc", r.id, r.applicant_name, "super")}` : ""} (${esc(EVCH.OCC[r.occupant])})`)}
      ${row("Form type", esc(EVCH.REQ[r.request_type]) + (r.installed_on ? ` – installed ${fmtDate(r.installed_on)}` : ""))}
      ${row("Vehicle", `${esc(EVCH.VT[r.vehicle_type])} · ${esc(r.vehicle_model)}${r.vehicle_no ? ` · ${esc(r.vehicle_no)}` : ""}`)}
      ${row("Charger", `${esc(EVCH.CT[r.charger_type])} · <b>${Number(r.kw)} kW</b>`)}
      ${row("Supply", r.supply === "common" ? '<span class="chip rejected">Common supply – not allowed by policy</span>' : esc(EVCH.SUP[r.supply]))}
      ${row("Installer", esc(r.installer || "–"))}
      ${row("Usual charging", esc(EVCH.hrs(r) || "not given"))}
      ${row("Units / month", `${r.monthly_units != null ? `${evaU(r.monthly_units)} (resident)` : `≈ ${evaU(r.est_kwh)} (estimate)`}`)}
      ${row("Safety", `${r.rccb ? "✅" : "❌"} RCCB/RCD · ${r.earthing ? "✅" : "❌"} earthing · ${r.dedicated_circuit ? "✅" : "❌"} dedicated circuit`)}
      ${row("Inspection charge", `₹${Number(r.inspection_fee).toFixed(2)}`)}
      ${row("Undertaking", `Accepted ${fmtDateTime(r.undertaking_at)} (policy v${r.policy_version})`)}
      ${r.committee_note ? row("Committee note", esc(r.committee_note)) : ""}</table>
    <div id="evaPh" style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0">${r.photos.map((p) => `<span data-eph="${esc(p)}" style="width:96px;height:96px;border-radius:10px;background:#f1f5f9;display:inline-block"></span>`).join("")}</div>
    <details><summary class="muted">History</summary>${(r.log || []).map((l) => `<div class="muted" style="font-size:13px">${fmtDateTime(l.at)} · ${esc(l.action)} · ${esc(l.by_name || "")}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</details>
    ${ed ? `<label style="margin-top:12px">Note to the resident (needed to send back or reject)</label><textarea id="evaNote" rows="3" style="width:100%"></textarea>
      <div class="row" style="margin-top:10px"><button class="btn g" onclick="evaDecide('${r.id}','approved',this)">✅ Approve</button><button class="btn s" onclick="evaDecide('${r.id}','changes',this)">↩ Send back for changes</button><button class="btn d" onclick="evaDecide('${r.id}','rejected',this)">✖ Reject</button><span class="sp" style="flex:1"></span><button class="btn s" data-ro="ok" onclick="evaPrint('${r.id}')">🖨️ Print / PDF</button><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`
      : `<div class="row" style="margin-top:12px"><button class="btn s" data-ro="ok" onclick="evaPrint('${r.id}')">🖨️ Print / PDF</button><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`}`);
  for (const s of el.querySelectorAll("[data-eph]")) {
    const { data } = await sb.storage.from("evc").createSignedUrl(s.dataset.eph, 3600);
    if (data?.signedUrl) s.outerHTML = `<a href="${data.signedUrl}" target="_blank" rel="noopener"><img src="${data.signedUrl}" style="width:96px;height:96px;object-fit:cover;border-radius:10px"></a>`;
  }
}
async function evaPrint(id) { let r = EVA.data?.chargers.find((x) => x.id === id); if (r) r = await phPrint("evc", r); if (r) AppPrint.ev(r); }
async function evaDecide(id, d, btn) {
  const note = document.getElementById("evaNote")?.value.trim() || "";
  if (d !== "approved" && !note) return toast("Please write a note for the resident.", "err");
  if (d === "rejected" && !confirm("Reject this form? The resident will see your note.")) return;
  btn.dataset.t = btn.textContent; btn.disabled = true;
  await q(sb.rpc("evc_decide", { p_id: id, p_decision: d, p_note: note || null }));
  document.querySelector(".modal")?.remove(); toast({ approved: "Approved ✓", changes: "Sent back to the resident", rejected: "Rejected" }[d]);
  await evaLoad(true); go(tab);
}

// ---------- settings & policy ----------
VIEWS.evcSettings = async (m) => {
  const d = await evaLoad(true), c = d.cfg;
  m.innerHTML = `<div class="card"><h3>⚙️ EV charging settings</h3><div class="row">
      <div><label>Charging points per flat</label><input id="esP" type="number" min="1" max="5" value="${c.points_per_flat}" style="width:90px"></div>
      <label style="display:flex;gap:6px;align-items:center;font-size:14px;color:inherit"><input type="checkbox" id="esPC" ${c.points_confirmed ? "checked" : ""}> Confirmed by the committee</label>
      <div><label>Inspection charge (₹)</label><input id="esF" type="number" min="0" step="0.01" value="${Number(c.inspection_fee)}" style="width:110px"></div>
      <div><label>Default charging hours / day (for estimates)</label><input id="esH" type="number" min="0.5" max="24" step="0.5" value="${Number(c.default_hours)}" style="width:110px"></div>
      <button class="btn" onclick="evaSave(this)">Save settings</button></div>
      <p class="muted" style="margin:10px 0 0">Inspection charge is kept at ₹0 for now; it may be charged later based on actual expenses. A new value applies to forms submitted after the change.
        Visible to residents of: <b>${esc((c.pilot_flats || []).join(", "))}</b> (committee-verified flats only).</p></div>
    <div class="card"><h3>📖 EV charging policy <span class="muted" style="font-weight:400">v${c.policy_version} · updated ${fmtDateTime(c.policy_updated_at)}</span></h3>
      <p class="muted" style="margin-top:0">Residents must open the policy before they can submit a form. Saving a changed policy makes it a new version, and residents accept the undertaking again.</p>
      <div class="row" style="margin-bottom:8px"><button class="btn s" data-ro="ok" onclick="evaPrev()">👁 Preview</button><button class="btn" onclick="evaSavePolicy(this)">Save policy</button></div>
      <textarea id="esPol" rows="22" style="width:100%;font-family:ui-monospace,monospace;font-size:13px">${esc(c.policy_md)}</textarea>
      <p class="muted">Formatting: # heading, ## section, - bullet, 1. numbered, **bold**, | table | rows |.</p></div>`;
};
async function evaSave(btn) {
  const p = { points_per_flat: Number(document.getElementById("esP").value), points_confirmed: document.getElementById("esPC").checked,
    inspection_fee: String(document.getElementById("esF").value || 0), default_hours: String(document.getElementById("esH").value || 3) };
  btn.disabled = true; try { await q(sb.rpc("evc_settings", { p })); toast("Saved ✓"); await evaLoad(true); } finally { btn.disabled = false; }
}
function evaPrev() { modal(`<div class="evc-doc">${EVCH.md(document.getElementById("esPol").value)}</div><div class="row" style="margin-top:10px"><button class="btn s" data-ro="ok" onclick="this.closest('.modal').remove()">Close</button></div>`); }
async function evaSavePolicy(btn) {
  if (!confirm("Save the policy? If the text changed, residents will need to accept the undertaking again.")) return;
  btn.disabled = true;
  try { const r = await q(sb.rpc("evc_settings", { p: { policy_md: document.getElementById("esPol").value } })); toast(`Saved – policy v${r.policy_version}`); await evaLoad(true); go("evcSettings"); } finally { btn.disabled = false; }
}
