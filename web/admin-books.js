// ===================== Accounts → books: vouchers, trial balance, I&E, balance sheet, ledgers, members, FDs & funds =====================
const BK = { vt: "", vq: "", rep: "tb", led: "", hideZero: true, mq: "", mb: "", L: null, opts: null };
const VT = { receipt: ["🟢 Receipt", "RV", "#16a34a"], payment: ["🔴 Payment", "PV", "#dc2626"], journal: ["🔵 Journal", "JV", "#2563eb"], contra: ["🟣 Contra", "CV", "#7c3aed"] };
const GRP = { asset: "Assets", liability: "Liabilities & funds", equity: "Surplus account", income: "Income", expense: "Expenditure" };
// one-time key per open form: a retried or double-clicked save is recorded once on the server
const bkKey = (p) => p + "-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + "-" + Math.random().toString(36).slice(2));
const bkBusy = (b) => { if (b) { b.dataset.t = b.textContent; b.disabled = true; b.textContent = "Saving…"; } };
const bkR = (v) => ACC.inr(v), bkDC = (v) => (Math.abs(v) < 0.005 ? "–" : `${ACC.inr(Math.abs(v))} ${v > 0 ? "Dr" : "Cr"}`);
const bkMon = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("en-IN", { month: "short", year: "numeric" });
const fyRange = (fy) => { const s = `${fy.slice(0, 4)}-${String(AC.Y?.cfg?.fy_start_month || 4).padStart(2, "0")}-01`; const e = `${Number(s.slice(0, 4)) + 1}${s.slice(4)}`; return [s, e]; };

