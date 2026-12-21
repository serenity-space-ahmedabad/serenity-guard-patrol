// Serenity Space — Society billing (committee side)
// Bill heads → vendors → rate list. A bill line uses a rate-list item only (rate is fixed by the list);
// extra charges are added per line with a reason. Draft → Approved → Paid. Dashboard: month-wise, head-wise, block-wise.
const BL_STATUS = { draft: ["Draft", "review"], approved: ["Approved – to pay", "due"], paid: ["Paid", "ok"], cancelled: ["Cancelled", "missed"] };
const BL_UNITS = ["job", "visit", "day", "person-day", "shift", "month", "person-month", "hour", "piece", "metre", "lump sum"];
const BL_EXTRA = ["Emergency visit", "Night / holiday visit", "High-risk job", "Helper charge", "Material used", "Extra time"];
const BL_PAY = ["NEFT / RTGS", "UPI", "Cheque", "Cash"];
const inr = (v, d = 0) => "₹" + Number(v || 0).toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: 2 });
const inrK = (v) => { v = Number(v || 0); return v >= 1e5 ? "₹" + (v / 1e5).toFixed(v >= 1e6 ? 1 : 2) + " L" : v >= 1e3 ? "₹" + (v / 1e3).toFixed(1) + " K" : "₹" + Math.round(v); };
const ymOf = (d) => String(d).slice(0, 7);
const mLabel = (ym) => new Date(ym + "-15T12:00:00+05:30").toLocaleString("en-IN", { month: "short", year: "2-digit" }).replace(" ", "-");
let BLC = null;   // cached config { heads, vendors, items, blocks, fyStart }
let BLD = { fy: null, head: "", block: "", drafts: false };
let BLB = { month: "", head: "", status: "" };

async function blConfig(force) {
  if (BLC && !force) return BLC;
  const [heads, vendors, items, sets] = await Promise.all([
    q(sb.from("bill_heads").select("*").order("sort")), q(sb.from("bill_vendors").select("*").order("name")),
    q(sb.from("bill_particulars").select("*").order("sort").order("name")),
    q(sb.from("app_settings").select("key,value").in("key", ["society_blocks", "year_start_month"]))]);
  const S = Object.fromEntries(sets.map((x) => [x.key, x.value]));
  BLC = { heads, vendors, items, blocks: String(S.society_blocks || "A,B,C,D,E,F,G,H,I").split(",").map((x) => x.trim()).filter(Boolean),
          fyStart: Number(S.year_start_month || 4) };
  BLC.head = (id) => heads.find((h) => h.id === id) || {};
  BLC.vendor = (id) => vendors.find((v) => v.id === id) || {};
  return BLC;
}
// financial year containing a date: { key: "2026-27", from: "2026-04-01", to: "2027-03-01", months:[...] }
function blFY(iso, startM) {
  const y = +iso.slice(0, 4), m = +iso.slice(5, 7), y0 = m >= startM ? y : y - 1;
  const months = Array.from({ length: 12 }, (_, i) => { const mm = ((startM - 1 + i) % 12) + 1, yy = y0 + Math.floor((startM - 1 + i) / 12); return `${yy}-${String(mm).padStart(2, "0")}`; });
  return { key: `${y0}-${String((y0 + 1) % 100).padStart(2, "0")}`, from: months[0] + "-01", to: months[11] + "-01", months };
}
const headBadge = (h) => `<span style="white-space:nowrap"><span style="color:${h.color}">●</span> ${h.icon || ""} ${esc(h.name || "–")}</span>`;
const statusChip = (s) => `<span class="chip ${BL_STATUS[s]?.[1] || ""}">${BL_STATUS[s]?.[0] || s}</span>`;

