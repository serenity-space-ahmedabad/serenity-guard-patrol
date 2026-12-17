// Serenity Space — Solar tab for the committee (panel details, evening meter register, daily generation, Excel export)
const SOL_BLOCKS_COLS = "block,sr_no,panel_brand,panel_wp,panel_count,kw_installed,availability,area_served,extra_capacity_text,extra_capacity_kw,maintenance_required,meter_location,active,notes";
const NR_TEXT = { LOCKED: "🔒 Room locked", METER_FAULT: "⚠️ Meter not working", DISPLAY_OFF: "⚫ Display off", OTHER: "❓ Other" };
const SFLAG_TEXT = { LATE: "Late", NOT_READ: "Not read", FIRST: "First reading", LOWER: "Lower than before", HIGH: "Very high", ADMIN: "Entered by committee", CORRECTED: "Corrected", REENTERED: "Re-entered by guard" };
const n2 = (v, d = 2) => (v == null || isNaN(v) ? "" : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: d }));
const monthKey = (iso) => iso.slice(0, 7);
const monthDays = (ym) => { const [y, m] = ym.split("-").map(Number); const n = new Date(y, m, 0).getDate(); return Array.from({ length: n }, (_, i) => `${ym}-${String(i + 1).padStart(2, "0")}`); };
const monthLabel = (ym) => new Date(ym + "-15T12:00:00+05:30").toLocaleString("en-IN", { month: "short", year: "2-digit" }).toUpperCase().replace(" ", "-");
let SOL = { month: null };

// Build the register: readings by block/date, generation = reading − previous reading (any earlier day, like the Excel)
function solarModel(blocks, readings, ym) {
  const days = monthDays(ym), codes = blocks.map((b) => b.block);
  const byBD = {}; readings.forEach((r) => (byBD[r.block + r.reading_date] = r));
  const cell = {}, gen = {}, check = {};
  codes.forEach((b) => {
    const list = readings.filter((r) => r.block === b && r.reading_kwh != null).sort((x, y) => (x.reading_date < y.reading_date ? -1 : 1));
    list.forEach((r, i) => {
      const p = list[i - 1];
      if (!p) return;
      const d = Number(r.reading_kwh) - Number(p.reading_kwh);
      if (d < 0) check[b + r.reading_date] = true; else gen[b + r.reading_date] = { v: +d.toFixed(2), gap: Math.round((new Date(r.reading_date) - new Date(p.reading_date)) / 864e5) };
    });
  });
  days.forEach((d) => codes.forEach((b) => (cell[b + d] = byBD[b + d] || null)));
  const rows = days.map((d) => {
    const g = codes.map((b) => gen[b + d] ? gen[b + d].v : null);
    const anyCheck = codes.some((b) => check[b + d]);
    const have = g.filter((x) => x != null).length;
    const total = have === codes.length ? +g.reduce((a, x) => a + x, 0).toFixed(2) : null;
    const anyData = codes.some((b) => cell[b + d]);
    const status = !anyData ? "" : anyCheck ? "CHECK" : have === codes.length ? "Complete" : "Pending";
    const readsAt = codes.map((b) => cell[b + d]?.read_at).filter(Boolean).sort();
    const who = [...new Set(codes.map((b) => cell[b + d]?.guards?.name || (cell[b + d]?.source === "admin" ? "Committee" : null)).filter(Boolean))];
    const remarks = codes.map((b) => { const c = cell[b + d]; if (!c) return null; const bits = [c.not_read_reason ? `${b}: ${NR_TEXT[c.not_read_reason].slice(2)}` : null, c.remarks && !c.not_read_reason ? `${b}: ${c.remarks}` : null]; return bits.filter(Boolean).join(", ") || null; }).filter(Boolean);
    return { d, g, total, status, anyCheck, time: readsAt.length ? readsAt[readsAt.length - 1] : null, who, remarks };
  });
  const blockTotal = codes.map((b, i) => +rows.reduce((a, r) => a + (r.g[i] || 0), 0).toFixed(2));
  const recordedTotal = +blockTotal.reduce((a, x) => a + x, 0).toFixed(2);
  const daysWithGen = codes.map((b, i) => rows.filter((r) => r.g[i] != null).length);
  return { days, codes, cell, gen, check, rows, blockTotal, recordedTotal, daysWithGen };
}

// load (and keep for 60 s) everything the solar tabs need for the chosen month
async function solarLoad(force) {
  const today = todayISO();
  SOL.month = SOL.month || monthKey(today);
  const ym = SOL.month;
  if (!force && SOL.last && SOL.last.ym === ym && Date.now() - SOL.last.at < 60000) return SOL.last;
  const days = monthDays(ym), from = addDays(days[0], -45), to = days[days.length - 1];
  const [blocks, readings, todayInfo] = await Promise.all([
    q(sb.from("solar_blocks").select(SOL_BLOCKS_COLS).order("sr_no")),
    q(sb.from("solar_readings").select("*, guards(name,code)").gte("reading_date", from).lte("reading_date", to).order("reading_date")),
    sb.rpc("solar_today").then((r) => r.data, () => null),
  ]);
  const act = blocks.filter((b) => b.active !== false);
  SOL.last = { blocks, act, readings, M: solarModel(act, readings, ym), ym, todayInfo, at: Date.now() };
  return SOL.last;
}
const solarRefresh = () => { SOL.last = null; go(tab); };
function solarBar(L, extra = "") {
  return `<div class="row" style="margin-bottom:14px">
      <div><label>Month</label><input type="month" id="smon" value="${L.ym}" max="${monthKey(todayISO())}" onchange="if(this.value){SOL.month=this.value;go(tab)}"></div>
      <button class="btn g" onclick="solarExport()">⬇️ Download Excel</button>
      <button class="btn s" onclick="solarPrint()">🖨️ Print</button>${extra}</div>`;
}

