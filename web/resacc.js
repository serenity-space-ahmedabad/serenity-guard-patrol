// Serenity Society Management — society budget summary for residents (read only; only flats the committee chose)
const AccRes = (() => {
  Object.assign(TX.en, { tAcc: "Society budget", tAccSub: "Where the money goes", aSpent: "Spent so far", aOf: "of {b} budget", aInc: "Income received", aExp: "of {b} expected",
    aYear: "Year-end forecast", aSur: "surplus", aDef: "deficit", aWhere: "Where the money goes", aDepts: "Departments – spent vs budget", aMaint: "Maintenance forecast",
    aMaintUp: "About {p}% more is needed to balance this budget.", aMaintOk: "Today's maintenance covers this budget.", aNote: "Read-only summary shared by the committee. Figures update as bills are approved and collections are uploaded.",
    aNone: "The budget for this year is not ready yet.", aStatus: "Budget status", aGone: "{p}% of the year gone", aWatch: "Things the committee is watching", aMy: "My maintenance", aOwe: "Pending for your flat", aClear: "All paid – thank you! 🙏", aAdv: "Paid in advance ✓ – balance with the society", aAsOn: "As per maintenance statement of {m}" });
  Object.assign(TX.gu, { tAcc: "સોસાયટી બજેટ", tAccSub: "પૈસા ક્યાં વપરાય છે", aSpent: "અત્યાર સુધી ખર્ચ", aOf: "{b} બજેટમાંથી", aInc: "મળેલ આવક", aExp: "{b} અપેક્ષિતમાંથી",
    aYear: "વર્ષના અંતનો અંદાજ", aSur: "બચત", aDef: "ખાધ", aWhere: "પૈસા ક્યાં વપરાય છે", aDepts: "વિભાગ – ખર્ચ અને બજેટ", aMaint: "મેન્ટેનન્સ અંદાજ",
    aMaintUp: "આ બજેટ માટે લગભગ {p}% વધુ મેન્ટેનન્સ જોઈએ.", aMaintOk: "હાલનું મેન્ટેનન્સ આ બજેટ માટે પૂરતું છે.", aNote: "કમિટી દ્વારા વહેંચાયેલ સારાંશ (ફક્ત જોવા માટે). બિલ મંજૂર થાય અને વસૂલાત અપલોડ થાય તેમ આંકડા બદલાય છે.",
    aNone: "આ વર્ષનું બજેટ હજી તૈયાર નથી.", aStatus: "બજેટ સ્થિતિ", aGone: "વર્ષનો {p}% ભાગ પૂરો", aWatch: "કમિટી જે બાબતો પર નજર રાખે છે", aMy: "મારું મેન્ટેનન્સ", aOwe: "તમારા ફ્લેટના બાકી", aClear: "બધું ચૂકવેલ છે – આભાર! 🙏", aAdv: "એડવાન્સ ચૂકવેલ ✓ – સોસાયટી પાસે જમા", aAsOn: "{m} ના billing platform રિપોર્ટ મુજબ" });
  let Y = null, ok = false, DUES = [];
  // both requests together (acc_my_dues returns nothing for a flat that may not see the budget)
  async function load() { try { const [r, d] = await Promise.all([sb.rpc("acc_year_resident", { p_fy: ACC.fyOf(new Date()) }), sb.rpc("acc_my_dues")]); ok = !r.error && !!r.data; Y = r.data || null; DUES = ok ? (d.data || []) : []; } catch (e) { ok = false; } return ok; }
  const open = () => ok;
  function go() { APP = "acc"; localStorage.setItem("res_app", "acc"); render(); window.scrollTo({ top: 0 }); }
  async function render() {
    clearInterval(TICK); setBack();
    if (!ok) { APP = "home"; return openApp("home"); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    const st = { draft: "Draft", committee: "Committee approved", agm: "AGM approved" };
    const last = DUES[DUES.length - 1], myCard = last ? `<div class="card"><h2>🏠 ${t("aMy")}</h2>${Number(last.o) > 0 ? `<div style="font-size:14px" class="muted">${t("aOwe")}</div><div style="font-size:26px;font-weight:800;color:#dc2626">${ACC.inr(last.o)}</div>` : Number(last.o) < 0 ? `<div style="font-size:14px" class="muted">${t("aAdv")}</div><div style="font-size:26px;font-weight:800;color:#2563eb">${ACC.inr(-last.o)}</div>` : `<p style="font-size:16px;margin:0">${t("aClear")}</p>`}
      <p class="muted" style="margin:6px 0 0;font-size:12.5px">${t("aAsOn", { m: new Date(last.m + "T00:00:00").toLocaleDateString((typeof L !== "undefined" && L === "gu") ? "gu-IN" : "en-IN", { month: "long", year: "numeric" }) })}</p></div>` : "";
    if (!Y?.budget) return (app.innerHTML = `${myCard}<div class="card empty"><div class="big">📊</div>${t("aNone")}</div>`);
    const M = ACC.model(Y), T = M.T, K = ACC.inrK, exp = M.rows.filter((r) => r.kind === "expense").sort((a, b) => b.budget - a.budget);
    const parts = exp.filter((r) => r.budget > 0).map((r) => ({ n: r.d.name, v: r.budget, c: r.d.color }));
    const al = ACC.alerts(M).filter((a) => a.lvl !== "green").slice(0, 3), mt = M.maint;
    app.innerHTML = `<div class="rise">
      <div class="card" data-keep style="background:linear-gradient(135deg,#0f172a,#1e3a8a);color:#fff"><div style="opacity:.8;font-size:13px">FY ${esc(Y.fy)} · ${t("aStatus")}: ${st[Y.budget.status] || ""} · ${t("aGone", { p: Math.round((M.e / 12) * 100) })}</div>
        <div class="g2" style="margin-top:10px">${UIX.gauge({ title: t("aSpent"), value: T.expB ? (T.expA / T.expB) * 100 : 0, max: 100, text: K(T.expA), sub: t("aOf", { b: K(T.expB) }), size: 150, ticks: 42 })}${UIX.gauge({ title: t("aInc"), value: T.incB ? (T.incA / T.incB) * 100 : 0, max: 100, text: K(T.incA), sub: t("aExp", { b: K(T.incB) }), tone: "good", size: 150, ticks: 42 })}</div>
        <div style="margin-top:12px;font-size:15px">${t("aYear")}: <b style="color:${T.surplusP < 0 ? "#fca5a5" : "#86efac"}">${K(Math.abs(T.surplusP))} ${T.surplusP < 0 ? t("aDef") : t("aSur")}</b></div></div>
      ${myCard}
      <div class="card"><h2>🥧 ${t("aWhere")}</h2><div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap">${ACC.donut(parts, 140)}<div style="flex:1;min-width:150px">${parts.slice(0, 7).map((p) => `<div style="display:flex;gap:6px;align-items:center;font-size:13.5px;margin:3px 0"><i style="width:10px;height:10px;border-radius:3px;background:${p.c}"></i><span style="flex:1">${esc(p.n)}</span><b>${Math.round((p.v / (T.expB || 1)) * 100)}%</b></div>`).join("")}</div></div></div>
      <div class="card"><h2>🏢 ${t("aDepts")}</h2>${exp.map((r) => { const p = r.budget ? Math.min(100, (r.ytdA / r.budget) * 100) : 0; return `<div style="margin:10px 0"><div style="display:flex;justify-content:space-between;gap:6px;font-size:14px"><span>${r.d.icon} ${esc(r.d.name)}</span><span>${K(r.ytdA)} / ${K(r.budget)}</span></div>
        <div style="position:relative;height:9px;background:var(--soft);border-radius:9px;margin-top:5px"><i style="display:block;height:100%;width:${p}%;border-radius:9px;background:${r.varc > Math.max(5000, r.budget * 0.05) ? "linear-gradient(90deg,#f97316,#ef4444)" : "linear-gradient(90deg,#0ea5e9,#6366f1)"}"></i><b style="position:absolute;top:-3px;left:${(M.e / 12) * 100}%;width:2px;height:15px;background:#0f172a;opacity:.45"></b></div></div>`; }).join("")}</div>
      ${mt.curYear ? `<div class="card"><h2>🏠 ${t("aMaint")}</h2><p style="font-size:16px;margin:0">${mt.incPct > 1 ? t("aMaintUp", { p: Math.ceil(mt.incPct) }) : t("aMaintOk")}</p></div>` : ""}
      ${al.length ? `<div class="card"><h2>👀 ${t("aWatch")}</h2>${al.map((a) => `<p style="margin:8px 0">${a.ic} <b>${esc(a.t)}</b></p>`).join("")}</div>` : ""}
      <p class="muted" style="margin:6px 4px 20px">${t("aNote")}</p></div>`;
  }
  return { load, open, go, render };
})();
