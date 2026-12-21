// Serenity Society Management — Accounts (admin): budget, income, actuals, maintenance forecast, AI help
const AC = { fy: null, tab: "regular", kind: "expense", month: "", Y: null, M: null };
const AC_NAT = { recurring: ["🔁 Recurring", "Every month / every year (salary, AMC, electricity)"], variable: ["📈 Variable", "Changes with use (repairs, water, events)"], unexpected: ["⚡ Unexpected", "Emergencies, breakdowns, one-off surprises"] };
const AC_CAT = { regular: ["📋 Regular", "Day-to-day running"], future: ["🚀 Future scope", "Planned projects (CCTV upgrade, painting)"], adhoc: ["🛠️ Ad-hoc", "One-time work this year"] };
const AC_ST = { draft: ["Draft", "#64748b"], committee: ["Committee approved", "#d97706"], agm: ["AGM approved · locked", "#16a34a"], old: ["Old version", "#94a3b8"] };
const acModal = (h) => modal(`<div class="acf">${h}</div>`);
const acK = (v) => ACC.inrK(v), acR = (v) => ACC.inr(v);

async function acLoad(force) {
  if (!AC.fy) AC.fy = ACC.fyOf(new Date());
  if (!AC.Y || force || AC.Y.fy !== AC.fy) { AC.Y = await q(sb.rpc("acc_year", { p_fy: AC.fy })); AC.M = ACC.model(AC.Y); }
  return AC.Y;
}
const acFyPick = (view) => `<div class="acfy">${[-1, 0, 1].map((k) => { const f = ACC.fyShift(ACC.fyOf(new Date()), k); return `<button class="${AC.fy === f ? "on" : ""}" onclick="AC.fy='${f}';go('${view}')">FY ${f}</button>`; }).join("")}</div>`;
const acBudgetBar = (Y) => { const b = Y.budget; if (!b) return ""; const [l, c] = AC_ST[b.status]; return `<span class="acst" style="--c:${c}">${l}${b.version > 1 ? ` · v${b.version}` : ""}</span>`; };