VIEWS.solar = async (m) => {
  const L = await solarLoad(), { act, M, ym, todayInfo } = L, today = todayISO();
  const kwTot = act.reduce((a, b) => a + Number(b.kw_installed || 0), 0);
  const genDays = M.rows.filter((r) => r.total != null);
  const avgDay = genDays.length ? genDays.reduce((a, r) => a + r.total, 0) / genDays.length : null;
  const yieldKw = avgDay != null && kwTot ? avgDay / kwTot : null;
  const tdone = todayInfo ? todayInfo.blocks.filter((b) => b.today).length : 0;
  const checks = M.rows.filter((r) => r.status === "CHECK").length;
  const pending = M.rows.filter((r) => r.status === "Pending" && r.d < today).length;
  m.innerHTML = `${solarBar(L, `<span class="muted">Reading window ${todayInfo ? `${todayInfo.window_start}–${todayInfo.window_end}` : ""} · change in ⚙️ Settings → Solar rules</span>`)}
    <div class="kpis">
      <div class="kpi"><div class="v">${n2(kwTot, 3)}</div><div class="l">kW installed · ${act.reduce((a, b) => a + (b.panel_count || 0), 0)} panels</div></div>
      <div class="kpi kg"><div class="v">${n2(M.recordedTotal, 1)}</div><div class="l">Units generated · ${monthLabel(ym)}</div></div>
      <div class="kpi"><div class="v">${avgDay == null ? "–" : n2(avgDay, 1)}</div><div class="l">Avg units / day (complete days)</div></div>
      <div class="kpi ${yieldKw == null ? "" : yieldKw >= 3.5 ? "kg" : yieldKw >= 2.5 ? "ka" : "kr"}"><div class="v">${yieldKw == null ? "–" : n2(yieldKw, 2)}</div><div class="l">Units per kW per day (normal 3.5–4.5)</div></div>
      <div class="kpi ${tdone === M.codes.length ? "kg" : "ka"}"><div class="v">${tdone}/${M.codes.length}</div><div class="l">Today's readings</div></div>
      <div class="kpi ${checks ? "kr" : ""}" style="cursor:pointer" onclick="go('solarGen')"><div class="v">${checks}</div><div class="l">Days marked CHECK</div></div>
      <div class="kpi ${pending ? "ka" : ""}" style="cursor:pointer" onclick="go('solarReading')"><div class="v">${pending}</div><div class="l">Past days still Pending</div></div>
    </div>
    ${todayInfo && ym === monthKey(today) ? solarTodayCard(todayInfo) : ""}
    <div class="card"><h3>Daily generation – all blocks (units)</h3>${solarChart(M)}
      <p class="help" style="margin-top:8px">More charts in <a href="#" onclick="go('solarCharts');return false">📈 Analysis</a>.</p></div>`;
};
VIEWS.solarCharts = async (m) => {
  const L = await solarLoad();
  m.innerHTML = `${solarBar(L)}<div id="solAna"></div>`;
  await solarAnalysis(document.getElementById("solAna")).catch((e) => { document.getElementById("solAna").innerHTML = `<div class="empty">Charts could not load: ${esc(e.message || e)}</div>`; });
};
VIEWS.solarReading = async (m) => {
  const L = await solarLoad();
  m.innerHTML = `${solarBar(L)}<div class="card"><h3>Meter Reading · ${monthLabel(L.ym)}</h3>
      <p class="help">Evening meter reading (kWh) entered by the guard with a meter photo. Click any cell to see the photo, correct it or fill a missing day.</p>
      ${solarReadingTable(L.M)}</div>`;
};
VIEWS.solarGen = async (m) => {
  const L = await solarLoad();
  m.innerHTML = `${solarBar(L)}<div class="card"><h3>Daily Generation · ${monthLabel(L.ym)}</h3>
      <p class="help">Units = today's reading − previous reading. <b>CHECK</b> = reading went down. Total only when all ${L.M.codes.length} blocks are present.</p>
      ${solarGenTable(L.M, L.act)}</div>`;
};
VIEWS.solarPanels = async (m) => {
  const L = await solarLoad();
  m.innerHTML = `${solarBar(L)}<div class="card"><h3>Solar panel details</h3>${solarPanelTable(L.blocks)}</div>`;
};

function solarTodayCard(ti) {
  return `<div class="card"><h3>Today · ${fmtDate(ti.date + "T12:00:00+05:30")} ${ti.open ? (ti.late ? '<span class="chip missed">Window closed</span>' : '<span class="chip ok">Reading time</span>') : `<span class="chip">Opens ${ti.window_start}</span>`}</h3>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px">${ti.blocks.map((b) => {
      const t = b.today, st = !t ? (ti.late ? "missed" : "due") : t.kwh == null ? "partial" : "completed";
      const gen = t && t.kwh != null && b.prev_kwh != null ? Number(t.kwh) - Number(b.prev_kwh) : null;
      return `<div class="kpi" style="cursor:pointer" onclick="solarCell('${b.block}','${ti.date}')">
        <div style="display:flex;justify-content:space-between"><b style="font-size:20px">${b.block}</b><span class="chip ${st}">${!t ? (ti.late ? "Missing" : "Waiting") : t.kwh == null ? "Not read" : "Done"}</span></div>
        <div style="font-size:18px;font-weight:700;margin-top:4px">${t && t.kwh != null ? n2(t.kwh) : "–"}</div>
        <div class="muted">${gen != null ? `+${n2(gen, 1)} units` : t?.reason ? NR_TEXT[t.reason] : `${b.kw} kW`}</div>
        <div>${flagHtmlS(t?.flags)}</div></div>`;
    }).join("")}</div></div>`;
}
const flagHtmlS = (fl) => (fl || []).filter((f) => f !== "FIRST").map((f) => `<span class="flag ${["LOWER", "HIGH", "NOT_READ"].includes(f) ? "f" : ""}">${SFLAG_TEXT[f] || f}</span>`).join("");

