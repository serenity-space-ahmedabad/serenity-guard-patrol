// Serenity Society Management — 🥇 Live scoring for the committee and scoring volunteers (module "scoring" or "events")
// * Scoring rules: per game category choose the national-standard template, change numbers, switch optional rules,
//   and edit the formulas (with a test box).
// * Live scoring: big buttons for each kind of game; every tap is saved at once and shows on the residents' scoreboard.
let SCL = { game: "", st: "open" }, SCP = null;   // list filter, open scorer pad
const SC_ST = { scheduled: ["Not started", ""], live: ["● Live", "due"], done: ["Finished", "ok"] };

// =====================================================================
// ⚙️ Scoring rules per category
// =====================================================================
VIEWS.scSetup = async (m) => {
  await evLoad(true);
  const items = evItemsOf().filter((i) => i.active);
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}</div>
      <p class="help" style="margin-top:8px">Each category starts with the national-body standard (BWF, ITTF, ICF, KKFI, FIDE…). Change the numbers, switch optional rules on or off, or edit the formulas for local variations. Changes apply to the scoreboard at once – change rules before matches start.</p></div>
    <div class="card"><table class="btable"><thead><tr><th>Category</th><th>Scoring</th><th>Main numbers</th><th>Optional rules on</th><th></th></tr></thead><tbody>
    ${items.map((i) => { const c = SCORE.cfgOf(i), T = SCORE.TPL[c.tpl];
      return `<tr class="click" onclick="scCfg('${i.id}')"><td data-l="Category">${evLabel(i)}</td><td data-l="Scoring">${esc(c.name)}</td>
        <td data-l="Numbers" style="font-size:12px">${T.params.slice(0, 4).map(([k, l]) => `${esc(l.replace(/\s*\(.*\)/, ""))}: <b>${c.p[k]}</b>`).join("<br>")}</td>
        <td data-l="Options" style="font-size:12px">${T.options.filter(([k]) => c.o[k]).map(([, l]) => "✓ " + esc(l)).join("<br>") || "–"}</td><td>✏️</td></tr>`; }).join("")}</tbody></table></div>`;
};
function scCfg(id, presetOverride) {
  const i = evItem(id), base = presetOverride ? { ...i, score_cfg: { preset: presetOverride } } : i, c = SCORE.cfgOf(base), T = SCORE.TPL[c.tpl];
  const presets = Object.entries(SCORE.PRESETS);
  window._scCfg = { id, c };
  modal(`<h2>🥇 Scoring rules · ${evLabel(i)}</h2>
    <div class="fgrid"><div style="grid-column:span 2"><label>Standard to start from</label><select id="scPre" onchange="scCfg('${id}', this.value)">${presets.map(([k, p]) => `<option value="${k}" ${k === c.preset ? "selected" : ""}>${esc(p.name)}</option>`).join("")}</select></div></div>
    <p class="help">${esc(T.label)}</p>
    ${T.params.length ? `<h3 style="margin-top:12px">Numbers</h3><div class="fgrid">${T.params.map(([k, l]) => `<div><label>${esc(l)}</label><input type="number" step="any" id="scP_${k}" value="${c.p[k]}"></div>`).join("")}</div>` : ""}
    ${(T.text || []).map(([k, l]) => `<label style="margin-top:10px">${esc(l)}</label><textarea id="scT_${k}" rows="5" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px;font-family:inherit">${esc(c.t[k] || "")}</textarea>`).join("")}
    ${T.options.length ? `<h3 style="margin-top:12px">Optional rules</h3><div style="display:grid;gap:6px">${T.options.map(([k, l, d]) => `<label style="display:flex;gap:10px;align-items:center;font-weight:500"><input type="checkbox" id="scO_${k}" ${c.o[k] ? "checked" : ""} style="width:20px;height:20px"> ${esc(l)} <small class="muted">${(SCORE.PRESETS[c.preset].o?.[k] ?? d) ? "(standard: on)" : "(standard: off)"}</small></label>`).join("")}</div>` : ""}
    ${T.formulas.length ? `<h3 style="margin-top:12px">Formulas</h3>${T.formulas.map(([k, l, d, vars]) => `<label>${esc(l)}</label>
      <div class="row" style="gap:6px"><input id="scF_${k}" value="${esc(c.f[k])}" style="flex:1;font-family:monospace"><button class="btn s xs" onclick="scTest('${k}')">Test</button><button class="btn s xs" onclick="document.getElementById('scF_${k}').value=${esc(JSON.stringify(d))}">Standard</button></div>
      <p class="help" style="margin:2px 0 8px">Names you can use: ${esc(vars)}; also the numbers above (e.g. <code>points</code>) and options (1 = on). Signs: + − * / ( ) &lt; &gt; == &amp;&amp; || and <code>a ? b : c</code>, min(), max(), round().</p><div id="scR_${k}" class="help"></div>`).join("")}` : ""}
    <div class="factions"><button class="btn s" onclick="closeModal()">Cancel</button><button class="btn" onclick="scSaveCfg()">Save</button></div>`);
}
function scReadCfg() {
  const { c } = window._scCfg, T = SCORE.TPL[SCORE.PRESETS[document.getElementById("scPre").value].tpl], pre = document.getElementById("scPre").value;
  const out = { preset: pre, p: {}, o: {}, f: {}, t: {} };
  T.params.forEach(([k]) => (out.p[k] = Number(document.getElementById("scP_" + k).value)));
  T.options.forEach(([k]) => (out.o[k] = document.getElementById("scO_" + k).checked));
  T.formulas.forEach(([k]) => (out.f[k] = document.getElementById("scF_" + k).value.trim()));
  (T.text || []).forEach(([k]) => (out.t[k] = document.getElementById("scT_" + k).value));
  return out;
}
function scTest(k) {
  const cfg = SCORE.cfgOf({ score_cfg: scReadCfg() }), el = document.getElementById("scR_" + k);
  const sample = { s: 21, o: 19, bat: 40, extras: 5, penalty: 0, outs: 5, all_out: 1, opp_coins: 4, queen_won: 1, my_score: 10, sum: 240, avg: 80, n: 3, best: 85, worst: 75 };
  try { const v = SCORE.calc(cfg.f[k], { ...sample, ...cfg.p, ...Object.fromEntries(Object.entries(cfg.o).map(([a, b]) => [a, b ? 1 : 0])) });
    el.innerHTML = `✅ Works. With sample values (${Object.entries(sample).filter(([n]) => new RegExp("\\b" + n + "\\b").test(cfg.f[k])).map(([n, x]) => `${n}=${x}`).join(", ") || "numbers above"}) the result is <b>${Math.round(v * 100) / 100}</b>.`; }
  catch (e) { el.innerHTML = `<span style="color:var(--red)">❌ ${esc(e.message)}</span>`; }
}
async function scSaveCfg() {
  const cfg = scReadCfg(), full = SCORE.cfgOf({ score_cfg: cfg });
  for (const [k, src] of Object.entries(cfg.f)) { try { SCORE.compile(src); } catch (e) { return toast(`Formula "${k}": ${e.message}`, "err"); } }
  if (Object.values(cfg.p).some((x) => !Number.isFinite(x) || x < 0)) return toast("Numbers cannot be negative – please enter 0 or more.", "err");
  if (full.tpl === "judges" && !SCORE.criteria(full).length) return toast("Please add at least one judging criterion to continue.", "err");
  await q(sb.from("ev_items").update({ score_cfg: cfg }).eq("id", window._scCfg.id));
  closeModal(); toast("Scoring rules saved"); go(tab === "scSetup" ? "scSetup" : tab);
}

// =====================================================================
// 🥇 Live scoring
// =====================================================================
VIEWS.scLive = async (m) => {
  const all = await q(sb.rpc("ev_scoreboard"));
  window._scAll = all;
  const games = [...new Set(all.map((f) => `${f.game} – ${f.name}`))];
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }), dayOf = (x) => x && new Date(x).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const rows = all.filter((f) => (f.has_b || f.kind === "culture") && (!SCL.game || `${f.game} – ${f.name}` === SCL.game)
    && (SCL.st === "all" || (SCL.st === "open" ? f.status !== "done" : f.status === SCL.st) ) && (SCL.st !== "today" || dayOf(f.starts_at) === today));
  rows.sort((a, z) => (a.status === "live" ? -1 : 0) - (z.status === "live" ? -1 : 0) || (new Date(a.starts_at || 8.64e15) - new Date(z.starts_at || 8.64e15)));
  m.innerHTML = `<div class="card"><div class="row"><div><label>Game</label><select onchange="SCL.game=this.value;go('scLive')"><option value="">All games</option>${games.map((g) => `<option ${SCL.game === g ? "selected" : ""}>${esc(g)}</option>`).join("")}</select></div>
      <div><label>Show</label><select onchange="SCL.st=this.value;go('scLive')">${[["open", "Not finished"], ["live", "Live now"], ["today", "Today"], ["done", "Finished"], ["all", "All"]].map(([k, l]) => `<option value="${k}" ${SCL.st === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <span style="flex:1"></span><button class="btn s" onclick="go('scLive')">↻ Refresh</button></div>
      <p class="help" style="margin-top:8px">Tap a match to open the score pad. Every tap is saved and shows on the residents' 🥇 Scoreboard within seconds. Volunteers need only the <b>🥇 Scoring</b> module.</p></div>
    <div class="sc-list">${rows.map((f) => { const cfg = SCORE.cfgOf(f), s = SCORE.sum(f.live, cfg, f), [stl, stc] = SC_ST[f.status];
      return `<div class="card sc-row click" onclick="scOpen('${f.id}')"><div style="display:flex;justify-content:space-between;gap:8px"><div><b>${f.icon} ${esc(f.game)} – ${esc(f.name)}</b><br><small class="muted">${esc(f.label || "")}${f.starts_at ? ` · ${fmtDateTime(f.starts_at)}` : ""}${f.venue ? ` · ${esc(f.venue)}` : ""}</small></div><span class="chip ${stc}">${stl}</span></div>
        ${cfg.tpl === "judges" ? `<div style="margin-top:6px">${esc(f.a || "")} <b style="float:right">${f.status === "scheduled" ? "" : `${s.total} / ${s.max}`}</b></div>`
        : `<div class="sc-mini"><span class="${f.winner === "A" ? "win" : ""}">${esc(f.a || "–")}</span><b>${f.status === "scheduled" ? "" : esc(String(s.a))}</b><span class="${f.winner === "B" ? "win" : ""}">${esc(f.b || "–")}</span><b>${f.status === "scheduled" ? "" : esc(String(s.b))}</b></div>
          ${f.status !== "scheduled" && s.line ? `<small class="muted">${esc(s.line)}</small>` : ""}`}</div>`; }).join("") || `<div class="empty">No matches here. Make fixtures in Events → 📅 Fixtures & times.</div>`}</div>`;
};
function scOpen(id) {
  const f = window._scAll.find((x) => x.id === id), cfg = SCORE.cfgOf(f);
  SCP = { f, cfg, st: f.live && Object.keys(f.live).length ? f.live : SCORE.init(cfg, f), hist: [], saving: null, dirty: false };
  scDraw();
}
const scSide = (k) => (k === "A" ? SCP.f.a : SCP.f.b) || k;
function scDo(a) {
  if (SCP.f.status === "done" && !confirm("This match is finished. Change it anyway?")) return;
  SCP.hist.push(SCP.st); if (SCP.hist.length > 300) SCP.hist.shift();
  SCP.st = SCORE.act(SCP.st, a, SCP.cfg, SCP.f); if (SCP.f.status === "scheduled") SCP.f.status = "live";
  scDraw(); scSave();
  if (navigator.vibrate) navigator.vibrate(15);
}
// judges' marks: keep typing focus – update totals without redrawing the grid
function scMark(j, c, v) {
  SCP.hist.push(SCP.st); SCP.st = SCORE.act(SCP.st, { t: "mark", j, c, v }, SCP.cfg, SCP.f); if (SCP.f.status === "scheduled") SCP.f.status = "live";
  const s = SCORE.sum(SCP.st, SCP.cfg, SCP.f);
  document.getElementById("scJT").innerHTML = `${s.total}<small> / ${s.max}</small>`; document.getElementById("scJL").textContent = s.line; scSave();
}
function scUndo() { if (!SCP.hist.length) return; SCP.st = SCP.hist.pop(); scDraw(); scSave(); }
function scSave(status) {
  const P = SCP; clearTimeout(P.saving);
  const run = async () => {
    P.saving = null; const s = SCORE.sum(P.st, P.cfg, P.f), st = status || (P.f.status === "done" ? "done" : "live");
    const { error } = await sb.rpc("ev_save_score", { p_fixture: P.f.id, p_live: P.st, p_status: st, p_score: SCORE.scoreText(P.st, P.cfg, P.f), p_winner: st === "done" ? s.winner : null });
    const el = document.getElementById("scSaved"); if (el && SCP === P) el.textContent = error ? "⚠️ Not saved – " + error.message : "✓ Saved " + new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    if (!error) P.f.status = st; else toast(error.message, "err");
  };
  P.flush = run;
  if (status) return run(); P.saving = setTimeout(run, 350);
}
// close the pad – any score still waiting to be saved is saved first
async function scClose() { const P = SCP; if (P?.saving) { clearTimeout(P.saving); await P.flush(); } clearInterval(P?.tick); SCP = null; closeModal(); go("scLive"); }
async function scFinish(manual) {
  const s = SCORE.sum(SCP.st, SCP.cfg, SCP.f);
  let w = s.winner;
  if (SCP.cfg.tpl !== "judges" && !s.done) {
    if (!manual) return;
    const pick = prompt(`The match is not complete by the rules.\nWho won? Type A for ${scSide("A")}, B for ${scSide("B")}, D for draw (e.g. walk-over / time up)`, s.a > s.b ? "A" : s.b > s.a ? "B" : "D");
    if (!pick || !/^[ABD]$/i.test(pick.trim())) return; w = pick.trim().toUpperCase();
  } else if (!confirm(SCP.cfg.tpl === "judges" ? `Save final marks ${s.total} / ${s.max}?` : `Finish the match? Winner: ${w === "D" ? "Draw" : scSide(w)}`)) return;
  if (SCP.cfg.tpl === "judges" && !SCP.st.end) SCP.st = SCORE.act(SCP.st, { t: "end" }, SCP.cfg, SCP.f);
  SCP.f.status = "done"; clearTimeout(SCP.saving); SCP.saving = null;
  const { error } = await sb.rpc("ev_save_score", { p_fixture: SCP.f.id, p_live: SCP.st, p_status: "done", p_score: SCORE.scoreText(SCP.st, SCP.cfg, SCP.f), p_winner: SCP.cfg.tpl === "judges" ? null : w });
  if (error) return toast(error.message, "err");
  toast("Match finished – result saved"); closeModal(); go("scLive");
}
async function scReopen() { if (!confirm("Reopen this match for scoring?")) return; SCP.f.status = "live"; await scSave("live"); scDraw(); }
function scDraw() {
  const { f, cfg, st } = SCP, s = SCORE.sum(st, cfg, f), T = cfg.tpl, A = esc(scSide("A")), B = esc(scSide("B"));
  const big = (side, val, extra = "") => `<div class="sc-side ${s.winner === side ? "win" : ""}"><div class="nm">${side === "A" ? A : B}${extra}</div><div class="pt">${esc(String(val))}</div></div>`;
  let pad = "";
  if (T === "rally") {
    pad = `<div class="sc-board">${big("A", s.a, s.serving === "A" ? " 🏸" : "")}${big("B", s.b, s.serving === "B" ? " 🏸" : "")}</div><p class="sc-line">${esc(s.line || "")} · ${esc(s.note || "")}</p>
      ${s.done ? "" : `<div class="sc-btns"><button class="btn sc-big" onclick="scDo({t:'pt',side:'A'})">+1 ${A}</button><button class="btn sc-big" onclick="scDo({t:'pt',side:'B'})">+1 ${B}</button></div>
      ${!st.g.length && !st.c[0] && !st.c[1] ? `<p class="help">First serve: <button class="btn s xs" onclick="scDo({t:'first',side:'A'})">${A}</button> <button class="btn s xs" onclick="scDo({t:'first',side:'B'})">${B}</button></p>` : ""}`}`;
  } else if (T === "cricket") {
    const bat = s.batting;
    pad = `<div class="sc-board">${big("A", `${s.a}/${s.aw}`, ` <small>(${s.overs[0]})</small>`)}${big("B", `${s.b}/${s.bw}`, ` <small>(${s.overs[1]})</small>`)}</div>
      <p class="sc-line">${s.note ? esc(s.note) + " · " : ""}${s.done ? "" : `<b>${esc(scSide(bat))} batting</b>`}${s.freeHit ? " · <b style='color:var(--red)'>FREE HIT</b>" : ""}</p>
      ${s.done ? "" : `<div class="sc-btns c6">${[0, 1, 2, 3, 4, 6].map((r) => `<button class="btn sc-big" onclick="scDo({t:'r',r:${r}})">${r}</button>`).join("")}</div>
      <div class="sc-btns c4"><button class="btn sc-big red" onclick="scDo({t:'w'})">W</button><button class="btn s sc-big" onclick="scExtra('wd')">Wide</button><button class="btn s sc-big" onclick="scExtra('nb')">No-ball</button><button class="btn s sc-big" onclick="scExtra('b')">Bye</button></div>
      ${!st.inn[0].length ? `<p class="help">Batting first: <button class="btn s xs" onclick="scDo({t:'bat1',side:'A'})">${A}</button> <button class="btn s xs" onclick="scDo({t:'bat1',side:'B'})">${B}</button> (now ${esc(scSide(st.bat1))})</p>` : ""}
      <p class="help">This over: ${scOver(st, s)}</p>`}`;
  } else if (T === "tag") {
    const cur = st.turns.length && !st.turns[st.turns.length - 1].closed ? st.turns[st.turns.length - 1] : null;
    pad = `<div class="sc-board">${big("A", s.a)}${big("B", s.b)}</div><p class="sc-line">${esc(s.note)} · <b>${esc(scSide(s.chasing))} chasing</b> · ${cfg.p.turn_min} min</p>
      ${s.done ? "" : `<div class="sc-timer"><span id="scClock">${scClockTxt()}</span> <button class="btn s xs" onclick="scClock()">${SCP.clock?.run ? "⏸ Pause" : "▶ Start"}</button> <button class="btn s xs" onclick="SCP.clock=null;scDraw()">Reset</button></div>
      <div class="sc-btns"><button class="btn sc-big" onclick="scDo({t:'out',d:1})">+1 out (${cur ? cur.outs : 0})</button><button class="btn s sc-big" onclick="scDo({t:'out',d:-1})">−1</button></div>
      <div class="sc-btns">${cfg.o.bonus_on ? `<button class="btn s sc-big" onclick="scDo({t:'allout'})">${cur?.all_out ? "✓ All out (bonus)" : "All out early"}</button>` : ""}<button class="btn sc-big" onclick="SCP.clock=null;scDo({t:'end'})">End turn ⏭</button></div>
      ${!st.turns.length ? `<p class="help">Chasing first: <button class="btn s xs" onclick="scDo({t:'first',side:'A'})">${A}</button> <button class="btn s xs" onclick="scDo({t:'first',side:'B'})">${B}</button></p>` : ""}`}
      <p class="help">${esc(SCORE.nameLine(s.line, scSide("A"), scSide("B")))}</p>`;
  } else if (T === "carrom") {
    pad = `<div class="sc-board">${big("A", s.a)}${big("B", s.b)}</div><p class="sc-line">${esc(s.note)}</p>
      ${s.done ? "" : `<div class="fgrid" style="margin-top:8px"><div><label>Board won by</label><select id="cbW"><option value="A">${A}</option><option value="B">${B}</option></select></div>
        <div><label>Opponent's coins left</label><input id="cbC" type="number" min="0" max="9" value="0"></div><div><label>Queen covered by winner?</label><select id="cbQ"><option value="0">No</option><option value="1">Yes</option></select></div></div>
        <div class="sc-btns"><button class="btn sc-big" onclick="scDo({t:'board',side:document.getElementById('cbW').value,coins:+document.getElementById('cbC').value||0,queen:document.getElementById('cbQ').value==='1'})">✓ Save board</button></div>
        ${cfg.o.dues ? `<p class="help">Penalty (due): <button class="btn s xs" onclick="scDo({t:'pen',side:'A',d:1})">−1 ${A}</button> <button class="btn s xs" onclick="scDo({t:'pen',side:'B',d:1})">−1 ${B}</button></p>` : ""}`}
      <p class="help">${esc(SCORE.nameLine(s.line, scSide("A"), scSide("B")))}</p>`;
  } else if (T === "result") {
    pad = `<div class="sc-board">${big("A", s.a)}${big("B", s.b)}</div><div class="sc-btns"><button class="btn sc-big" onclick="scDo({t:'res',side:'A'})">${A} won</button><button class="btn sc-big" onclick="scDo({t:'res',side:'B'})">${B} won</button>${cfg.o.allow_draw ? `<button class="btn s sc-big" onclick="scDo({t:'res',side:'D'})">Draw</button>` : ""}</div>`;
  } else if (T === "simple") {
    pad = `<div class="sc-board">${big("A", s.a)}${big("B", s.b)}</div><div class="sc-btns"><button class="btn sc-big" onclick="scDo({t:'pt',side:'A',d:1})">+1 ${A}</button><button class="btn sc-big" onclick="scDo({t:'pt',side:'B',d:1})">+1 ${B}</button></div>
      <p class="help"><button class="btn s xs" onclick="scDo({t:'pt',side:'A',d:-1})">−1 ${A}</button> <button class="btn s xs" onclick="scDo({t:'pt',side:'B',d:-1})">−1 ${B}</button> · press Finish when time is up</p>`;
  } else if (T === "judges") {
    const cs = s.criteria;
    pad = `<div class="sc-board one"><div class="sc-side"><div class="nm">${A}</div><div class="pt" id="scJT">${s.total}<small> / ${s.max}</small></div></div></div><p class="sc-line" id="scJL">${esc(s.line)}</p>
      <div style="overflow-x:auto"><table class="btable"><thead><tr><th>Criterion</th>${Array.from({ length: cfg.p.judges }, (_, j) => `<th>Judge ${j + 1}</th>`).join("")}</tr></thead><tbody>
      ${cs.map((c, ci) => `<tr><td>${esc(c.name)} <small class="muted">/ ${c.max}</small></td>${Array.from({ length: cfg.p.judges }, (_, j) => `<td data-l="Judge ${j + 1}"><input type="number" min="0" max="${c.max}" step="0.5" value="${st.j?.[j]?.[c.name] ?? ""}" style="width:70px" onchange="scMark(${j},${ci},this.value)"></td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  scModal(`<div class="sc-head"><div><b>${f.icon} ${esc(f.game)} – ${esc(f.name)}</b><br><small class="muted">${esc(f.label || "")} · ${esc(cfg.name)}</small></div><span class="chip ${SC_ST[f.status][1]}">${SC_ST[f.status][0]}</span></div>
    ${s.err ? `<p class="err">⚠️ ${esc(s.err)} – fix the formula in Scoring rules.</p>` : ""}
    ${pad}
    ${s.done && T !== "judges" ? `<p class="info" style="margin-top:10px">🏆 ${s.winner === "D" ? "Draw" : `<b>${esc(scSide(s.winner))}</b> wins`}${s.note && T === "cricket" ? " – " + esc(s.note) : ""}. Press <b>Finish match</b> to confirm.</p>` : ""}
    <div class="factions" style="flex-wrap:wrap"><button class="btn s" onclick="scUndo()" ${SCP.hist.length ? "" : "disabled"}>↶ Undo</button><span id="scSaved" class="muted" style="font-size:12px;align-self:center"></span><span style="flex:1"></span>
      ${f.status === "done" ? `<button class="btn s" onclick="scReopen()">Reopen</button>` : `<button class="btn ${s.done || T === "judges" ? "g" : "s"}" onclick="scFinish(${s.done || T === "judges" ? "false" : "true"})">🏁 Finish match</button>`}
      <button class="btn s" onclick="scClose()">Close</button></div>`);
}
// the score pad redraws in place (no new window per tap, no closing by a stray tap outside)
function scModal(html) {
  let el = document.getElementById("scModal");
  if (!el) { el = modal(""); el.id = "scModal"; el.onclick = null; }
  const box = el.querySelector(".box"), top = box.scrollTop; box.innerHTML = html; box.scrollTop = top; return el;
}
function scOver(st, s) {
  const balls = s.innNo === 0 ? st.inn[0] : s.innNo === 1 ? st.inn[1] : s.innNo === 2 ? st.so[0] : st.so[1];
  const reb = (b) => (b.t === "wd" && SCP.cfg.o.reball_wide) || (b.t === "nb" && SCP.cfg.o.reball_noball);
  let legal = 0, cur = [], closed = false;
  balls.forEach((b) => { if (closed) { cur = []; closed = false; } cur.push(b); if (!reb(b)) { legal++; if (legal % 6 === 0) closed = true; } });
  if (closed) return "new over";
  return cur.map((b) => ({ r: String(b.r), w: "W", wd: `wd${b.r ? "+" + b.r : ""}`, nb: `nb${b.r ? "+" + b.r : ""}`, b: `b${b.r}` })[b.t] || "").join(" ") || "–";
}
function scExtra(t) {
  const r = prompt(t === "b" ? "Byes – how many runs?" : `${t === "wd" ? "Wide" : "No-ball"} – extra runs taken / scored off the bat (0 if none)?`, t === "b" ? "1" : "0");
  if (r === null) return; scDo({ t, r: Math.max(0, Math.min(7, parseInt(r) || 0)) });
}
function scClockTxt() { const c = SCP.clock, left = Math.max(0, SCP.cfg.p.turn_min * 60 - (c ? c.used + (c.run ? (Date.now() - c.at) / 1000 : 0) : 0)); return `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, "0")}`; }
function scClock() {
  const c = SCP.clock || { used: 0, run: false, at: 0 };
  if (c.run) { c.used += (Date.now() - c.at) / 1000; c.run = false; } else { c.at = Date.now(); c.run = true; }
  SCP.clock = c; clearInterval(SCP.tick);
  if (c.run) SCP.tick = setInterval(() => { const el = document.getElementById("scClock"); if (!el || !SCP?.clock) return clearInterval(SCP?.tick); el.textContent = scClockTxt(); if (el.textContent === "0:00") { clearInterval(SCP.tick); if (navigator.vibrate) navigator.vibrate([300, 100, 300]); toast("⏰ Turn time over"); } }, 500);
  scDraw();
}
