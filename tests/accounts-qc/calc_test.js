// Unit tests for web/acc-calc.js (node, synthetic data)
const fs = require("fs");
eval(fs.readFileSync("/home/claude/sgp-repo/web/acc-calc.js", "utf8") + ";global.ACC=ACC;");
let pass = 0, fail = 0;
const check = (n, c, x) => { if (c) { pass++; console.log("PASS " + n); } else { fail++; console.log("FAIL " + n, x === undefined ? "" : JSON.stringify(x)); } };
const near = (a, b, t = 0.005) => Math.abs(a - b) <= t;
const D = (id, kind, extra = {}) => ({ id, kind, name: id, maint: false, ...extra });
const base = (over = {}) => ({ fy: "2026-27", start: "2026-04-01", server_now: "2026-04-15T06:00:00Z", cfg: { fy_start_month: 4, collection_pct: 95, units: [], round_to: 10 },
  depts: [D("sec", "expense"), D("mf", "income", { maint: true }), D("oth", "income")], lines: [], actuals: [], last_actuals: [], ...over });

// --- YTD: future-month actuals are not "spent so far" (reviewer: April ₹1,000 + June ₹5,000 on 15-Apr showed ₹6,000)
let Y = base({ lines: [{ dept_id: "sec", kind: "expense", amount: 12000, months: [1,2,3,4,5,6,7,8,9,10,11,12], nature: "recurring", category: "regular" }],
  actuals: [{ dept_id: "sec", kind: "expense", month: "2026-04-01", amount: 1000, source: "entry" }, { dept_id: "sec", kind: "expense", month: "2026-06-01", amount: 5000, source: "entry" }] });
let M = ACC.model(Y); const r = M.rows.find((x) => x.d.id === "sec");
check("YTD on 15-Apr counts April only (₹1,000)", r.ytdA === 1000 && M.T.expA === 1000, { ytd: r.ytdA });
check("entries for later months kept as 'ahead' (₹5,000)", r.ahead === 5000);

// --- IST boundary: 31-Mar 19:00 UTC is 1-Apr 00:30 IST → new FY has just started
Y = base({ server_now: "2026-03-31T19:00:00Z" }); check("IST: 31-Mar 19:00 UTC → FY 2026-27 month 1 (elapsed > 0 and < 0.05)", ACC.elapsed(Y) > 0 && ACC.elapsed(Y) < 0.05, ACC.elapsed(Y));
Y = base({ server_now: "2026-03-31T18:00:00Z", fy: "2025-26", start: "2025-04-01" }); check("IST: 31-Mar 23:30 IST still FY 2025-26 (elapsed ≈ 12)", ACC.elapsed(Y) > 11.99 && ACC.elapsed(Y) <= 12, ACC.elapsed(Y));
Y = base({ server_now: "2026-03-15T00:00:00Z" }); check("future FY: elapsed 0", ACC.elapsed(Y) === 0);
check("fyOf in IST-agnostic form: 2026-04-01 → 2026-27", ACC.fyOf(new Date(2026, 3, 1)) === "2026-27");

// --- collection_pct = 0 must mean 0 %, not 100 %
const units = [{ k: "2o", count: 232, rate: 1250 }, { k: "3o", count: 184, rate: 1450 }, { k: "s", count: 47, rate: 700 }];
Y = base({ cfg: { ...base().cfg, collection_pct: 0, units } });
M = ACC.model(Y); check("collection 0% → collected ₹0", M.maint.curCollected === 0 && M.maint.coll === 0, M.maint.coll);
Y = base({ cfg: { ...base().cfg, collection_pct: 100, units } }); M = ACC.model(Y);
check("baseline 232/184/47 at owner rates: monthly ₹5,89,700, yearly ₹70,76,400", M.maint.gross === 7076400 && M.maint.gross / 12 === 589700, M.maint.gross);
check("100% collection → collected = billed", M.maint.curCollected === M.maint.curYear);
Y = base({ cfg: { ...base().cfg, units: [] } }); M = ACC.model(Y); check("no units → no maintenance forecast", M.maint.curYear === 0);
Y = base({ lines: [] }); M = ACC.model(Y); check("no budget lines → zero totals, no crash", M.T.expB === 0 && M.T.incB === 0);
// advance discount: dummy ₹24,000 annual bill at a test-only 5% → ₹1,200 reduction
Y = base({ cfg: { ...base().cfg, collection_pct: 100, units: [{ k: "x", count: 1, rate: 2000 }], advance: { pct: 5, count: 1, gross: 24000 } } }); M = ACC.model(Y);
check("advance 5% on ₹24,000 → discount ₹1,200, net ₹22,800", M.maint.adv.disc === 1200 && M.maint.curYear === 22800, M.maint.adv);
Y = base({ cfg: { ...base().cfg, units: [{ k: "x", count: 1, rate: 2000 }], advance: { pct: 0, count: 0, gross: 0 } } }); M = ACC.model(Y);
check("advance 0% → no discount", M.maint.adv.disc === 0);