function solarChart(M) {
  const W = 1000, H = 220, pad = 34, n = M.rows.length, bw = (W - pad - 8) / n;
  const vals = M.rows.map((r) => r.total != null ? r.total : r.g.reduce((a, x) => a + (x || 0), 0));
  const max = Math.max(10, ...vals) * 1.1;
  const y = (v) => H - 22 - (v / max) * (H - 40);
  const ticks = [0, max / 2, max].map((v) => `<line x1="${pad}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#e2e8f0"/><text x="${pad - 4}" y="${y(v) + 4}" font-size="11" text-anchor="end" fill="#64748b">${Math.round(v)}</text>`).join("");
  const bars = M.rows.map((r, i) => {
    const v = vals[i]; if (!v && r.status !== "CHECK") return "";
    const c = r.status === "Complete" ? "#16a34a" : r.status === "CHECK" ? "#dc2626" : "#f59e0b";
    return `<rect x="${pad + i * bw + 2}" y="${y(v)}" width="${Math.max(2, bw - 4)}" height="${H - 22 - y(v)}" rx="2" fill="${c}"><title>${fmtDate(r.d + "T12:00:00+05:30")}: ${n2(v, 1)} units (${r.status})</title></rect>`;
  }).join("");
  const labels = M.rows.map((r, i) => (i % 2 === 0 ? `<text x="${pad + i * bw + bw / 2}" y="${H - 6}" font-size="10" text-anchor="middle" fill="#64748b">${+r.d.slice(8)}</text>` : "")).join("");
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${ticks}${bars}${labels}</svg>
    <div class="muted" style="font-size:12px"><span style="color:#16a34a">■</span> Complete (all blocks) &nbsp; <span style="color:#f59e0b">■</span> Pending (some blocks missing – partial sum) &nbsp; <span style="color:#dc2626">■</span> CHECK</div>`;
}

function solarReadingTable(M) {
  const today = todayISO();
  return `<table style="min-width:900px"><thead><tr><th>Date</th>${M.codes.map((b) => `<th class="r">Block ${b}</th>`).join("")}<th>Reading time</th><th>Remarks / Signature</th></tr></thead><tbody>
    ${M.rows.filter((r) => r.d <= today).map((r) => `<tr><td style="white-space:nowrap">${fmtDate(r.d + "T12:00:00+05:30")}</td>${M.codes.map((b) => {
      const c = M.cell[b + r.d];
      const bad = M.check[b + r.d] || (c?.flags || []).some((f) => ["HIGH", "LOWER"].includes(f));
      const txt = !c ? `<span class="muted">–</span>` : c.reading_kwh == null ? `<span class="flag f" title="${esc(NR_TEXT[c.not_read_reason] || "")}">✕</span>` : n2(c.reading_kwh);
      return `<td class="r" style="cursor:pointer;white-space:nowrap;${bad ? "background:#fee2e2;" : c?.source === "admin" ? "background:#e0f2fe;" : ""}" onclick="solarCell('${b}','${r.d}')">${txt}${c?.photo_path && !c.photo_deleted ? `<sup title="meter photo" style="color:#0369a1"> ●</sup>` : ""}</td>`;
    }).join("")}<td>${r.time ? fmtTime(r.time) : ""}</td><td style="font-size:12px">${esc(r.who.join(", "))}${r.remarks.length ? `<div class="muted">${esc(r.remarks.join(" · "))}</div>` : ""}</td></tr>`).join("")}
  </tbody></table><p class="help" style="margin-top:8px"><span style="background:#fee2e2;padding:0 6px">red</span> = check this reading · <span style="background:#e0f2fe;padding:0 6px">blue</span> = entered/corrected by committee · ✕ = guard could not read · <span style="color:#0369a1">●</span> = meter photo</p>`;
}

function solarGenTable(M, act) {
  const today = todayISO();
  const kw = act.map((b) => Number(b.kw_installed));
  return `<table style="min-width:900px"><thead><tr><th>Date</th>${M.codes.map((b) => `<th class="r">Block ${b}</th>`).join("")}<th class="r">Total</th><th>Status</th></tr></thead><tbody>
    ${M.rows.filter((r) => r.d <= today).map((r) => `<tr><td style="white-space:nowrap">${fmtDate(r.d + "T12:00:00+05:30")}</td>${M.codes.map((b, i) => {
      const g = M.gen[b + r.d];
      return `<td class="r">${M.check[b + r.d] ? `<span class="flag f">CHECK</span>` : g ? `${n2(g.v, 1)}${g.gap > 1 ? `<sup class="muted" title="${g.gap} days since last reading"> ${g.gap}d</sup>` : ""}` : ""}</td>`;
    }).join("")}<td class="r"><b>${r.total != null ? n2(r.total, 1) : ""}</b></td><td>${r.status ? `<span class="chip ${r.status === "Complete" ? "ok" : r.status === "CHECK" ? "rejected" : "review"}">${r.status}</span>` : ""}</td></tr>`).join("")}
    <tr style="background:#f1f5f9;font-weight:700"><td>Recorded total</td>${M.blockTotal.map((v) => `<td class="r">${n2(v, 1)}</td>`).join("")}<td class="r">${n2(M.recordedTotal, 1)}</td><td></td></tr>
    <tr class="muted"><td>Units per kW per day</td>${M.blockTotal.map((v, i) => `<td class="r">${M.daysWithGen[i] && kw[i] ? n2(v / M.daysWithGen[i] / kw[i], 2) : ""}</td>`).join("")}<td></td><td></td></tr>
  </tbody></table>`;
}

function solarPanelTable(blocks) {
  const act = blocks.filter((b) => b.active !== false);
  const sum = (k) => act.reduce((a, b) => a + Number(b[k] || 0), 0);
  return `<table style="min-width:900px"><thead><tr><th>Sr</th><th>Block</th><th>Panel name</th><th class="r">Panel Wp</th><th class="r">No. of panels</th><th class="r">kW installed</th>
      <th>Availability</th><th>Area</th><th>Extra capacity feasible</th><th>Maintenance</th><th>Meter location</th><th></th></tr></thead><tbody>
    ${blocks.map((b) => `<tr style="${b.active === false ? "opacity:.5" : ""}"><td>${b.sr_no ?? ""}</td><td><b>${b.block}</b></td><td>${esc(b.panel_brand || "")}</td><td class="r">${b.panel_wp ?? ""}</td>
      <td class="r">${b.panel_count ?? ""}</td><td class="r">${n2(b.kw_installed, 3)}</td><td>${esc(b.availability || "")}</td><td>${esc(b.area_served || "")}</td>
      <td>${esc(b.extra_capacity_text || "")}</td><td>${b.maintenance_required ? '<span class="chip review">YES</span>' : '<span class="chip">NO</span>'}</td>
      <td>${esc(b.meter_location || "")}</td><td><button class="btn s xs" onclick="solarEditBlock('${b.block}')">Edit</button></td></tr>`).join("")}
    <tr style="background:#f1f5f9;font-weight:700"><td></td><td>Total</td><td></td><td></td><td class="r">${sum("panel_count")}</td><td class="r">${n2(sum("kw_installed"), 3)}</td>
      <td></td><td></td><td>${n2(sum("extra_capacity_kw"), 1)} KW</td><td>${act.filter((b) => b.maintenance_required).length} blocks</td><td></td><td></td></tr>
  </tbody></table><button class="btn s" style="margin-top:10px" onclick="solarEditBlock(null)">+ Add block</button>`;
}