async function bkLedgers(force) {
  if (!BK.L || force) BK.L = await q(sb.from("acc_ledgers").select("*").order("code", { nullsFirst: false }).order("name"));
  return BK.L;
}
async function bkPayOpts() { if (!BK.opts) BK.opts = await q(sb.rpc("acc_pay_options")); return BK.opts; }
const bkLedName = (id) => (BK.L || []).find((l) => l.id === id)?.name || "";
function bkLedSelect(id, sel, filter = () => true, extra = "") {
  const g = {}; (BK.L || []).filter((l) => l.active && filter(l)).forEach((l) => (g[l.grp] ||= []).push(l));
  return `<select id="${id}" ${extra}><option value="">– choose –</option>${Object.keys(GRP).filter((k) => g[k]).map((k) => `<optgroup label="${GRP[k]}">${g[k].map((l) => `<option value="${l.id}" ${l.id === sel ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</optgroup>`).join("")}</select>`;
}
const bkMoney = (l) => l.code === "1000" || l.sub === "Bank";

// amount in words, Indian style (for printed vouchers)
function bkWords(n) {
  n = Math.round(Number(n) || 0); if (!n) return "Zero";
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x) => (x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : ""));
  const three = (x) => (x >= 100 ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " + two(x % 100) : "") : two(x));
  const parts = [[10000000, "Crore"], [100000, "Lakh"], [1000, "Thousand"]]; let out = [];
  for (const [d, w] of parts) if (n >= d) { out.push(two(Math.floor(n / d)) + " " + w); n %= d; }
  if (n) out.push(three(n));
  return out.join(" ");
}

// ---------- vouchers ----------
VIEWS.accVouchers = async (m) => {
  await acLoad(); await bkLedgers();
  const [s, e] = fyRange(AC.fy);
  let qq = sb.from("acc_vouchers").select("*, acc_voucher_lines(*)").gte("vdate", s).lt("vdate", e).order("vdate", { ascending: false }).order("vno", { ascending: false }).limit(1000);
  if (BK.vt) qq = qq.eq("vtype", BK.vt);
  let rows = await q(qq);
  const tot = (v) => v.acc_voucher_lines.reduce((a, l) => a + Number(l.dr), 0);
  if (BK.vq) { const t = BK.vq.toLowerCase(); rows = rows.filter((v) => [v.vno, v.party, v.narration, v.ref].join(" ").toLowerCase().includes(t) || String(tot(v)).includes(t)); }
  const posted = rows.filter((v) => v.status === "posted");
  m.innerHTML = `${acFyPick("accVouchers")}
    <div class="card"><div class="row" style="flex-wrap:wrap;gap:8px">${Object.entries(VT).map(([k, [l]]) => `<button class="btn ${k === "receipt" || k === "payment" ? "" : "s"}" onclick="bkVoucher('${k}')">➕ ${l}</button>`).join("")}</div>
      <p class="help" style="margin:8px 0 0">Bill payments are made from the bill itself (Billing → bill → 💳 Payments) and appear here as payment vouchers.</p></div>
    <div class="kpis">${Object.entries(VT).map(([k, [l]]) => { const r = posted.filter((v) => v.vtype === k); return `<div class="kpi" style="cursor:pointer" onclick="BK.vt='${BK.vt === k ? "" : k}';go('accVouchers')"><div class="v">${r.length}</div><div class="l">${l} · ${acK(r.reduce((a, v) => a + tot(v), 0))}</div></div>`; }).join("")}</div>
    <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><input placeholder="🔎 Search number, party, amount…" value="${esc(BK.vq)}" onchange="BK.vq=this.value;go('accVouchers')" style="flex:1;min-width:180px">
        ${BK.vt ? `<span class="chip">${VT[BK.vt][0]} <a href="#" onclick="BK.vt='';go('accVouchers');return false">✖</a></span>` : ""}</div>
      ${rows.length ? `<table class="btable"><thead><tr><th>No.</th><th>Date</th><th>Party / narration</th><th class="r">Amount</th><th></th></tr></thead><tbody>
        ${rows.map((v) => `<tr style="${v.status === "cancelled" ? "opacity:.5" : ""}"><td><b style="color:${VT[v.vtype][2]}">${esc(v.vno || "")}</b>${v.bill_id ? ` <span class="chip">bill</span>` : ""}</td><td>${fmtDate(v.vdate)}</td>
          <td>${esc(v.party || "")}${v.party && v.narration ? "<br>" : ""}<span class="muted">${esc(v.narration || "")}</span>${v.status === "cancelled" ? `<br><b style="color:#dc2626">Cancelled</b> <span class="muted">${esc(v.cancel_note || "")}</span>` : ""}</td>
          <td class="r"><b>${bkR(tot(v))}</b></td><td class="gact"><button class="btn s xs" onclick="bkPrint('${v.id}')">🖨️</button>${v.status === "posted" ? ` <button class="btn s xs" onclick="bkCancel('${v.id}')">Cancel</button>` : ""}</td></tr>`).join("")}</tbody></table>`
        : `<div class="acempty"><div class="big">🧾</div><p class="muted">No vouchers yet for FY ${AC.fy}.</p></div>`}</div>`;
};

async function bkVoucher(type) {
  await bkLedgers(); const opts = await bkPayOpts();
  const money = `<select id="bvM">${opts.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select>`;
  const head = `<h3>${VT[type][0]} voucher</h3><div class="fgrid"><div><label>Date</label><input id="bvD" type="date" value="${todayISO()}"></div><div><label>Mode</label><select id="bvMo">${["NEFT / RTGS", "UPI", "Cheque", "Cash", "Adjustment"].map((x) => `<option>${x}</option>`).join("")}</select></div></div>`;
  let body = "";
  if (type === "receipt" || type === "payment") {
    body = `<label>${type === "receipt" ? "Received from" : "Paid to"}</label><input id="bvP" placeholder="${type === "receipt" ? "e.g. A-101 · Mr Patel" : "e.g. vendor name"}">
      <label>${type === "receipt" ? "Income head / account" : "Expense head / account"}</label>${bkLedSelect("bvL", "", (l) => !bkMoney(l))}
      <div class="fgrid"><div><label>Amount (₹)</label><input id="bvA" type="number" inputmode="decimal"></div><div><label>${type === "receipt" ? "Received into" : "Paid from"}</label>${money}</div></div>
      ${type === "receipt" ? `<label>Flat (optional)</label><input id="bvF" placeholder="e.g. E-903">` : ""}`;
  } else if (type === "contra") {
    body = `<p class="help">Money moving between your own accounts – cash deposit, withdrawal, bank to bank, or putting money in an FD.</p>
      <div class="fgrid"><div><label>From</label>${bkLedSelect("bvFr", "", (l) => bkMoney(l) || l.code === "1300")}</div><div><label>To</label>${bkLedSelect("bvTo", "", (l) => bkMoney(l) || l.code === "1300")}</div></div>
      <label>Amount (₹)</label><input id="bvA" type="number" inputmode="decimal">`;
  } else {
    body = `<p class="help">Adjustments with no cash movement – e.g. transfer to sinking fund, provisions, corrections. Debit must equal credit.</p>
      <div id="bvJ"></div><button class="btn s xs" onclick="bkJRow()">➕ Line</button> <span id="bvJT" class="muted" style="margin-left:8px"></span>`;
  }
  acModal(`${head}${body}<label>Reference (UTR / cheque / receipt no.)</label><input id="bvR"><label>Narration</label><input id="bvN" placeholder="What is this for?">
    <div class="factions"><button class="btn" onclick="bkSaveVoucher('${type}')">💾 Save voucher</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  if (type === "receipt" || type === "payment") document.getElementById("bvMo").value = "UPI";
  if (type === "journal") { bkJRow(); bkJRow(); }
}
function bkJRow() {
  const box = document.getElementById("bvJ"), d = document.createElement("div"); d.className = "fgrid bvj"; d.style.gridTemplateColumns = "2fr 1fr 1fr";
  d.innerHTML = `<div>${bkLedSelect("", "", () => true, 'class="jl"')}</div><div><input class="jd" type="number" inputmode="decimal" placeholder="Debit" oninput="bkJTot()"></div><div><input class="jc" type="number" inputmode="decimal" placeholder="Credit" oninput="bkJTot()"></div>`;
  box.appendChild(d);
}
function bkJTot() {
  let d = 0, c = 0; document.querySelectorAll(".bvj").forEach((r) => { d += Number(r.querySelector(".jd").value) || 0; c += Number(r.querySelector(".jc").value) || 0; });
  const el = document.getElementById("bvJT"); el.innerHTML = `Dr ${bkR(d)} · Cr ${bkR(c)} ${Math.abs(d - c) < 0.005 && d > 0 ? "✅" : `<b style="color:#dc2626">difference ${bkR(Math.abs(d - c))}</b>`}`;
}
async function bkSaveVoucher(type) {
  const v = (x) => (document.getElementById(x)?.value || "").trim(), A = Number(v("bvA"));
  let lines = [];
  if (type === "receipt" || type === "payment") {
    if (!v("bvL")) return toast("Choose the head / account.", "err"); if (!(A > 0)) return toast("Enter the amount.", "err");
    lines = type === "receipt" ? [{ ledger_id: v("bvM"), dr: A }, { ledger_id: v("bvL"), cr: A, flat: v("bvF") }] : [{ ledger_id: v("bvL"), dr: A }, { ledger_id: v("bvM"), cr: A }];
  } else if (type === "contra") {
    if (!v("bvFr") || !v("bvTo") || v("bvFr") === v("bvTo")) return toast("Choose two different accounts.", "err"); if (!(A > 0)) return toast("Enter the amount.", "err");
    lines = [{ ledger_id: v("bvTo"), dr: A }, { ledger_id: v("bvFr"), cr: A }];
  } else {
    document.querySelectorAll(".bvj").forEach((r) => { const l = r.querySelector(".jl").value, d = Number(r.querySelector(".jd").value) || 0, c = Number(r.querySelector(".jc").value) || 0; if (l && (d || c)) lines.push({ ledger_id: l, dr: d, cr: c }); });
    if (lines.length < 2) return toast("Add at least two lines.", "err");
  }
  BK.vKey ||= bkKey("v"); bkBusy(document.querySelector(".modal .factions .btn:not(.s)"));
  const r = await q(sb.rpc("acc_save_voucher", { p: { key: BK.vKey, vtype: type, vdate: v("bvD"), party: v("bvP"), narration: v("bvN"), ref: v("bvR"), pay_mode: v("bvMo"), lines } }));
  BK.vKey = null;
  document.querySelector(".modal")?.remove(); toast(`Saved as ${r.vno}`); AC.Y = null; go(tab);
}
async function bkCancel(id) {
  const why = prompt("Reason for cancelling this voucher?"); if (!why) return;
  await q(sb.rpc("acc_cancel_voucher", { p_id: id, p_reason: why })); toast("Voucher cancelled"); AC.Y = null; go(tab);
}
async function bkPrint(id) {
  await bkLedgers();
  const v = await q(sb.from("acc_vouchers").select("*, acc_voucher_lines(*)").eq("id", id).single());
  bkPrintHtml(v, v.acc_voucher_lines.map((l) => ({ name: bkLedName(l.ledger_id), dr: l.dr, cr: l.cr, note: l.note || l.flat })));
}
function bkPrintHtml(v, lines) {
  const amt = lines.reduce((a, l) => a + Number(l.dr), 0), w = window.open("", "_blank");
  w.document.write(`<!doctype html><html><head><title>${esc(v.vno)}</title><style>body{font-family:system-ui,Arial;margin:28px;color:#111}h1{margin:0;font-size:20px}h2{margin:4px 0 14px;font-size:15px;font-weight:600;color:#555}
    table{width:100%;border-collapse:collapse;margin:12px 0}td,th{border:1px solid #999;padding:7px;text-align:left;font-size:13px}.r{text-align:right}.sig{display:flex;justify-content:space-between;margin-top:60px;font-size:13px}.sig div{border-top:1px solid #333;padding-top:4px;width:28%;text-align:center}</style></head><body>
    <h1>Serenity Space Co-operative Housing Society</h1><h2>${VT[v.vtype][0].replace(/^\S+ /, "")} voucher${v.status === "cancelled" ? " — CANCELLED" : ""}</h2>
    <table><tr><td><b>No.</b> ${esc(v.vno)}</td><td><b>Date</b> ${fmtDate(v.vdate)}</td><td><b>Mode</b> ${esc(v.pay_mode || "–")} ${esc(v.ref || "")}</td></tr>
    <tr><td colspan="3"><b>${v.vtype === "receipt" ? "Received from" : v.vtype === "payment" ? "Paid to" : "Party"}:</b> ${esc(v.party || "–")}</td></tr></table>
    <table><tr><th>Account</th><th class="r">Debit ₹</th><th class="r">Credit ₹</th></tr>${lines.map((l) => `<tr><td>${esc(l.name)}${l.note ? ` <small>(${esc(l.note)})</small>` : ""}</td><td class="r">${Number(l.dr) ? Number(l.dr).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : ""}</td><td class="r">${Number(l.cr) ? Number(l.cr).toLocaleString("en-IN", { minimumFractionDigits: 2 }) : ""}</td></tr>`).join("")}
    <tr><th>Total</th><th class="r">${amt.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</th><th class="r">${amt.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</th></tr></table>
    <p><b>Rupees ${bkWords(amt)} only.</b></p><p><b>Narration:</b> ${esc(v.narration || "")}</p>
    <div class="sig"><div>Prepared by</div><div>Treasurer</div><div>${v.vtype === "receipt" ? "Received by" : "Receiver's signature"}</div></div>
    <script>setTimeout(()=>print(),300)<\/script></body></html>`);
  w.document.close();
}

// ---------- books: trial balance, I&E, balance sheet, ledger, chart of accounts ----------
VIEWS.accBooks = async (m) => {
  await acLoad(); await bkLedgers(true);
  const prev = ACC.fyShift(AC.fy, -1);
  const [B, P] = await Promise.all([q(sb.rpc("acc_books", { p_fy: AC.fy })), q(sb.rpc("acc_books", { p_fy: prev }))]);
  const PB = Object.fromEntries(P.ledgers.map((l) => [l.id, l]));
  const seg = [["tb", "⚖️ Trial balance"], ["ie", "📈 Income & Expenditure"], ["bs", "🏛️ Balance sheet"], ["led", "📒 Ledger"], ["coa", "🗂️ Accounts & opening"]];
  m.innerHTML = `${acFyPick("accBooks")}<div class="acseg" style="margin-bottom:10px">${seg.map(([k, l]) => `<button class="${BK.rep === k ? "on" : ""}" onclick="BK.rep='${k}';go('accBooks')">${l}</button>`).join("")}</div><div id="bkBody"></div>`;
  const body = document.getElementById("bkBody");
  const L = B.ledgers, has = (l) => Math.abs(l.ob) > 0.004 || l.dr || l.cr;
  const note = `<p class="help">Built automatically from vouchers, approved bills (and their payments), money entries and statement uploads. FY ${B.fy}: ${fmtDate(B.start)} – ${fmtDate(B.end)}.</p>`;
  if (BK.rep === "tb") {
    const rows = L.filter((l) => !BK.hideZero || has(l)), td = rows.reduce((a, l) => a + Math.max(0, l.cb), 0), tc = rows.reduce((a, l) => a + Math.max(0, -l.cb), 0);
    BK.xl = [["Code", "Account", "Group", "Opening", "Debit", "Credit", "Closing Dr", "Closing Cr"], ...rows.map((l) => [l.code, l.name, GRP[l.grp], l.ob, l.dr, l.cr, l.cb > 0 ? l.cb : "", l.cb < 0 ? -l.cb : ""])];
    body.innerHTML = `<div class="card"><div class="row"><label style="display:flex;gap:6px;align-items:center;margin:0"><input type="checkbox" ${BK.hideZero ? "checked" : ""} onchange="BK.hideZero=this.checked;go('accBooks')"> Hide accounts with no balance</label><span style="flex:1"></span><button class="btn s" onclick="bkXl('Trial balance')">📊 Excel</button></div>${note}
      <table class="btable"><thead><tr><th>Account</th><th class="r">Opening</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Closing</th></tr></thead><tbody>
      ${rows.map((l) => `<tr><td><a href="#" onclick="BK.led='${l.id}';BK.rep='led';go('accBooks');return false">${esc(l.name)}</a><br><small class="muted">${l.code || ""} · ${GRP[l.grp]}</small></td><td class="r">${bkDC(l.ob)}</td><td class="r">${l.dr ? bkR(l.dr) : ""}</td><td class="r">${l.cr ? bkR(l.cr) : ""}</td><td class="r"><b>${bkDC(l.cb)}</b></td></tr>`).join("")}
      <tr style="background:#f1f5f9"><td><b>Total</b></td><td></td><td></td><td></td><td class="r"><b>Dr ${bkR(td)}<br>Cr ${bkR(tc)}</b></td></tr></tbody></table>
      ${Math.abs(td - tc) > 0.5 ? `<div class="acalert amber"><span>⚠️</span><div><b>Totals differ by ${bkR(Math.abs(td - tc))}</b><small>Opening balances don't agree yet. Enter them in “Accounts & opening”.</small></div></div>` : `<div class="acalert green"><span>✅</span><div><b>Trial balance agrees</b><small>Total debit equals total credit.</small></div></div>`}</div>`;
  } else if (BK.rep === "ie") {
    const amt = (l, g) => (g === "income" ? l.cr - l.dr : l.dr - l.cr), pv = (l, g) => (PB[l.id] ? amt(PB[l.id], g) : 0);
    const part = (g) => L.filter((l) => l.grp === g && (amt(l, g) || pv(l, g)));
    const inc = part("income"), exp = part("expense"), ti = inc.reduce((a, l) => a + amt(l, "income"), 0), te = exp.reduce((a, l) => a + amt(l, "expense"), 0);
    const pti = inc.reduce((a, l) => a + pv(l, "income"), 0), pte = exp.reduce((a, l) => a + pv(l, "expense"), 0), sur = ti - te;
    BK.xl = [["", `FY ${AC.fy}`, `FY ${prev}`], ["EXPENDITURE"], ...exp.map((l) => [l.name, amt(l, "expense"), pv(l, "expense")]), ["Total expenditure", te, pte], [], ["INCOME"], ...inc.map((l) => [l.name, amt(l, "income"), pv(l, "income")]), ["Total income", ti, pti], [], [sur >= 0 ? "Surplus" : "Deficit", Math.abs(sur), Math.abs(pti - pte)]];
    const tbl = (rows, g, t, pt) => `<table class="btable"><thead><tr><th>${g === "income" ? "Income" : "Expenditure"}</th><th class="r">FY ${AC.fy}</th><th class="r">FY ${prev}</th></tr></thead><tbody>${rows.map((l) => `<tr><td>${esc(l.name)}</td><td class="r">${bkR(amt(l, g))}</td><td class="r muted">${bkR(pv(l, g))}</td></tr>`).join("")}
      <tr style="background:#f1f5f9"><td><b>Total</b></td><td class="r"><b>${bkR(t)}</b></td><td class="r"><b>${bkR(pt)}</b></td></tr></tbody></table>`;
    body.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${acK(ti)}</div><div class="l">Income</div></div><div class="kpi"><div class="v">${acK(te)}</div><div class="l">Expenditure</div></div><div class="kpi ${sur >= 0 ? "kg" : "kr"}"><div class="v">${acK(Math.abs(sur))}</div><div class="l">${sur >= 0 ? "Surplus" : "Deficit"} so far</div></div></div>
      <div class="card"><div class="row"><h3 style="margin:0">Income & Expenditure account</h3><span style="flex:1"></span><button class="btn s" onclick="bkXl('Income and Expenditure')">📊 Excel</button></div>${note}
      <div class="grid2">${tbl(exp, "expense", te, pte)}${tbl(inc, "income", ti, pti)}</div>
      <div class="acalert ${sur >= 0 ? "green" : "amber"}"><span>${sur >= 0 ? "✅" : "⚠️"}</span><div><b>${sur >= 0 ? "Excess of income over expenditure" : "Excess of expenditure over income"}: ${bkR(Math.abs(sur))}</b><small>Carried to the Income & Expenditure (surplus) account in the balance sheet.</small></div></div></div>`;
  } else if (BK.rep === "bs") {
    const sur = L.filter((l) => l.grp === "income" || l.grp === "expense").reduce((a, l) => a + (l.cr - l.dr), 0);
    const grp = (g, sign) => { const S = {}; L.filter((l) => l.grp === g && Math.abs(l.cb) > 0.004).forEach((l) => (S[l.sub || "Other"] ||= []).push({ n: l.name, v: sign * l.cb })); return S; };
    const liab = { ...grp("liability", -1) }, eq = L.filter((l) => l.grp === "equity").reduce((a, l) => a - l.cb, 0), ast = grp("asset", 1);
    liab["Income & expenditure account"] = [{ n: "Balance brought forward", v: eq }, { n: `${sur >= 0 ? "Add: surplus" : "Less: deficit"} for the year`, v: sur }];
    const sum = (S) => Object.values(S).flat().reduce((a, x) => a + x.v, 0), tl = sum(liab), ta = sum(ast);
    const side = (S, t, h) => `<table class="btable"><thead><tr><th>${h}</th><th class="r">₹</th></tr></thead><tbody>${Object.entries(S).map(([k, xs]) => `<tr><td colspan="2"><b>${esc(k)}</b></td></tr>${xs.map((x) => `<tr><td style="padding-left:18px">${esc(x.n)}</td><td class="r">${bkR(x.v)}</td></tr>`).join("")}`).join("")}<tr style="background:#f1f5f9"><td><b>Total</b></td><td class="r"><b>${bkR(t)}</b></td></tr></tbody></table>`;
    BK.xl = [["LIABILITIES & FUNDS", ""], ...Object.entries(liab).flatMap(([k, xs]) => [[k], ...xs.map((x) => ["  " + x.n, x.v])]), ["Total", tl], [], ["ASSETS", ""], ...Object.entries(ast).flatMap(([k, xs]) => [[k], ...xs.map((x) => ["  " + x.n, x.v])]), ["Total", ta]];
    body.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">Balance sheet as on ${fmtDate(B.end)}</h3><span style="flex:1"></span><button class="btn s" onclick="bkXl('Balance sheet')">📊 Excel</button></div>${note}
      <div class="grid2">${side(liab, tl, "Liabilities & funds")}${side(ast, ta, "Assets")}</div>
      ${Math.abs(tl - ta) > 0.5 ? `<div class="acalert amber"><span>⚠️</span><div><b>Difference of ${bkR(Math.abs(tl - ta))}</b><small>Usually the opening balances are incomplete. Enter last audited balance sheet figures in “Accounts & opening”.</small></div></div>` : `<div class="acalert green"><span>✅</span><div><b>Balance sheet tallies</b><small>Assets equal liabilities and funds.</small></div></div>`}</div>`;
  } else if (BK.rep === "led") {
    if (!BK.led) BK.led = (L.find((l) => l.sub === "Bank" && has(l)) || L.find(has) || L[0])?.id;
    const l = L.find((x) => x.id === BK.led), tx = BK.led ? await q(sb.rpc("acc_ledger_txns", { p_ledger: BK.led, p_fy: AC.fy })) : [];
    let bal = l?.ob || 0;
    BK.xl = [["Date", "Ref", "Particulars", "Debit", "Credit", "Balance"], ["", "", "Opening balance", "", "", bal], ...tx.map((t) => { bal += t.dr - t.cr; return [t.d, t.ref || "", t.narration || "", t.dr || "", t.cr || "", bal]; })];
    bal = l?.ob || 0;
    body.innerHTML = `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><div style="flex:1;min-width:220px">${bkLedSelect("bkLs", BK.led, () => true, `onchange="BK.led=this.value;go('accBooks')"`)}</div><button class="btn s" onclick="bkXl('Ledger ${esc(l?.name || "")}')">📊 Excel</button></div>
      ${l ? `<div class="kpis" style="margin-top:10px"><div class="kpi"><div class="v">${bkDC(l.ob)}</div><div class="l">Opening</div></div><div class="kpi"><div class="v">${bkR(l.dr)}</div><div class="l">Debit</div></div><div class="kpi"><div class="v">${bkR(l.cr)}</div><div class="l">Credit</div></div><div class="kpi"><div class="v">${bkDC(l.cb)}</div><div class="l">Closing</div></div></div>` : ""}
      ${tx.length ? `<table class="btable"><thead><tr><th>Date</th><th>Particulars</th><th class="r">Debit</th><th class="r">Credit</th><th class="r">Balance</th></tr></thead><tbody>
        ${tx.map((t) => { bal += t.dr - t.cr; return `<tr><td>${fmtDate(t.d)}</td><td>${t.src === "voucher" ? `<a href="#" onclick="bkPrint('${t.src_id}');return false">${esc(t.ref || "")}</a> ` : `<span class="chip">${{ bill: "Bill", bill_paid: "Paid", entry: "Entry", mygate: "Statement" }[t.src] || t.src}</span> `}${esc(t.narration || "")}${t.flat ? ` · ${esc(t.flat)}` : ""}</td>
          <td class="r">${t.dr ? bkR(t.dr) : ""}</td><td class="r">${t.cr ? bkR(t.cr) : ""}</td><td class="r">${bkDC(bal)}</td></tr>`; }).join("")}</tbody></table>` : `<p class="muted">No entries in FY ${AC.fy}.</p>`}</div>`;
  } else {
    const bsl = L.filter((l) => ["asset", "liability", "equity"].includes(l.grp)), od = bsl.reduce((a, l) => a + Math.max(0, l.opening), 0), oc = bsl.reduce((a, l) => a + Math.max(0, -l.opening), 0);
    body.innerHTML = `<div class="card"><div class="row"><h3 style="margin:0">Opening balances</h3><span style="flex:1"></span><button class="btn s" onclick="bkNewLedger()">➕ New account</button></div>
      <p class="help">Enter the closing figures of the last audited balance sheet once (bank, FDs, sinking fund, dues, creditors…). Debit for assets, credit for liabilities and funds.</p>
      <table class="btable"><thead><tr><th>Account</th><th class="r">Opening</th><th>Dr / Cr</th><th></th></tr></thead><tbody>
      ${bsl.map((l) => `<tr><td>${esc(l.name)}<br><small class="muted">${l.code || ""} · ${GRP[l.grp]} · ${esc(l.sub || "")}</small></td>
        <td class="r"><input type="number" inputmode="decimal" style="width:120px;text-align:right" id="op_${l.id}" value="${Math.abs(l.opening) || ""}"></td>
        <td><select id="os_${l.id}"><option value="1" ${l.opening > 0 || (!l.opening && l.grp === "asset") ? "selected" : ""}>Dr</option><option value="-1" ${l.opening < 0 || (!l.opening && l.grp !== "asset") ? "selected" : ""}>Cr</option></select></td>
        <td class="gact"><button class="btn s xs" onclick="bkSaveOpening('${l.id}')">💾</button></td></tr>`).join("")}
      <tr style="background:#f1f5f9"><td><b>Total</b></td><td class="r" colspan="3"><b>Dr ${bkR(od)} · Cr ${bkR(oc)}</b> ${Math.abs(od - oc) > 0.5 ? `<b style="color:#dc2626">· differ by ${bkR(Math.abs(od - oc))}</b>` : "✅"}</td></tr></tbody></table></div>
      <div class="card"><h3>Income & expense accounts</h3><p class="help">Each budget department has its own account. Add more here if needed.</p>
      <p>${L.filter((l) => l.grp === "income" || l.grp === "expense").map((l) => `<span class="chip">${l.grp === "income" ? "🟢" : "🔴"} ${esc(l.name)}</span>`).join(" ")}</p></div>`;
  }
};
async function bkSaveOpening(id) {
  const v = (Number(document.getElementById("op_" + id).value) || 0) * Number(document.getElementById("os_" + id).value);
  await q(sb.from("acc_ledgers").update({ opening: v }).eq("id", id)); toast("Opening saved"); go("accBooks");
}
function bkNewLedger() {
  acModal(`<h3>➕ New account</h3><label>Name</label><input id="nlN" placeholder="e.g. Advance to electrician">
    <div class="fgrid"><div><label>Group</label><select id="nlG">${Object.entries(GRP).filter(([k]) => k !== "equity").map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></div>
    <div><label>Sub-group</label><input id="nlS" placeholder="e.g. Advances, Funds, Deposits"></div></div>
    <div class="factions"><button class="btn" onclick="bkSaveLedger()">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function bkSaveLedger() {
  const v = (x) => document.getElementById(x).value.trim(); if (!v("nlN")) return toast("Enter a name.", "err");
  await q(sb.from("acc_ledgers").insert({ name: v("nlN"), grp: v("nlG"), sub: v("nlS") || null })); document.querySelector(".modal")?.remove(); BK.L = null; toast("Account added"); go("accBooks");
}
async function bkXl(name) {
  await loadXlsx(); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(BK.xl || []), name.slice(0, 30).replace(/[\\/?*[\]:]/g, " "));
  XLSX.writeFile(wb, `Serenity ${name} FY ${AC.fy}.xlsx`);
}

// ---------- member ledger & ageing ----------
// usual monthly bill of a unit (2BHK / 3BHK / shop, owner or rented) from Settings → units
const bkRate = (f) => { const u = AC.Y?.cfg?.units || [], g = (k) => Number((u.find((x) => x.k === k) || {}).rate) || 0;
  const b = String(f.block || "").toUpperCase(); return b === "SHOP" ? g("shop") || 700 : "AGHI".includes(b) ? g("3bhk_own") || 1450 : g("2bhk_own") || 1250; };
const AGE = [["adv", "Paid in advance", "#2563eb"], ["0", "Up to date", "#16a34a"], ["1", "1 month", "#65a30d"], ["2-3", "2–3 months", "#d97706"], ["4-6", "4–6 months", "#ea580c"], ["6+", "Over 6 months", "#dc2626"]];
const ageOf = (f) => { if (f.out < 0) return "adv"; if (f.out > 0 && f.days != null) { const d = Number(f.days); return d <= 30 ? "1" : d <= 90 ? "2-3" : d <= 180 ? "4-6" : "6+"; } const mo = f.out > 0 ? Math.max(1, Math.round(f.out / (f.avg_bill || 1250))) : 0; return mo === 0 ? "0" : mo === 1 ? "1" : mo <= 3 ? "2-3" : mo <= 6 ? "4-6" : "6+"; };
VIEWS.accMembers = async (m) => {
  await acLoad();
  const all = (await q(sb.rpc("acc_members"))).map((f) => ({ ...f, out: Number(f.out) || 0, avg_bill: Number(f.avg_bill) || 0, age: null })); all.forEach((f) => (f.age = ageOf(f)));
  BK.M = all; all.forEach((f) => (f.days = f.days ?? null));
  if (!all.length) return (m.innerHTML = `<div class="card acempty"><div class="big">👥</div><h3>No maintenance statement uploaded yet</h3><p class="muted">Upload the flat-wise maintenance report in ✍️ Actuals → 📥 Statement upload. Each flat's dues and ageing appear here.</p><button class="btn" onclick="go('accActuals')">Go to Actuals</button></div>`);
  const t = BK.mq.toLowerCase(), F = (BK.mf ||= {}), anyF = F.bl || F.ty || F.min || F.max || F.days;
  const rows = all.filter((f) => (BK.mb ? f.age === BK.mb : t || anyF || f.out > 0) && (!t || `${f.block}-${f.flat} ${f.name || ""}`.toLowerCase().includes(t))
    && (!F.bl || f.block === F.bl) && (!F.ty || bkType(f) === F.ty) && (F.min === "" || F.min == null || f.out >= +F.min) && (F.max === "" || F.max == null || f.out <= +F.max) && (!F.days || (f.days || 0) >= +F.days));
  const due = all.filter((f) => f.out > 0), last = all.reduce((a, f) => (f.last_month > a ? f.last_month : a), "");
  BK.xl = [["Block", "Flat", "Name", "Outstanding", "Overdue days", "Ageing"], ...rows.map((f) => [f.block, f.flat, f.name || "", f.out, f.days ?? "", AGE.find((a) => a[0] === f.age)[1]])];
  m.innerHTML = `<div class="kpis"><div class="kpi kr"><div class="v">${acK(due.reduce((a, f) => a + f.out, 0))}</div><div class="l">Total outstanding (${due.length} flats)</div></div>
      ${AGE.filter(([k]) => k !== "0").map(([k, l, c]) => { const r = all.filter((f) => f.age === k); return `<div class="kpi" style="cursor:pointer;border-left:4px solid ${c}" onclick="BK.mb='${BK.mb === k ? "" : k}';go('accMembers')"><div class="v">${r.length}</div><div class="l">${l} · ${acK(Math.abs(r.reduce((a, f) => a + f.out, 0)))}</div></div>`; }).join("")}</div>
    <div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><input placeholder="🔎 Flat or name" value="${esc(BK.mq)}" onchange="BK.mq=this.value;go('accMembers')" style="flex:1;min-width:160px">
      ${BK.mb ? `<span class="chip">${AGE.find((a) => a[0] === BK.mb)[1]} <a href="#" onclick="BK.mb='';go('accMembers');return false">✖</a></span>` : ""}<button class="btn s" onclick="bkXl('Member dues')">📊 Excel</button></div>
      <div class="row bkfil" style="gap:8px;flex-wrap:wrap;margin-top:8px;align-items:flex-end">
        <div><label>Block</label><select onchange="BK.mf.bl=this.value;go('accMembers')"><option value="">All</option>${[...new Set(all.map((f) => f.block))].sort().map((b) => `<option ${F.bl === b ? "selected" : ""}>${esc(b)}</option>`).join("")}</select></div>
        <div><label>Type ${typeof UIInfo !== "undefined" ? UIInfo.i("2 BHK blocks: B, C, D, E, F. 3 BHK blocks: A, G, H, I. Shops are units whose number is not a flat number.") : ""}</label><select onchange="BK.mf.ty=this.value;go('accMembers')">${[["", "All"], ["2", "2 BHK"], ["3", "3 BHK"], ["shop", "Shops"]].map(([v, l]) => `<option value="${v}" ${F.ty === v ? "selected" : ""}>${l}</option>`).join("")}</select></div>
        <div><label>Outstanding from ₹</label><input id="bkMin" inputmode="decimal" value="${esc(F.min ?? "")}" style="width:110px" onchange="bkFil()"></div>
        <div><label>to ₹</label><input id="bkMax" inputmode="decimal" value="${esc(F.max ?? "")}" style="width:110px" onchange="bkFil()"></div>
        <div><label>Overdue at least (days)</label><input id="bkDays" inputmode="numeric" value="${esc(F.days ?? "")}" style="width:90px" onchange="bkFil()"></div>
        ${anyF ? `<button class="btn s" onclick="BK.mf={};go('accMembers')">✖ Clear filters</button>` : ""}<span class="muted" style="align-self:center">${rows.length} shown · ${acK(rows.reduce((a, f) => a + Math.max(0, f.out), 0))} due</span></div>
      <p class="help">From the latest statement upload (${last ? bkMon(last) : "–"}). Ageing uses the statement's overdue days when available, otherwise outstanding ÷ the usual monthly bill.</p>
      <table class="btable"><thead><tr><th>Flat</th><th>Name</th><th class="r">Outstanding</th><th>Ageing</th><th></th></tr></thead><tbody>
      ${rows.slice(0, 500).map((f) => { const [, l, c] = AGE.find((a) => a[0] === f.age); return `<tr><td><b>${esc(f.block)}-${esc(f.flat)}</b></td><td>${esc(f.name || "")}</td><td class="r"><b style="${f.out < 0 ? "color:#2563eb" : ""}">${f.out ? bkR(Math.abs(f.out)) : "–"}</b>${f.out < 0 ? `<br><small class="muted">advance${f.avg_bill ? "" : ""}</small>` : ""}</td>
        <td><span class="chip" style="background:${c}1a;color:${c}">${l}</span>${f.out < 0 ? `<br><small class="muted">covers ≈ ${Math.max(1, Math.round(-f.out / bkRate(f)))} month(s) ahead</small>` : f.days ? `<br><small class="muted">${f.days} days overdue</small>` : ""}</td><td class="gact"><button class="btn s xs" onclick="bkFlat('${esc(f.block)}','${esc(f.flat)}')">📒</button>${f.out > 0 ? ` <button class="btn s xs" onclick="bkRemind('${esc(f.block)}','${esc(f.flat)}')">💬</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
};
// unit type for the dues filters: shops have a non-numeric unit number or a "shop" block
function bkType(f) { if (/shop/i.test(f.block) || !/^\d+$/.test(String(f.flat))) return "shop"; return "BCDEF".includes(String(f.block).toUpperCase()) ? "2" : "3"; }
function bkFil() {
  const v = (id) => document.getElementById(id).value.trim(), bad = [];
  const min = v("bkMin"), max = v("bkMax"), days = v("bkDays");
  document.querySelectorAll(".bkfil input").forEach((x) => x.classList.remove("inv"));
  if (min && !/^-?\d+(\.\d+)?$/.test(min)) bad.push(["bkMin", "‘Outstanding from’ must be a number in rupees."]);
  if (max && !/^-?\d+(\.\d+)?$/.test(max)) bad.push(["bkMax", "‘to ₹’ must be a number in rupees."]);
  if (!bad.length && min && max && +min > +max) bad.push(["bkMax", `‘to ₹’ (${max}) is smaller than ‘from’ (${min}). Please swap them.`]);
  if (days && !/^\d+$/.test(days)) bad.push(["bkDays", "Overdue days must be a whole number, e.g. 90."]);
  if (bad.length) { bad.forEach(([id]) => document.getElementById(id).classList.add("inv")); document.getElementById(bad[0][0]).focus(); return toast(bad.map((b) => b[1]).join(" "), "err"); }
  Object.assign(BK.mf, { min, max, days }); go("accMembers");
}
function bkFlat(b, fl) {
  const f = BK.M.find((x) => x.block === b && x.flat === fl); if (!f) return;
  acModal(`<h3>📒 ${esc(b)}-${esc(fl)} ${esc(f.name || "")}</h3><table class="btable"><thead><tr><th>Month</th><th class="r">Billed</th><th class="r">Received</th><th class="r">Outstanding</th></tr></thead><tbody>
    ${f.rows.map((r) => `<tr><td>${bkMon(r.m)}</td><td class="r">${bkR(r.b)}</td><td class="r">${bkR(r.r)}</td><td class="r"><b>${bkR(r.o)}</b></td></tr>`).join("")}</tbody></table>
    <div class="factions"><button class="btn s" onclick="this.closest('.modal').remove()">Close</button></div>`);
}
function bkRemind(b, fl) {
  const f = BK.M.find((x) => x.block === b && x.flat === fl);
  const msg = `નમસ્તે 🙏\nફ્લેટ ${b}-${fl} ના મેઇન્ટેનન્સના ₹${Math.round(f.out).toLocaleString("en-IN")} બાકી છે. કૃપા કરીને એપ દ્વારા વહેલી તકે ચુકવણી કરશો.\n\nDear resident, maintenance of ₹${Math.round(f.out).toLocaleString("en-IN")} is pending for flat ${b}-${fl}. Kindly pay through the society billing app at the earliest.\n\n– Serenity Space Managing Committee`;
  navigator.clipboard?.writeText(msg).then(() => toast("Reminder copied – paste it in WhatsApp"), () => prompt("Copy this reminder:", msg));
}

// ---------- FDs & funds ----------
const fdCalc = (f, on = new Date()) => {
  const P = Number(f.principal), r = Number(f.rate) / 100, s = new Date(f.start_date), e = new Date(f.maturity_date), yrs = (e - s) / 31557600000, til = Math.min(yrs, Math.max(0, (on - s) / 31557600000));
  const cum = f.interest === "cumulative", given = Number(f.maturity_amount) || 0;
  const mat = cum ? given || P * Math.pow(1 + r / 4, 4 * yrs) : P, acc = !cum ? P * r * til : given ? (given - P) * (yrs ? til / yrs : 0) : P * Math.pow(1 + r / 4, 4 * til) - P;
  return { mat, acc, days: Math.ceil((e - on) / 86400000), yrs };
};
VIEWS.accFunds = async (m) => {
  await acLoad(); await bkLedgers();
  const [fds, B] = await Promise.all([q(sb.from("acc_fds").select("*").order("maturity_date")), q(sb.rpc("acc_books", { p_fy: AC.fy }))]);
  const funds = B.ledgers.filter((l) => l.grp === "liability" && l.sub === "Funds"), act = fds.filter((f) => f.status === "active");
  m.innerHTML = `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap"><h3 style="margin:0">🛡️ Funds</h3><span style="flex:1"></span><button class="btn s" onclick="bkTransfer()">↗ Transfer to a fund</button></div>
      <div class="kpis" style="margin-top:10px">${funds.map((l) => { const bal = -l.cb, inv = act.filter((f) => f.fund_ledger_id === l.id).reduce((a, f) => a + Number(f.principal), 0); return `<div class="kpi"><div class="v">${acK(bal)}</div><div class="l">${esc(l.name)}<br>In FDs ${acK(inv)} · ${bal - inv >= 0 ? `not invested ${acK(bal - inv)}` : `<b style="color:#d97706">FDs exceed fund by ${acK(inv - bal)}</b>`}</div></div>`; }).join("")}</div></div>
    <div class="card"><div class="row"><h3 style="margin:0">💎 Fixed deposits</h3><span style="flex:1"></span><button class="btn" onclick="bkFd()">➕ New FD</button></div>
      <div class="kpis" style="margin-top:10px"><div class="kpi"><div class="v">${acK(act.reduce((a, f) => a + Number(f.principal), 0))}</div><div class="l">${act.length} active FDs</div></div>
        <div class="kpi kg"><div class="v">${acK(act.reduce((a, f) => a + fdCalc(f).acc, 0))}</div><div class="l">Interest earned so far</div></div>
        <div class="kpi"><div class="v">${acK(act.filter((f) => f.interest !== "cumulative").reduce((a, f) => a + Number(f.principal) * Number(f.rate) / 100, 0))}</div><div class="l">Yearly interest paid out to savings</div></div>
        <div class="kpi ${act.some((f) => fdCalc(f).days <= 30) ? "ka" : ""}"><div class="v">${act.filter((f) => fdCalc(f).days <= 30).length}</div><div class="l">Maturing in 30 days</div></div></div>
      ${fds.length ? `<table class="btable"><thead><tr><th>Bank / FD</th><th class="r">Principal</th><th>Rate · period</th><th>Matures</th><th class="r">Maturity value</th><th></th></tr></thead><tbody>
      ${fds.map((f) => { const c = fdCalc(f), soon = f.status === "active" && c.days <= 30; return `<tr style="${f.status !== "active" ? "opacity:.55" : ""}"><td><b>${esc(f.bank)}</b>${f.fd_no_last4 ? ` ··${esc(f.fd_no_last4)}` : ""}<br><small class="muted">${esc(f.account_label || bkLedName(f.fund_ledger_id) || "Society fund")}</small></td>
        <td class="r">${bkR(f.principal)}</td><td>${Number(f.rate)}% · ${c.yrs.toFixed(1)} yr<br><small class="muted">${{ cumulative: "Cumulative", quarterly_payout: "Interest quarterly", monthly_payout: "Interest monthly" }[f.interest]}</small></td>
        <td>${fmtDate(f.maturity_date)}<br>${f.status !== "active" ? `<span class="chip">${f.status === "matured" ? "Matured" : "Closed"}${f.received ? " · " + bkR(f.received) : ""}</span>` : c.days < 0 ? `<b style="color:#dc2626">Matured ${-c.days} days ago${f.auto_renew ? " – mark renewed" : ""}</b>` : `<span style="color:${soon ? "#d97706" : "inherit"};font-weight:${soon ? 700 : 400}">in ${c.days} days</span>`}</td>
        <td class="r">${bkR(c.mat)}${f.auto_renew ? `<br><small class="muted">🔁 auto-renews</small>` : f.interest !== "cumulative" ? `<br><small class="muted">interest paid out</small>` : ""}</td>
        <td class="gact">${f.status === "active" ? (f.auto_renew ? `<button class="btn s xs" onclick="bkFdRenew('${f.id}')">🔁 Renewed</button> ` : "") + (f.interest !== "cumulative" ? `<button class="btn s xs" onclick="bkFdPayout('${f.id}')">💧 Interest</button> ` : "") + `<button class="btn s xs" onclick="bkFdClose('${f.id}')">✅ Closed</button> <button class="btn s xs" title="Settings" onclick="bkFdEdit('${f.id}')">⚙️</button>` : `<button class="btn s xs" onclick="bkFdUndo('${f.id}')">↩ Undo</button>`}</td></tr>`; }).join("")}</tbody></table>`
      : `<p class="muted">No FDs yet. Add the society's FDs to get maturity reminders and interest estimates.</p>`}</div>`;
};
async function bkFd() {
  await bkLedgers(); const opts = await bkPayOpts();
  acModal(`<h3>💎 New fixed deposit</h3><div class="fgrid"><div><label>Bank</label><input id="fdB" placeholder="e.g. SBI, GSC Bank"></div><div><label>FD no. (last 4)</label><input id="fdN" maxlength="4" inputmode="numeric"></div></div>
    <div class="fgrid"><div><label>Principal (₹)</label><input id="fdP" type="number" step="0.01" inputmode="decimal"></div><div><label>Rate (% a year)</label><input id="fdR" type="number" step="0.01" inputmode="decimal"></div></div>
    <div class="fgrid"><div><label>Start date</label><input id="fdS" type="date" value="${todayISO()}"></div><div><label>Maturity date</label><input id="fdE" type="date"></div></div>
    <label>Maturity amount from the bank receipt (₹, optional)</label><input id="fdMa" type="number" inputmode="decimal" placeholder="calculated if left blank">
    <div class="fgrid"><div><label>Interest</label><select id="fdI"><option value="cumulative">Cumulative (paid at maturity)</option><option value="quarterly_payout">Paid out quarterly</option><option value="monthly_payout">Paid out monthly</option></select></div>
    <div><label>Belongs to fund</label>${bkLedSelect("fdF", BK.L.find((l) => l.code === "2000")?.id, (l) => l.grp === "liability" && l.sub === "Funds")}</div></div>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fdAr"> Renews itself at maturity with the matured amount (e.g. GSC)</label>
    <label>Interest payout goes into (for paid-out interest)</label><select id="fdPo"><option value="">–</option>${opts.filter((o) => o.kind === "bank").map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="fdV" checked> Book it now: money moved from</label><select id="fdM">${opts.filter((o) => o.kind === "bank").map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select>
    <p class="help">Leave it unticked for an FD that is already in your opening balances.</p>
    <div class="factions"><button class="btn" onclick="bkFdSave()">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function bkFdSave() {
  const v = (x) => document.getElementById(x).value.trim(), P = Number(v("fdP")), post = document.getElementById("fdV").checked;
  if (!v("fdB") || !(P > 0) || !v("fdE") || !(Number(v("fdR")) >= 0)) return toast("Fill bank, principal, rate and maturity date.", "err");
  await q(sb.rpc("acc_fd_place", { p: { key: bkKey("fdp"), bank: v("fdB"), fd_no: v("fdN"), principal: v("fdP"), rate: Number(v("fdR")), start_date: v("fdS"), maturity_date: v("fdE"),
    interest: v("fdI"), fund_ledger_id: v("fdF") || null, maturity_amount: v("fdMa") || null, auto_renew: document.getElementById("fdAr").checked,
    payout_ledger_id: v("fdI") !== "cumulative" ? v("fdPo") || null : null, tracking_only: !post, from_ledger: post ? v("fdM") : null } }));
  document.querySelector(".modal")?.remove(); toast("FD saved"); go("accFunds");
}
async function bkFdClose(id) {
  const f = await q(sb.from("acc_fds").select("*").eq("id", id).single()), c = fdCalc(f, new Date(f.maturity_date)), opts = await bkPayOpts();
  acModal(`<h3>✅ FD ${esc(f.bank)} – matured / closed</h3><div class="fgrid"><div><label>Date</label><input id="fcD" type="date" value="${f.maturity_date <= todayISO() ? f.maturity_date : todayISO()}"></div><div><label>Amount received in bank (₹)</label><input id="fcA" type="number" step="0.01" inputmode="decimal" value="${(Math.round(c.mat * 100) / 100).toFixed(2)}"></div></div>
    <div class="fgrid"><div><label>TDS deducted by the bank (₹)</label><input id="fcT" type="number" step="0.01" inputmode="decimal" value="0"></div><div><label>Received into</label><select id="fcM">${opts.filter((o) => o.kind === "bank").map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select></div></div>
    <p class="help">Books one receipt: the FD (${bkR(Number(f.principal) + Number(f.booked_interest || 0))} in the books) comes back; anything above it is interest income, anything below it (early closure penalty) is a loss. Enter paise exactly as on the bank advice.</p>
    <div class="factions"><button class="btn" onclick="bkFdCloseSave('${id}',this)">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  BK.fdKey = bkKey("fdc");
}
async function bkFdCloseSave(id, btn) {
  const v = (x) => document.getElementById(x).value;
  if (!(Number(v("fcA")) > 0)) return toast("Enter the amount received.", "err");
  bkBusy(btn);
  const r = await q(sb.rpc("acc_fd_close", { p: { key: BK.fdKey, fd_id: id, date: v("fcD"), received: v("fcA"), tds: v("fcT") || "0", into_ledger: v("fcM") } }));
  document.querySelector(".modal")?.remove(); toast(Number(r.loss) > 0 ? `FD closed – loss of ${bkR(r.loss)} booked` : `FD closed – interest ${bkR(r.interest)}`); AC.Y = null; go("accFunds");
}
// auto-renewal: the matured amount becomes the new FD; interest is booked as income (no cash moves)
async function bkFdRenew(id) {
  const f = await q(sb.from("acc_fds").select("*").eq("id", id).single()), c = fdCalc(f, new Date(f.maturity_date));
  const days = Math.round((new Date(f.maturity_date) - new Date(f.start_date)) / 86400000), nm = new Date(new Date(f.maturity_date).getTime() + days * 86400000).toISOString().slice(0, 10);
  acModal(`<h3>🔁 FD ${esc(f.bank)}${f.fd_no_last4 ? " ··" + esc(f.fd_no_last4) : ""} – renewed</h3>
    <div class="fgrid"><div><label>Renewed on</label><input id="frD" type="date" value="${f.maturity_date}"></div><div><label>Renewed amount (₹)</label><input id="frA" type="number" step="0.01" inputmode="decimal" value="${(Math.round(c.mat * 100) / 100).toFixed(2)}"></div></div>
    <div class="fgrid"><div><label>New rate (%)</label><input id="frR" type="number" step="0.01" value="${Number(f.rate)}"></div><div><label>New maturity date</label><input id="frE" type="date" value="${nm}"></div></div>
    <label>New maturity amount (₹, optional)</label><input id="frM" type="number" inputmode="decimal" placeholder="calculated if left blank">
    <p class="help">Books the interest (renewed amount − ${bkR(Number(f.principal) + Number(f.booked_interest || 0))}) as FD interest income and adds it to the FD. No bank entry. A renewed amount below that is refused – close the FD instead.</p>
    <div class="factions"><button class="btn" onclick="bkFdRenewSave('${id}',this)">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  BK.fdKey = bkKey("fdr");
}
async function bkFdRenewSave(id, btn) {
  const v = (x) => document.getElementById(x).value;
  if (!(Number(v("frA")) > 0) || !v("frE")) return toast("Enter the renewed amount and maturity date.", "err");
  bkBusy(btn);
  await q(sb.rpc("acc_fd_renew", { p: { key: BK.fdKey, fd_id: id, date: v("frD"), amount: v("frA"), rate: v("frR") || null, maturity_date: v("frE"), maturity_amount: v("frM") || null } }));
  document.querySelector(".modal")?.remove(); toast("FD renewed"); AC.Y = null; go("accFunds");
}
async function bkFdPayout(id) {
  const f = await q(sb.from("acc_fds").select("*").eq("id", id).single()), opts = await bkPayOpts(), est = Number(f.principal) * Number(f.rate) / 100 / (f.interest === "monthly_payout" ? 12 : 4);
  acModal(`<h3>💧 Interest paid out – FD ${esc(f.bank)}${f.fd_no_last4 ? " ··" + esc(f.fd_no_last4) : ""}</h3><p class="help">Enter what the bank actually credited (estimate ≈ ${bkR(est)}).</p>
    <div class="fgrid"><div><label>Date</label><input id="fpD" type="date" value="${todayISO()}"></div><div><label>Amount credited (₹)</label><input id="fpA" type="number" step="0.01" inputmode="decimal"></div></div>
    <div class="fgrid"><div><label>TDS (₹)</label><input id="fpT" type="number" step="0.01" value="0"></div><div><label>Into</label><select id="fpL">${opts.filter((o) => o.kind === "bank").map((o) => `<option value="${o.id}" ${o.id === f.payout_ledger_id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></div></div>
    <div class="factions"><button class="btn" onclick="bkFdPayoutSave('${id}',this)">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  BK.fdKey = bkKey("fdo");
}
async function bkFdPayoutSave(id, btn) {
  const v = (x) => document.getElementById(x).value; if (!(Number(v("fpA")) > 0)) return toast("Enter the amount credited.", "err");
  bkBusy(btn); await q(sb.rpc("acc_fd_payout", { p: { key: BK.fdKey, fd_id: id, date: v("fpD"), amount: v("fpA"), tds: v("fpT") || "0", into_ledger: v("fpL") } }));
  document.querySelector(".modal")?.remove(); toast("Interest booked"); AC.Y = null; go("accFunds");
}
async function bkFdEdit(id) {
  const f = await q(sb.from("acc_fds").select("*").eq("id", id).single()), opts = await bkPayOpts(); await bkLedgers();
  acModal(`<h3>⚙️ FD settings – ${esc(f.bank)}${f.fd_no_last4 ? " ··" + esc(f.fd_no_last4) : ""}</h3>
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="feAr" ${f.auto_renew ? "checked" : ""}> Renews itself at maturity with the matured amount (e.g. GSC)</label>
    <div class="fgrid"><div><label>Interest</label><select id="feI">${[["cumulative", "Cumulative (paid at maturity)"], ["quarterly_payout", "Paid out quarterly"], ["monthly_payout", "Paid out monthly"]].map(([k, l]) => `<option value="${k}" ${f.interest === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Payout goes into</label><select id="fePo"><option value="">–</option>${opts.filter((o) => o.kind === "bank").map((o) => `<option value="${o.id}" ${o.id === f.payout_ledger_id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select></div></div>
    <div class="fgrid"><div><label>Maturity amount (₹)</label><input id="feMa" type="number" step="0.01" value="${f.maturity_amount ?? ""}"></div><div><label>Belongs to fund</label>${bkLedSelect("feF", f.fund_ledger_id, (l) => l.grp === "liability" && l.sub === "Funds")}</div></div>
    <label>Label</label><input id="feL" value="${esc(f.account_label || "")}">
    <div class="factions"><button class="btn" onclick="bkFdEditSave('${id}',this)">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function bkFdEditSave(id, btn) {
  const v = (x) => document.getElementById(x).value; bkBusy(btn);
  await q(sb.rpc("acc_fd_settings", { p: { fd_id: id, auto_renew: document.getElementById("feAr").checked, interest: v("feI"), payout_ledger_id: v("fePo"), maturity_amount: v("feMa"), fund_ledger_id: v("feF"), account_label: v("feL") } }));
  document.querySelector(".modal")?.remove(); toast("Saved"); go("accFunds");
}
async function bkFdUndo(id) {
  const why = prompt("Undo the closing / renewal of this FD? Its voucher is cancelled. Reason:"); if (!why) return;
  await q(sb.rpc("acc_fd_undo", { p_fd: id, p_reason: why })); toast("Undone"); AC.Y = null; go("accFunds");
}
async function bkTransfer() {
  await bkLedgers(); await acLoad();
  const appr = AC.Y.depts.find((d) => /sinking|reserve/i.test(d.name));
  acModal(`<h3>↗ Transfer to a fund</h3><p class="help">Sets aside part of this year's income into a fund (a journal voucher: the department “${esc(appr?.name || "Sinking / reserve fund")}” is debited, the fund is credited). It counts against that budget line.</p>
    <div class="fgrid"><div><label>Fund</label>${bkLedSelect("tfF", BK.L.find((l) => l.code === "2000")?.id, (l) => l.grp === "liability" && l.sub === "Funds")}</div><div><label>Amount (₹)</label><input id="tfA" type="number" inputmode="decimal"></div></div>
    <label>Date</label><input id="tfD" type="date" value="${todayISO()}"><label>Narration</label><input id="tfN" value="Transfer to fund as per budget">
    <div class="factions"><button class="btn" onclick="bkTransferSave('${appr?.ledger_id || ""}')">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function bkTransferSave(from) {
  const v = (x) => document.getElementById(x).value, A = Number(v("tfA"));
  if (!(A > 0) || !v("tfF") || !from) return toast("Choose the fund and amount.", "err");
  BK.tKey ||= bkKey("tf"); bkBusy(document.querySelector(".modal .factions .btn:not(.s)"));
  await q(sb.rpc("acc_save_voucher", { p: { key: BK.tKey, vtype: "journal", vdate: v("tfD"), narration: v("tfN"), lines: [{ ledger_id: from, dr: A }, { ledger_id: v("tfF"), cr: A }] } })); BK.tKey = null;
  document.querySelector(".modal")?.remove(); toast("Transferred"); AC.Y = null; go("accFunds");
}

// ---------- dashboard: FD maturities and long dues ----------
const _bkDash0 = VIEWS.accDash;
VIEWS.accDash = async (m) => {
  await _bkDash0(m);
  try {
    if (AC.Y?.budget && AC.fy === ACC.fyOf(new Date(), AC.Y.cfg.fy_start_month)) {
      BK.cashP = await q(sb.rpc("acc_cash_position"));
      const hero = m.querySelector(".achero");
      if (hero) hero.insertAdjacentHTML("afterend", `<div class="card" id="bkCash">${bkCashCard()}</div>`);
    }
  } catch (e) { m.querySelector(".achero")?.insertAdjacentHTML("afterend", `<div class="card"><div class="acalert amber"><span>⚠️</span><div><b>Cash forecast could not load</b><small>${esc(e?.message || String(e))}</small></div></div></div>`); }
  try {
    const [fds, mem] = await Promise.all([q(sb.from("acc_fds").select("*").eq("status", "active")), q(sb.rpc("acc_members"))]);
    const soon = fds.map((f) => ({ f, c: fdCalc(f) })).filter((x) => x.c.days <= 30), old = mem.filter((f) => Number(f.out) > 0 && ageOf({ out: Number(f.out), avg_bill: Number(f.avg_bill), days: f.days }) === "6+");
    const items = [...soon.map(({ f, c }) => `<div class="acalert ${c.days < 0 ? "red" : "amber"}" style="cursor:pointer" onclick="go('accFunds')"><span>💎</span><div><b>FD ${esc(f.bank)} ${c.days < 0 ? `matured ${-c.days} days ago` : `matures in ${c.days} days`}</b><small>${bkR(f.principal)} · decide: renew or move to bank</small></div></div>`),
      ...(old.length ? [`<div class="acalert amber" style="cursor:pointer" onclick="BK.mb='6+';go('accMembers')"><span>👥</span><div><b>${old.length} flats owe more than 6 months</b><small>${bkR(old.reduce((a, f) => a + Number(f.out), 0))} – consider the late-payment penalty as per bye-laws</small></div></div>`] : [])];
    const advU = mem.filter((f) => Number(f.out) < 0), ad = AC.M?.maint?.adv;
    if (ad?.count || advU.length) items.push(`<div class="acalert green" style="cursor:pointer" onclick="BK.mb='adv';go('accMembers')"><span>💰</span><div><b>${ad?.count ? `${ad.count} units paid the year in advance${ad.paid ? ` (${bkR(ad.paid)})` : ""}` : `${advU.length} units have paid in advance`}</b><small>${ad?.pct ? `${ad.pct}% discount = ${bkR(ad.disc)} less billing this year. ` : ""}Their monthly bills are adjusted from the advance, so lower monthly collections from them are expected – not dues.${advU.length ? ` Advance still held: ${bkR(-advU.reduce((a, f) => a + Number(f.out), 0))} (${advU.length} units).` : ""}</small></div></div>`);
    if (items.length) m.insertAdjacentHTML("beforeend", `<div class="card"><h3>🔔 Reminders</h3>${items.join("")}</div>`);
  } catch (e) { m.insertAdjacentHTML("beforeend", `<div class="card"><div class="acalert amber"><span>⚠️</span><div><b>Reminders could not load</b><small>${esc(e?.message || String(e))}</small></div></div></div>`); }
};

// ---------- dashboard: cash till 31 March and what is free for development ----------
function bkCashCard() {
  const res = BK.cashRes ?? 1, C = ACC.cashPlan(AC.M, AC.Y, BK.cashP, { reserveMonths: res }), S = ACC.cashPlan(AC.M, AC.Y, BK.cashP, { reserveMonths: res, collShift: -10 });
  const sm = AC.Y.cfg.fy_start_month, K = ACC.inrK, dt = (d) => (d ? fmtDate(d) : ""), mn = (i) => ACC.monthName(i, sm);
  const row = (sign, label, v, sub, cls = "") => `<tr class="${cls}"><td>${sign} ${label}${sub ? `<br><span class="muted">${sub}</span>` : ""}</td><td class="r"><b>${bkR(v)}</b></td></tr>`;
  const head = C.short
    ? `<div class="acbig up">Hold development<small>Balance falls to ${K(C.low.bal)} at the end of ${mn(C.low.i)} – ${K(-C.free)} below the ${C.months}-month cushion. Plan big payments (e.g. lift CMC) first.</small></div>`
    : `<div class="acbig ok">${K(C.free)}<small>${C.reconciled ? "can go to development before March" : "<b>estimate</b> – could go to development before March once the banks are reconciled"}, keeping a ${C.months}-month cushion even in the tightest month (${mn(C.low.i) || "now"})</small></div>`;
  return `<div class="ghead"><h3>🏦 Cash till ${dt(C.fyEnd)}</h3><span class="muted">as on ${dt(C.asOf)}</span></div>${head}
    ${C.warn.length ? `<div class="acalert amber"><span>⚠️</span><div><b>${C.reconciled ? "" : "Not fully reconciled – treat as an estimate"}</b><small>${C.warn.map(esc).join("<br>")}</small></div></div>` : ""}
    <table class="cmin" style="margin-top:6px"><tbody>
      ${row("", "Money in bank now", C.bankT, C.banks.map((b) => `${esc(b.name)} ${bkR(b.bal)} (${b.clean ? `statement ${dt(b.stmt_date)}${Number(b.book_after_stmt) ? ` + ${bkR(b.book_after_stmt)} booked since` : ""}` : "books"})`).join(" · "))}
      ${C.cash ? row("+", "Cash in hand", C.cash, "as per books – deposit it to the bank") : ""}
      ${C.pay ? row("−", "Approved bills of past months still unpaid", C.pay, "") : ""}
      ${row("+", "Income still to come", C.incR, `maintenance at ${Math.round(C.coll * 100)}% collection and other budget income; lines marked “not cash” left out`)}
      ${row("−", "Routine spending", C.routR, "electricity, security, AMCs, salaries")}
      ${row("−", "Variable spending", C.variR, "housekeeping on attendance, repairs, borewell, festivals")}
      ${C.devR ? row("−", "Development already in the budget", C.devR, "future / one-time lines") : ""}
      ${row("=", `Expected on ${dt(C.fyEnd)}`, C.end, "", "tot")}
      ${row("", `Lowest month-end (${mn(C.low.i) || "now"})`, C.low.bal, "")}
      ${row("−", `Safety cushion – ${C.months} month${C.months === 1 ? "" : "s"} of running costs`, C.reserve, `<span class="acseg sm" style="display:inline-flex;margin-top:4px">${[0, 1, 2, 3].map((k) => `<button class="${k === C.months ? "on" : ""}" onclick="BK.cashRes=${k};document.getElementById('bkCash').innerHTML=bkCashCard()">${k}</button>`).join("")}</span> months`)}
      ${row("=", C.short ? "Shortfall" : "Free for development", C.free, "", "tot")}
    </tbody></table>
    <div class="row" style="gap:6px;margin-top:10px;flex-wrap:wrap">${C.path.map((p) => `<div class="kpi" style="min-width:96px"><div class="v" style="font-size:16px;${p.bal < C.reserve ? "color:#dc2626" : ""}">${K(p.bal)}</div><div class="l">end of ${mn(p.i)}<br><span class="muted">in ${K(p.inn)} · out ${K(p.out)}</span></div></div>`).join("")}</div>
    <p class="muted" style="margin:8px 0 0">If collections are 10 points lower (${Math.round(S.coll * 100)}%): ${S.short ? `<b style="color:#dc2626">shortfall ${K(-S.free)}</b>` : `free ${K(S.free)}`}. Not counted: fixed deposits ${K(C.fdTotal)}${C.fdIn ? ` (${K(C.fdIn)} mature before March, not renewing and not tied to a fund)` : ""}, restricted funds held in the bank, and old dues members may still pay. Cushion and reserve policy to be approved by the committee.</p>`;
}

// ---------- money entries: choose where the money went / came from ----------
const _bkEntry0 = acEntry;
acEntry = async function (kind, pre = {}) {
  _bkEntry0(kind, pre);
  const opts = await bkPayOpts(), note = document.getElementById("aeO");
  if (note && opts.length) note.insertAdjacentHTML("beforebegin", `<label>${kind === "income" ? "Received into" : "Paid from"}</label><select id="aePl">${opts.map((o) => `<option value="${o.id}" ${pre.pay_ledger_id === o.id ? "selected" : ""}>${esc(o.name)}</option>`).join("")}</select>`);
};
