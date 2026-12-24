// Serenity Society Management — Accounts (admin): budget, income, actuals, maintenance forecast, AI help
const AC = { fy: null, tab: "regular", kind: "expense", month: "", Y: null, M: null };
const AC_NAT = { recurring: ["🔁 Recurring", "Every month / every year (salary, AMC, electricity)"], variable: ["📈 Variable", "Changes with use (repairs, water, events)"], unexpected: ["⚡ Unexpected", "Emergencies, breakdowns, one-off surprises"] };
const AC_CAT = { regular: ["📋 Regular", "Day-to-day running"], future: ["🚀 Future scope", "Planned projects (CCTV upgrade, painting)"], adhoc: ["🛠️ Ad-hoc", "One-time work this year"] };
const AC_ST = { draft: ["Draft", "#64748b"], committee: ["Committee approved", "#d97706"], agm: ["AGM approved · locked", "#16a34a"], old: ["Old version", "#94a3b8"] };
const acModal = (h) => modal(`<div class="acf">${h}</div>`);
const acK = (v) => ACC.inrK(v), acR = (v) => ACC.inr(v);

async function acLoad(force) {
  if (!AC.fy) AC.fy = ACC.fyOf(new Date());
  if (AC.Y && AC.Y.fy !== AC.fy) AC.budgetId = null;
  if (!AC.Y || force || AC.Y.fy !== AC.fy) { AC.Y = await q(sb.rpc("acc_year", { p_fy: AC.fy, p_budget: AC.budgetId || null })); AC.M = ACC.model(AC.Y); }
  return AC.Y;
}
const acFyPick = (view) => `<div class="acfy">${[-1, 0, 1].map((k) => { const f = ACC.fyShift(ACC.fyOf(new Date()), k); return `<button class="${AC.fy === f ? "on" : ""}" onclick="AC.fy='${f}';go('${view}')">FY ${f}</button>`; }).join("")}</div>`;
const acBudgetBar = (Y) => { const b = Y.budget; if (!b?.id || !AC_ST[b.status]) return ""; const [l, c] = AC_ST[b.status]; return `<span class="acst" style="--c:${c}">${l}${b.version > 1 ? ` · v${b.version}` : ""}</span>`; };
// budget versions of the year: the approved one stays published; a draft revision can be opened and edited
const acVersionPick = (Y) => { const vs = Y.versions || []; if (vs.length < 2) return "";
  const newer = vs.find((v) => v.version > (Y.budget?.version || 0) && v.status !== "old");
  return `<div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap"><span class="muted">Version:</span>${vs.map((v) => `<button class="btn ${v.id === Y.budget?.id ? "" : "s"} xs" onclick="AC.budgetId='${v.id}';AC.Y=null;go('accBudget')">v${v.version} · ${(AC_ST[v.status] || [v.status])[0]}</button>`).join("")}
    ${newer ? `<span class="chip" style="background:#fef3c7">A newer ${(AC_ST[newer.status] || [newer.status])[0].toLowerCase()} (v${newer.version}) exists – open it to edit</span>` : ""}</div>`; };

// ---------- dashboard ----------
VIEWS.accDash = async (m) => {
  const Y = await acLoad(true), M = AC.M, T = M.T, sm = Y.cfg.fy_start_month;
  if (!Y.budget) return (m.innerHTML = `${acFyPick("accDash")}<div class="card acempty"><div class="big">📊</div><h3>No budget for FY ${AC.fy} yet</h3>
    <p class="muted">Start a budget from the departments a society usually has, or copy last year's with inflation.</p><button class="btn" onclick="acNewBudget()">➕ Create budget ${AC.fy}</button></div>`);
  const al = ACC.alerts(M), mt = M.maint, pctE = T.expB ? (T.expA / T.expB) * 100 : 0, pctI = T.incB ? (T.incA / T.incB) * 100 : 0;
  const expRows = M.rows.filter((r) => r.kind === "expense").sort((a, b) => b.budget - a.budget);
  m.innerHTML = `${acFyPick("accDash")}
    <div class="card achero ringhero">
      ${UIX.rings([
        { label: "Income received", note: `${acK(T.incA)} of ${acK(T.incB)}`, value: pctI, max: 100, text: `${Math.round(pctI)}%`, c1: "#34d399", c2: "#22d3ee" },
        { label: "Spent so far", note: `${acK(T.expA)} of ${acK(T.expB)}`, value: pctE, max: 100, text: `${Math.round(pctE)}%`, c1: pctE > (M.e / 12) * 100 + 5 ? "#fbbf24" : "#a78bfa", c2: pctE > (M.e / 12) * 100 + 5 ? "#f43f5e" : "#e879f9" },
        { label: "Year gone", note: `${M.e.toFixed(1)} of 12 months`, value: M.e, max: 12, text: `${Math.round((M.e / 12) * 100)}%`, c1: "#67e8f9", c2: "#60a5fa" },
      ], { size: 176 })}
      <div class="rhbig"><div class="muted">${T.surplusP < 0 ? "📉" : "📈"} Year-end forecast</div>
        <div class="dig xl" style="color:${T.surplusP < 0 ? "#fda4af" : "#6ee7b7"}">${T.surplusP < 0 ? "−" : "+"}${acK(Math.abs(T.surplusP))}</div>
        <div class="muted">${T.surplusP < 0 ? "deficit" : "surplus"} at this pace · budget ${T.surplusB < 0 ? "−" : "+"}${acK(Math.abs(T.surplusB))}</div>
        <div style="margin-top:10px">${acBudgetBar(Y)}</div></div>
    </div>
    ${al.length ? `<div class="card"><h3>✨ What needs attention</h3>${al.slice(0, 8).map((a) => `<div class="acalert ${a.lvl}"><span>${a.ic}</span><div><b>${esc(a.t)}</b><small>${esc(a.s)}</small></div></div>`).join("")}</div>` : `<div class="card"><h3>✨ All on track</h3><p class="muted">No department is going over or far under its plan.</p></div>`}
    <div class="acgrid2">
      <div class="card"><h3>📅 Spending by month</h3>${ACC.monthBars(M.monthsB, M.monthsA, sm)}<div class="aclegend"><span><i style="background:#cbd5e1"></i>Budget</span><span><i style="background:#0ea5e9"></i>Actual</span><span><i style="background:#ef4444"></i>Over</span></div></div>
      <div class="card"><h3>🏠 Maintenance forecast</h3>${acMaintCard(mt)}</div>
    </div>
    <div class="card"><div class="ghead"><h3>🏢 Departments – budget vs spent</h3><span class="muted">bar = spent, line = where it should be today</span></div>
      ${expRows.map((r) => acDeptRow(r, M.e)).join("") || `<p class="muted">No expense lines yet.</p>`}</div>
    <div class="card"><div class="ghead"><h3>💰 Income heads</h3></div>${M.rows.filter((r) => r.kind === "income").map((r) => acDeptRow(r, M.e)).join("") || `<p class="muted">No income lines yet.</p>`}</div>`;
};
function acDeptRow(r, e) {
  const p = r.budget ? Math.min(130, (r.ytdA / r.budget) * 100) : 0, should = (e / 12) * 100, over = r.kind === "expense" ? r.varc > Math.max(5000, r.budget * 0.05) : r.varc < -Math.max(5000, r.budget * 0.05);
  return `<div class="acdept"><div class="acdh"><span>${r.d.icon} <b>${esc(r.d.name)}</b></span><span class="${over ? "red" : ""}">${acK(r.ytdA)} / ${acK(r.budget)}</span></div>
    <div class="acbar ${r.kind}"><i class="${over ? "over" : ""}" style="width:${Math.min(100, p)}%"></i><b style="left:${should}%"></b></div>
    <div class="acds">${r.src.bills ? `🧾 bills ${acK(r.src.bills)} · ` : ""}${r.src.mygate ? `📥 Statement ${acK(r.src.mygate)} · ` : ""}${r.src.entry ? `✍️ entries ${acK(r.src.entry)} · ` : ""}year end ≈ <b>${acK(r.proj)}</b>${r.last ? ` · last year ${acK(r.last)}` : ""}</div></div>`;
}
function acMaintCard(mt) {
  if (!mt.curYear) return `<p class="muted">Add flat and shop counts with today's rates in Settings to see the forecast.</p>`;
  return `<div class="acbig ${mt.incPct > 0 ? "up" : "ok"}">${mt.incPct > 0 ? `+${mt.incPct.toFixed(1)}%` : `${mt.incPct.toFixed(1)}%`}<small>${mt.incPct > 0 ? "increase needed to balance the budget" : "today's rates cover the budget"}</small></div>
    <table class="cmin"><thead><tr><th>Unit</th><th class="r">Count</th><th class="r">Today</th><th class="r">Suggested</th></tr></thead><tbody>
    ${mt.sug.map((u) => `<tr><td>${esc(u.label)}</td><td class="r">${u.count}</td><td class="r">${acR(u.rate)}</td><td class="r"><b>${acR(u.sug)}</b></td></tr>`).join("")}</tbody></table>
    <p class="muted" style="margin:8px 0 0">Expense ${acK(mt.exp)} − other income ${acK(mt.other)} = ${acK(mt.need)} to collect · ${Math.round(mt.coll * 100)}% collection assumed.</p>
    ${mt.adv.disc ? `<div class="acalert amber" style="margin-top:8px"><span>💰</span><div><b>Advance payment discount: −${acK(mt.adv.disc)} a year</b><small>${mt.adv.count} units pay the whole year in ${ACC.MON[(mt.adv.month || 1) - 1]} at ${mt.adv.pct}% off (yearly bills ${acK(mt.adv.gross)}). Billing at today's rates is ${acK(mt.gross)} gross, ${acK(mt.curYear)} after the discount. Suggested rates already allow for it.</small></div></div>` : ""}`;
}