// =====================================================================
// 📊 Dashboard
// =====================================================================
VIEWS.billDash = async (m) => {
  const C = await blConfig(true);
  const today = todayISO();
  if (!BLD.fy) BLD.fy = blFY(today, C.fyStart).key;
  const fy = blFY(BLD.fy.slice(0, 4) + "-" + String(C.fyStart).padStart(2, "0") + "-15", C.fyStart);
  const prevFy = blFY((+fy.key.slice(0, 4) - 1) + "-" + String(C.fyStart).padStart(2, "0") + "-15", C.fyStart);
  const sts = BLD.drafts ? ["draft", "approved", "paid"] : ["approved", "paid"];
  let bq = sb.from("bill_totals").select("*").gte("bill_month", prevFy.from).lte("bill_month", fy.to).in("status", sts);
  if (BLD.head) bq = bq.eq("head_id", BLD.head);
  const bills = await q(bq);
  const ids = bills.filter((b) => b.bill_month >= fy.from).map((b) => b.id);
  const lines = ids.length ? (await Promise.all(chunk(ids, 150).map((c) => q(sb.from("bill_lines").select("*").in("bill_id", c))))).flat() : [];
  const byId = Object.fromEntries(bills.map((b) => [b.id, b]));
  const fyBills = bills.filter((b) => b.bill_month >= fy.from);
  const blk = BLD.block;
  const linesF = lines.filter((l) => !blk || l.block === blk);
  // spend of a bill (lines filtered by block when a block is chosen; GST shared pro rata)
  const billSpend = (b) => (blk ? 0 : Number(b.total_amount));
  const spendByMonthHead = {};
  if (!blk) fyBills.forEach((b) => { const k = ymOf(b.bill_month) + "|" + b.head_id; spendByMonthHead[k] = (spendByMonthHead[k] || 0) + billSpend(b); });
  else linesF.forEach((l) => { const b = byId[l.bill_id]; const k = ymOf(b.bill_month) + "|" + b.head_id; spendByMonthHead[k] = (spendByMonthHead[k] || 0) + Number(l.amount); });
  const heads = C.heads.filter((h) => !BLD.head || h.id === BLD.head);
  const mTot = (ym) => heads.reduce((a, h) => a + (spendByMonthHead[ym + "|" + h.id] || 0), 0);
  const hTot = (hid) => fy.months.reduce((a, ym) => a + (spendByMonthHead[ym + "|" + hid] || 0), 0);
  const curYm = ymOf(today), lastYm = ymOf(addDays(curYm + "-01", -1));
  const fyTotal = fy.months.reduce((a, ym) => a + mTot(ym), 0);
  const monthsGone = fy.months.filter((ym) => ym <= curYm).length || 12;
  const extras = linesF.reduce((a, l) => a + Number(l.extra_amount), 0), base = linesF.reduce((a, l) => a + Number(l.qty) * Number(l.rate), 0);
  const unpaid = fyBills.concat(bills.filter((b) => b.bill_month < fy.from)).filter((b) => b.status === "approved");
  const { count: drafts } = await sb.from("bills").select("id", { count: "exact", head: true }).eq("status", "draft");
  const budget = heads.reduce((a, h) => a + Number(h.budget_month || 0), 0);

  m.innerHTML = `<div class="card"><div class="row">
      <div><label>Financial year</label><select id="bdFy" onchange="BLD.fy=this.value;go('billDash')">${[0, 1, 2].map((k) => { const f = blFY((+blFY(today, C.fyStart).key.slice(0, 4) - k) + "-" + String(C.fyStart).padStart(2, "0") + "-15", C.fyStart).key; return `<option ${f === BLD.fy ? "selected" : ""}>${f}</option>`; }).join("")}</select></div>
      <div><label>Bill head</label><select onchange="BLD.head=this.value;go('billDash')"><option value="">All heads</option>${C.heads.map((h) => `<option value="${h.id}" ${BLD.head === h.id ? "selected" : ""}>${h.icon} ${esc(h.name)}</option>`).join("")}</select></div>
      <div><label>Block</label><select onchange="BLD.block=this.value;go('billDash')"><option value="">Whole society</option>${C.blocks.map((b) => `<option ${BLD.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <label style="display:flex;gap:6px;align-items:center;color:var(--text)"><input type="checkbox" ${BLD.drafts ? "checked" : ""} onchange="BLD.drafts=this.checked;go('billDash')"> include drafts</label>
      <span style="flex:1"></span><button class="btn s" onclick="blExport()">⬇️ Excel (all lines)</button></div>
      ${blk ? `<p class="help" style="margin:8px 0 0">Block ${esc(blk)}: only work booked against this block (common work and GST are not included).</p>` : ""}</div>
    <div class="kpis">
      <div class="kpi"><div class="v">${inrK(mTot(curYm))}</div><div class="l">This month (${mLabel(curYm)})</div></div>
      <div class="kpi"><div class="v">${inrK(mTot(lastYm))}</div><div class="l">Last month (${mLabel(lastYm)})</div></div>
      <div class="kpi"><div class="v">${inrK(fyTotal)}</div><div class="l">FY ${fy.key} so far</div></div>
      <div class="kpi"><div class="v">${inrK(fyTotal / monthsGone)}</div><div class="l">Average per month${budget ? ` · budget ${inrK(budget)}` : ""}</div></div>
      <div class="kpi ${extras > base * 0.15 ? "ka" : ""}"><div class="v">${inrK(extras)}</div><div class="l">Extra charges (${base ? ((extras * 100) / base).toFixed(1) : 0}% over rate list)</div></div>
      <div class="kpi ${unpaid.length ? "kr" : "kg"}" style="cursor:pointer" onclick="BLB.status='approved';go('bills')"><div class="v">${inrK(unpaid.reduce((a, b) => a + Number(b.payable_amount), 0))}</div><div class="l">${unpaid.length} approved bill(s) to pay</div></div>
      <div class="kpi ${drafts ? "ka" : ""}" style="cursor:pointer" onclick="BLB.status='draft';go('bills')"><div class="v">${drafts || 0}</div><div class="l">Draft bills to approve</div></div>
    </div>
    <div class="card"><h3>Month-wise expense · FY ${fy.key}</h3>${blStackBars(fy.months, heads, spendByMonthHead, budget)}
      <div class="row" style="gap:12px;font-size:12px;margin-top:6px">${heads.map((h) => `<span><span style="color:${h.color}">■</span> ${esc(h.name)}</span>`).join("")}${budget ? `<span>┅ monthly budget</span>` : ""}</div></div>
    <div class="card"><h3>Head × month (₹)</h3>${blMatrix(fy.months, heads, spendByMonthHead, mTot, hTot, fyTotal)}</div>
    <div class="card"><h3>Trend per head (month by month)</h3><div id="bdTrend">${blTrend(fy.months.filter((ym) => ym <= curYm), heads, spendByMonthHead)}</div></div>
    <div class="card"><h3>Block-wise work (₹) · blocks only, common-area work shown separately</h3>${blBlockMatrix(linesF, byId, C, heads)}</div>
    <div class="grid2">
      <div class="card"><h3>Most used rate-list items</h3>${blTopItems(linesF, byId, C)}</div>
      <div class="card"><h3>Extra charges – why</h3>${blExtras(linesF, byId, C)}</div>
    </div>
    <div class="card"><h3>Vendor-wise</h3>${blVendors(fyBills, C)}</div>`;
  window._blDash = { lines: linesF, byId, fy };
};
const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

function blStackBars(months, heads, S, budget) {
  const W = 1000, H = 300, padL = 60, padB = 28, top = 12, bw = (W - padL - 10) / months.length;
  const tot = months.map((ym) => heads.reduce((a, h) => a + (S[ym + "|" + h.id] || 0), 0));
  const max = Math.max(1, budget || 0, ...tot) * 1.12, Y = (v) => top + (1 - v / max) * (H - top - padB);
  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => `<line x1="${padL}" x2="${W - 10}" y1="${Y(max * f)}" y2="${Y(max * f)}" stroke="#e2e8f0"/><text x="${padL - 6}" y="${Y(max * f) + 4}" font-size="11" text-anchor="end" fill="#64748b">${inrK(max * f)}</text>`).join("");
  const bars = months.map((ym, i) => {
    let acc = 0; const x = padL + i * bw + bw * 0.15, w = bw * 0.7;
    const segs = heads.map((h) => { const v = S[ym + "|" + h.id] || 0; if (!v) return ""; const y1 = Y(acc + v), y0 = Y(acc); acc += v;
      return `<rect x="${x}" y="${y1}" width="${w}" height="${Math.max(0, y0 - y1)}" fill="${h.color}"><title>${mLabel(ym)} · ${esc(h.name)}: ${inr(v)}</title></rect>`; }).join("");
    return segs + (tot[i] ? `<text x="${x + w / 2}" y="${Y(tot[i]) - 4}" font-size="11" text-anchor="middle" fill="#334155" font-weight="700">${inrK(tot[i])}</text>` : "") +
      `<text x="${x + w / 2}" y="${H - 8}" font-size="11" text-anchor="middle" fill="#64748b">${mLabel(ym)}</text>`;
  }).join("");
  const bl = budget ? `<line x1="${padL}" x2="${W - 10}" y1="${Y(budget)}" y2="${Y(budget)}" stroke="#dc2626" stroke-dasharray="7 5"/>` : "";
  return `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">${grid}${bars}${bl}</svg>`;
}
function blMatrix(months, heads, S, mTot, hTot, total) {
  const cell = (v) => (v ? Math.round(v).toLocaleString("en-IN") : `<span class="muted">–</span>`);
  return `<table style="font-variant-numeric:tabular-nums"><thead><tr><th>Head</th>${months.map((ym) => `<th class="r">${mLabel(ym)}</th>`).join("")}<th class="r">Total</th><th class="r">Share</th><th class="r">Avg/month</th></tr></thead><tbody>
    ${heads.map((h) => `<tr><td>${headBadge(h)}</td>${months.map((ym) => `<td class="r">${cell(S[ym + "|" + h.id])}</td>`).join("")}
      <td class="r"><b>${cell(hTot(h.id))}</b></td><td class="r">${total ? Math.round((hTot(h.id) * 100) / total) + "%" : ""}</td>
      <td class="r">${cell(hTot(h.id) / Math.max(1, months.filter((ym) => ym <= ymOf(todayISO())).length))}</td></tr>`).join("")}
    <tr style="background:#f8fafc;font-weight:700"><td>Total</td>${months.map((ym) => `<td class="r">${cell(mTot(ym))}</td>`).join("")}<td class="r">${cell(total)}</td><td></td><td></td></tr></tbody></table>`;
}
function blTrend(months, heads, S) {
  if (months.length < 2 || typeof lineSvg !== "function") return `<div class="empty">Trend shows from the second month.</div>`;
  const series = heads.map((h) => ({ name: h.name, color: h.color, pts: months.map((ym, i) => ({ x: i, y: S[ym + "|" + h.id] || 0, label: mLabel(ym) })) }));
  return lineSvg({ series, xLabels: months.map(mLabel), fmt: (v) => inrK(v).replace("₹", "") }) +
    `<div class="row" style="gap:10px;font-size:12px">${heads.map((h) => `<span><span style="color:${h.color}">●</span> ${esc(h.code)}</span>`).join("")}</div>`;
}
function blBlockMatrix(lines, byId, C, heads) {
  const T = {}, hs = heads.filter((h) => lines.some((l) => byId[l.bill_id].head_id === h.id && l.block));
  lines.forEach((l) => { const k = (l.block || "common") + "|" + byId[l.bill_id].head_id; T[k] = (T[k] || 0) + Number(l.amount); });
  if (!hs.length) return `<div class="empty">No work booked against blocks yet. Plumbing / electrical lines with a block appear here.</div>`;
  const rows = [...C.blocks, "common"], rt = (b) => hs.reduce((a, h) => a + (T[b + "|" + h.id] || 0), 0);
  const max = Math.max(1, ...C.blocks.map(rt));
  const avg = C.blocks.reduce((a, b) => a + rt(b), 0) / C.blocks.length;
  return `<table style="font-variant-numeric:tabular-nums"><thead><tr><th>Block</th>${hs.map((h) => `<th class="r">${h.icon} ${esc(h.name)}</th>`).join("")}<th class="r">Total</th><th style="width:30%"></th></tr></thead><tbody>
    ${rows.map((b) => `<tr><td><b>${b === "common" ? "Common area" : "Block " + b}</b></td>${hs.map((h) => `<td class="r">${T[b + "|" + h.id] ? Math.round(T[b + "|" + h.id]).toLocaleString("en-IN") : '<span class="muted">–</span>'}</td>`).join("")}
      <td class="r"><b>${Math.round(rt(b)).toLocaleString("en-IN")}</b></td>
      <td>${b === "common" ? "" : `<div class="bar"><i style="width:${(rt(b) * 100) / max}%;background:${rt(b) > avg * 1.5 ? "var(--red)" : "var(--brand)"}"></i></div>`}</td></tr>`).join("")}</tbody></table>
    <p class="help" style="margin-top:8px">Red bar = block spending more than 1.5× the block average (${inr(avg)}) – worth a look (old pipes, repeated leakage …).</p>`;
}
function blTopItems(lines, byId, C) {
  const T = {};
  lines.forEach((l) => { const k = l.particular_id; const t = (T[k] = T[k] || { name: l.item_name, unit: l.unit, head: byId[l.bill_id].head_id, jobs: 0, qty: 0, amt: 0, extra: 0 });
    t.jobs++; t.qty += Number(l.qty); t.amt += Number(l.amount); t.extra += Number(l.extra_amount); });
  const top = Object.values(T).sort((a, b) => b.amt - a.amt).slice(0, 12);
  if (!top.length) return `<div class="empty">No bills yet.</div>`;
  return `<table><thead><tr><th>Item</th><th class="r">Times</th><th class="r">Qty</th><th class="r">₹</th><th class="r">of which extra</th></tr></thead><tbody>
    ${top.map((t) => `<tr><td>${C.head(t.head).icon || ""} ${esc(t.name)}</td><td class="r">${t.jobs}</td><td class="r">${n2(t.qty)} <small class="muted">${esc(t.unit)}</small></td><td class="r"><b>${inr(t.amt)}</b></td><td class="r">${t.extra ? inr(t.extra) : ""}</td></tr>`).join("")}</tbody></table>`;
}
function blExtras(lines, byId, C) {
  const ex = lines.filter((l) => Number(l.extra_amount));
  if (!ex.length) return `<div class="empty">No extra charges 👍</div>`;
  const T = {};
  ex.forEach((l) => { const k = (l.extra_reason || "").trim().split(/[–:-]/)[0].trim().toLowerCase(); const t = (T[k] = T[k] || { r: (l.extra_reason || "").trim().split(/[–:-]/)[0].trim(), n: 0, amt: 0 }); t.n++; t.amt += Number(l.extra_amount); });
  return `<table><thead><tr><th>Reason</th><th class="r">Times</th><th class="r">₹</th></tr></thead><tbody>
    ${Object.values(T).sort((a, b) => b.amt - a.amt).map((t) => `<tr><td>${esc(t.r)}</td><td class="r">${t.n}</td><td class="r"><b>${inr(t.amt)}</b></td></tr>`).join("")}</tbody></table>
    <details style="margin-top:8px"><summary class="muted" style="cursor:pointer">All extra lines</summary>
    <table>${ex.map((l) => `<tr><td>${mLabel(ymOf(byId[l.bill_id].bill_month))}</td><td>${esc(l.item_name)}${l.block ? ` · ${esc(l.block)}` : ""}</td><td>${esc(l.extra_reason)}</td><td class="r">${inr(l.extra_amount)}</td></tr>`).join("")}</table></details>`;
}
function blVendors(bills, C) {
  const T = {};
  bills.forEach((b) => { const k = b.vendor_id || "-"; const t = (T[k] = T[k] || { v: C.vendor(b.vendor_id).name || "(no vendor)", n: 0, amt: 0, paid: 0 }); t.n++; t.amt += Number(b.total_amount); if (b.status === "paid") t.paid += Number(b.payable_amount); });
  const rows = Object.values(T).sort((a, b) => b.amt - a.amt);
  if (!rows.length) return `<div class="empty">No bills yet.</div>`;
  return `<table><thead><tr><th>Vendor</th><th class="r">Bills</th><th class="r">Billed</th><th class="r">Paid</th></tr></thead><tbody>
    ${rows.map((t) => `<tr><td>${esc(t.v)}</td><td class="r">${t.n}</td><td class="r"><b>${inr(t.amt)}</b></td><td class="r">${inr(t.paid)}</td></tr>`).join("")}</tbody></table>`;
}
async function blExport() {
  const D = window._blDash; if (!D) return; await loadXlsx();
  const C = BLC, rows = [["Month", "Head", "Vendor", "Bill no", "Status", "Item", "Unit", "Rate", "Qty", "Extra ₹", "Extra reason", "Block", "Work date", "Note", "Amount ₹"]];
  D.lines.forEach((l) => { const b = D.byId[l.bill_id];
    rows.push([mLabel(ymOf(b.bill_month)), C.head(b.head_id).name, C.vendor(b.vendor_id).name || "", b.bill_no || "", b.status, l.item_name, l.unit, Number(l.rate), Number(l.qty), Number(l.extra_amount), l.extra_reason || "", l.block || "Common", l.work_date || "", l.note || "", Number(l.amount)]); });
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(rows);
  ws["!cols"] = [8, 20, 20, 10, 9, 40, 10, 9, 6, 9, 24, 8, 11, 20, 11].map((w) => ({ wch: w }));
  XLSX.utils.book_append_sheet(wb, ws, "Bill lines");
  XLSX.writeFile(wb, `Society_Expenses_FY_${D.fy.key}.xlsx`);
}

// =====================================================================
// 🧾 Bills list
// =====================================================================
VIEWS.bills = async (m) => {
  const C = await blConfig(true);
  let bq = sb.from("bill_totals").select("*").order("bill_month", { ascending: false }).order("created_at", { ascending: false }).limit(300);
  if (BLB.month) bq = bq.eq("bill_month", BLB.month + "-01");
  if (BLB.head) bq = bq.eq("head_id", BLB.head);
  if (BLB.status) bq = bq.eq("status", BLB.status);
  const bills = await q(bq);
  // monthly heads with no bill this month / last month
  const cur = ymOf(todayISO()), prev = ymOf(addDays(cur + "-01", -1));
  const have = await q(sb.from("bills").select("head_id,bill_month").in("bill_month", [prev + "-01", cur + "-01"]).neq("status", "cancelled"));
  const missing = C.heads.filter((h) => h.active && h.monthly && !have.some((b) => b.head_id === h.id && ymOf(b.bill_month) === prev));
  m.innerHTML = `${missing.length ? `<div class="card" style="background:#fffbeb;border-color:#fcd34d"><b>Monthly bills not yet entered for ${mLabel(prev)}:</b>
      ${missing.map((h) => `<button class="btn s xs" style="margin-left:6px" onclick="blNew('${h.id}','${prev}')">${h.icon} ${esc(h.name)} ➕</button>`).join("")}</div>` : ""}
    <div class="card"><div class="ghead"><h3>Bills</h3><button class="btn" onclick="blNew()">➕ New bill</button></div>
    <div class="row" style="margin-bottom:10px">
      <div><label>Month</label><input type="month" value="${BLB.month}" onchange="BLB.month=this.value;go('bills')"></div>
      <div><label>Head</label><select onchange="BLB.head=this.value;go('bills')"><option value="">All</option>${C.heads.map((h) => `<option value="${h.id}" ${BLB.head === h.id ? "selected" : ""}>${h.icon} ${esc(h.name)}</option>`).join("")}</select></div>
      <div><label>Status</label><select onchange="BLB.status=this.value;go('bills')"><option value="">All</option>${Object.entries(BL_STATUS).map(([k, [l]]) => `<option value="${k}" ${BLB.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      ${BLB.month || BLB.head || BLB.status ? `<button class="btn s" onclick="BLB={month:'',head:'',status:''};go('bills')">Clear</button>` : ""}</div>
    ${bills.length ? `<table class="btable"><thead><tr><th>Month</th><th>Head</th><th>Vendor · bill no</th><th class="r">Items</th><th class="r">Extra</th><th class="r">Total</th><th class="r">Payable</th><th>Status</th></tr></thead><tbody>
      ${bills.map((b) => `<tr class="click" onclick="blOpen('${b.id}')"><td data-l="Month">${mLabel(ymOf(b.bill_month))}</td><td data-l="Head">${headBadge(C.head(b.head_id))}</td>
        <td data-l="Vendor">${esc(C.vendor(b.vendor_id).name || "–")}${b.bill_no ? ` <span class="muted">· ${esc(b.bill_no)}</span>` : ""}${b.file_path ? " 📎" : ""}</td>
        <td class="r" data-l="Items">${b.line_count}</td><td class="r" data-l="Extra">${Number(b.extra_amount) ? inr(b.extra_amount) : ""}</td>
        <td class="r" data-l="Total"><b>${inr(b.total_amount)}</b></td><td class="r" data-l="Payable">${inr(b.payable_amount)}</td><td data-l="Status">${statusChip(b.status)}${b.paid_on ? ` <small class="muted">${fmtD(b.paid_on)}</small>` : ""}</td></tr>`).join("")}
      <tr style="background:#f8fafc;font-weight:700"><td colspan="5">Total (${bills.filter((b) => b.status !== "cancelled").length} bills, cancelled not counted)</td>
        <td class="r">${inr(bills.filter((b) => b.status !== "cancelled").reduce((a, b) => a + Number(b.total_amount), 0))}</td><td class="r">${inr(bills.filter((b) => b.status !== "cancelled").reduce((a, b) => a + Number(b.payable_amount), 0))}</td><td></td></tr></tbody></table>`
      : `<div class="empty">No bills here. Tap ➕ New bill.</div>`}</div>`;
};

// =====================================================================
// Bill editor
// =====================================================================
let BE = null;   // { bill, lines, dirty }
async function blNew(headId, ym) {
  const C = await blConfig();
  const h = C.heads.find((x) => x.id === headId) || C.heads.find((x) => x.active);
  BE = { bill: { id: null, head_id: h?.id, vendor_id: C.vendors.find((v) => v.head_id === h?.id && v.active)?.id || null,
                 bill_month: (ym || ymOf(todayISO())) + "-01", bill_no: "", bill_date: todayISO(), gst_amount: 0, tds_amount: 0, round_off: 0, notes: "", status: "draft" },
         lines: [], dirty: false, pay: blPayDefault(), pays: null, opts: await blPayOpts() };
  blEdit();
}
async function blOpen(id) {
  await blConfig();
  const [bill, lines] = await Promise.all([q(sb.from("bills").select("*").eq("id", id).single()), q(sb.from("bill_lines").select("*").eq("bill_id", id).order("sort").order("created_at"))]);
  BE = { bill, lines, dirty: false, pay: blPayDefault(), opts: await blPayOpts(), pays: await blPays(id) };
  blEdit();
}
const beLineAmt = (l) => (Number(l.qty) || 0) * (Number(l.rate) || 0) + (Number(l.extra_amount) || 0);
function blEdit(msg) {
  const C = BLC, b = BE.bill, h = C.head(b.head_id), edit = b.status === "draft";
  const items = C.items.filter((i) => i.head_id === b.head_id && (i.active || BE.lines.some((l) => l.particular_id === i.id)));
  const base = BE.lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.rate) || 0), 0), extra = BE.lines.reduce((a, l) => a + (Number(l.extra_amount) || 0), 0);
  const sub = base + extra, total = sub + Number(b.gst_amount || 0) + Number(b.round_off || 0), pay = total - Number(b.tds_amount || 0);
  const dis = edit ? "" : "disabled";
  blModal(`<div class="ghead"><h2>${b.id ? "Bill" : "New bill"} ${statusChip(b.status)}</h2>
      <div class="row">${b.id ? `<button class="btn s" onclick="blPrint()">🖨️ Print voucher</button>` : ""}<button class="btn s" onclick="blClose()">✖ Close</button></div></div>
    <div class="fgrid">
      <div><label>Bill head</label><select ${dis || (BE.lines.length ? "disabled" : "")} onchange="BE.bill.head_id=this.value;BE.bill.vendor_id=(BLC.vendors.find(v=>v.head_id===this.value&&v.active)||{}).id||null;BE.dirty=true;blEdit()">
        ${C.heads.filter((x) => x.active || x.id === b.head_id).map((x) => `<option value="${x.id}" ${x.id === b.head_id ? "selected" : ""}>${x.icon} ${esc(x.name)}</option>`).join("")}</select></div>
      <div><label>Vendor</label><select ${dis} onchange="BE.bill.vendor_id=this.value||null;BE.dirty=true"><option value="">–</option>
        ${C.vendors.filter((v) => v.active || v.id === b.vendor_id).sort((a, z) => (z.head_id === b.head_id) - (a.head_id === b.head_id)).map((v) => `<option value="${v.id}" ${v.id === b.vendor_id ? "selected" : ""}>${esc(v.name)}</option>`).join("")}</select></div>
      <div><label>Work month</label><input type="month" ${dis} value="${ymOf(b.bill_month)}" onchange="BE.bill.bill_month=this.value+'-01';BE.dirty=true"></div>
      <div><label>Vendor's bill no.</label><input ${dis} value="${esc(b.bill_no || "")}" oninput="BE.bill.bill_no=this.value;BE.dirty=true"></div>
      <div><label>Bill date</label><input type="date" ${dis} value="${b.bill_date || ""}" onchange="BE.bill.bill_date=this.value;BE.dirty=true"></div>
    </div>
    ${edit && h.code === "HK" ? `<p style="margin:10px 0 0"><button class="btn s" onclick="blFillHk()">🧹 Fill person-days from housekeeping attendance</button></p>` : ""}
    <h3 style="margin:16px 0 6px">Items <small class="muted">· only from the rate list of ${esc(h.name || "")}${edit ? ` – <a href="#" onclick="closeModal();go('billRates');return false">edit rate list</a>` : ""}</small></h3>
    ${!items.length ? `<div class="empty">No rate-list items for this head yet. Add them in Billing → Rate list.</div>` : ""}
    <div id="beLines">${BE.lines.map((l, i) => blLineHtml(l, i, items, h, edit)).join("")}</div>
    ${edit && items.length ? `<button class="btn s" onclick="blAddLine()">➕ Add item</button>` : ""}
    <div class="grid2" style="margin-top:14px">
      <div><label>Notes</label><textarea ${dis} rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px" oninput="BE.bill.notes=this.value;BE.dirty=true">${esc(b.notes || "")}</textarea>
        <div style="margin-top:8px"><label>Copy of vendor's bill (photo / PDF)</label>
          ${b.file_path ? `<button class="btn s xs" onclick="blViewFile()">📎 View copy</button> ` : ""}${b.id && b.status !== "cancelled" ? `<input type="file" accept="image/*,application/pdf" onchange="blUpload(this)">` : `<span class="muted">Save the bill first</span>`}</div></div>
      <table style="font-variant-numeric:tabular-nums">
        <tr><td>Rate-list amount</td><td class="r">${inr(base, 2)}</td></tr>
        <tr><td>Extra charges</td><td class="r">${inr(extra, 2)}</td></tr>
        <tr><td><b>Sub-total</b></td><td class="r"><b>${inr(sub, 2)}</b></td></tr>
        <tr><td>GST ₹ <small class="muted">(if charged)</small></td><td class="r"><input ${dis} type="number" step="0.01" style="width:110px;text-align:right" value="${Number(b.gst_amount) || ""}" onchange="BE.bill.gst_amount=+this.value||0;BE.dirty=true;blEdit()"></td></tr>
        <tr><td>Round off ₹</td><td class="r"><input ${dis} type="number" step="0.01" style="width:110px;text-align:right" value="${Number(b.round_off) || ""}" onchange="BE.bill.round_off=+this.value||0;BE.dirty=true;blEdit()"></td></tr>
        <tr style="background:#f8fafc"><td><b>Bill total</b></td><td class="r"><b>${inr(total, 2)}</b></td></tr>
        <tr><td>TDS deducted ₹</td><td class="r"><input ${dis} type="number" step="0.01" style="width:110px;text-align:right" value="${Number(b.tds_amount) || ""}" onchange="BE.bill.tds_amount=+this.value||0;BE.dirty=true;blEdit()"></td></tr>
        <tr style="background:#ecfdf5"><td><b>Pay to vendor</b></td><td class="r"><b style="font-size:17px">${inr(pay, 2)}</b></td></tr>
      </table></div>
    ${blPaySection(b, pay)}
    ${b.status === "approved" || b.status === "paid" ? `<p class="muted">Approved ${b.approved_at ? fmtDateTime(b.approved_at) : ""}${b.status === "paid" ? ` · Paid ${fmtD(b.paid_on)} · ${esc(b.pay_mode || "")} ${esc(b.pay_ref || "")}` : ""}</p>` : ""}
    ${b.status === "cancelled" ? `<p class="muted">Cancelled: ${esc(b.cancel_note || "")}</p>` : ""}
    <p id="beMsg" style="color:var(--red);font-weight:700">${msg ? esc(msg) : ""}</p>
    <div class="factions" style="flex-wrap:wrap">
      ${edit && b.id ? `<button class="btn d" onclick="blDelete()">🗑️ Delete draft</button>` : ""}
      ${b.status === "approved" ? `<button class="btn s" onclick="blCancel()">Cancel bill</button>` : ""}
      <span style="flex:1"></span>
      ${edit ? `<button class="btn s" onclick="blSave()">💾 Save draft</button><button class="btn g" onclick="blApprove()">✅ Save & approve</button>` : ""}
      ${b.status === "approved" ? `<button class="btn g" onclick="blPay()">💳 Add payment</button>` : ""}
    </div>`);
}
// the bill editor re-draws in place (keeps the scroll position)
function blModal(html) {
  let el = document.getElementById("beModal");
  if (!el) { closeModal(); el = modal(""); el.id = "beModal"; el.onclick = null; }
  const box = el.querySelector(".box"), y = box.scrollTop;
  box.style.maxWidth = "1000px"; box.innerHTML = html; box.scrollTop = y;
}
function blLineHtml(l, i, items, h, edit) {
  const dis = edit ? "" : "disabled", it = items.find((x) => x.id === l.particular_id);
  const reasons = BL_EXTRA.map((r) => `<option ${l.extra_reason === r ? "selected" : ""}>${r}</option>`).join("");
  const custom = l.extra_reason && !BL_EXTRA.includes(l.extra_reason);
  return `<div class="bline">
    <div class="bl1"><span class="seqn">${i + 1}</span>
      <select ${dis} style="flex:1;min-width:0" onchange="blSetItem(${i},this.value)">${l.particular_id ? "" : `<option value="">Choose item…</option>`}
        ${items.map((x) => `<option value="${x.id}" ${x.id === l.particular_id ? "selected" : ""}>${esc(x.name)} – ${inr(x.rate)}/${esc(x.unit)}</option>`).join("")}</select>
      ${edit ? `<button class="btn s xs" title="Remove" onclick="BE.lines.splice(${i},1);BE.dirty=true;blEdit()">✖</button>` : ""}</div>
    <div class="bl2">
      <div><label>Rate</label><div class="rateBox">${inr(l.rate, 2)}<small>/${esc(l.unit || it?.unit || "")}</small></div></div>
      <div><label>Qty</label><input ${dis} type="number" min="0.01" step="0.01" value="${l.qty}" onchange="BE.lines[${i}].qty=+this.value||1;BE.dirty=true;blEdit()"></div>
      ${h.per_block ? `<div><label>Block</label><select ${dis} onchange="BE.lines[${i}].block=this.value;BE.dirty=true"><option value="">Common</option>${BLC.blocks.map((b) => `<option ${l.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>` : ""}
      <div><label>Work date</label><input ${dis} type="date" value="${l.work_date || ""}" onchange="BE.lines[${i}].work_date=this.value||null;BE.dirty=true"></div>
      <div style="flex:1;min-width:140px"><label>Note (flat no., worker …)</label><input ${dis} value="${esc(l.note || "")}" style="width:100%;box-sizing:border-box" oninput="BE.lines[${i}].note=this.value;BE.dirty=true"></div>
      <div><label>Extra ₹</label><input ${dis} type="number" step="1" value="${Number(l.extra_amount) || ""}" placeholder="0" style="width:90px" onchange="BE.lines[${i}].extra_amount=+this.value||0;BE.dirty=true;blEdit()"></div>
      ${Number(l.extra_amount) ? `<div style="min-width:180px"><label>Why extra? (needed)</label><select ${dis} onchange="BE.lines[${i}].extra_reason=this.value==='__'?'':this.value;BE.dirty=true;blEdit()"><option value="">Choose…</option>${reasons}<option value="__" ${custom ? "selected" : ""}>Other – type</option></select>
        ${custom || l.extra_reason === "" ? `<input ${dis} placeholder="Reason" value="${esc(l.extra_reason || "")}" style="margin-top:4px;width:100%;box-sizing:border-box" oninput="BE.lines[${i}].extra_reason=this.value;BE.dirty=true">` : ""}</div>` : ""}
      <div class="r"><label>Amount</label><div class="amtBox">${inr(beLineAmt(l), 2)}</div></div>
    </div></div>`;
}
function blAddLine() {
  const items = BLC.items.filter((i) => i.head_id === BE.bill.head_id && i.active);
  const it = items.length === 1 ? items[0] : null;
  BE.lines.push({ particular_id: it?.id || "", item_name: it?.name || "", unit: it?.unit || "", rate: it?.rate || 0, qty: 1, extra_amount: 0, extra_reason: null, block: "", work_date: null, note: "" });
  BE.dirty = true; blEdit();
  setTimeout(() => { const s = document.querySelectorAll("#beLines .bline"); s[s.length - 1]?.scrollIntoView({ block: "center" }); }, 50);
}
function blSetItem(i, id) {
  const it = BLC.items.find((x) => x.id === id); if (!it) return;
  Object.assign(BE.lines[i], { particular_id: it.id, item_name: it.name, unit: it.unit, rate: it.rate }); BE.dirty = true; blEdit();
}
async function blFillHk() {
  const ym = ymOf(BE.bill.bill_month), next = ymOf(addDays(ym + "-28", 7));
  const att = await q(sb.from("hk_attendance").select("status").gte("day", ym + "-01").lt("day", next + "-01"));
  const pd = att.reduce((a, x) => a + (x.status === "P" ? 1 : 0.5), 0);
  if (!pd) return blEdit("No housekeeping attendance found for " + mLabel(ym));
  const items = BLC.items.filter((i) => i.head_id === BE.bill.head_id && i.active);
  const it = items.find((i) => /day/.test(i.unit)) || items[0];
  if (!it) return blEdit("Add a per-day item to the housekeeping rate list first");
  const ex = BE.lines.find((l) => l.particular_id === it.id);
  if (ex) ex.qty = pd; else BE.lines.push({ particular_id: it.id, item_name: it.name, unit: it.unit, rate: it.rate, qty: pd, extra_amount: 0, extra_reason: null, block: "", work_date: null, note: `From attendance (${att.length} marks)` });
  BE.dirty = true; blEdit(); toast(`${pd} person-days filled from attendance`);
}
function blCheck() {
  if (!BE.bill.head_id) return "Choose the bill head";
  for (const [i, l] of BE.lines.entries()) {
    if (!l.particular_id) return `Item ${i + 1}: choose from the rate list`;
    if (!(Number(l.qty) > 0)) return `Item ${i + 1}: quantity must be more than 0`;
    if (Number(l.extra_amount) && !(l.extra_reason || "").trim()) return `Item ${i + 1}: write why the extra ₹${l.extra_amount} is charged`;
  }
  return null;
}
async function blSave(silent) {
  const err = blCheck(); if (err) { blEdit(err); return false; }
  const b = BE.bill, row = { head_id: b.head_id, vendor_id: b.vendor_id || null, bill_month: b.bill_month, bill_no: b.bill_no || null, bill_date: b.bill_date || null,
    gst_amount: Number(b.gst_amount) || 0, tds_amount: Number(b.tds_amount) || 0, round_off: Number(b.round_off) || 0, notes: b.notes || null };
  const { data: saved, error } = b.id ? await sb.from("bills").update(row).eq("id", b.id).select().single() : await sb.from("bills").insert(row).select().single();
  if (error) { blEdit(error.message); return false; }
  BE.bill = saved;
  // lines: replace all (draft only)
  const { error: e1 } = await sb.from("bill_lines").delete().eq("bill_id", saved.id);
  if (e1) { blEdit(e1.message); return false; }
  if (BE.lines.length) {
    const { data: ls, error: e2 } = await sb.from("bill_lines").insert(BE.lines.map((l, k) => ({ bill_id: saved.id, particular_id: l.particular_id, qty: Number(l.qty),
      extra_amount: Number(l.extra_amount) || 0, extra_reason: Number(l.extra_amount) ? (l.extra_reason || "").trim() : null, block: l.block || "", work_date: l.work_date || null, note: (l.note || "").trim() || null, sort: k }))).select();
    if (e2) { blEdit(e2.message); return false; }
    BE.lines = ls.sort((a, z) => a.sort - z.sort);
  }
  BE.dirty = false;
  if (!silent) { toast("Bill saved"); blEdit(); }
  return true;
}
async function blApprove() {
  if (!BE.lines.length) return blEdit("Add at least one item");
  if (!(await blSave(true))) return;
  if (!confirm(`Approve this bill of ${inr(BE.lines.reduce((a, l) => a + Number(l.amount), 0) + Number(BE.bill.gst_amount) + Number(BE.bill.round_off), 2)}? After approval it cannot be changed.`)) return blEdit();
  const { data, error } = await sb.from("bills").update({ status: "approved" }).eq("id", BE.bill.id).select().single();
  if (error) return blEdit(error.message);
  BE.bill = data; toast("Approved");
  if (BE.pay.on) {
    const P = BE.pay, amt = Number((await q(sb.from("bill_totals").select("payable_amount").eq("id", BE.bill.id).single())).payable_amount);
    P.key ||= "bp-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random());
    const { data: r, error: e2 } = await sb.rpc("acc_bill_pay", { p_bill: BE.bill.id, p_date: P.date, p_amount: amt, p_ledger: P.ledger || BE.opts[0]?.id, p_mode: P.mode, p_ref: P.ref, p_note: null, p_key: P.key });
    if (e2) toast("Approved, but payment not saved: " + friendly(e2), "err"); else toast(`Payment saved as ${r.vno}`);
    await blReload();
  }
  blEdit();
}
// ---------- payments = payment vouchers (part payments allowed; the bill turns "paid" when fully paid) ----------
const blPayDefault = () => ({ on: false, date: todayISO(), ledger: "", mode: BL_PAY[0], ref: "" });
async function blPayOpts() { const { data } = await sb.rpc("acc_pay_options"); return data || []; }
async function blPays(id) { if (!id) return null; const { data } = await sb.rpc("acc_bill_payments", { p_bill: id }); return data; }
async function blReload() {
  BE.bill = await q(sb.from("bills").select("*").eq("id", BE.bill.id).single()); BE.pays = await blPays(BE.bill.id);
}
const blOptSel = (id, sel, on) => `<select id="${id}" ${on || ""}>${(BE.opts || []).map((o) => `<option value="${o.id}" ${o.id === sel ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>`;
function blPaySection(b, payable) {
  if (b.status === "cancelled") return "";
  if (b.status === "draft") {
    const P = BE.pay;
    return `<div class="card" style="margin-top:12px;background:#f8fafc"><label style="display:flex;gap:8px;align-items:center;margin:0;font-weight:700"><input type="checkbox" ${P.on ? "checked" : ""} onchange="BE.pay.on=this.checked;blEdit()"> 💳 Already paid / pay now – record the payment when I approve</label>
      ${P.on ? `<div class="fgrid" style="margin-top:8px"><div><label>Paid on</label><input type="date" value="${P.date}" onchange="BE.pay.date=this.value"></div>
        <div><label>Paid from</label>${blOptSel("bpL", P.ledger, `onchange="BE.pay.ledger=this.value"`)}</div>
        <div><label>Mode</label><select onchange="BE.pay.mode=this.value">${BL_PAY.map((x) => `<option ${x === P.mode ? "selected" : ""}>${x}</option>`).join("")}</select></div>
        <div><label>UTR / cheque no.</label><input value="${esc(P.ref)}" oninput="BE.pay.ref=this.value"></div></div>
        <p class="help" style="margin:6px 0 0">A payment voucher of ${inr(payable, 2)} is created on approval. For part payments, approve first and use “💳 Add payment”.</p>` : ""}</div>`;
  }
  const X = BE.pays; if (!X) return "";
  const vs = X.vouchers || [], paid = Number(X.paid) || 0, bal = Number(X.payable) - paid;
  if (!vs.length && b.status === "paid") return "";
  return `<div class="card" style="margin-top:12px"><div class="row"><h3 style="margin:0">💳 Payments</h3><span style="flex:1"></span>
      <span class="chip">${inr(paid, 2)} paid${bal > 0.5 ? ` · <b>${inr(bal, 2)} to pay</b>` : " · fully paid ✅"}</span></div>
    ${vs.length ? `<table class="btable"><thead><tr><th>Voucher</th><th>Date</th><th>From · ref</th><th class="r">Amount</th><th></th></tr></thead><tbody>
      ${vs.map((v) => `<tr style="${v.status === "cancelled" ? "opacity:.5" : ""}"><td><b>${esc(v.vno)}</b>${v.status === "cancelled" ? `<br><small style="color:#dc2626">Cancelled · ${esc(v.cancel_note || "")}</small>` : ""}</td><td>${fmtD(v.vdate)}</td>
        <td>${esc(v.from || "")}<br><small class="muted">${esc(v.pay_mode || "")} ${esc(v.ref || "")}</small></td><td class="r"><b>${inr(v.amount, 2)}</b></td>
        <td class="gact"><button class="btn s xs" onclick="blPayPrint('${v.id}')">🖨️</button>${v.status === "posted" ? ` <button class="btn s xs" onclick="blPayCancel('${v.id}')">Cancel</button>` : ""}</td></tr>`).join("")}</tbody></table>`
      : `<p class="muted" style="margin:6px 0 0">No payment yet.</p>`}</div>`;
}
async function blPay() {
  const bal = Number(BE.pays?.payable || 0) - Number(BE.pays?.paid || 0);
  modal(`<h2>💳 Add payment</h2><div class="fgrid">
      <div><label>Paid on</label><input type="date" id="pyD" value="${todayISO()}"></div>
      <div><label>Amount (₹)</label><input type="number" step="0.01" inputmode="decimal" id="pyA" value="${bal > 0 ? bal.toFixed(2) : ""}"></div>
      <div><label>Paid from</label>${blOptSel("pyL", BE.opts?.[0]?.id)}</div>
      <div><label>Mode</label><select id="pyM">${BL_PAY.map((p) => `<option>${p}</option>`).join("")}</select></div>
      <div><label>Reference (UTR / cheque no.)</label><input id="pyR"></div>
      <div><label>Note (optional)</label><input id="pyN" placeholder="e.g. advance, part payment"></div></div>
    <p class="help">Saved as a payment voucher. The bill becomes “Paid” when the full ${inr(bal, 2)} is paid.</p>
    <div class="factions"><button class="btn s" onclick="this.closest('.modal').remove()">Back</button><button class="btn g" onclick="blPaySave(this)">💳 Save payment</button></div>`);
}
async function blPaySave(btn) {
  const v = (id) => document.getElementById(id).value.trim();
  BE.payKey ||= "bp-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random());
  if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = "Saving…"; }
  const { data, error } = await sb.rpc("acc_bill_pay", { p_bill: BE.bill.id, p_date: v("pyD"), p_amount: v("pyA"), p_ledger: v("pyL"), p_mode: v("pyM"), p_ref: v("pyR"), p_note: v("pyN"), p_key: BE.payKey });
  if (error) { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } return toast(friendly(error), "err"); }
  BE.payKey = null;
  document.querySelectorAll(".modal:not(#beModal)").forEach((x) => x.remove()); toast(data.paid ? `Bill fully paid · ${data.vno}` : `Part payment saved · ${data.vno}`);
  await blReload(); blEdit();
}
async function blPayCancel(id) {
  const why = prompt("Reason for cancelling this payment?"); if (!why) return;
  const { error } = await sb.rpc("acc_cancel_voucher", { p_id: id, p_reason: why }); if (error) return toast(friendly(error), "err");
  toast("Payment cancelled"); await blReload(); blEdit();
}
function blPayPrint(id) {
  const v = (BE.pays?.vouchers || []).find((x) => x.id === id); if (!v) return;
  bkPrintHtml({ ...v, vtype: "payment" }, [{ name: "Sundry creditors – " + (v.party || "vendor"), dr: v.amount, cr: 0 }, { name: v.from || "Bank", dr: 0, cr: v.amount }]);
}
async function blCancel() {
  const why = prompt("Why cancel this bill? (it stays in the records as cancelled)"); if (!why) return;
  const { data, error } = await sb.from("bills").update({ status: "cancelled", cancel_note: why }).eq("id", BE.bill.id).select().single();
  if (error) return toast(error.message, "err");
  BE.bill = data; blEdit();
}
async function blDelete() {
  if (!confirm("Delete this draft bill?")) return;
  const { error } = await sb.from("bills").delete().eq("id", BE.bill.id);
  if (error) return toast(error.message, "err");
  BE = null; closeModal(); go("bills");
}
function blClose() {
  if (BE?.dirty && BE.bill.status === "draft" && !confirm("Close without saving changes?")) return;
  BE = null; closeModal(); if (tab === "bills" || tab === "billDash") go(tab);
}
async function blUpload(inp) {
  const f = inp.files[0]; if (!f) return;
  if (f.size > 10 * 1024 * 1024) return toast("This file is larger than 10 MB – please choose a smaller file.", "err");
  const ext = (f.name.split(".").pop() || "jpg").toLowerCase().replace("jpeg", "jpg");
  const path = `${ymOf(BE.bill.bill_month)}/${BE.bill.id}_${Date.now()}.${ext}`;
  const { error } = await sb.storage.from("bills").upload(path, f, { contentType: f.type || (ext === "pdf" ? "application/pdf" : "image/jpeg") });
  if (error) return toast(error.message, "err");
  const { data, error: e2 } = await sb.from("bills").update({ file_path: path }).eq("id", BE.bill.id).select().single();
  if (e2) return toast(e2.message, "err");
  BE.bill = data; toast("Copy attached"); blEdit();
}
async function blViewFile() {
  const { data } = await sb.storage.from("bills").createSignedUrl(BE.bill.file_path, 900);
  if (data?.signedUrl) window.open(data.signedUrl, "_blank");
}
// printable payment voucher (for the file / auditor)
function blPrint() {
  const C = BLC, b = BE.bill, h = C.head(b.head_id), v = C.vendor(b.vendor_id), L = BE.lines;
  const base = L.reduce((a, l) => a + Number(l.qty) * Number(l.rate), 0), extra = L.reduce((a, l) => a + Number(l.extra_amount), 0);
  const total = base + extra + Number(b.gst_amount) + Number(b.round_off), pay = total - Number(b.tds_amount);
  const w = window.open("", "_blank");
  w.document.write(`<!doctype html><title>Voucher ${esc(b.bill_no || "")}</title><style>body{font:13px system-ui;margin:28px;color:#0f172a}table{width:100%;border-collapse:collapse}td,th{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}.r{text-align:right}h1{font-size:18px;margin:0}.sig{display:flex;gap:30px;margin-top:60px}.sig div{flex:1;border-top:1px solid #0f172a;padding-top:6px;text-align:center}</style>
    <h1>Serenity Space Co-operative Housing Society</h1><p style="margin:4px 0 14px"><b>Payment voucher</b> · ${esc(h.name || "")} · work month ${mLabel(ymOf(b.bill_month))}</p>
    <table style="margin-bottom:12px"><tr><td><b>Vendor</b><br>${esc(v.name || "–")}${v.gstin ? `<br>GSTIN ${esc(v.gstin)}` : ""}${v.pan ? `<br>PAN ${esc(v.pan)}` : ""}</td>
      <td><b>Vendor bill no.</b> ${esc(b.bill_no || "–")}<br><b>Bill date</b> ${b.bill_date ? fmtD(b.bill_date) : "–"}<br><b>Status</b> ${BL_STATUS[b.status][0]}${b.paid_on ? `<br><b>Paid</b> ${fmtD(b.paid_on)} · ${esc(b.pay_mode || "")} ${esc(b.pay_ref || "")}` : ""}</td></tr></table>
    <table><tr><th>#</th><th>Item</th><th>Block</th><th>Date</th><th class="r">Rate</th><th class="r">Qty</th><th class="r">Extra</th><th>Extra reason / note</th><th class="r">Amount</th></tr>
    ${L.map((l, i) => `<tr><td>${i + 1}</td><td>${esc(l.item_name)}</td><td>${esc(l.block || "Common")}</td><td>${l.work_date ? fmtD(l.work_date) : ""}</td><td class="r">${inr(l.rate, 2)}/${esc(l.unit)}</td><td class="r">${n2(l.qty)}</td><td class="r">${Number(l.extra_amount) ? inr(l.extra_amount, 2) : ""}</td><td>${esc([l.extra_reason, l.note].filter(Boolean).join(" · "))}</td><td class="r">${inr(l.amount, 2)}</td></tr>`).join("")}
    <tr><td colspan="8" class="r">Rate-list amount</td><td class="r">${inr(base, 2)}</td></tr><tr><td colspan="8" class="r">Extra charges</td><td class="r">${inr(extra, 2)}</td></tr>
    ${Number(b.gst_amount) ? `<tr><td colspan="8" class="r">GST</td><td class="r">${inr(b.gst_amount, 2)}</td></tr>` : ""}${Number(b.round_off) ? `<tr><td colspan="8" class="r">Round off</td><td class="r">${inr(b.round_off, 2)}</td></tr>` : ""}
    <tr><td colspan="8" class="r"><b>Bill total</b></td><td class="r"><b>${inr(total, 2)}</b></td></tr>
    ${Number(b.tds_amount) ? `<tr><td colspan="8" class="r">Less TDS</td><td class="r">${inr(b.tds_amount, 2)}</td></tr>` : ""}<tr><td colspan="8" class="r"><b>Net payable</b></td><td class="r"><b>${inr(pay, 2)}</b></td></tr></table>
    ${b.notes ? `<p><b>Notes:</b> ${esc(b.notes)}</p>` : ""}
    <div class="sig"><div>Prepared by</div><div>Secretary</div><div>Treasurer</div><div>Chairman</div></div>
    <script>setTimeout(()=>print(),300)<\/script>`);
  w.document.close();
}

// =====================================================================
// 📋 Rate list (particulars) per head
// =====================================================================
VIEWS.billRates = async (m) => {
  const C = await blConfig(true);
  const used = await q(sb.from("bill_lines").select("particular_id"));
  const usedN = used.reduce((a, x) => ((a[x.particular_id] = (a[x.particular_id] || 0) + 1), a), {});
  m.innerHTML = `<p class="help">Only items in this list can be put in a bill, at this rate. Anything more is added in the bill as an <b>extra ₹ with a reason</b>.
      Changing a rate here affects new bills only – old bills keep their rate.</p>
    ${C.heads.map((h) => { const its = C.items.filter((i) => i.head_id === h.id);
      return `<div class="card"><div class="ghead"><h3>${h.icon} ${esc(h.name)} ${h.active ? "" : '<span class="chip">inactive</span>'}</h3></div>
        ${its.length ? `<table><thead><tr><th>Item / work</th><th>Unit</th><th class="r">Rate ₹</th><th>Notes</th><th class="r">Used</th><th></th></tr></thead><tbody>
          ${its.map((i) => `<tr style="${i.active ? "" : "opacity:.5"}"><td><input id="rn_${i.id}" value="${esc(i.name)}" style="width:100%;min-width:220px;box-sizing:border-box"></td>
            <td><select id="ru_${i.id}">${[...new Set([...BL_UNITS, i.unit])].map((u) => `<option ${u === i.unit ? "selected" : ""}>${u}</option>`).join("")}</select></td>
            <td class="r"><input id="rr_${i.id}" type="number" step="0.01" value="${i.rate}" style="width:100px;text-align:right"></td>
            <td><input id="rt_${i.id}" value="${esc(i.notes || "")}" style="width:100%;min-width:120px;box-sizing:border-box"></td>
            <td class="r">${usedN[i.id] || 0}</td>
            <td style="white-space:nowrap"><button class="btn xs" onclick="blSaveRate('${i.id}')">Save</button>
              <button class="btn s xs" onclick="blToggleRate('${i.id}',${!i.active})">${i.active ? "Stop using" : "Use again"}</button>
              ${usedN[i.id] ? "" : `<button class="btn s xs" onclick="blDelRate('${i.id}')">🗑️</button>`}</td></tr>`).join("")}</tbody></table>` : `<div class="empty">No items yet.</div>`}
        <div class="row" style="margin-top:10px;background:var(--sbg);padding:10px;border-radius:10px">
          <div style="flex:1;min-width:220px"><label>New item / work</label><input id="nn_${h.id}" placeholder="e.g. Terrace valve replacement" style="width:100%;box-sizing:border-box"></div>
          <div><label>Unit</label><select id="nu_${h.id}">${BL_UNITS.map((u) => `<option>${u}</option>`).join("")}</select></div>
          <div><label>Rate ₹</label><input id="nr_${h.id}" type="number" step="0.01" style="width:100px"></div>
          <button class="btn" onclick="blAddRate('${h.id}')">➕ Add</button></div></div>`; }).join("")}`;
};
async function blAddRate(hid) {
  const v = (k) => document.getElementById(k + "_" + hid).value.trim();
  if (!v("nn") || v("nr") === "") return toast("Please enter the item and its rate to continue.", "err");
  await q(sb.from("bill_particulars").insert({ head_id: hid, name: v("nn"), unit: v("nu"), rate: Number(v("nr")), sort: 100 }));
  toast("Added"); go("billRates");
}
async function blSaveRate(id) {
  const v = (k) => document.getElementById(k + "_" + id).value.trim();
  await q(sb.from("bill_particulars").update({ name: v("rn"), unit: v("ru"), rate: Number(v("rr")), notes: v("rt") || null, updated_at: new Date().toISOString() }).eq("id", id));
  toast("Saved – new bills will use this rate"); BLC = null;
}
async function blToggleRate(id, active) { await q(sb.from("bill_particulars").update({ active }).eq("id", id)); go("billRates"); }
async function blDelRate(id) { if (!confirm("Delete this item?")) return; await q(sb.from("bill_particulars").delete().eq("id", id)); go("billRates"); }

// =====================================================================
// ⚙️ Bill heads & vendors
// =====================================================================
VIEWS.billSetup = async (m) => {
  const C = await blConfig(true);
  m.innerHTML = `<div class="card"><h3>Bill heads</h3>
      <p class="help"><b>Per block</b> = each item is booked against a block (plumbing, electrical) so you can compare blocks. <b>Monthly</b> = a bill is expected every month (you get a reminder on the Bills page). Budget is optional (₹ per month).</p>
      <table class="btable"><thead><tr><th>Icon</th><th>Name</th><th>Code</th><th>Colour</th><th>Per block</th><th>Monthly</th><th>Budget / month ₹</th><th>Active</th><th></th></tr></thead><tbody>
      ${C.heads.map((h) => `<tr><td data-l="Icon"><input id="hi_${h.id}" value="${esc(h.icon)}" style="width:50px"></td><td data-l="Name"><input id="hn_${h.id}" value="${esc(h.name)}"></td>
        <td data-l="Code"><input id="hc_${h.id}" value="${esc(h.code)}" style="width:70px"></td><td data-l="Colour"><input id="hk_${h.id}" type="color" value="${h.color}"></td>
        <td data-l="Per block"><input id="hb_${h.id}" type="checkbox" ${h.per_block ? "checked" : ""}></td><td data-l="Monthly"><input id="hm_${h.id}" type="checkbox" ${h.monthly ? "checked" : ""}></td>
        <td data-l="Budget"><input id="hg_${h.id}" type="number" value="${h.budget_month ?? ""}" style="width:100px"></td><td data-l="Active"><input id="ha_${h.id}" type="checkbox" ${h.active ? "checked" : ""}></td>
        <td><button class="btn xs" onclick="blSaveHead('${h.id}')">Save</button></td></tr>`).join("")}</tbody></table>
      <div class="row" style="margin-top:10px"><div><label>New head</label><input id="nhName" placeholder="e.g. Lift AMC"></div><div><label>Code</label><input id="nhCode" placeholder="LIFT" style="width:80px"></div>
        <div><label>Icon</label><input id="nhIcon" value="🧾" style="width:50px"></div><label style="display:flex;gap:6px;align-items:center;color:var(--text)"><input type="checkbox" id="nhBlock"> per block</label>
        <button class="btn" onclick="blAddHead()">➕ Add head</button></div></div>
    <div class="card"><div class="ghead"><h3>Vendors / agencies</h3></div>
      <table class="btable"><thead><tr><th>Name</th><th>Usual head</th><th>Mobile</th><th>GSTIN</th><th>PAN</th><th>Notes</th><th>Active</th><th></th></tr></thead><tbody>
      ${C.vendors.map((v) => `<tr><td data-l="Name"><input id="vn_${v.id}" value="${esc(v.name)}"></td>
        <td data-l="Head"><select id="vh_${v.id}"><option value="">–</option>${C.heads.map((h) => `<option value="${h.id}" ${h.id === v.head_id ? "selected" : ""}>${h.icon} ${esc(h.name)}</option>`).join("")}</select></td>
        <td data-l="Mobile"><input id="vp_${v.id}" value="${esc(v.phone || "")}" style="width:120px"></td><td data-l="GSTIN"><input id="vg_${v.id}" value="${esc(v.gstin || "")}" style="width:150px"></td>
        <td data-l="PAN"><input id="vx_${v.id}" value="${esc(v.pan || "")}" style="width:110px"></td><td data-l="Notes"><input id="vt_${v.id}" value="${esc(v.notes || "")}"></td>
        <td data-l="Active"><input id="va_${v.id}" type="checkbox" ${v.active ? "checked" : ""}></td><td><button class="btn xs" onclick="blSaveVendor('${v.id}')">Save</button></td></tr>`).join("") || `<tr><td colspan="8" class="empty">No vendors yet.</td></tr>`}</tbody></table>
      <div class="row" style="margin-top:10px"><div><label>New vendor</label><input id="nvName" placeholder="Agency / person name"></div>
        <div><label>Usual head</label><select id="nvHead">${C.heads.map((h) => `<option value="${h.id}">${h.icon} ${esc(h.name)}</option>`).join("")}</select></div>
        <div><label>Mobile</label><input id="nvPhone" style="width:120px"></div><button class="btn" onclick="blAddVendor()">➕ Add vendor</button></div></div>`;
};
async function blSaveHead(id) {
  const v = (k) => document.getElementById(k + "_" + id), budget = v("hg").value;
  await q(sb.from("bill_heads").update({ icon: v("hi").value.trim() || "🧾", name: v("hn").value.trim(), code: v("hc").value.trim().toUpperCase(), color: v("hk").value,
    per_block: v("hb").checked, monthly: v("hm").checked, budget_month: budget === "" ? null : Number(budget), active: v("ha").checked }).eq("id", id));
  toast("Saved"); BLC = null;
}
async function blAddHead() {
  const v = (k) => document.getElementById(k);
  if (!v("nhName").value.trim() || !v("nhCode").value.trim()) return toast("Please enter the name and the code to continue.", "err");
  const colors = ["#be185d", "#4d7c0f", "#b45309", "#1d4ed8", "#0f766e", "#9333ea"];
  await q(sb.from("bill_heads").insert({ name: v("nhName").value.trim(), code: v("nhCode").value.trim().toUpperCase(), icon: v("nhIcon").value.trim() || "🧾",
    per_block: v("nhBlock").checked, monthly: !v("nhBlock").checked, color: colors[BLC.heads.length % colors.length], sort: BLC.heads.length + 1 }));
  toast("Head added – now add its rate list"); go("billSetup");
}
async function blSaveVendor(id) {
  const v = (k) => document.getElementById(k + "_" + id);
  await q(sb.from("bill_vendors").update({ name: v("vn").value.trim(), head_id: v("vh").value || null, phone: v("vp").value.trim() || null, gstin: v("vg").value.trim().toUpperCase() || null,
    pan: v("vx").value.trim().toUpperCase() || null, notes: v("vt").value.trim() || null, active: v("va").checked }).eq("id", id));
  toast("Saved"); BLC = null;
}
async function blAddVendor() {
  const v = (k) => document.getElementById(k);
  if (!v("nvName").value.trim()) return toast("Please enter the vendor name to continue.", "err");
  await q(sb.from("bill_vendors").insert({ name: v("nvName").value.trim(), head_id: v("nvHead").value || null, phone: v("nvPhone").value.trim() || null }));
  toast("Vendor added"); go("billSetup");
}