// ---------- dashboard ----------
VIEWS.accDash = async (m) => {
  const Y = await acLoad(true), M = AC.M, T = M.T, sm = Y.cfg.fy_start_month;
  if (!Y.budget) return (m.innerHTML = `${acFyPick("accDash")}<div class="card acempty"><div class="big">📊</div><h3>No budget for FY ${AC.fy} yet</h3>
    <p class="muted">Start a budget from the departments a society usually has, or copy last year's with inflation.</p><button class="btn" onclick="acNewBudget()">➕ Create budget ${AC.fy}</button></div>`);
  const al = ACC.alerts(M), mt = M.maint, pctE = T.expB ? (T.expA / T.expB) * 100 : 0, pctI = T.incB ? (T.incA / T.incB) * 100 : 0;
  const expRows = M.rows.filter((r) => r.kind === "expense").sort((a, b) => b.budget - a.budget);
  m.innerHTML = `${acFyPick("accDash")}
    <div class="achero">
      <div class="acglass"><div class="acl">Spent so far</div><div class="acv">${acK(T.expA)}</div><div class="acs">of ${acK(T.expB)} budget · ${Math.round(pctE)}%</div><div class="acmeter"><i style="width:${Math.min(100, pctE)}%"></i><b style="left:${(M.e / 12) * 100}%" title="Today"></b></div></div>
      <div class="acglass"><div class="acl">Income received</div><div class="acv">${acK(T.incA)}</div><div class="acs">of ${acK(T.incB)} expected · ${Math.round(pctI)}%</div><div class="acmeter in"><i style="width:${Math.min(100, pctI)}%"></i><b style="left:${(M.e / 12) * 100}%"></b></div></div>
      <div class="acglass ${T.surplusP < 0 ? "neg" : "pos"}"><div class="acl">Year-end forecast</div><div class="acv">${T.surplusP < 0 ? "−" : "+"}${acK(Math.abs(T.surplusP))}</div><div class="acs">${T.surplusP < 0 ? "deficit" : "surplus"} · budget ${T.surplusB < 0 ? "−" : "+"}${acK(Math.abs(T.surplusB))}</div></div>
      <div class="acglass"><div class="acl">Year gone</div><div class="acv">${Math.round((M.e / 12) * 100)}%</div><div class="acs">${M.e.toFixed(1)} of 12 months · ${acBudgetBar(Y)}</div></div>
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
    <div class="acds">${r.src.bills ? `🧾 bills ${acK(r.src.bills)} · ` : ""}${r.src.mygate ? `📥 MyGate ${acK(r.src.mygate)} · ` : ""}${r.src.entry ? `✍️ entries ${acK(r.src.entry)} · ` : ""}year end ≈ <b>${acK(r.proj)}</b>${r.last ? ` · last year ${acK(r.last)}` : ""}</div></div>`;
}
function acMaintCard(mt) {
  if (!mt.curYear) return `<p class="muted">Add flat and shop counts with today's rates in Settings to see the forecast.</p>`;
  return `<div class="acbig ${mt.incPct > 0 ? "up" : "ok"}">${mt.incPct > 0 ? `+${mt.incPct.toFixed(1)}%` : `${mt.incPct.toFixed(1)}%`}<small>${mt.incPct > 0 ? "increase needed to balance the budget" : "today's rates cover the budget"}</small></div>
    <table class="cmin"><thead><tr><th>Unit</th><th class="r">Count</th><th class="r">Today</th><th class="r">Suggested</th></tr></thead><tbody>
    ${mt.sug.map((u) => `<tr><td>${esc(u.label)}</td><td class="r">${u.count}</td><td class="r">${acR(u.rate)}</td><td class="r"><b>${acR(u.sug)}</b></td></tr>`).join("")}</tbody></table>
    <p class="muted" style="margin:8px 0 0">Expense ${acK(mt.exp)} − other income ${acK(mt.other)} = ${acK(mt.need)} to collect · ${Math.round(mt.coll * 100)}% collection assumed.</p>`;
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
    base_amount: Number(v("alB")) || 0, inflation_pct: Number(v("alI")) || 0, amount: Number(v("alA")) || 0, months, priority: kind === "expense" ? v("alP") || null : null, notes: v("alO").trim() || null };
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
    <table class="cmin"><thead><tr><th>Unit</th><th class="r">Today</th><th class="r">At ${p > 0 ? "+" : ""}${p}%</th><th class="r">Per year (all)</th></tr></thead><tbody>
    ${(AC.Y.cfg.units || []).map((u) => { const r = Math.ceil((u.rate * (1 + p / 100)) / (AC.Y.cfg.round_to || 10)) * (AC.Y.cfg.round_to || 10); return `<tr><td>${esc(u.label)} × ${u.count}</td><td class="r">${acR(u.rate)}</td><td class="r"><b>${acR(r)}</b></td><td class="r">${acK(r * u.count * 12)}</td></tr>`; }).join("")}</tbody></table>`;
}

// ---------- actuals: entries + MyGate upload ----------
VIEWS.accActuals = async (m) => {
  const Y = await acLoad(true), s = Y.start;
  if (!AC.month) { const d = new Date(); AC.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; }
  const months = Array.from({ length: 12 }, (_, i) => { const d = new Date(s + "T00:00:00"); d.setMonth(d.getMonth() + i); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`; });
  if (!months.includes(AC.month)) AC.month = months[0];
  const [ent, ups] = await Promise.all([q(sb.from("acc_actuals").select("*").eq("month", AC.month).order("created_at", { ascending: false })),
    q(sb.from("acc_maint_uploads").select("*").gte("month", months[0]).lte("month", months[11]).order("created_at", { ascending: false }))]);
  const dep = Object.fromEntries(Y.depts.map((d) => [d.id, d])), bills = Y.actuals.filter((a) => a.source === "bills" && a.month === AC.month);
  m.innerHTML = `${acFyPick("accActuals")}<div class="card"><div class="row"><div><label>Month</label><select onchange="AC.month=this.value;go('accActuals')">${months.map((x) => `<option value="${x}" ${x === AC.month ? "selected" : ""}>${new Date(x + "T00:00:00").toLocaleString("en-IN", { month: "long", year: "numeric" })}</option>`).join("")}</select></div>
      <span style="flex:1"></span><button class="btn" onclick="acEntry('income')">➕ Income</button><button class="btn s" onclick="acEntry('expense')">➕ Expense (not billed)</button><button class="btn s" onclick="acUpload()">📥 Upload MyGate maintenance</button>${acAiOn() ? `<button class="btn s" onclick="acReadBill()">📷 Read a bill (AI)</button>` : ""}</div></div>
    <div class="card"><h3>🧾 From billing (approved / paid) – counted automatically</h3>${bills.length ? `<table class="btable"><thead><tr><th>Department</th><th class="r">Amount</th></tr></thead><tbody>${bills.map((a) => `<tr><td>${dep[a.dept_id]?.icon || ""} ${esc(dep[a.dept_id]?.name || "")}</td><td class="r">${acR(a.amount)}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No approved bills for this month. Link billing heads to departments in Settings.</p>`}</div>
    <div class="card"><h3>✍️ Entries this month</h3>${ent.length ? `<table class="btable"><thead><tr><th>Type</th><th>Department</th><th>Detail</th><th>Nature</th><th class="r">Amount</th><th></th></tr></thead><tbody>
      ${ent.map((a) => `<tr><td>${a.kind === "income" ? "💰 Income" : "💸 Expense"}</td><td>${dep[a.dept_id]?.icon || ""} ${esc(dep[a.dept_id]?.name || "")}</td><td>${esc(a.title || "")}${a.note ? `<br><span class="muted">${esc(a.note)}</span>` : ""}</td>
        <td>${a.nature ? AC_NAT[a.nature][0] : ""}</td><td class="r"><b>${acR(a.amount)}</b></td><td><button class="btn s xs" onclick="acDelEntry('${a.id}')">Delete</button></td></tr>`).join("")}</tbody></table>` : `<p class="muted">Nothing entered for this month yet.</p>`}</div>
    <div class="card"><h3>📥 MyGate maintenance uploads</h3>${ups.length ? `<table class="btable"><thead><tr><th>Month</th><th>File</th><th class="r">Flats</th><th class="r">Billed</th><th class="r">Received</th><th class="r">Outstanding</th><th>Status</th></tr></thead><tbody>
      ${ups.map((u) => `<tr><td>${new Date(u.month + "T00:00:00").toLocaleString("en-IN", { month: "short", year: "numeric" })}</td><td>${esc(u.file_name || "")}<br><span class="muted">${fmtDate(u.created_at)}</span></td><td class="r">${u.rows}</td><td class="r">${acR(u.billed)}</td><td class="r"><b>${acR(u.received)}</b></td><td class="r">${acR(u.outstanding)}</td><td>${u.replaced ? `<span class="chip">replaced</span>` : `<span class="chip" style="background:var(--gbg)">in use</span>`}</td></tr>`).join("")}</tbody></table>` : `<p class="muted">No MyGate report uploaded yet. Upload the flat-wise maintenance / collection Excel each month.</p>`}</div>`;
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
  await q(sb.from("acc_actuals").insert({ dept_id: v("aeD"), kind, month: AC.month, amount: Number(v("aeA")), title: v("aeT").trim() || null, nature: v("aeN"), note: v("aeO").trim() || null }));
  document.querySelector(".modal")?.remove(); toast("Saved"); go("accActuals");
}
async function acDelEntry(id) { if (!confirm("Delete this entry?")) return; await q(sb.from("acc_actuals").delete().eq("id", id)); go("accActuals"); }

// MyGate Excel: find the header row, guess the columns, let the committee confirm, then save flat-wise rows
function acUpload() {
  acModal(`<h3>📥 Upload MyGate maintenance report</h3><p class="help">Download the flat-wise maintenance / collection report from MyGate (Excel or CSV) and choose it here. You can check which column is which before saving.</p>
    <label>Month</label><input type="month" id="auM" value="${AC.month.slice(0, 7)}"><label>File</label><input type="file" id="auF" accept=".xlsx,.xls,.csv" onchange="acParse(this.files[0])"><div id="auMap"></div>`);
}
async function acParse(f) {
  if (!f) return; await loadXlsx();
  const wb = XLSX.read(await f.arrayBuffer(), { type: "array" }), ws = wb.Sheets[wb.SheetNames[0]], all = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "" });
  let hi = all.findIndex((r) => r.filter((c) => String(c).trim()).length >= 3 && r.some((c) => /flat|unit|apartment/i.test(String(c))));
  if (hi < 0) hi = 0;
  const head = all[hi].map((c) => String(c).trim()), rows = all.slice(hi + 1).filter((r) => r.some((c) => String(c).trim()));
  const find = (re) => head.findIndex((h) => re.test(h));
  const guess = { unit: find(/flat|unit|apartment/i), block: find(/block|wing|tower|building/i), name: find(/name|owner|resident/i),
    billed: find(/billed|invoice|bill amount|amount due|demand|total amount|net amount/i), received: find(/received|paid|collect|receipt/i), outstanding: find(/outstanding|balance|pending|due$|arrear/i) };
  window._acUp = { head, rows, file: f.name };
  const sel = (k, lbl) => `<div><label>${lbl}</label><select id="au_${k}"><option value="-1">–</option>${head.map((h, i) => `<option value="${i}" ${guess[k] === i ? "selected" : ""}>${esc(h || "Column " + (i + 1))}</option>`).join("")}</select></div>`;
  document.getElementById("auMap").innerHTML = `<p class="muted" style="margin-top:10px">${rows.length} rows found. Check the columns:</p>
    <div class="fgrid">${sel("unit", "Flat / unit (e.g. E-903)")}${sel("block", "Block (if separate)")}${sel("name", "Name")}${sel("billed", "Billed amount")}${sel("received", "Received / paid")}${sel("outstanding", "Outstanding")}</div>
    <div id="auPrev"></div><div class="factions"><button class="btn s" onclick="acPreview()">👀 Preview</button><button class="btn" onclick="acSaveUpload()">💾 Save upload</button></div>`;
  acPreview();
}
function acRowsMapped() {
  const U = window._acUp, c = (k) => Number(document.getElementById("au_" + k).value), num = (v) => Number(String(v).replace(/[₹,\s]/g, "")) || 0;
  return U.rows.map((r) => {
    let unit = c("unit") >= 0 ? String(r[c("unit")]).trim() : "", block = c("block") >= 0 ? String(r[c("block")]).trim() : "";
    const m = unit.match(/^([A-Za-z]+)\s*[-/ ]?\s*(\d+)$/); if (m && !block) { block = m[1]; unit = m[2]; }
    return { block: block.toUpperCase(), flat: unit, name: c("name") >= 0 ? String(r[c("name")]).trim() : "", billed: c("billed") >= 0 ? num(r[c("billed")]) : 0, received: c("received") >= 0 ? num(r[c("received")]) : 0, outstanding: c("outstanding") >= 0 ? num(r[c("outstanding")]) : 0 };
  }).filter((r) => r.flat && !/total/i.test(r.flat + r.name));
}
function acPreview() {
  const rs = acRowsMapped(), t = (k) => rs.reduce((s, r) => s + r[k], 0);
  document.getElementById("auPrev").innerHTML = `<div class="kpis"><div class="kpi"><div class="v">${rs.length}</div><div class="l">Flats</div></div><div class="kpi"><div class="v">${acK(t("billed"))}</div><div class="l">Billed</div></div>
    <div class="kpi"><div class="v">${acK(t("received"))}</div><div class="l">Received</div></div><div class="kpi"><div class="v">${acK(t("outstanding"))}</div><div class="l">Outstanding</div></div></div>
    <table class="cmin"><thead><tr><th>Flat</th><th>Name</th><th class="r">Billed</th><th class="r">Received</th><th class="r">Outst.</th></tr></thead><tbody>${rs.slice(0, 5).map((r) => `<tr><td>${esc(r.block)}-${esc(r.flat)}</td><td>${esc(r.name)}</td><td class="r">${acR(r.billed)}</td><td class="r">${acR(r.received)}</td><td class="r">${acR(r.outstanding)}</td></tr>`).join("")}</tbody></table>`;
}
async function acSaveUpload() {
  const rs = acRowsMapped(); if (!rs.length) return toast("No flat rows found – check the Flat / unit column.", "err");
  const mo = document.getElementById("auM").value; if (!mo) return toast("Please choose the month.", "err");
  const mapping = Object.fromEntries(["unit", "block", "name", "billed", "received", "outstanding"].map((k) => [k, window._acUp.head[Number(document.getElementById("au_" + k).value)] || null]));
  const u = await q(sb.rpc("acc_maint_upload", { p_month: mo + "-01", p_file: window._acUp.file, p_mapping: mapping, p_rows: rs }));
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
    maintenance: { units: Y.cfg.units, needed_increase_pct: +M.maint.incPct.toFixed(1), suggested: M.maint.sug.map((u) => ({ unit: u.label, today: u.rate, suggested: u.sug })), collection_pct: Y.cfg.collection_pct },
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
      : `<label class="gchk"><input type="checkbox" id="adM" ${d.maint ? "checked" : ""}> Maintenance (used for the forecast and MyGate uploads)</label>`}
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