// ---------- budget editor ----------
VIEWS.accBudget = async (m) => {
  const Y = await acLoad(true);
  if (!Y.budget) return (m.innerHTML = `${acFyPick("accBudget")}<div class="card acempty"><div class="big">🧮</div><h3>No budget for FY ${AC.fy}</h3><button class="btn" onclick="acNewBudget()">➕ Create budget ${AC.fy}</button></div>`);
  const b = Y.budget, locked = ["agm", "old"].includes(b.status), lines = Y.lines.filter((l) => l.kind === AC.kind && (AC.kind === "income" || l.category === AC.tab));
  const dep = Object.fromEntries(Y.depts.map((d) => [d.id, d])), tot = (f) => Y.lines.filter(f).reduce((s, l) => s + Number(l.amount), 0);
  const byDept = {}; lines.forEach((l) => (byDept[l.dept_id] ||= []).push(l));
  m.innerHTML = `${acFyPick("accBudget")}
    <div class="card"><div class="ghead"><h3>🧮 ${esc(b.name)} ${acBudgetBar(Y)}</h3><span class="gact">
      ${b.status === "draft" ? `<button class="btn xs" onclick="acApprove('committee')">✅ Committee approved</button>` : ""}
      ${b.status === "committee" ? `<button class="btn xs" onclick="acApprove('agm')">🏛️ AGM approved</button> <button class="btn s xs" onclick="acApprove('back')">↩ Back to draft</button>` : ""}
      ${locked ? `<button class="btn s xs" onclick="acRevise()">✏️ Make a revision</button>` : ""}
      <button class="btn s xs" onclick="acNextYear()">➡️ Start FY ${ACC.fyShift(AC.fy, 1)} from this</button></span></div>
      ${acVersionPick(Y)}
      ${b.committee_on ? `<p class="muted" style="margin:4px 0 0">Committee: ${fmtDate(b.committee_on)}${b.committee_note ? " – " + esc(b.committee_note) : ""}${b.agm_on ? ` · AGM: ${fmtDate(b.agm_on)}${b.agm_note ? " – " + esc(b.agm_note) : ""}` : ""}${b.revision_reason ? ` · Revision: ${esc(b.revision_reason)}` : ""}</p>` : ""}
      <div class="kpis" style="margin-top:10px">
        ${Object.entries(AC_CAT).map(([k, [l]]) => `<div class="kpi"><div class="v">${acK(tot((x) => x.kind === "expense" && x.category === k))}</div><div class="l">${l}</div></div>`).join("")}
        <div class="kpi"><div class="v">${acK(tot((x) => x.kind === "expense"))}</div><div class="l">Total expense</div></div><div class="kpi"><div class="v">${acK(tot((x) => x.kind === "income"))}</div><div class="l">Total income</div></div></div>
      <div class="acseg">${[["expense", "regular"], ["expense", "future"], ["expense", "adhoc"], ["income", ""]].map(([k, c]) => `<button class="${AC.kind === k && (k === "income" || AC.tab === c) ? "on" : ""}" onclick="AC.kind='${k}';AC.tab='${c || AC.tab}';go('accBudget')">${k === "income" ? "💰 Income" : AC_CAT[c][0]}</button>`).join("")}</div>
      ${locked ? `<p class="warnbox" style="margin-top:10px">🔒 This budget is approved by the AGM and locked. Use “Make a revision” to change it – the reason is recorded.</p>`
        : `<div class="row" style="margin-top:10px"><button class="btn" onclick="acLine()">➕ Add ${AC.kind === "income" ? "income" : AC_CAT[AC.tab][0].replace(/^\S+ /, "").toLowerCase()} line</button>
            ${AC.kind === "expense" ? `<button class="btn s" onclick="acInflate()">📈 Apply hike / inflation</button>` : ""}</div>`}</div>
    ${Object.entries(byDept).map(([did, ls]) => `<div class="card"><div class="ghead"><h3>${dep[did]?.icon || ""} ${esc(dep[did]?.name || "")}</h3><b>${acR(ls.reduce((s, l) => s + Number(l.amount), 0))}</b></div>
      <table class="btable"><thead><tr><th>Item</th><th>Nature</th><th class="r">Base</th><th class="r">Hike</th><th class="r">Budget</th><th>When</th><th></th></tr></thead><tbody>
      ${ls.map((l) => `<tr><td><b>${esc(l.title)}</b>${l.priority ? ` <span class="chip">${{ must: "Must", should: "Should", nice: "Nice" }[l.priority]}</span>` : ""}${l.notes ? `<br><span class="muted">${esc(l.notes)}</span>` : ""}</td>
        <td>${AC_NAT[l.nature][0]}</td><td class="r">${acR(l.base_amount)}</td><td class="r">${Number(l.inflation_pct) ? l.inflation_pct + "%" : "–"}</td><td class="r"><b>${acR(l.amount)}</b></td>
        <td>${l.months.length === 12 ? "Monthly" : l.months.map((x) => ACC.monthName(x, AC.Y.cfg.fy_start_month)).join(", ")}</td>
        <td>${locked ? "" : `<button class="btn s xs" onclick="acLine('${l.id}')">Edit</button>`}</td></tr>`).join("")}</tbody></table></div>`).join("") || `<div class="card"><p class="muted">No lines here yet.</p></div>`}`;
};
async function acNewBudget() {
  const prev = await q(sb.from("acc_budgets").select("id, fy, status, version").eq("fy", ACC.fyShift(AC.fy, -1)).neq("status", "old").order("version", { ascending: false }).limit(1));
  if (prev.length && confirm(`Copy FY ${prev[0].fy} budget with inflation (${AC.Y?.cfg?.default_inflation ?? 6}% on recurring items)?\n\nOK = copy · Cancel = start with empty departments`)) {
    await q(sb.rpc("acc_copy_budget", { p_from: prev[0].id, p_fy: AC.fy, p_reason: null, p_inflate: true }));
  } else await q(sb.from("acc_budgets").insert({ fy: AC.fy, name: `Budget ${AC.fy}` }));
  toast("Budget created"); go("accBudget");
}
async function acApprove(step) {
  const lbl = { committee: "committee approval", agm: "AGM approval", back: "moving back to draft" }[step];
  const note = step === "back" ? "" : prompt(`Date and note for ${lbl} (e.g. "EC meeting 10-Mar")`, "");
  if (note === null) return;
  await q(sb.rpc("acc_approve", { p_budget: AC.Y.budget.id, p_step: step, p_on: null, p_note: note || null })); toast("Saved"); go("accBudget");
}
async function acRevise() { const r = prompt("Why is the approved budget being changed? (recorded with the revision)"); if (!r) return; await q(sb.rpc("acc_copy_budget", { p_from: AC.Y.budget.id, p_fy: AC.fy, p_reason: r, p_inflate: false })); toast("Revision created as a draft"); go("accBudget"); }
async function acNextYear() { const f = ACC.fyShift(AC.fy, 1); if (!confirm(`Create FY ${f} from this budget? Recurring items get ${AC.Y.cfg.default_inflation}% inflation (or their own hike %); ad-hoc work is not carried over.`)) return; await q(sb.rpc("acc_copy_budget", { p_from: AC.Y.budget.id, p_fy: f, p_reason: null, p_inflate: true })); AC.fy = f; toast(`FY ${f} draft created`); go("accBudget"); }
function acLine(id) {
  const Y = AC.Y, l = id ? Y.lines.find((x) => x.id === id) : { kind: AC.kind, category: AC.kind === "income" ? "regular" : AC.tab, nature: AC.kind === "income" ? "recurring" : AC.tab === "regular" ? "recurring" : "variable", base_amount: 0, inflation_pct: 0, amount: 0, months: AC.tab === "regular" || AC.kind === "income" ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] : [] };
  const sm = Y.cfg.fy_start_month, deps = Y.depts.filter((d) => d.kind === l.kind);
  const md = acModal(`<h3>${id ? "Edit" : "Add"} ${l.kind} line</h3>
    <label>Department</label><select id="alD">${deps.map((d) => `<option value="${d.id}" ${d.id === l.dept_id ? "selected" : ""}>${d.icon} ${esc(d.name)}</option>`).join("")}</select>
    <label>Item</label><input id="alT" value="${esc(l.title || "")}" placeholder="${l.kind === "income" ? "e.g. Gym monthly fees" : "e.g. Security agency – 8 guards"}">
    <label>Nature</label><div class="acseg sm" id="alN">${Object.entries(AC_NAT).map(([k, [n2, d]]) => `<button type="button" class="${l.nature === k ? "on" : ""}" data-v="${k}" title="${d}" onclick="acPick(this)">${n2}</button>`).join("")}</div>
    ${l.kind === "expense" ? `<label>Category</label><div class="acseg sm" id="alC">${Object.entries(AC_CAT).map(([k, [n2, d]]) => `<button type="button" class="${l.category === k ? "on" : ""}" data-v="${k}" title="${d}" onclick="acPick(this)">${n2}</button>`).join("")}</div>` : ""}
    <div class="fgrid"><div><label>Base (this / last year, ₹ per year)</label><input id="alB" type="number" inputmode="decimal" value="${Number(l.base_amount) || ""}" oninput="acCalc()"></div>
      <div><label>Hike / inflation %</label><input id="alI" type="number" step="0.5" inputmode="decimal" value="${Number(l.inflation_pct) || ""}" oninput="acCalc()"></div></div>
    <label>Budget for the year (₹) <span class="muted" id="alHint"></span></label><input id="alA" type="number" inputmode="decimal" value="${Number(l.amount) || ""}">
    <label>When does it fall? <a href="#" onclick="acMonths(true);return false">All months</a> · <a href="#" onclick="acMonths(false);return false">None</a></label>
    <div class="acmonths" id="alM">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((x) => `<button type="button" class="${(l.months || []).includes(x) ? "on" : ""}" data-m="${x}" onclick="this.classList.toggle('on')">${ACC.monthName(x, sm)}</button>`).join("")}</div>
    ${l.kind === "expense" ? `<label>Priority</label><select id="alP"><option value="">–</option>${[["must", "Must do"], ["should", "Should do"], ["nice", "Nice to have"]].map(([k, v]) => `<option value="${k}" ${l.priority === k ? "selected" : ""}>${v}</option>`).join("")}</select>` : ""}
    <label>Notes</label><input id="alO" value="${esc(l.notes || "")}" placeholder="vendor, quotation, reason…">
    <label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="alX" ${l.cash_effect === false ? "checked" : ""}> Not cash – e.g. FD interest added to the FD itself (left out of the cash forecast)</label>
    <div class="factions"><button class="btn" onclick="acSaveLine('${id || ""}','${l.kind}')">💾 Save</button>${id ? `<button class="btn d" onclick="acDelLine('${id}')">Delete</button>` : ""}<button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
  acCalc(true);
  return md;
}
function acPick(b) { b.parentElement.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x === b)); }
function acMonths(all) { document.querySelectorAll("#alM button").forEach((b) => b.classList.toggle("on", all)); }
function acCalc(first) {
  const b = Number(document.getElementById("alB").value) || 0, i = Number(document.getElementById("alI").value) || 0, a = document.getElementById("alA");
  const v = Math.round(b * (1 + i / 100));
  document.getElementById("alHint").textContent = b ? `= ${ACC.inr(b)} + ${i}% = ${ACC.inr(v)}` : "";
  if (!first && b) a.value = v;
}
async function acSaveLine(id, kind) {
  const v = (x) => document.getElementById(x)?.value ?? "", on = (x) => document.querySelector(`#${x} .on`)?.dataset.v;
  const months = [...document.querySelectorAll("#alM .on")].map((b) => Number(b.dataset.m));
  if (!v("alT").trim()) return toast("Please enter the item name.", "err");
  if (!(Number(v("alA")) >= 0) || v("alA") === "") return toast("Please enter the budget amount for the year.", "err");
  if (!months.length) return toast("Please choose at least one month when this money is spent or received.", "err");
  const row = { budget_id: AC.Y.budget.id, dept_id: v("alD"), kind, title: v("alT").trim(), nature: on("alN") || "recurring", category: kind === "expense" ? on("alC") || "regular" : "regular",
    base_amount: Number(v("alB")) || 0, inflation_pct: Number(v("alI")) || 0, amount: Number(v("alA")) || 0, months, priority: kind === "expense" ? v("alP") || null : null, notes: v("alO").trim() || null, cash_effect: !document.getElementById("alX")?.checked };
  await q(id ? sb.from("acc_lines").update(row).eq("id", id) : sb.from("acc_lines").insert(row));
  await q(sb.from("acc_budgets").update({ updated_at: new Date().toISOString() }).eq("id", AC.Y.budget.id));
  document.querySelector(".modal")?.remove(); toast("Saved"); go("accBudget");
}
async function acDelLine(id) { if (!confirm("Delete this line?")) return; await q(sb.from("acc_lines").delete().eq("id", id)); document.querySelector(".modal")?.remove(); go("accBudget"); }
function acInflate() {
  const Y = AC.Y, deps = Y.depts.filter((d) => d.kind === "expense" && Y.lines.some((l) => l.dept_id === d.id));
  acModal(`<h3>📈 Apply a hike / inflation</h3><p class="help">Example: staff salary hike 8% for Security and Housekeeping. Budget = base × (1 + %). Lines with no base use their current budget as base.</p>
    <label>Hike %</label><input id="aiP" type="number" step="0.5" value="${Y.cfg.default_inflation}">
    <label>Only these natures</label><div class="acseg sm" id="aiN"><button class="on" data-v="recurring" onclick="this.classList.toggle('on')">🔁 Recurring</button><button data-v="variable" onclick="this.classList.toggle('on')">📈 Variable</button></div>
    <label>Departments</label><div class="acmonths">${deps.map((d) => `<button type="button" class="on" data-d="${d.id}" onclick="this.classList.toggle('on')">${d.icon} ${esc(d.name)}</button>`).join("")}</div>
    <div class="factions"><button class="btn" onclick="acDoInflate()">Apply</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function acDoInflate() {
  const p = Number(document.getElementById("aiP").value) || 0, nat = [...document.querySelectorAll("#aiN .on")].map((b) => b.dataset.v), ds = [...document.querySelectorAll(".modal [data-d].on")].map((b) => b.dataset.d);
  const ls = AC.Y.lines.filter((l) => l.kind === "expense" && ds.includes(l.dept_id) && nat.includes(l.nature));
  for (const l of ls) { const base = Number(l.base_amount) || Number(l.amount); await q(sb.from("acc_lines").update({ base_amount: base, inflation_pct: p, amount: Math.round(base * (1 + p / 100)) }).eq("id", l.id)); }
  document.querySelector(".modal")?.remove(); toast(`${ls.length} lines updated with ${p}%`); go("accBudget");
}

// ---------- income & what-if ----------
VIEWS.accIncome = async (m) => {
  const Y = await acLoad(true), M = AC.M, mt = M.maint;
  const pct = AC.wi ?? Math.max(0, Math.ceil(mt.incPct || 0));
  m.innerHTML = `${acFyPick("accIncome")}
    <div class="card"><h3>🔮 What if maintenance changes?</h3>
      <div class="acslide"><input type="range" min="-10" max="40" step="1" value="${pct}" oninput="AC.wi=Number(this.value);acWhatIf()"><b id="wiP">${pct}%</b></div>
      <div id="wiOut"></div><p class="muted" style="margin:6px 0 0">Uses ${Math.round(mt.coll * 100)}% collection and other income of ${acK(mt.other)} from this budget. Change unit counts and today's rates in Settings.</p></div>
    <div class="acgrid2"><div class="card"><h3>🏠 Suggested maintenance</h3>${acMaintCard(mt)}</div>
      <div class="card"><h3>💰 Income budget</h3>${M.rows.filter((r) => r.kind === "income").map((r) => acDeptRow(r, M.e)).join("") || `<p class="muted">Add income lines in Budget → 💰 Income.</p>`}</div></div>`;
  acWhatIf();
};
function acWhatIf() {
  const mt = AC.M.maint, p = AC.wi ?? Math.max(0, Math.ceil(mt.incPct || 0)), w = mt.whatIf(p), el = document.getElementById("wiOut"); if (!el) return;
  document.getElementById("wiP").textContent = (p > 0 ? "+" : "") + p + "%";
  el.innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${acK(w.billed)}</div><div class="l">Maintenance billed in the year</div></div>
    <div class="kpi"><div class="v">${acK(w.income)}</div><div class="l">Total income (collected + other)</div></div>
    <div class="kpi ${w.surplus < 0 ? "kr" : "kg"}"><div class="v">${w.surplus < 0 ? "−" : "+"}${acK(Math.abs(w.surplus))}</div><div class="l">${w.surplus < 0 ? "Deficit" : "Surplus"} vs expense ${acK(mt.exp)}</div></div></div>
    ${w.advDisc ? `<p class="muted" style="margin:6px 0 0">Includes the ${mt.adv.pct}% advance-payment discount of ${acK(w.advDisc)} for ${mt.adv.count} units.</p>` : ""}
    <table class="cmin"><thead><tr><th>Unit</th><th class="r">Today</th><th class="r">At ${p > 0 ? "+" : ""}${p}%</th><th class="r">Per year (all)</th></tr></thead><tbody>
    ${(AC.Y.cfg.units || []).map((u) => { const r = Math.ceil((u.rate * (1 + p / 100)) / (AC.Y.cfg.round_to || 10)) * (AC.Y.cfg.round_to || 10); return `<tr><td>${esc(u.label)} × ${u.count}</td><td class="r">${acR(u.rate)}</td><td class="r"><b>${acR(r)}</b></td><td class="r">${acK(r * u.count * 12)}</td></tr>`; }).join("")}</tbody></table>`;
}

// ---------- actuals: entries + statement upload ----------
VIEWS.accActuals = async (m) => {
  const Y = await acLoad(true), s = Y.start;
  if (!AC.month) { const d = new Date(); AC.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; }
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(s + "T00:00:00"); d.setMonth(d.getMonth() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; });
  if (!months.includes(AC.month)) AC.month = months[0];
  const [ent, ups] = await Promise.all([q(sb.from("acc_actuals").select("*").eq("month", AC.month).order("created_at", { ascending: false })),
    q(sb.from("acc_maint_uploads").select("*").gte("month", months[0]).lte("month", months[11]).order("created_at", { ascending: false }))]);
  const dep = Object.fromEntries(Y.depts.map((d) => [d.id, d])), bills = Y.actuals.filter((a) => a.source === "bills" && a.month === AC.month);
  m.innerHTML = `${acFyPick("accActuals")}<div class="card"><div class="row"><div><label>Month</label><select onchange="AC.month=this.value;go('accActuals')">${months.map((x) => `<option value="${x}" ${x === AC.month ? "selected" : ""}>${new Date(x + "T00:00:00").toLocaleString("en-IN", { month: "long", year: "numeric" })}</option>`).join("")}</select></div>
      <span style="flex:1"></span><button class="btn" onclick="acEntry('income')">➕ Income</button><button class="btn s" onclick="acEntry('expense')">➕ Expense (not billed)</button><button class="btn s" onclick="acUpload()">📥 Upload maintenance statement</button>${acAiOn() ? `<button class="btn s" onclick="acReadBill()">📷 Read a bill (AI)</button>` : ""}</div></div>
    <div class="card"><h3>🧾 From billing (approved / paid) – counted automatically</h3>${bills.length ? `<table class="btable"><thead><tr><th>Department</th><th class="r">Amount</th></tr></thead><tbody>${bills.map((a) => `<tr><td>${dep[a.dept_id]?.icon || ""} ${esc(dep[a.dept_id]?.name || "")}</td><td class="r">${acR(a.amount)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No approved bills for this month. Link billing heads to departments in Settings.</p>`}</div>
    <div class="card"><h3>✍️ Entries this month</h3>${ent.length ? `<table class="btable"><thead><tr><th>Type</th><th>Department</th><th>Detail</th><th>Nature</th><th class="r">Amount</th><th></th></tr></thead><tbody>
      ${ent.map((a) => `<tr><td>${a.kind === "income" ? "💰 Income" : "💸 Expense"}</td><td>${dep[a.dept_id]?.icon || ""} ${esc(dep[a.dept_id]?.name || "")}</td><td>${esc(a.title || "")}${a.note ? `<br><span class="muted">${esc(a.note)}</span>` : ""}</td>
        <td>${a.nature ? AC_NAT[a.nature][0] : ""}</td><td class="r"><b>${acR(a.amount)}</b></td><td><button class="btn s xs" onclick="acDelEntry('${a.id}')">Delete</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Nothing entered for this month yet.</p>`}</div>
    <div class="card"><h3>📥 Maintenance statement uploads</h3>${ups.length ? `<table class="btable"><thead><tr><th>Month</th><th>File</th><th class="r">Flats</th><th class="r">Billed</th><th class="r">Received</th><th class="r">Outstanding</th><th>Status</th></tr></thead><tbody>
      ${ups.map((u) => `<tr><td>${new Date(u.month + "T00:00:00").toLocaleString("en-IN", { month: "short", year: "numeric" })}</td><td>${esc(u.file_name || "")}<br><span class="muted">${fmtDate(u.created_at)}</span></td><td class="r">${u.rows}</td><td class="r">${acR(u.billed)}</td><td class="r"><b>${acR(u.received)}</b></td><td class="r">${acR(u.outstanding)}</td><td>${u.replaced ? `<span class="chip">replaced</span>` : `<span class="chip" style="background:var(--gbg)">in use</span>`}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No maintenance statement uploaded yet. Upload the flat-wise maintenance / collection Excel each month.</p>`}</div>`;
};
function acEntry(kind, pre = {}) {
  const deps = AC.Y.depts.filter((d) => d.kind === kind && (kind === "expense" ? !d.maint : true));
  acModal(`<h3>${kind === "income" ? "💰 Add income" : "💸 Add expense (not in billing)"}</h3>
    <label>Department</label><select id="aeD">${deps.map((d) => `<option value="${d.id}" ${pre.dept_id === d.id ? "selected" : ""}>${d.icon} ${esc(d.name)}</option>`).join("")}</select>
    <label>Detail</label><input id="aeT" value="${esc(pre.title || "")}" placeholder="${kind === "income" ? "e.g. Name transfer fee – A-101" : "e.g. Cash purchase – bulbs"}">
    <div class="fgrid"><div><label>Amount (₹)</label><input id="aeA" type="number" inputmode="decimal" value="${pre.amount || ""}"></div>
    <div><label>Nature</label><select id="aeN">${Object.entries(AC_NAT).map(([k, [l]]) => `<option value="${k}" ${pre.nature === k ? "selected" : ""}>${l}</option>`).join("")}</select></div></div>
    <label>Note</label><input id="aeO" value="${esc(pre.note || "")}" placeholder="receipt no., flat, vendor…">
    <div class="factions"><button class="btn" onclick="acSaveEntry('${kind}')">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function acSaveEntry(kind) {
  const v = (x) => document.getElementById(x).value;
  if (!(Number(v("aeA")) > 0)) return toast("Please enter the amount.", "err");
  await q(sb.from("acc_actuals").insert({ dept_id: v("aeD"), kind, month: AC.month, amount: Number(v("aeA")), title: v("aeT").trim() || null, nature: v("aeN"), note: v("aeO").trim() || null, pay_ledger_id: document.getElementById("aePl")?.value || null }));
  document.querySelector(".modal")?.remove(); toast("Saved"); go("accActuals");
}
async function acDelEntry(id) { if (!confirm("Delete this entry?")) return; await q(sb.from("acc_actuals").delete().eq("id", id)); go("accActuals"); }

// billing platform Excel: find the header row, guess the columns, let the committee confirm, then save flat-wise rows
function acUpload() {
  acModal(`<h3>📥 Upload maintenance statement</h3><p class="help">Download the flat-wise maintenance / collection report from the billing platform (Excel or CSV) and choose it here. You can check which column is which before saving.</p>
    <label>Month</label><input type="month" id="auM" value="${AC.month.slice(0, 7)}"><label>File</label><input type="file" id="auF" accept=".xlsx,.xls,.csv" onchange="acParse(this.files[0])"><div id="auMap"></div>`);
}
async function acParse(f) {
  if (!f) return; await loadXlsx();
  const buf = await f.arrayBuffer(), hash = crypto.subtle ? [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("") : null;
  const wb = XLSX.read(buf, { type: "array" }), ws = wb.Sheets[wb.SheetNames[0]], all = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  let hi = all.findIndex((r) => r.filter((c) => String(c).trim()).length >= 3 && r.some((c) => /flat|unit|apartment/i.test(String(c))));
  if (hi < 0) hi = 0;
  const head = all[hi].map((c) => String(c).trim()), rows = all.slice(hi + 1).filter((r) => r.some((c) => String(c).trim()));
  const find = (re) => head.findIndex((h) => re.test(h));
  const guess = { unit: find(/flat|unit|apartment/i), block: find(/block|wing|tower|building/i), name: find(/name|owner|resident/i),
    billed: find(/billed|invoice|bill amount|amount due|demand|total amount|net amount/i), received: find(/received|paid|collect|receipt/i), outstanding: find(/outstanding|balance|pending|due$|arrear/i),
    days: find(/overdue|days|age/i) };
  window._acUp = { head, rows, file: f.name, hash };
  const sel = (k, lbl) => `<div><label>${lbl}</label><select id="au_${k}"><option value="-1">–</option>${head.map((h, i) => `<option value="${i}" ${guess[k] === i ? "selected" : ""}>${esc(h || "Column " + (i + 1))}</option>`).join("")}</select></div>`;
  document.getElementById("auMap").innerHTML = `<p class="muted" style="margin-top:10px">${rows.length} rows found. Check the columns:</p>
    <div class="fgrid">${sel("unit", "Flat / unit (e.g. E-903)")}${sel("block", "Block (if separate)")}${sel("name", "Name")}${sel("billed", "Billed amount")}${sel("received", "Received / paid")}${sel("outstanding", "Outstanding")}${sel("days", "Overdue days (if given)")}</div>
    <div id="auPrev"></div><div class="factions"><button class="btn s" onclick="acPreview()">👀 Preview</button><button class="btn" onclick="acSaveUpload()">💾 Save upload</button></div>`;
  acPreview();
}
// strict: a cell that is not a number is an error, never a silent 0. ₹, commas, spaces, (brackets) and trailing Dr/Cr are understood.
function acNum(v) {
  if (v === "" || v == null) return 0; if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : NaN;
  let t = String(v).trim().replace(/[₹,\s]/g, "").replace(/^Rs\.?/i, ""), neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); } if (/cr$/i.test(t)) { neg = true; t = t.slice(0, -2); } else if (/dr$/i.test(t)) t = t.slice(0, -2);
  if (t === "" || t === "-") return 0; if (!/^-?\d+(\.\d{1,2})?$/.test(t)) return NaN; const n = Number(t); return neg ? -n : n;
}
function acRowsMapped() {
  const U = window._acUp, c = (k) => Number(document.getElementById("au_" + k)?.value ?? -1), errs = [], seen = new Set(), out = [];
  U.rows.forEach((r, i) => {
    let unit = c("unit") >= 0 ? String(r[c("unit")]).trim() : "", block = c("block") >= 0 ? String(r[c("block")]).trim() : "";
    const name = c("name") >= 0 ? String(r[c("name")]).trim() : "";
    if (/total|grand/i.test(unit + " " + name + " " + block)) return;                                   // footer rows
    if (!unit && !block) return;
    const m = unit.match(/^([A-Za-z]+)\s*[-/ ]?\s*0*(\d+)$/); if (m) { if (!block || block.toUpperCase() === m[1].toUpperCase()) { block = m[1]; unit = m[2]; } }
    const key = (block.toUpperCase() + "-" + String(unit).replace(/^0+/, ""));
    const row = { block: block.toUpperCase(), flat: String(unit).replace(/^0+/, ""), name, billed: c("billed") >= 0 ? acNum(r[c("billed")]) : 0, received: c("received") >= 0 ? acNum(r[c("received")]) : 0,
      outstanding: c("outstanding") >= 0 ? acNum(r[c("outstanding")]) : 0, overdue_days: c("days") >= 0 && String(r[c("days")]).trim() !== "" ? acNum(r[c("days")]) : null };
    const bad = [];
    if (!/^[A-Z]+$/.test(row.block) || !/^\d+$/.test(row.flat)) bad.push("unit not understood");
    ["billed", "received", "outstanding", "overdue_days"].forEach((k) => { if (Number.isNaN(row[k])) bad.push(k + " not a number"); });
    if (row.overdue_days != null && !(row.overdue_days >= 0)) bad.push("overdue days");
    if (seen.has(key)) bad.push("unit repeated"); seen.add(key);
    if (bad.length) errs.push(`Row ${i + 2} (${esc(block)} ${esc(unit)}): ${bad.join(", ")}`); else out.push(row);
  });
  out.errors = errs; return out;
}
function acPreview() {
  const rs = acRowsMapped(), t = (k) => rs.reduce((s, r) => s + r[k], 0);
  document.getElementById("auPrev").innerHTML = `${rs.errors.length ? `<div class="acalert red"><span>⛔</span><div><b>${rs.errors.length} row(s) cannot be read – fix the file or the column choice. Nothing is saved until all rows are clean.</b><small>${rs.errors.slice(0, 8).join("<br>")}${rs.errors.length > 8 ? "<br>…" : ""}</small></div></div>` : ""}
    <div class="kpis"><div class="kpi"><div class="v">${rs.length}</div><div class="l">Units</div></div><div class="kpi"><div class="v">${acK(t("billed"))}</div><div class="l">Billed</div></div>
    <div class="kpi"><div class="v">${acK(t("received"))}</div><div class="l">Received</div></div><div class="kpi"><div class="v">${acK(t("outstanding"))}</div><div class="l">Outstanding (advances negative)</div></div></div>
    <table class="cmin"><thead><tr><th>Unit</th><th>Name</th><th class="r">Billed</th><th class="r">Received</th><th class="r">Outst.</th><th class="r">Days</th></tr></thead><tbody>${rs.slice(0, 5).map((r) => `<tr><td>${esc(r.block)}-${esc(r.flat)}</td><td>${esc(r.name)}</td><td class="r">${acR(r.billed)}</td><td class="r">${acR(r.received)}</td><td class="r">${acR(r.outstanding)}</td><td class="r">${r.overdue_days ?? "–"}</td></tr>`).join("")}</tbody></table>
    <p class="help">Check the totals against the platform's report before saving. Saving replaces this month's earlier upload.</p>`;
}
async function acSaveUpload() {
  const rs = acRowsMapped(); if (rs.errors.length) return toast(`${rs.errors.length} row(s) cannot be read – see the preview.`, "err"); if (!rs.length) return toast("No flat rows found – check the Flat / unit column.", "err");
  const mo = document.getElementById("auM").value; if (!mo) return toast("Please choose the month.", "err");
  const mapping = Object.fromEntries(["unit", "block", "name", "billed", "received", "outstanding", "days"].map((k) => [k, window._acUp.head[Number(document.getElementById("au_" + k).value)] || null]));
  const u = await q(sb.rpc("acc_maint_upload", { p_month: mo + "-01", p_file: window._acUp.file, p_mapping: mapping, p_rows: [...rs], p_hash: window._acUp.hash, p_kind: "snapshot" }));
  document.querySelector(".modal")?.remove(); toast(`Saved: ${u.rows} flats, received ${ACC.inr(u.received)}`); go("accActuals");
}

// ---------- AI ----------
const acAiOn = () => true;
VIEWS.accAsk = async (m) => {
  await acLoad();
  m.innerHTML = `<div class="card acai"><h3>🤖 Ask about the accounts</h3><p class="muted">Ask in plain words – English or Gujarati. Answers use FY ${AC.fy} budget, actuals and the forecast.</p>
    <div class="acchips">${["Which department is going over budget?", "How much did we spend on security so far?", "What maintenance should we charge next year?", "Where can we save money?", "ગયા મહિને કેટલી આવક થઈ?"].map((x) => `<button onclick="document.getElementById('aqQ').value=this.textContent;acAsk()">${esc(x)}</button>`).join("")}</div>
    <div class="row"><input id="aqQ" style="flex:1;min-width:220px" placeholder="Type your question…" onkeydown="if(event.key==='Enter')acAsk()"><button class="btn" onclick="acAsk()">Ask</button></div><div id="aqA"></div></div>`;
};
function acContext() {
  const M = AC.M, Y = AC.Y, r = (x) => Math.round(x);
  return { fy: Y.fy, months_gone: +M.e.toFixed(1), budget_status: Y.budget?.status, totals: Object.fromEntries(Object.entries(M.T).map(([k, v]) => [k, r(v)])),
    departments: M.rows.map((x) => ({ name: x.d.name, kind: x.kind, budget: r(x.budget), spent_or_received_so_far: r(x.ytdA), planned_till_now: r(x.ytdB), year_end_projection: r(x.proj), last_year: r(x.last),
      by_month: x.am.slice(1).map(r), lines: x.lines.map((l) => ({ item: l.title, amount: r(l.amount), nature: l.nature, category: l.category, hike_pct: Number(l.inflation_pct) })) })),
    maintenance: { advance_payment: M.maint.adv, units: Y.cfg.units, needed_increase_pct: +M.maint.incPct.toFixed(1), suggested: M.maint.sug.map((u) => ({ unit: u.label, today: u.rate, suggested: u.sug })), collection_pct: Y.cfg.collection_pct },
    alerts: ACC.alerts(M).map((a) => a.t) };
}
async function acAsk() {
  const qq = document.getElementById("aqQ").value.trim(), out = document.getElementById("aqA"); if (!qq) return;
  out.innerHTML = `<div class="acans muted">Thinking…</div>`;
  const { data, error } = await sb.functions.invoke("acc-ai", { body: { action: "ask", question: qq, context: acContext() } });
  if (error || data?.error) return (out.innerHTML = `<div class="acans err">${esc(data?.error === "no_key" ? "The AI key is not set yet. Add ANTHROPIC_API_KEY in Supabase → Edge Functions → Secrets." : data?.error || friendly(error))}</div>`);
  out.innerHTML = `<div class="acans"><div class="acq">❓ ${esc(qq)}</div>${esc(data.answer).replace(/\n/g, "<br>").replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")}</div>`;
}
function acReadBill() {
  acModal(`<h3>📷 Read a bill with AI</h3><p class="help">Take a photo of a vendor bill or receipt. AI reads the amount, vendor, date and department; you check it before saving as an expense entry. (Bills from billing vendors should go through Billing instead.)</p>
    <input type="file" accept="image/*" capture="environment" onchange="acDoRead(this.files[0])"><div id="arOut"></div>`);
}
async function acDoRead(f) {
  if (!f) return; const out = document.getElementById("arOut"); out.innerHTML = `<p class="muted">Reading…</p>`;
  const img = await createImageBitmap(f), s = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  const b64 = c.toDataURL("image/jpeg", 0.8).split(",")[1];
  const depts = AC.Y.depts.filter((d) => d.kind === "expense").map((d) => d.name);
  const { data, error } = await sb.functions.invoke("acc-ai", { body: { action: "read_bill", image: b64, departments: depts } });
  if (error || data?.error) return (out.innerHTML = `<p class="err">${esc(data?.error === "no_key" ? "The AI key is not set yet." : data?.error || friendly(error))}</p>`);
  const r = data.bill || {}, d = AC.Y.depts.find((x) => x.name === r.department);
  document.querySelector(".modal")?.remove();
  acEntry("expense", { dept_id: d?.id, title: [r.vendor, r.description].filter(Boolean).join(" – "), amount: r.total, nature: "variable", note: [r.bill_no && "Bill " + r.bill_no, r.date].filter(Boolean).join(" · ") });
  toast("Read by AI – please check before saving");
}

// ---------- settings ----------
VIEWS.accSettings = async (m) => {
  const Y = await acLoad(true), c = Y.cfg, heads = await q(sb.from("bill_heads").select("id, name, icon").order("sort")), all = await q(sb.from("acc_depts").select("*").order("kind").order("sort"));
  m.innerHTML = `<div class="card"><h3>🏠 Units and today's maintenance</h3><p class="help">Counts come from the flat register; set how many are rented and how many shops there are. Rates are per month.</p>
    <table class="cmin"><thead><tr><th>Unit</th><th class="r">Count</th><th class="r">₹ / month</th></tr></thead><tbody>${c.units.map((u, i) => `<tr><td>${esc(u.label)}</td><td class="r"><input type="number" min="0" id="asC${i}" value="${u.count}" style="width:90px"></td><td class="r"><input type="number" min="0" id="asR${i}" value="${u.rate}" style="width:100px"></td></tr>`).join("")}</tbody></table>
    <div class="fgrid" style="margin-top:10px"><div><label>Default inflation for next year (%)</label><input id="asI" type="number" step="0.5" value="${c.default_inflation}"></div>
      <div><label>Maintenance actually collected (%)</label><input id="asP" type="number" min="50" max="100" value="${c.collection_pct}"></div>
      <div><label>Round suggested rates to (₹)</label><input id="asO" type="number" min="1" value="${c.round_to}"></div>
      <div><label>Residents who can see the summary (flats)</label><input id="asF" value="${esc((c.pilot_flats || []).join(", "))}" placeholder="E-903"></div></div>
    <button class="btn" style="margin-top:12px" onclick="acSaveCfg()">💾 Save</button></div>
    <div class="card"><div class="ghead"><h3>🏢 Departments</h3><span><button class="btn xs" onclick="acDept(null,'expense')">➕ Expense dept</button> <button class="btn s xs" onclick="acDept(null,'income')">➕ Income head</button></span></div>
      <p class="help">Link each expense department to its billing heads – approved and paid bills of those heads count as spent automatically.</p>
      <table class="btable"><thead><tr><th>Department</th><th>Type</th><th>Billing heads</th><th>Active</th><th></th></tr></thead><tbody>
      ${all.map((d) => `<tr><td>${d.icon} <b>${esc(d.name)}</b>${d.maint ? ` <span class="chip">maintenance</span>` : ""}</td><td>${d.kind}</td><td>${(d.bill_head_ids || []).map((h) => { const x = heads.find((y) => y.id === h); return x ? `${x.icon} ${esc(x.name)}` : ""; }).join(", ") || "–"}</td>
        <td>${d.active ? "Yes" : "No"}</td><td><button class="btn s xs" onclick="acDept('${d.id}')">Edit</button></td></tr>`).join("")}</tbody></table></div>`;
  window._acHeads = heads; window._acDepts = all;
};
async function acSaveCfg() {
  const c = AC.Y.cfg, units = c.units.map((u, i) => ({ ...u, count: Number(document.getElementById("asC" + i).value) || 0, rate: Number(document.getElementById("asR" + i).value) || 0 }));
  await q(sb.from("acc_config").update({ units, default_inflation: Number(document.getElementById("asI").value) || 0, collection_pct: Number(document.getElementById("asP").value) || 100,
    round_to: Number(document.getElementById("asO").value) || 10, pilot_flats: document.getElementById("asF").value.split(",").map((x) => x.trim().toUpperCase()).filter(Boolean), updated_at: new Date().toISOString() }).eq("id", 1));
  toast("Saved"); go("accSettings");
}
function acDept(id, kind) {
  const d = id ? window._acDepts.find((x) => x.id === id) : { kind, icon: kind === "income" ? "💰" : "📁", name: "", bill_head_ids: [], active: true, maint: false };
  acModal(`<h3>${id ? "Edit" : "Add"} ${d.kind === "income" ? "income head" : "department"}</h3>
    <div class="fgrid"><div><label>Icon</label><input id="adI" value="${esc(d.icon)}" maxlength="4"></div><div><label>Name</label><input id="adN" value="${esc(d.name)}"></div></div>
    ${d.kind === "expense" ? `<label>Billing heads that count here</label><div class="acmonths">${window._acHeads.map((h) => `<button type="button" class="${(d.bill_head_ids || []).includes(h.id) ? "on" : ""}" data-h="${h.id}" onclick="this.classList.toggle('on')">${h.icon} ${esc(h.name)}</button>`).join("") || `<span class="muted">No billing heads yet.</span>`}</div>`
      : `<label class="gchk"><input type="checkbox" id="adM" ${d.maint ? "checked" : ""}> Maintenance (used for the forecast and statement uploads)</label>`}
    <label class="gchk"><input type="checkbox" id="adA" ${d.active ? "checked" : ""}> Active</label>
    <div class="factions"><button class="btn" onclick="acSaveDept('${id || ""}','${d.kind}')">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function acSaveDept(id, kind) {
  const row = { kind, icon: document.getElementById("adI").value.trim() || "📁", name: document.getElementById("adN").value.trim(), active: document.getElementById("adA").checked };
  if (!row.name) return toast("Please enter the name.", "err");
  if (kind === "expense") row.bill_head_ids = [...document.querySelectorAll(".modal [data-h].on")].map((b) => b.dataset.h); else row.maint = document.getElementById("adM").checked;
  await q(id ? sb.from("acc_depts").update(row).eq("id", id) : sb.from("acc_depts").insert({ ...row, sort: 500 }));
  document.querySelector(".modal")?.remove(); toast("Saved"); AC.Y = null; go("accSettings");
}

// ---------- bank accounts & statement reconciliation ----------
AC.bank = ""; AC.bst = "open";
VIEWS.accBank = async (m) => {
  const banks = await q(sb.from("acc_banks").select("*").eq("active", true).order("name"));
  if (!AC.bank && banks.length) AC.bank = banks[0].id;
  if (!banks.length) return (m.innerHTML = `<div class="card acempty"><div class="big">🏦</div><h3>Add the society's bank accounts</h3><p class="muted">Then upload each month's statement (Excel / CSV). Lines are matched with paid bills and income entries; anything left over is shown for booking.</p><button class="btn" onclick="acBankForm()">➕ Add bank account</button></div>`);
  let qq = sb.from("acc_bank_lines").select("*").eq("bank_id", AC.bank).order("txn_date", { ascending: false }).limit(1000);
  if (AC.bst) qq = qq.eq("status", AC.bst);
  const [lines, all, sug] = await Promise.all([q(qq), q(sb.from("acc_bank_lines").select("status, debit, credit, balance, txn_date").eq("bank_id", AC.bank).order("txn_date", { ascending: false }).limit(5000)), q(sb.rpc("acc_bank_suggest", { p_bank: AC.bank }))]);
  const S = {}; sug.forEach((x) => (S[x.line_id] ||= []).push(x));
  const cnt = (s) => all.filter((x) => x.status === s).length, last = all.find((x) => x.balance != null);
  m.innerHTML = `<div class="card"><div class="row"><div><label>Bank account</label><select onchange="AC.bank=this.value;go('accBank')">${banks.map((b) => `<option value="${b.id}" ${b.id === AC.bank ? "selected" : ""}>${esc(b.name)}${b.account_no_last4 ? " ··" + esc(b.account_no_last4) : ""}</option>`).join("")}</select></div>
      <span style="flex:1"></span><button class="btn" onclick="acStmt()">📥 Upload statement</button><button class="btn s" onclick="acBankForm()">➕ Bank account</button></div></div>
    <div class="kpis"><div class="kpi ${cnt("open") ? "ka" : "kg"}" style="cursor:pointer" onclick="AC.bst='open';go('accBank')"><div class="v">${cnt("open")}</div><div class="l">To reconcile</div></div>
      <div class="kpi" style="cursor:pointer" onclick="AC.bst='matched';go('accBank')"><div class="v">${cnt("matched")}</div><div class="l">Matched</div></div>
      <div class="kpi" style="cursor:pointer" onclick="AC.bst='to_book';go('accBank')"><div class="v">${cnt("to_book")}</div><div class="l">Needs an entry</div></div>
      <div class="kpi" style="cursor:pointer" onclick="AC.bst='ignored';go('accBank')"><div class="v">${cnt("ignored")}</div><div class="l">Ignored</div></div>
      <div class="kpi"><div class="v">${last ? acK(last.balance) : "–"}</div><div class="l">Bank balance${last ? " on " + fmtDate(last.txn_date) : ""}</div></div></div>
    <div class="card"><div class="acseg sm" style="margin:0 0 10px">${[["open", "To reconcile"], ["matched", "Matched"], ["to_book", "Needs entry"], ["ignored", "Ignored"], ["", "All"]].map(([k, l]) => `<button class="${AC.bst === k ? "on" : ""}" onclick="AC.bst='${k}';go('accBank')">${l}</button>`).join("")}</div>
      ${lines.length ? `<table class="btable"><thead><tr><th>Date</th><th>Description</th><th class="r">Out</th><th class="r">In</th><th>Match</th></tr></thead><tbody>${lines.map((l) => `<tr><td>${fmtDate(l.txn_date)}</td><td>${esc(l.description || "")}${l.ref ? `<br><span class="muted">${esc(l.ref)}</span>` : ""}</td>
        <td class="r">${l.debit ? acR(l.debit) : ""}</td><td class="r">${l.credit ? `<b style="color:#15803d">${acR(l.credit)}</b>` : ""}</td>
        <td class="gact">${l.status === "open" ? `${(S[l.id] || []).slice(0, 2).map((s) => `<button class="btn xs" title="${esc(s.label)}" onclick="acBankSet('${l.id}','matched','${s.kind}','${s.match_id}')">✔ ${esc(s.label.slice(0, 34))}</button>`).join(" ")}
            <button class="btn s xs" onclick="acBankBook('${l.id}')">✍️ Book</button> <button class="btn s xs" onclick="acBankSet('${l.id}','ignored')">Ignore</button>`
          : `<span class="chip">${{ matched: "✔ Matched", ignored: "Ignored", to_book: "Needs entry" }[l.status]}</span> <button class="btn s xs" onclick="acBankSet('${l.id}','open')">Undo</button>`}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No lines here.</p>`}</div>`;
};
function acBankForm() {
  acModal(`<h3>🏦 Bank account</h3><label>Name</label><input id="abN" placeholder="e.g. GSC Bank – savings"><div class="fgrid"><div><label>Bank</label><input id="abB"></div><div><label>Last 4 digits of account</label><input id="abL" maxlength="4" inputmode="numeric"></div></div>
    <div class="fgrid"><div><label>Opening balance (₹)</label><input id="abO" type="number" inputmode="decimal"></div><div><label>Opening date</label><input id="abD" type="date"></div></div>
    <p class="help">Only the last 4 digits are stored – never the full account number.</p>
    <div class="factions"><button class="btn" onclick="acBankSave()">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function acBankSave() {
  const v = (x) => document.getElementById(x).value.trim(); if (!v("abN")) return toast("Please enter a name.", "err");
  const led = await q(sb.from("acc_ledgers").insert({ name: v("abN"), grp: "asset", sub: "Bank", opening: Number(v("abO")) || 0 }).select().single());
  const b = await q(sb.from("acc_banks").insert({ name: v("abN"), bank: v("abB") || null, account_no_last4: v("abL").replace(/\D/g, "").slice(-4) || null, opening: Number(v("abO")) || 0, opening_on: v("abD") || null, ledger_id: led.id }).select().single());
  AC.bank = b.id; document.querySelector(".modal")?.remove(); toast("Bank account added"); go("accBank");
}
function acStmt() {
  acModal(`<h3>📥 Upload bank statement</h3><p class="help">Download the statement from net banking as Excel or CSV. Lines already uploaded are skipped automatically.</p>
    <input type="file" accept=".xlsx,.xls,.csv" onchange="acStmtParse(this.files[0])"><div id="asMap"></div>`);
}
async function acStmtParse(f) {
  if (!f) return; await loadXlsx();
  const wb = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true }), all = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: "", raw: false });
  let hi = all.findIndex((r) => r.some((c) => /date/i.test(c)) && r.some((c) => /debit|withdraw|credit|deposit|amount/i.test(c))); if (hi < 0) hi = 0;
  const head = all[hi].map((c) => String(c).trim()), rows = all.slice(hi + 1).filter((r) => r.some((c) => String(c).trim()));
  const find = (re) => head.findIndex((h) => re.test(h));
  const g = { date: find(/^(txn |transaction |tran )?date|^date/i), desc: find(/desc|narration|particular|remark/i), ref: find(/ref|chq|cheque|utr/i), debit: find(/debit|withdraw|dr\b/i), credit: find(/credit|deposit|cr\b/i), balance: find(/balance/i) };
  window._acSt = { head, rows };
  const sel = (k, l) => `<div><label>${l}</label><select id="as_${k}"><option value="-1">–</option>${head.map((h, i) => `<option value="${i}" ${g[k] === i ? "selected" : ""}>${esc(h || "Column " + (i + 1))}</option>`).join("")}</select></div>`;
  document.getElementById("asMap").innerHTML = `<p class="muted" style="margin-top:10px">${rows.length} rows. Check the columns:</p><div class="fgrid">${sel("date", "Date")}${sel("desc", "Description")}${sel("ref", "Reference / cheque")}${sel("debit", "Withdrawal (out)")}${sel("credit", "Deposit (in)")}${sel("balance", "Balance")}</div>
    <div class="factions"><button class="btn" onclick="acStmtSave()">💾 Import</button></div>`;
}
function acDateIso(v) {
  if (!v) return null; const s = String(v).trim(); let m = s.match(/^(\d{1,2})[-/. ](\d{1,2}|[A-Za-z]{3})[-/. ](\d{2,4})/);
  if (m) { const mon = isNaN(m[2]) ? ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(m[2].toLowerCase()) + 1 : Number(m[2]); const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]); return `${y}-${String(mon).padStart(2, "0")}-${String(m[1]).padStart(2, "0")}`; }
  const d = new Date(s); return isNaN(d) ? null : d.toISOString().slice(0, 10);
}
async function acStmtSave() {
  const S = window._acSt, c = (k) => Number(document.getElementById("as_" + k).value), num = (v) => Number(String(v).replace(/[₹,\s]|Dr|Cr/gi, "")) || 0;
  const rows = S.rows.map((r) => ({ date: acDateIso(c("date") >= 0 ? r[c("date")] : ""), desc: c("desc") >= 0 ? String(r[c("desc")]).trim() : "", ref: c("ref") >= 0 ? String(r[c("ref")]).trim() : "",
    debit: c("debit") >= 0 ? num(r[c("debit")]) : 0, credit: c("credit") >= 0 ? num(r[c("credit")]) : 0, balance: c("balance") >= 0 && String(r[c("balance")]).trim() ? num(r[c("balance")]) : "" })).filter((r) => r.date && (r.debit || r.credit));
  if (!rows.length) return toast("No dated lines with amounts found – check the columns.", "err");
  const r = await q(sb.rpc("acc_bank_import", { p_bank: AC.bank, p_rows: rows }));
  document.querySelector(".modal")?.remove(); toast(`${r.added} lines added${r.skipped ? `, ${r.skipped} already there` : ""}`); AC.bst = "open"; go("accBank");
}
async function acBankSet(id, st, kind, match) { let note = null; if (st === "ignored") { note = prompt("Why is this bank line ignored? (kept with the line)"); if (!note) return; }
  await q(sb.rpc("acc_bank_set", { p_line: id, p_status: st, p_kind: kind || null, p_match: match || null, p_note: note })); go("accBank"); }
async function acBankBook(id) {
  const l = await q(sb.from("acc_bank_lines").select("*").eq("id", id).single()); await acLoad();
  const kind = l.credit > 0 ? "income" : "expense", deps = AC.Y.depts.filter((d) => d.kind === kind); AC.bookKey = "bb-" + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + Math.random());
  acModal(`<h3>✍️ Book bank line as ${kind}</h3><p class="help">${fmtDate(l.txn_date)} · ${esc(l.description || "")} · <b>${acR(l.credit || l.debit)}</b>. Saved as a money entry on this bank and matched in one step.</p>
    <label>Department</label><select id="bbD">${deps.map((d) => `<option value="${d.id}">${d.icon} ${esc(d.name)}</option>`).join("")}</select>
    <label>Title</label><input id="bbT" value="${esc(l.description || "")}"><label>Note</label><input id="bbN" value="${esc([l.ref, "Bank " + fmtDate(l.txn_date)].filter(Boolean).join(" · "))}">
    <div class="factions"><button class="btn" onclick="acBankBookSave('${id}',this)">💾 Save</button><button class="btn s" onclick="this.closest('.modal').remove()">Cancel</button></div>`);
}
async function acBankBookSave(id, btn) {
  const v = (x) => document.getElementById(x).value; btn.dataset.t = btn.textContent; btn.disabled = true; btn.textContent = "Saving…";
  await q(sb.rpc("acc_bank_book", { p_line: id, p: { key: AC.bookKey, dept_id: v("bbD"), title: v("bbT"), note: v("bbN") } }));
  document.querySelector(".modal")?.remove(); toast("Booked and matched"); AC.Y = null; go("accBank");
}

// ---------- year close & audit trail (in Settings) ----------
const _acSettings0 = VIEWS.accSettings;
VIEWS.accSettings = async (m) => {
  await _acSettings0(m);
  const [closed, audit] = await Promise.all([q(sb.from("acc_fy_close").select("*").order("fy", { ascending: false })), q(sb.from("acc_audit").select("*").order("at", { ascending: false }).limit(60))]);
  const ad = (await acLoad()).cfg?.advance || {};
  m.insertAdjacentHTML("beforeend", `<div class="card"><h3>💰 Advance maintenance (paid for the whole year)</h3>
      <p class="help">Units that pay the full year in advance get a discount. This is used in the maintenance forecast, the what-if, the dashboard and member dues.</p>
      <div class="fgrid"><div><label>Discount %</label><input id="avP" type="number" step="0.5" value="${ad.pct ?? 5}"></div><div><label>Paid in month</label><select id="avM">${ACC.MON.map((x, i) => `<option value="${i + 1}" ${(ad.month || 1) === i + 1 ? "selected" : ""}>${x}</option>`).join("")}</select></div></div>
      <div class="fgrid"><div><label>Units paying in advance</label><input id="avC" type="number" value="${ad.count ?? 0}"></div><div><label>Their yearly bills before discount (₹)</label><input id="avG" type="number" value="${ad.gross ?? ""}" placeholder="auto from unit counts"></div></div>
      <label>Collected as advance this year (₹)</label><input id="avA" type="number" value="${ad.paid ?? ""}">
      <div class="factions"><button class="btn" onclick="bkSaveAdv()">💾 Save</button></div></div>`);
  m.insertAdjacentHTML("beforeend", `<div class="card"><h3>🔒 Close a financial year</h3><p class="help">After the audit, close the year so its entries, uploads and vouchers cannot be changed.</p>
      ${closed.length ? `<p>${closed.map((c) => `<span class="chip">FY ${esc(c.fy)} closed ${fmtDate(c.closed_on)}</span>`).join(" ")}</p>` : ""}
      <div class="row"><select id="acCl">${[-2, -1, 0].map((k) => ACC.fyShift(ACC.fyOf(new Date()), k)).filter((f) => !closed.some((c) => c.fy === f)).map((f) => `<option>${f}</option>`).join("")}</select><button class="btn s" onclick="acCloseFy()">🔒 Close year</button></div></div>
    <div class="card"><h3>📜 Change history (last 60)</h3><table class="btable"><thead><tr><th>When</th><th>What</th><th>Change</th></tr></thead><tbody>
      ${audit.map((a) => `<tr><td>${fmtDateTime(a.at)}</td><td>${esc(a.tbl.replace("acc_", ""))}</td><td>${a.op === "INSERT" ? "➕ added" : a.op === "DELETE" ? "🗑 deleted" : "✏️ changed"} ${esc((a.new || a.old)?.title || (a.new || a.old)?.name || (a.new || a.old)?.description || "")}${a.op === "UPDATE" ? " · " + esc(Object.keys(a.new || {}).filter((k) => JSON.stringify(a.new[k]) !== JSON.stringify((a.old || {})[k]) && !["updated_at"].includes(k)).join(", ")) : ""}</td></tr>`).join("")}</tbody></table></div>`);
};
async function bkSaveAdv() {
  const v = (x) => document.getElementById(x).value, adv = { pct: Number(v("avP")) || 0, month: Number(v("avM")) || 1, count: Number(v("avC")) || 0, gross: Number(v("avG")) || null, paid: Number(v("avA")) || null };
  await q(sb.from("acc_config").update({ advance: adv }).eq("id", 1)); AC.Y = null; toast("Saved"); go("accSettings");
}
async function acCloseFy() { const f = document.getElementById("acCl").value; if (!f || !confirm(`Close FY ${f}? Its entries can no longer be changed.`)) return; await q(sb.from("acc_fy_close").insert({ fy: f })); toast(`FY ${f} closed`); go("accSettings"); }
