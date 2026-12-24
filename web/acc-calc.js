// Serenity Society Management — accounts maths shared by the admin board and the residents' summary.
// Year model from acc_year(): budget per department and month, actuals (bills + entries + billing platform),
// year-end projection, smart alerts and the maintenance forecast / what-if.
const ACC = (() => {
  const MON = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"];
  const n = (v) => Number(v || 0);
  const inr = (v) => "₹" + Math.round(n(v)).toLocaleString("en-IN");
  const inrK = (v) => { v = n(v); const a = Math.abs(v), s = v < 0 ? "−" : ""; return s + (a >= 1e7 ? "₹" + (a / 1e7).toFixed(2) + " Cr" : a >= 1e5 ? "₹" + (a / 1e5).toFixed(a >= 1e6 ? 1 : 2) + " L" : a >= 1e3 ? "₹" + (a / 1e3).toFixed(1) + " K" : "₹" + Math.round(a)); };
  // financial years: '2026-27' style; startMonth 4 = April
  const fyOf = (d = new Date(), sm = 4) => { const y = d.getFullYear(), m = d.getMonth() + 1, s = m >= sm ? y : y - 1; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };
  const fyShift = (fy, k) => { const s = Number(fy.slice(0, 4)) + k; return `${s}-${String((s + 1) % 100).padStart(2, "0")}`; };
  const monthIdx = (iso, start) => { const d = new Date(iso + (String(iso).length <= 10 ? "T00:00:00" : "")), s = new Date(start + "T00:00:00"); return (d.getFullYear() - s.getFullYear()) * 12 + d.getMonth() - s.getMonth() + 1; };   // 1..12
  const monthName = (i, sm = 4) => MON[(i - 1 + (sm - 4) + 12) % 12];
  // today's date in India (IST), whatever the device's time zone
  const istParts = (iso) => { const d = iso ? new Date(iso) : new Date(); const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value])); return { y: +p.year, m: +p.month, d: +p.day }; };
  // months of the year already passed (with today's month counted by days gone), in IST
  function elapsed(Y) {
    const t = istParts(Y.server_now), [sy, smo] = String(Y.start).split("-").map(Number);
    const m = (t.y - sy) * 12 + t.m - smo;
    if (m < 0) return 0; if (m >= 12) return 12;
    const dim = new Date(Date.UTC(t.y, t.m, 0)).getUTCDate();
    return m + t.d / dim;
  }
  const spread = (l) => { const ms = (l.months && l.months.length ? l.months : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); const per = n(l.amount) / ms.length; const a = Array(13).fill(0); ms.forEach((m) => (a[m] += per)); return a; };
  const upto = (arr, e) => { let t = 0; for (let i = 1; i <= 12; i++) t += i <= Math.floor(e) ? arr[i] : i === Math.floor(e) + 1 ? arr[i] * (e - Math.floor(e)) : 0; return t; };

  function model(Y) {
    const e = elapsed(Y), depts = Y.depts || [], lines = Y.lines || [];
    const byDept = {};
    for (const d of depts) byDept[d.id] = { d, kind: d.kind, budget: 0, bm: Array(13).fill(0), am: Array(13).fill(0), lines: [], last: 0, src: {} };
    for (const l of lines) { const x = byDept[l.dept_id]; if (!x) continue; x.lines.push(l); x.budget += n(l.amount); spread(l).forEach((v, i) => (x.bm[i] += v)); }
    for (const a of Y.actuals || []) { const x = byDept[a.dept_id]; if (!x) continue; const i = monthIdx(a.month, Y.start); if (i >= 1 && i <= 12) x.am[i] += n(a.amount); x.src[a.source] = (x.src[a.source] || 0) + n(a.amount); }
    for (const a of Y.last_actuals || []) if (byDept[a.dept_id]) byDept[a.dept_id].last += n(a.amount);
    const rows = Object.values(byDept).map((x) => {
      // year to date = months up to and including this month; entries already made for later months are not "spent so far"
      const cur = e >= 12 ? 12 : Math.floor(e) + 1, ytdB = upto(x.bm, e), ytdA = x.am.slice(1, cur + 1).reduce((s, v) => s + v, 0), ahead = x.am.slice(cur + 1).reduce((s, v) => s + v, 0), rest = x.budget - ytdB;
      // pace = how fast money moves vs plan; year end = actual so far + rest of plan at that pace (capped 0.5×–2×)
      // nothing recorded yet → assume the rest goes as planned (entries may simply be pending)
      const pace = ytdB > 0 && ytdA > 0 ? Math.min(2, Math.max(0.5, ytdA / ytdB)) : 1;
      const proj = e >= 12 ? ytdA : ytdA + rest * (x.kind === "expense" ? pace : Math.min(1, pace));
      return { ...x, ytdB, ytdA, ahead, proj, varc: proj - x.budget, pct: x.budget ? (ytdA / x.budget) * 100 : 0 };
    }).filter((r) => r.budget || r.ytdA || r.last);
    const sum = (k, f) => rows.filter((r) => r.kind === k).reduce((s, r) => s + f(r), 0);
    const T = {
      expB: sum("expense", (r) => r.budget), expA: sum("expense", (r) => r.ytdA), expYtdB: sum("expense", (r) => r.ytdB), expP: sum("expense", (r) => r.proj),
      incB: sum("income", (r) => r.budget), incA: sum("income", (r) => r.ytdA), incYtdB: sum("income", (r) => r.ytdB), incP: sum("income", (r) => r.proj),
    };
    T.surplusB = T.incB - T.expB; T.surplusP = T.incP - T.expP;
    const monthsB = Array(13).fill(0), monthsA = Array(13).fill(0), monthsIB = Array(13).fill(0), monthsIA = Array(13).fill(0);
    rows.forEach((r) => { for (let i = 1; i <= 12; i++) { if (r.kind === "expense") { monthsB[i] += r.bm[i]; monthsA[i] += r.am[i]; } else { monthsIB[i] += r.bm[i]; monthsIA[i] += r.am[i]; } } });
    const byNature = {}, byCat = {};
    lines.filter((l) => l.kind === "expense").forEach((l) => { byNature[l.nature] = (byNature[l.nature] || 0) + n(l.amount); byCat[l.category] = (byCat[l.category] || 0) + n(l.amount); });
    return { e, rows, T, monthsB, monthsA, monthsIB, monthsIA, byNature, byCat, maint: maint(Y, rows) };
  }

  // maintenance forecast: what each unit must pay so income covers the expense budget
  function maint(Y, rows) {
    const cfg = Y.cfg || {}, units = cfg.units || [], coll = (cfg.collection_pct == null || cfg.collection_pct === "" ? 100 : n(cfg.collection_pct)) / 100, rnd = n(cfg.round_to || 10) || 1;
    const gross = units.reduce((s, u) => s + n(u.count) * n(u.rate) * 12, 0);
    // flats/shops that pay the whole year in advance (April) get a discount: billed income is lower by that much
    const adv = cfg.advance || {}, advPct = n(adv.pct), advGross = n(adv.gross) || (units.reduce((s, u) => s + n(u.count), 0) ? gross * n(adv.count) / units.reduce((s, u) => s + n(u.count), 0) : 0);
    const advDisc = advPct > 0 ? advGross * advPct / 100 : 0, netF = gross > 0 ? (gross - advDisc) / gross : 1;
    const curYear = gross - advDisc;
    const maintIds = new Set((Y.depts || []).filter((d) => d.maint).map((d) => d.id));
    const exp = rows.filter((r) => r.kind === "expense").reduce((s, r) => s + r.budget, 0);
    const other = rows.filter((r) => r.kind === "income" && !maintIds.has(r.d.id)).reduce((s, r) => s + r.budget, 0);
    const need = Math.max(0, exp - other);                    // maintenance that must be collected
    const needBilled = coll > 0 ? need / coll : need;         // billed, after allowing for non-payment
    const factor = curYear > 0 ? needBilled / curYear : 0;
    const sug = units.map((u) => ({ ...u, sug: Math.ceil((n(u.rate) * factor) / rnd) * rnd }));
    const sugYear = sug.reduce((s, u) => s + n(u.count) * u.sug * 12, 0) * netF;
    const whatIf = (pct) => { const inc = curYear * (1 + pct / 100) * coll + other; return { pct, billed: curYear * (1 + pct / 100), income: inc, surplus: inc - exp, advDisc: advDisc * (1 + pct / 100) }; };
    return { gross, curYear, curCollected: curYear * coll, exp, other, need, needBilled, incPct: (factor - 1) * 100, sug, sugYear, whatIf, coll,
      adv: { pct: advPct, count: n(adv.count), gross: advGross, disc: advDisc, paid: n(adv.paid), month: n(adv.month) || 1 } };
  }

  // plain-language alerts (the "smart" part): overshoot, under-use, income gaps, maintenance pressure
  function alerts(M, lang = "en") {
    const out = [], left = 12 - M.e;
    for (const r of M.rows) {
      const big = Math.abs(r.varc) >= Math.max(10000, r.budget * 0.05);
      if (r.kind === "expense" && big && r.varc > 0) out.push({ lvl: "red", ic: r.d.icon, t: `${r.d.name} may overshoot by ${inrK(r.varc)}`, s: `Spent ${inrK(r.ytdA)} of ${inrK(r.budget)} (${Math.round(r.pct)}%) with ${left.toFixed(1)} months left. At this pace the year ends near ${inrK(r.proj)}.` });
      else if (r.kind === "expense" && big && r.varc < 0 && M.e >= 3) out.push({ lvl: "green", ic: r.d.icon, t: `${r.d.name} is under budget by ${inrK(-r.varc)}`, s: `Spent ${inrK(r.ytdA)} so far against ${inrK(r.ytdB)} planned till now. Unused money could fund future work.` });
      else if (r.kind === "income" && big && r.varc < 0 && M.e >= 2) out.push({ lvl: "amber", ic: r.d.icon, t: `${r.d.name} is short by about ${inrK(-r.varc)}`, s: `Received ${inrK(r.ytdA)} against ${inrK(r.ytdB)} expected till now.` });
      if (r.kind === "expense" && r.budget === 0 && r.ytdA > 0) out.push({ lvl: "amber", ic: r.d.icon, t: `${r.d.name} has spending but no budget`, s: `${inrK(r.ytdA)} spent – add a line so the forecast includes it.` });
    }
    const mt = M.maint;
    if (mt.curYear > 0 && mt.incPct > 1) out.push({ lvl: "amber", ic: "🏠", t: `Maintenance needs about ${Math.ceil(mt.incPct)}% more to balance this budget`, s: `Expense budget ${inrK(mt.exp)} − other income ${inrK(mt.other)} = ${inrK(mt.need)} to collect; today's rates bring ${inrK(mt.curCollected)} at ${Math.round(mt.coll * 100)}% collection.` });
    if (M.T.surplusP < 0 && M.e > 0) out.push({ lvl: "red", ic: "📉", t: `Year may end in a deficit of ${inrK(-M.T.surplusP)}`, s: `Projected income ${inrK(M.T.incP)} vs projected spending ${inrK(M.T.expP)}.` });
    return out.sort((a, b) => ({ red: 0, amber: 1, green: 2 }[a.lvl] - { red: 0, amber: 1, green: 2 }[b.lvl]));
  }
  // bars: budget vs actual per month (SVG, no library)
  function monthBars(B, A, sm, h = 120) {
    const max = Math.max(1, ...B.slice(1), ...A.slice(1)), w = 22, gap = 8;
    let s = `<svg viewBox="0 0 ${12 * (w + gap)} ${h + 18}" style="width:100%;height:auto" role="img" aria-label="Budget and actual by month">`;
    for (let i = 1; i <= 12; i++) {
      const x = (i - 1) * (w + gap), bh = (B[i] / max) * h, ah = (A[i] / max) * h;
      s += `<rect x="${x}" y="${h - bh}" width="${w}" height="${bh}" rx="4" fill="#cbd5e1"><title>${monthName(i, sm)} budget ${inr(B[i])}</title></rect>`;
      s += `<rect x="${x + 5}" y="${h - ah}" width="${w - 10}" height="${ah}" rx="3" fill="${A[i] > B[i] * 1.05 ? "#ef4444" : "#0ea5e9"}"><title>${monthName(i, sm)} actual ${inr(A[i])}</title></rect>`;
      s += `<text x="${x + w / 2}" y="${h + 14}" font-size="10" text-anchor="middle" fill="#64748b">${monthName(i, sm)}</text>`;
    }
    return s + "</svg>";
  }
  function donut(parts, size = 150) {
    const tot = parts.reduce((s, p) => s + p.v, 0) || 1, r = 52, c = 2 * Math.PI * r; let off = 0;
    let s = `<svg viewBox="0 0 140 140" width="${size}" height="${size}" role="img" aria-label="Share by department"><circle cx="70" cy="70" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="20"/>`;
    for (const p of parts) { const l = (p.v / tot) * c; s += `<circle cx="70" cy="70" r="${r}" fill="none" stroke="${p.c}" stroke-width="20" stroke-dasharray="${l} ${c - l}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"><title>${p.n}: ${inr(p.v)}</title></circle>`; off += l; }
    return s + `</svg>`;
  }
  // cash till year end (QC rework):
  //   now      = each bank's statement closing balance + book movements after the statement date (or the book balance if no clean statement), + cash
  //   path     = month-end balances with budget income still to come and routine / variable / development spending (lines marked "not cash" left out)
  //   free     = lowest month-end balance − safety cushion. If any month dips below the cushion, nothing is shown as free: the shortfall is shown first.
  //   P = acc_cash_position(); opt.collShift = change in maintenance collection rate for a stress scenario (e.g. −10)
  function cashPlan(M, Y, P, opt = {}) {
    const e = M.e, cfg = Y.cfg || {}, coll0 = (cfg.collection_pct == null ? 100 : n(cfg.collection_pct)) / 100;
    const coll = Math.max(0, Math.min(1, coll0 + n(opt.collShift) / 100));
    const maintIds = new Set((Y.depts || []).filter((d) => d.maint).map((d) => d.id));
    const start = Math.floor(e) + 1, part = e - Math.floor(e);
    const rest = (l) => { const a = spread(l); const by = Array(13).fill(0); for (let i = start; i <= 12; i++) by[i] = a[i] * (i === start ? 1 - part : 1); return by; };
    const add = (A, B, f = 1) => { for (let i = 1; i <= 12; i++) A[i] += B[i] * f; };
    const inc = Array(13).fill(0), rout = Array(13).fill(0), vari = Array(13).fill(0), dev = Array(13).fill(0);
    let routY = 0, variY = 0;
    for (const l of Y.lines || []) {
      if (l.cash_effect === false) continue;                                           // typed: e.g. FD interest added to the FD
      if (l.kind === "income") { add(inc, rest(l), maintIds.has(l.dept_id) ? coll : 1); continue; }
      if (l.category !== "regular") { add(dev, rest(l)); continue; }
      if (l.nature === "recurring") { add(rout, rest(l)); routY += n(l.amount); } else { add(vari, rest(l)); variY += n(l.amount); }
    }
    const sum = (A) => A.reduce((s, v) => s + v, 0), asOf = P.as_of;
    const days = (d) => (d ? Math.round((new Date(asOf + "T00:00:00Z") - new Date(d + "T00:00:00Z")) / 86400000) : null);
    const banks = (P.banks || []).map((b) => {
      const clean = b.stmt_bal != null, bal = clean ? n(b.stmt_bal) + n(b.book_after_stmt) : n(b.book_bal);
      return { ...b, bal, clean, age: days(b.stmt_date), gap: clean ? n(b.book_at_stmt) - n(b.stmt_bal) : null };
    });
    const bankT = banks.reduce((s, b) => s + b.bal, 0), cash = n(P.cash), pay = Math.max(0, n(P.payables)), now = bankT + cash;
    const incR = sum(inc), routR = sum(rout), variR = sum(vari), devR = sum(dev);
    const months = opt.reserveMonths ?? 1, reserve = ((routY + variY) / 12) * months;
    let bal = now - pay; const path = [];
    for (let i = start; i <= 12; i++) { const inn = inc[i], out = rout[i] + vari[i] + dev[i]; bal += inn - out; path.push({ i, inn, out, bal }); }
    const end = path.length ? path[path.length - 1].bal : now - pay;
    const low = path.reduce((m, p) => (p.bal < m.bal ? p : m), { i: start - 1, bal: now - pay });
    const free = low.bal - reserve;                                                    // never more than the tightest month allows
    const warn = [];
    banks.forEach((b) => {
      if (!b.clean) warn.push(`${b.name}: no clean statement balance${b.stmt_ends > 1 ? " (same-day order unclear)" : ""} – book balance used`);
      else { if (b.age > 7) warn.push(`${b.name}: statement is ${b.age} days old`); if (Math.abs(b.gap) >= 1) warn.push(`${b.name}: books differ from the statement by ${inr(b.gap)} on ${b.stmt_date}`); if (n(b.open_lines) > 0) warn.push(`${b.name}: ${b.open_lines} bank lines not matched`); }
    });
    return { banks, bankT, cash, pay, now, incR, routR, variR, devR, end, reserve, months, free, short: free < 0, low, path, coll,
      reconciled: warn.length === 0, warn, fdIn: (P.fd_free || []).reduce((s, f) => s + n(f.maturity_amount || f.principal), 0), fdTotal: n(P.fd_total), asOf, fyEnd: P.fy_end };
  }
  return { MON, n, inr, inrK, fyOf, fyShift, monthIdx, monthName, elapsed, spread, model, maint, alerts, monthBars, donut, cashPlan };
})();