function solarEditBlock(code) {
  const b = (SOL.last.blocks.find((x) => x.block === code)) || { block: "", sr_no: SOL.last.blocks.length + 1, availability: "YES", maintenance_required: false, active: true };
  const f = (k, l, type = "text", w = 160) => `<div><label>${l}</label><input id="sb_${k}" type="${type}" ${type === "number" ? 'step="any"' : ""} value="${esc(b[k] ?? "")}" style="width:${w}px"></div>`;
  modal(`<h2>${code ? `Block ${code} – panel details` : "Add block"}</h2>
    <div class="row">${code ? "" : f("block", "Block (letter)", "text", 90)}${f("sr_no", "Sr no", "number", 80)}${f("panel_brand", "Panel name")}${f("panel_wp", "Panel Wp", "number", 100)}
      ${f("panel_count", "No. of panels", "number", 110)}<div><label>kW installed</label><input id="sb_kw_installed" type="number" step="any" value="${b.kw_installed ?? ""}" style="width:110px"></div>
      ${f("availability", "Availability", "text", 100)}${f("area_served", "Area (supplies)")}${f("extra_capacity_text", "Extra capacity feasible", "text", 140)}
      ${f("extra_capacity_kw", "Extra capacity (kW number)", "number", 120)}
      <div><label>Maintenance required</label><select id="sb_maintenance_required"><option value="true" ${b.maintenance_required ? "selected" : ""}>YES</option><option value="false" ${b.maintenance_required ? "" : "selected"}>NO</option></select></div>
      ${f("meter_location", "Meter location (for guards)", "text", 260)}${f("notes", "Notes", "text", 260)}
      <div><label>In use</label><select id="sb_active"><option value="true" ${b.active !== false ? "selected" : ""}>Yes</option><option value="false" ${b.active === false ? "selected" : ""}>No (hide from guards)</option></select></div></div>
    <p class="help" style="margin-top:10px">Tip: kW installed = Panel Wp × No. of panels ÷ 1000 (filled automatically when empty).</p>
    <div class="row"><button class="btn" id="sbSave">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div>`);
  document.getElementById("sbSave").onclick = async () => {
    const v = (k) => document.getElementById("sb_" + k)?.value.trim();
    const num = (k) => (v(k) === "" || v(k) == null ? null : Number(v(k)));
    const row = { sr_no: num("sr_no"), panel_brand: v("panel_brand") || null, panel_wp: num("panel_wp"), panel_count: num("panel_count"),
      kw_installed: num("kw_installed"), availability: v("availability") || null, area_served: v("area_served") || null, extra_capacity_text: v("extra_capacity_text") || null,
      extra_capacity_kw: num("extra_capacity_kw"), maintenance_required: v("maintenance_required") === "true", meter_location: v("meter_location") || null,
      notes: v("notes") || null, active: v("active") === "true", updated_at: new Date().toISOString() };
    if (row.kw_installed == null && row.panel_wp && row.panel_count) row.kw_installed = +(row.panel_wp * row.panel_count / 1000).toFixed(3);
    if (row.extra_capacity_kw == null && row.extra_capacity_text) { const m = row.extra_capacity_text.match(/[\d.]+/); if (m) row.extra_capacity_kw = Number(m[0]); }
    if (code) await q(sb.from("solar_blocks").update(row).eq("block", code));
    else { const bl = (v("block") || "").toUpperCase(); if (!/^[A-Z]$/.test(bl)) return toast("The block must be one letter (A to I).", "err"); await q(sb.from("solar_blocks").insert({ block: bl, ...row })); }
    closeModal(); toast("Saved"); solarRefresh();
  };
}

async function solarCell(block, date) {
  const r = (SOL.last.readings || []).find((x) => x.block === block && x.reading_date === date)
    || (await q(sb.from("solar_readings").select("*, guards(name,code)").eq("block", block).eq("reading_date", date).maybeSingle()));
  const hist = r ? await q(sb.from("solar_reading_history").select("*").eq("reading_id", r.id).order("changed_at")) : [];
  let img = "";
  if (r?.photo_path && !r.photo_deleted) {
    const { data } = await sb.storage.from("patrol-media").createSignedUrl(r.photo_path, 600);
    if (data?.signedUrl) img = `<img class="media" src="${data.signedUrl}" alt="meter photo">`;
  }
  const g = SOL.last.M.gen[block + date];
  modal(`<h2>Block ${block} · ${fmtDate(date + "T12:00:00+05:30")}</h2>
    ${r ? `<div class="grid2"><div>${img || `<div class="empty">No photo${r.photo_deleted ? " (deleted after retention period)" : ""}</div>`}</div><div>
      <table><tr><th>Reading</th><td><b style="font-size:20px">${r.reading_kwh != null ? n2(r.reading_kwh) + " kWh" : "Not read"}</b></td></tr>
      ${r.not_read_reason ? `<tr><th>Reason</th><td>${NR_TEXT[r.not_read_reason]}</td></tr>` : ""}
      <tr><th>Previous</th><td>${r.prev_kwh != null ? `${n2(r.prev_kwh)} (${fmtDate(r.prev_date + "T12:00:00+05:30")})` : "–"}</td></tr>
      <tr><th>Units</th><td>${g ? n2(g.v, 1) : SOL.last.M.check[block + date] ? '<span class="flag f">CHECK – reading went down</span>' : "–"}</td></tr>
      <tr><th>Entered by</th><td>${r.guards ? `${esc(r.guards.name)} (${esc(r.guards.code)})` : r.source === "admin" ? "Committee" : "–"}</td></tr>
      <tr><th>Server time</th><td>${fmtDateTime(r.read_at)}</td></tr>
      <tr><th>Flags</th><td>${flagHtmlS(r.flags) || "–"}</td></tr>
      ${r.remarks ? `<tr><th>Remarks</th><td>${esc(r.remarks)}</td></tr>` : ""}</table>
      ${hist.length ? `<h3 style="margin:14px 0 6px;font-size:14px">Change history</h3><table>${hist.map((h) => `<tr><td>${fmtDateTime(h.changed_at)}</td><td>${n2(h.old_kwh) || "–"} → ${n2(h.new_kwh) || "–"}</td><td class="muted">${esc(h.note || "")}</td></tr>`).join("")}</table>` : ""}
    </div></div>` : `<p class="muted">No reading for this day.</p>`}
    <div class="card" style="margin-top:14px;background:#f8fafc"><h3>${r ? "Correct this reading" : "Enter reading (committee)"}</h3>
      <div class="row"><div><label>Meter reading (kWh)</label><input id="scv" type="number" step="0.01" value="${r?.reading_kwh ?? ""}" style="width:160px"></div>
      <div><label>Note (why)</label><input id="scn" style="width:300px" placeholder="e.g. checked meter photo, guard typed wrong digit"></div>
      <button class="btn" id="scSave">Save</button>${r ? `<button class="btn d" id="scDel">Delete reading</button>` : ""}<button class="btn s" onclick="closeModal()">Close</button></div></div>`);
  document.getElementById("scSave").onclick = async () => {
    const v = document.getElementById("scv").value;
    if (v === "") return toast("Please type the meter reading to continue.", "err");
    await q(sb.rpc("admin_set_solar_reading", { p_block: block, p_date: date, p_kwh: Number(v), p_note: document.getElementById("scn").value }));
    closeModal(); toast("Saved"); solarRefresh();
  };
  const del = document.getElementById("scDel");
  if (del) del.onclick = async () => {
    if (!confirm(`Delete Block ${block} reading of ${fmtDate(date + "T12:00:00+05:30")}?`)) return;
    await q(sb.rpc("admin_set_solar_reading", { p_block: block, p_date: date, p_kwh: null, p_note: document.getElementById("scn").value }));
    closeModal(); toast("Deleted"); solarRefresh();
  };
}

