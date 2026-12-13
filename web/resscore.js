// Serenity Society Management — 🥇 live scoreboard for residents (tile in the residents' app)
const Score = (() => {
  Object.assign(TX.en, { sLive: "Live", sResults: "Results", sAll: "All games", sNone: "No matches yet. Scores appear here as soon as play starts.", sNoLive: "Nothing live right now.",
    sChamps: "Champions", sUpdated: "Updated {t}", sFinal: "Final", sWon: "won", sDraw: "Draw", sNotStarted: "Not started", sMarksLater: "Marks will be announced at the prize distribution.",
    sRank: "Ranking", sServing: "serving", sBatting: "batting", sChasing: "chasing", sToday: "Today", sAuto: "Updates every 10 seconds" });
  Object.assign(TX.gu, { sLive: "લાઇવ", sResults: "પરિણામ", sAll: "બધી રમતો", sNone: "હજી કોઈ મેચ નથી. રમત શરૂ થતાં જ સ્કોર અહીં દેખાશે.", sNoLive: "હાલ કોઈ મેચ ચાલુ નથી.",
    sChamps: "વિજેતાઓ", sUpdated: "{t} એ અપડેટ", sFinal: "ફાઇનલ", sWon: "જીત્યા", sDraw: "ડ્રો", sNotStarted: "શરૂ નથી થઈ", sMarksLater: "માર્ક્સ ઇનામ વિતરણ વખતે જાહેર થશે.",
    sRank: "ક્રમ", sServing: "સર્વ", sBatting: "બેટિંગ", sChasing: "પકડે છે", sToday: "આજે", sAuto: "દર 10 સેકન્ડે અપડેટ થાય છે" });
  let DATA = [], TABS = localStorage.getItem("sc_tab") || "live", GAME = "", TIMER = null, AT = null;
  const tLabel = (x) => (L === "gu" ? String(x || "").replace(/Quarter-final/gi, "ક્વાર્ટર ફાઇનલ").replace(/Semi-final/gi, "સેમિફાઇનલ").replace(/\bFinal\b/gi, "ફાઇનલ").replace(/\bRound\b/gi, "રાઉન્ડ").replace(/\bGroup\b/gi, "ગ્રુપ").replace(/\bSlot\b/gi, "સ્લોટ").replace(/\bwinner\b/gi, "વિજેતા") : x || "");
  const gName = (f) => `${(L === "gu" && f.game_gu) || f.game} – ${(L === "gu" && f.name_gu) || f.name}`;
  async function load() { const { data } = await sb.rpc("ev_scoreboard"); DATA = data || []; AT = new Date(); }
  function nav() {
    const n = document.getElementById("nav"); n.style.display = ""; app.classList.remove("noNav");
    const live = DATA.filter((f) => f.status === "live").length;
    document.getElementById("navIn").innerHTML = [["home", "🏠", "home"], ["live", "🔴", "sLive"], ["results", "🏆", "sResults"]].map(([k, e, l]) =>
      `<button class="${TABS === k ? "on" : ""}" data-nobusy onclick="${k === "home" ? "Score.stop();openApp('home')" : `Score.go('${k}')`}"><span class="e">${e}</span>${t(l)}${k === "live" && live ? `<span class="dot">${live}</span>` : ""}</button>`).join("");
  }
  async function go(tab) { TABS = tab || TABS; localStorage.setItem("sc_tab", TABS); APP = "score"; localStorage.setItem("res_app", "score"); await render(true); window.scrollTo({ top: 0 }); }
  function stop() { clearInterval(TIMER); TIMER = null; }
  async function render(reload) {
    clearInterval(TICK); setBack(); if (reload || !AT) await load(); nav();
    const p = CAT.profile;
    app.innerHTML = `<div class="hello"><span>${t("hi", { n: `<b style="color:var(--text)">${esc(p.name.split(" ")[0])}</b>` })} · ${esc(p.block)}-${esc(p.flat)}</span><a href="#" onclick="renderProfile();return false">✏️ ${t("edit")}</a></div><div id="body" class="rise"></div>`;
    draw();
    stop(); TIMER = setInterval(async () => { if (APP !== "score") return stop(); if (document.hidden) return; await load(); nav(); draw(true); }, 10000);
  }
  function card(f) {
    const cfg = SCORE.cfgOf(f), s = SCORE.sum(f.live, cfg, f), st = f.status, isJ = cfg.tpl === "judges";
    const chip = st === "live" ? `<span class="chip missed"><i class="pulse"></i> ${t("sLive")}</span>` : st === "done" ? `<span class="chip ok">✓</span>` : `<span class="chip">${f.starts_at ? SSP.fmtTime(f.starts_at).slice(0, 5) : t("sNotStarted")}</span>`;
    const show = (v) => (st === "scheduled" ? "" : esc(String(v)));
    const extra = (side) => (st !== "live" ? "" : cfg.tpl === "rally" && s.serving === side ? ` <small class="srv">🏸</small>` : cfg.tpl === "cricket" && s.batting === side ? ` <small class="srv">🏏</small>` : cfg.tpl === "tag" && s.chasing === side ? ` <small class="srv">🏃</small>` : "");
    const val = (side) => (cfg.tpl === "cricket" && st !== "scheduled" ? `${side === "A" ? s.a : s.b}<small>/${side === "A" ? s.aw : s.bw}</small>` : show(side === "A" ? s.a : s.b));
    return `<div class="card scc ${st}"><div class="sch"><span>${f.icon} ${esc(gName(f))}</span>${chip}</div>
      ${f.label || f.venue ? `<div class="muted" style="font-size:12.5px;margin:-4px 0 6px">${[f.label && esc(tLabel(f.label)), f.venue && `📍 ${esc(f.venue)}`].filter(Boolean).join(" · ")}</div>` : ""}
      ${isJ ? `<div class="scr ${st === "done" ? "w" : ""}"><span>${esc(f.a || "")}</span><b>${f.live && Object.keys(f.live).length && st !== "scheduled" ? `${s.total}<small>/${s.max}</small>` : ""}</b></div>${st === "done" && !(f.live && Object.keys(f.live).length) ? `<div class="muted" style="font-size:12.5px">${t("sMarksLater")}</div>` : ""}`
        : `<div class="scr ${f.winner === "A" ? "w" : ""}"><span>${esc(f.a || "–")}${extra("A")}</span><b>${val("A")}</b></div><div class="scr ${f.winner === "B" ? "w" : ""}"><span>${esc(f.b || "–")}${extra("B")}</span><b>${val("B")}</b></div>
          ${st !== "scheduled" && s.line && cfg.tpl !== "result" && cfg.tpl !== "simple" ? `<div class="scl">${esc(SCORE.nameLine(s.line, f.a, f.b))}</div>` : ""}
          ${st === "done" ? `<div class="scw">🏆 ${f.winner === "D" ? t("sDraw") : `${esc(f.winner === "A" ? f.a : f.b)} ${t("sWon")}`}${cfg.tpl === "cricket" && s.note ? ` · ${esc(s.note)}` : ""}</div>` : ""}`}</div>`;
  }
  function draw(soft) {
    const games = [...new Set(DATA.filter((f) => f.has_b || f.kind === "culture").map((f) => f.item_id))].map((id) => DATA.find((f) => f.item_id === id));
    let rows = DATA.filter((f) => (f.has_b || f.kind === "culture") && (!GAME || f.item_id === GAME));
    rows = TABS === "live" ? rows.filter((f) => f.status !== "done").sort((a, z) => (a.status === "live" ? -1 : 0) - (z.status === "live" ? -1 : 0) || new Date(a.starts_at || 8.64e15) - new Date(z.starts_at || 8.64e15))
      : rows.filter((f) => f.status === "done").sort((a, z) => new Date(z.score_at || 0) - new Date(a.score_at || 0));
    const champs = DATA.filter((f) => f.status === "done" && f.winner && f.winner !== "D" && /final/i.test(f.label || "") && !/semi|quarter/i.test(f.label || ""));
    // cultural ranking when marks are public
    const ranks = TABS === "results" ? [...new Set(DATA.filter((f) => f.kind === "culture" && f.status === "done" && f.live && Object.keys(f.live).length).map((f) => f.item_id))].map((id) => {
      const fs = DATA.filter((f) => f.item_id === id && f.status === "done"), cfg = SCORE.cfgOf(fs[0]);
      return { f: fs[0], list: fs.map((f) => ({ n: f.a, v: SCORE.sum(f.live, cfg, f).total })).sort((a, z) => z.v - a.v) }; }) : [];
    const b = document.getElementById("body"); if (!b) return;
    if (soft) b.classList.remove("rise");
    b.innerHTML = `${games.length > 1 ? `<div class="gchips"><button class="gchip ${!GAME ? "on" : ""}" data-nobusy onclick="Score.game('')">${t("sAll")}</button>${games.map((f) => `<button class="gchip ${GAME === f.item_id ? "on" : ""}" data-nobusy onclick="Score.game('${f.item_id}')">${f.icon} ${esc(gName(f))}</button>`).join("")}</div>` : ""}
      ${TABS === "results" && champs.length && !GAME ? `<div class="card champs"><h3>🏆 ${t("sChamps")}</h3>${champs.map((f) => `<div class="chr"><span>${f.icon} ${esc(gName(f))}</span><b>${esc(f.winner === "A" ? f.a : f.b)}</b></div>`).join("")}</div>` : ""}
      ${ranks.filter((r) => !GAME || r.f.item_id === GAME).map((r) => `<div class="card"><h3>${r.f.icon} ${esc(gName(r.f))} · ${t("sRank")}</h3>${r.list.map((x, i) => `<div class="chr"><span>${["🥇", "🥈", "🥉"][i] || i + 1 + "."} ${esc(x.n || "")}</span><b>${x.v}</b></div>`).join("")}</div>`).join("")}
      ${rows.map(card).join("") || `<div class="card empty"><div class="big">🥇</div>${DATA.length ? (TABS === "live" ? t("sNoLive") : t("sNone")) : t("sNone")}</div>`}
      <p class="muted center" style="font-size:12px">${t("sAuto")} · ${AT ? t("sUpdated", { t: AT.toLocaleTimeString(L === "gu" ? "gu-IN" : "en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) }) : ""}</p>`;
  }
  function game(id) { GAME = id; draw(); }
  return { go, render, stop, game, load, liveCount: () => DATA.filter((f) => f.status === "live").length };
})();