// --- cash plan: reviewer's case (31-Jan ₹20,000; Feb expense ₹1,00,000; Mar income ₹2,00,000; 1-month cushion)
Y = base({ server_now: "2027-01-31T12:00:00Z", lines: [
  { dept_id: "sec", kind: "expense", amount: 100000, months: [11], nature: "recurring", category: "regular" },
  { dept_id: "oth", kind: "income", amount: 200000, months: [12], nature: "recurring", category: "regular" }] });
M = ACC.model(Y);
const P = (bal, over = {}) => ({ as_of: "2027-01-31", fy_end: "2027-03-31", banks: [{ name: "GSC", stmt_bal: bal, stmt_date: "2027-01-31", stmt_ends: 1, book_at_stmt: bal, book_after_stmt: 0, book_bal: bal, open_lines: 0 }], cash: 0, payables: 0, fd_total: 0, fd_free: [], ...over });
let C = ACC.cashPlan(M, Y, P(20000), { reserveMonths: 1 });
const feb = C.path.find((p) => p.i === 11);
check("Feb month-end balance −₹80,000", near(feb.bal, -80000), C.path);
check("no positive 'free' when Feb dips below cushion (shortfall flagged)", C.short && C.free < 0 && near(C.free, -80000 - 100000 / 12), C.free);
check("year-end still shows ₹1,20,000", near(C.end, 120000));
C = ACC.cashPlan(M, Y, P(200000), { reserveMonths: 1 });
check("enough cash: free = lowest month (Feb ₹1,00,000) − cushion ₹8,333.33", !C.short && near(C.free, 100000 - 100000 / 12), C.free);
C = ACC.cashPlan(M, Y, P(200000), { reserveMonths: 0 }); check("cushion 0 → free = lowest month", near(C.free, 100000));
// stress: −10 points on maintenance collections
Y.lines.push({ dept_id: "mf", kind: "income", amount: 120000, months: [11, 12], nature: "recurring", category: "regular" }); Y.cfg.collection_pct = 100; M = ACC.model(Y);
const C0 = ACC.cashPlan(M, Y, P(200000)), C1 = ACC.cashPlan(M, Y, P(200000), { collShift: -10 });
check("stress −10 points on collections lowers income by ₹12,000", near(C0.incR - C1.incR, 12000), [C0.incR, C1.incR]);
// typed non-cash line is excluded; title alone does not matter
Y.lines.push({ dept_id: "oth", kind: "income", amount: 50000, months: [12], cash_effect: false, title: "anything" });
Y.lines.push({ dept_id: "oth", kind: "income", amount: 1000, months: [12], title: "auto-renew in title but cash" });
M = ACC.model(Y); const C2 = ACC.cashPlan(M, Y, P(200000));
check("non-cash line excluded by type; title 'auto-renew' alone still counts", near(C2.incR - C0.incR, 1000), [C0.incR, C2.incR]);
// statement freshness, book movements after the statement, ambiguous statement
C = ACC.cashPlan(M, Y, P(100, { banks: [{ name: "GSC", stmt_bal: 100, stmt_date: "2027-01-10", stmt_ends: 1, book_at_stmt: 150, book_after_stmt: 400, book_bal: 550, open_lines: 3 }] }));
check("bank now = statement + book movements after it (₹500)", C.bankT === 500, C.bankT);
check("warnings: stale statement, books ≠ statement, unmatched lines → estimate", !C.reconciled && C.warn.length === 3, C.warn);
C = ACC.cashPlan(M, Y, P(null, { banks: [{ name: "ADC", stmt_bal: null, stmt_date: "2027-01-31", stmt_ends: 2, book_bal: 700, open_lines: 0 }] }));
check("ambiguous statement → book balance used and flagged", C.bankT === 700 && !C.reconciled, C.warn);
// payables of past months reduce the starting point once
C = ACC.cashPlan(M, Y, P(200000, { payables: 30000 })); check("unpaid past bills reduce the start once", near(C.low.bal, Math.min(...ACC.cashPlan(M, Y, P(200000)).path.map((p) => p.bal)) - 30000));
// year over: no months left
Y = base({ server_now: "2027-04-02T00:00:00Z" }); M = ACC.model(Y); C = ACC.cashPlan(M, Y, P(5000));
check("after year end: no path, free = cash − cushion", C.path.length === 0 && C.free === 5000);

console.log(`\n${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