// ---------- Excel (same 3 sheets as the society's files) ----------
function loadXlsx() {
  return window.XLSX ? Promise.resolve() : new Promise((res, rej) => { const s = document.createElement("script"); s.src = "vendor/xlsx.mini.min.js"; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
}
async function solarExport() {
  await loadXlsx();
  const { blocks, act, M, ym } = SOL.last, today = todayISO();
  const wb = XLSX.utils.book_new();
  // 1. Panel details (SOLAR_PANEL_DETAIL_SS)
  const sum = (k) => act.reduce((a, b) => a + Number(b[k] || 0), 0);
  const p = [["SR. NO", "BLOCK", "EXISTING INSTALLED PANEL NAME", "PANEL WP", "NO. OF PANEL INSTALLED", "KW INSTALLED", "AVAILABILITY", "AREA", "Additional Panel Capacity is Feasible", "MAINTENANCE REQUIRED", "METER LOCATION"]];
  blocks.forEach((b) => p.push([b.sr_no, b.block, b.panel_brand, b.panel_wp, b.panel_count, Number(b.kw_installed), b.availability, b.area_served, b.extra_capacity_text, b.maintenance_required ? "YES" : "NO", b.meter_location || ""]));
  p.push(["", "TOTAL", "", "", sum("panel_count"), +sum("kw_installed").toFixed(3), "", "", `${sum("extra_capacity_kw")} KW`, "", ""]);
  const ws1 = XLSX.utils.aoa_to_sheet(p); ws1["!cols"] = [6, 8, 28, 10, 12, 12, 13, 16, 20, 14, 22].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws1, "Panel Details");
  // 2. Meter Reading
  const vis = M.rows.filter((r) => r.d <= today);
  const mr = [["Serenity Space – Daily Solar Meter Reading (kWh)"], [`Month: ${monthLabel(ym)}`], [],
    ["Date", ...M.codes.map((b) => `Block ${b}`), "Reading time", "Remarks / Signature"]];
  vis.forEach((r) => mr.push([xlDate(r.d), ...M.codes.map((b) => { const c = M.cell[b + r.d]; return !c ? "" : c.reading_kwh == null ? `NOT READ (${(NR_TEXT[c.not_read_reason] || "").slice(2)})` : Number(c.reading_kwh); }),
    r.time ? fmtTime(r.time) : "", [r.who.join(", "), r.remarks.join("; ")].filter(Boolean).join(" – ")]));
  const ws2 = XLSX.utils.aoa_to_sheet(mr); ws2["!cols"] = [{ wch: 12 }, ...M.codes.map(() => ({ wch: 11 })), { wch: 12 }, { wch: 40 }];
  dateFmt(ws2, 4, vis.length);
  XLSX.utils.book_append_sheet(wb, ws2, "Meter Reading");
  // 3. Daily Generation
  const dg = [["Serenity Space – Daily Solar Generation (units)"], [`Month: ${monthLabel(ym)} · Units = current reading − previous reading. CHECK = reading went down.`], [],
    ["Date", ...M.codes.map((b) => `Block ${b}`), "Total", "Status"]];
  vis.forEach((r) => dg.push([xlDate(r.d), ...M.codes.map((b) => M.check[b + r.d] ? "CHECK" : M.gen[b + r.d] ? M.gen[b + r.d].v : ""), r.total ?? "", r.status]));
  dg.push(["Recorded total", ...M.blockTotal, M.recordedTotal, ""]);
  const ws3 = XLSX.utils.aoa_to_sheet(dg); ws3["!cols"] = [{ wch: 14 }, ...M.codes.map(() => ({ wch: 10 })), { wch: 10 }, { wch: 10 }];
  dateFmt(ws3, 4, vis.length);
  XLSX.utils.book_append_sheet(wb, ws3, "Daily Generation");
  XLSX.writeFile(wb, `Solar_Reading_${monthLabel(ym)}.xlsx`);
}
const xlDate = (iso) => { const [y, m, d] = iso.split("-").map(Number); return (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5; };
function dateFmt(ws, startRow, n) { for (let i = 0; i < n; i++) { const a = XLSX.utils.encode_cell({ r: startRow + i, c: 0 }); if (ws[a]) ws[a].z = "dd-mmm-yyyy"; } }

function solarPrint() {
  const w = window.open("", "_blank");
  const cards = [...document.querySelectorAll("#main .card")].map((c) => c.outerHTML).join("");
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>Solar ${monthLabel(SOL.last.ym)}</title><style>
    body{font:11px system-ui,sans-serif;margin:12px} table{border-collapse:collapse;width:100%;margin-bottom:12px} th,td{border:1px solid #cbd5e1;padding:3px 5px;text-align:left} .r{text-align:right}
    h3{margin:14px 0 6px} .help,.btn{display:none} .chip,.flag{font-weight:600} @page{size:landscape;margin:10mm}</style></head><body>
    <h2>Serenity Space – Solar report · ${monthLabel(SOL.last.ym)}</h2>${cards}<script>setTimeout(()=>print(),400)<\/script></body></html>`);
  w.document.close();
}

// ====================== ANALYSIS CHARTS ======================
const BCOL = ["#2563eb", "#dc2626", "#16a34a", "#d97706", "#7c3aed", "#0891b2", "#db2777", "#65a30d", "#475569"];
const NORMAL_YIELD = 4; // units per kW per day expected in Ahmedabad (approx.)

// all readings for the last 13 months (only the columns needed), paged past the 1000-row limit
async function solarHistory(toDate) {
  const from = addDays(toDate.slice(0, 7) + "-01", -400);
  const out = [];
  for (let off = 0; off < 20000; off += 1000) {
    const page = await q(sb.from("solar_readings").select("block,reading_date,reading_kwh,read_at,flags,not_read_reason")
      .gte("reading_date", from).lte("reading_date", toDate).order("reading_date").order("block").range(off, off + 999));
    out.push(...page); if (page.length < 1000) break;
  }
  return out;
}
// generation per block per date over the whole history (reading − previous reading, negative = CHECK)
function genSeries(hist, codes, kwOf) {
  // A reading that went DOWN (CHECK) is skipped: the next good reading is compared with the last good one,
  // so one wrong entry does not create a false dip and a false spike. Impossible jumps are left out too.
  const g = {};
  codes.forEach((b) => {
    const list = hist.filter((r) => r.block === b && r.reading_kwh != null);
    let good = list[0];
    for (let i = 1; i < list.length; i++) {
      const r = list[i], d = Number(r.reading_kwh) - Number(good.reading_kwh);
      if (d < 0) continue;
      const gap = Math.max(1, Math.round((new Date(r.reading_date) - new Date(good.reading_date)) / 864e5));
      if (kwOf && d > 8 * kwOf[b] * gap) { good = r; continue; } // meter changed / typo – not real generation
      g[b + r.reading_date] = { v: d, gap };
      good = r;
    }
  });
  return g;
}

// generic SVG line chart: series = [{name, color, pts:[{x(index), y, label}], dash, width}]
function lineSvg({ series, xLabels, H = 240, yMax, yMin = 0, yTitle = "", refLines = [], fmt = (v) => Math.round(v) }) {
  const W = 1000, padL = 46, padR = 12, top = 14, bottom = 26, n = xLabels.length;
  const all = series.flatMap((s) => s.pts.map((p) => p.y)).concat(refLines.map((r) => r.y));
  const max = yMax || Math.max(1, ...all) * 1.12;
  const X = (i) => padL + (n <= 1 ? 0 : (i * (W - padL - padR)) / (n - 1));
  const Y = (v) => top + (1 - (v - yMin) / (max - yMin)) * (H - top - bottom);
  const gv = (f) => yMin + (max - yMin) * f;
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(gv(f))}" y2="${Y(gv(f))}" stroke="#e2e8f0"/>
    <text x="${padL - 5}" y="${Y(gv(f)) + 4}" font-size="11" text-anchor="end" fill="#64748b">${fmt(gv(f))}</text>`).join("");
  const step = Math.ceil(n / 16);
  const xl = xLabels.map((l, i) => (i % step === 0 || i === n - 1 ? `<text x="${X(i)}" y="${H - 8}" font-size="10.5" text-anchor="middle" fill="#64748b">${l}</text>` : "")).join("");
  const refs = refLines.map((r) => `<line x1="${padL}" x2="${W - padR}" y1="${Y(r.y)}" y2="${Y(r.y)}" stroke="${r.color || "#94a3b8"}" stroke-dasharray="6 5"/>
    <text x="${W - padR - 4}" y="${Y(r.y) - 5}" font-size="11" text-anchor="end" fill="${r.color || "#64748b"}">${r.label}</text>`).join("");
  const lines = series.map((s, si) => {
    // break the line where data is missing
    let d = "", prev = null;
    s.pts.forEach((p) => { if (p.y == null) { prev = null; return; } d += `${prev == null || p.x !== prev + 1 ? "M" : "L"}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)} `; prev = p.x; });
    const dots = s.dots === false ? "" : s.pts.filter((p) => p.y != null).map((p) => `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.y).toFixed(1)}" r="${s.r || 3}" fill="${s.color}"><title>${esc(s.name)} · ${p.label}: ${fmt(p.y)}${yTitle ? " " + yTitle : ""}</title></circle>`).join("");
    return `<g class="ser" data-s="${si}"><path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.2}" ${s.dash ? `stroke-dasharray="${s.dash}"` : ""} stroke-linejoin="round"/>${dots}</g>`;
  }).join("");
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${grid}${refs}${lines}${xl}</svg>`;
}
function legendHtml(series, chartId) {
  return `<div class="row" style="gap:6px;margin-top:6px">${series.map((s, i) => `<button class="chip" style="cursor:pointer;border:2px solid ${s.color};background:#fff" data-nobusy
      onclick="toggleSer('${chartId}',${i},this)"><span style="color:${s.color}">●</span> ${esc(s.name)}</button>`).join("")}</div>`;
}
function toggleSer(id, i, btn) {
  const g = document.querySelector(`#${id} g.ser[data-s="${i}"]`); if (!g) return;
  const off = g.style.display !== "none"; g.style.display = off ? "none" : ""; btn.style.opacity = off ? 0.35 : 1;
}
function hbarSvg(items, { avg, unit = "", maxV }) {
  const W = 1000, rowH = 30, padL = 90, H = items.length * rowH + 30;
  const max = maxV || Math.max(1, ...items.map((x) => x.v || 0), avg || 0) * 1.15;
  const X = (v) => padL + (v / max) * (W - padL - 120);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${items.map((it, i) => `
      <text x="${padL - 10}" y="${i * rowH + 20}" font-size="13" text-anchor="end" font-weight="700" fill="#334155">${esc(it.label)}</text>
      <rect x="${padL}" y="${i * rowH + 6}" width="${Math.max(0, X(it.v || 0) - padL)}" height="${rowH - 12}" rx="4" fill="${it.color}"><title>${esc(it.label)}: ${n2(it.v, 2)} ${unit}</title></rect>
      <text x="${X(it.v || 0) + 6}" y="${i * rowH + 20}" font-size="12.5" fill="#334155">${it.v == null ? "no data" : n2(it.v, 2) + " " + unit}${it.note ? ` · ${esc(it.note)}` : ""}</text>`).join("")}
    ${avg ? `<line x1="${X(avg)}" x2="${X(avg)}" y1="0" y2="${H - 22}" stroke="#0f172a" stroke-dasharray="5 4"/><text x="${X(avg)}" y="${H - 6}" font-size="11.5" text-anchor="middle" fill="#0f172a">society average ${n2(avg, 2)}</text>` : ""}
  </svg>`;
}
function stackSvg(items, keys) {
  const W = 1000, rowH = 30, padL = 90, H = items.length * rowH + 8;
  const max = Math.max(1, ...items.map((it) => keys.reduce((a, k) => a + (it[k.k] || 0), 0)));
  const sc = (v) => (v / max) * (W - padL - 20);
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${items.map((it, i) => {
    let x = padL;
    return `<text x="${padL - 10}" y="${i * rowH + 20}" font-size="13" text-anchor="end" font-weight="700" fill="#334155">${esc(it.label)}</text>` + keys.map((k) => {
      const w = sc(it[k.k] || 0); const r = w ? `<rect x="${x}" y="${i * rowH + 6}" width="${w}" height="${rowH - 12}" fill="${k.color}"><title>${esc(it.label)} – ${k.name}: ${it[k.k]} days</title></rect>
        ${w > 22 ? `<text x="${x + w / 2}" y="${i * rowH + 20}" font-size="11.5" text-anchor="middle" fill="#fff" font-weight="700">${it[k.k]}</text>` : ""}` : "";
      x += w; return r;
    }).join("");
  }).join("")}</svg>
  <div class="row" style="gap:12px;font-size:12px">${keys.map((k) => `<span><span style="color:${k.color}">■</span> ${k.name}</span>`).join("")}</div>`;
}

async function solarAnalysis(el) {
  const { act, M, ym } = SOL.last, today = todayISO();
  const codes = M.codes, kw = Object.fromEntries(act.map((b) => [b.block, Number(b.kw_installed)]));
  const kwTot = codes.reduce((a, b) => a + kw[b], 0);
  el.innerHTML = `<p class="muted">Loading charts…</p>`;
  const hist = await solarHistory(M.days[M.days.length - 1] < today ? M.days[M.days.length - 1] : today);
  const G = genSeries(hist, codes, kw);
  const vis = M.days.filter((d) => d <= today);
  const xl = vis.map((d) => String(+d.slice(8)));
  if (!Object.keys(G).length) { el.innerHTML = `<div class="empty">Charts will appear after two evenings of readings (units = today's reading − yesterday's).</div>`; return; }
  const dayVal = (b, d) => (G[b + d] ? G[b + d].v / G[b + d].gap : null); // per-day units (spread over gap days)

  // 1. Daily trend: total of blocks read + 7-day average + expected
  const tot = vis.map((d, i) => { const vals = codes.map((b) => dayVal(b, d)).filter((v) => v != null); return { x: i, y: vals.length ? vals.reduce((a, v) => a + v, 0) * (codes.length / vals.length) : null, label: fmtDate(d + "T12:00:00+05:30"), n: vals.length }; });
  const ma = tot.map((p, i) => { const w = tot.slice(Math.max(0, i - 6), i + 1).filter((x) => x.y != null); return { x: i, y: w.length >= 3 ? w.reduce((a, x) => a + x.y, 0) / w.length : null, label: p.label }; });
  const c1 = lineSvg({ series: [{ name: "Daily units (all blocks)", color: "#16a34a", pts: tot, width: 2.6 }, { name: "7-day average", color: "#0f172a", pts: ma, dash: "7 5", dots: false, width: 2 }],
    xLabels: xl, yTitle: "units", refLines: [{ y: kwTot * NORMAL_YIELD, label: `expected ≈ ${Math.round(kwTot * NORMAL_YIELD)}`, color: "#d97706" }] });

  // 2. Per-block lines (units per kW → fair comparison of big and small blocks)
  const perKw = SOL.perKw !== false;
  const bser = codes.map((b, i) => ({ name: `Block ${b}`, color: BCOL[i % BCOL.length], r: 2.5,
    pts: vis.map((d, x) => { const v = dayVal(b, d); return { x, y: v == null ? null : perKw ? v / kw[b] : v, label: fmtDate(d + "T12:00:00+05:30") }; }) }));
  const c2 = lineSvg({ series: bser, xLabels: xl, yTitle: perKw ? "units/kW" : "units", fmt: (v) => (perKw ? v.toFixed(1) : Math.round(v)),
    refLines: perKw ? [{ y: NORMAL_YIELD, label: `normal ≈ ${NORMAL_YIELD}`, color: "#d97706" }] : [] });

  // 3. Cumulative this month vs last month
  const prevYm = monthKey(addDays(ym + "-01", -1));
  const cum = (days) => { let s = 0; return days.map((d, i) => { const v = codes.reduce((a, b) => a + (G[b + d]?.v || 0), 0); s += v; return { x: i, y: s, label: fmtDate(d + "T12:00:00+05:30") }; }); };
  const pDays = monthDays(prevYm);
  const thisCum = cum(vis), lastCum = cum(pDays);
  const hasLast = lastCum[lastCum.length - 1].y > 0;
  const c3 = lineSvg({ series: [{ name: monthLabel(ym), color: "#2563eb", pts: thisCum, width: 3, dots: false },
    ...(hasLast ? [{ name: monthLabel(prevYm), color: "#94a3b8", pts: lastCum, dash: "6 5", dots: false }] : [])],
    xLabels: Array.from({ length: Math.max(vis.length, hasLast ? pDays.length : 0) }, (_, i) => String(i + 1)), yTitle: "units" });
  const sameDayLast = hasLast ? lastCum[Math.min(vis.length, pDays.length) - 1].y : null;
  const cmpTxt = hasLast && sameDayLast ? (() => { const d = ((thisCum[thisCum.length - 1].y - sameDayLast) / sameDayLast) * 100;
    return `By day ${vis.length}: <b>${n2(thisCum[thisCum.length - 1].y, 0)}</b> units vs <b>${n2(sameDayLast, 0)}</b> last month (<b style="color:${d >= 0 ? "#16a34a" : "#dc2626"}">${d >= 0 ? "+" : ""}${d.toFixed(1)}%</b>)`; })() : "Last month has no readings yet – comparison will appear next month.";

  // 4. Block performance (units per kW per day this month)
  const perf = codes.map((b, i) => { const ds = vis.filter((d) => G[b + d]); const units = ds.reduce((a, d) => a + G[b + d].v, 0), dd = ds.reduce((a, d) => a + G[b + d].gap, 0);
    return { b, v: dd ? units / dd / kw[b] : null }; });
  const okv = perf.filter((p) => p.v != null), avg = okv.length ? okv.reduce((a, p) => a + p.v, 0) / okv.length : null;
  const c4 = hbarSvg(perf.map((p) => ({ label: `Block ${p.b}`, v: p.v,
    color: p.v == null ? "#cbd5e1" : avg && p.v < avg * 0.8 ? "#dc2626" : avg && p.v < avg * 0.9 ? "#f59e0b" : "#16a34a",
    note: p.v != null && avg && p.v < avg * 0.8 ? "check / clean panels" : "" })), { avg, unit: "units/kW/day" });
  const weak = perf.filter((p) => p.v != null && avg && p.v < avg * 0.8).map((p) => p.b);

  // 5. Last 12 months
  const months = Array.from({ length: 12 }, (_, i) => monthKey(addDays(ym + "-15", -30.4 * (11 - i) | 0)));
  const uniq = [...new Set(months)];
  const mTot = uniq.map((mk) => { let u = 0, dd = 0; codes.forEach((b) => monthDays(mk).forEach((d) => { if (G[b + d]) { u += G[b + d].v; dd += G[b + d].gap / codes.length; } })); return { mk, u, perKw: dd ? u / dd / kwTot : null }; });
  const maxU = Math.max(1, ...mTot.map((x) => x.u)) * 1.12;
  const W5 = 1000, H5 = 230, bw5 = (W5 - 60) / uniq.length, Y5 = (v) => 14 + (1 - v / maxU) * (H5 - 44);
  const c5 = `<svg viewBox="0 0 ${W5} ${H5}" style="width:100%;height:auto">${[0, 0.5, 1].map((f) => `<line x1="46" x2="${W5}" y1="${Y5(maxU * f)}" y2="${Y5(maxU * f)}" stroke="#e2e8f0"/><text x="41" y="${Y5(maxU * f) + 4}" font-size="11" text-anchor="end" fill="#64748b">${Math.round(maxU * f)}</text>`).join("")}
    ${mTot.map((x, i) => `<rect x="${50 + i * bw5 + 6}" y="${Y5(x.u)}" width="${bw5 - 12}" height="${H5 - 30 - Y5(x.u)}" rx="4" fill="${x.mk === ym ? "#2563eb" : "#93c5fd"}"><title>${monthLabel(x.mk)}: ${n2(x.u, 0)} units${x.perKw ? ` · ${x.perKw.toFixed(2)} units/kW/day` : ""}</title></rect>
      ${x.u ? `<text x="${50 + i * bw5 + bw5 / 2}" y="${Y5(x.u) - 4}" font-size="11" text-anchor="middle" fill="#334155">${n2(x.u, 0)}</text>` : ""}
      <text x="${50 + i * bw5 + bw5 / 2}" y="${H5 - 10}" font-size="11" text-anchor="middle" fill="#64748b">${monthLabel(x.mk)}</text>`).join("")}</svg>`;

  // 6. Reading discipline this month
  const disc = codes.map((b) => { const o = { label: `Block ${b}`, ontime: 0, late: 0, nr: 0, miss: 0 };
    vis.forEach((d) => { const c = M.cell[b + d]; if (!c) { if (d < today) o.miss++; } else if (c.reading_kwh == null) o.nr++; else if ((c.flags || []).includes("LATE")) o.late++; else o.ontime++; }); return o; });
  const c6 = stackSvg(disc, [{ k: "ontime", name: "Read on time", color: "#16a34a" }, { k: "late", name: "Late", color: "#f59e0b" }, { k: "nr", name: "Could not read", color: "#a855f7" }, { k: "miss", name: "Missing", color: "#dc2626" }]);

  // 7. Share of this month's units by block
  const share = codes.map((b, i) => ({ b, u: vis.reduce((a, d) => a + (G[b + d]?.v || 0), 0), c: BCOL[i] }));
  const sTot = share.reduce((a, s) => a + s.u, 0) || 1;
  const c7 = `<div style="display:flex;height:34px;border-radius:8px;overflow:hidden">${share.map((s) => `<div title="Block ${s.b}: ${n2(s.u, 0)} units (${((s.u / sTot) * 100).toFixed(1)}%)" style="width:${(s.u / sTot) * 100}%;background:${s.c};color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center">${s.u / sTot > 0.05 ? s.b : ""}</div>`).join("")}</div>
    <div class="row" style="gap:10px;font-size:12px;margin-top:6px">${share.map((s) => `<span><span style="color:${s.c}">■</span> ${s.b}: ${n2(s.u, 0)} (${((s.u / sTot) * 100).toFixed(0)}%) · ${n2(kw[s.b], 2)} kW</span>`).join("")}</div>`;

  el.innerHTML = `
    <div class="card"><h3>📈 Daily generation trend · ${monthLabel(ym)}</h3>
      <p class="help">Green = units per day for the whole society (if a block was not read, the day is estimated from the blocks that were). Black dashed = 7-day average. Orange = expected on a sunny day (${kwTot.toFixed(1)} kW × ${NORMAL_YIELD}).</p>${c1}</div>
    <div class="card" id="ch2"><h3>📊 Block-wise generation · ${monthLabel(ym)}</h3>
      <div class="row" style="gap:6px;margin-bottom:6px"><button class="btn xs ${perKw ? "" : "s"}" onclick="SOL.perKw=true;solarAnalysis(document.getElementById('solAna'))">Units per kW (compare fairly)</button>
        <button class="btn xs ${perKw ? "s" : ""}" onclick="SOL.perKw=false;solarAnalysis(document.getElementById('solAna'))">Total units</button></div>
      ${c2}${legendHtml(bser, "ch2")}<p class="help">Tap a block name to hide/show its line. A block whose line stays below the others needs panel cleaning or a check.</p></div>
    <div>
      <div class="card"><h3>🏁 Block performance · ${monthLabel(ym)}</h3>${c4}
        <p class="help">${weak.length ? `⚠️ <b>Block ${weak.join(", ")}</b> ${weak.length > 1 ? "are" : "is"} more than 20% below the society average – check for dust, shade or a fault.` : "All blocks are close to the society average."}</p></div>
      <div class="card"><h3>📈 This month vs last month (cumulative)</h3>${c3}<p class="help">${cmpTxt}</p></div>
    </div>
    <div class="card"><h3>🗓️ Monthly generation – last 12 months</h3>${c5}<p class="help">Hover a bar for units per kW per day. Winter and monsoon months are normally lower.</p></div>
    <div>
      <div class="card"><h3>👮 Reading discipline · ${monthLabel(ym)}</h3>${c6}</div>
      <div class="card"><h3>🧩 Share of units by block · ${monthLabel(ym)}</h3>${c7}<p class="help">Bigger systems (D, E, F, H, I ≈ 5.7–6 kW) should give a bigger share.</p></div>
    </div>`;
}
