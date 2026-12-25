// Serenity Society Management — Polls, elections and meetings for residents (pilot flat; "Polls & meetings" switch)
// Vote in polls set up by the committee (who votes, choices, results are set per poll), secret-ballot elections with nominations (confirm with your password),
// meeting notices with agenda and RSVP, and published minutes with decisions.
const Gov = (() => {
  Object.assign(TX.en, {
    tGov: "Polls & meetings", tGovSub: "Vote, elections, AGM notices", gvIntro: "Vote in society polls and elections, and see meeting notices and minutes.",
    gvBack: "‹ Back", gvOpen: "Open for voting", gvNoms: "Nominations open", gvPast: "Results & past polls", gvMeet: "Meetings", gvNone: "Nothing here right now.",
    gvVote: "Vote", gvVoted: "✓ Voted", gvChange: "Change my vote", gvCloses: "Closes {d}", gvOpens: "Opens {d}", gvNomUntil: "Nominations till {d}",
    gvChooseUpTo: "Choose up to {n}", gvChooseOne: "Choose one", gvSecret: "🔒 Secret ballot: nobody, not even the committee, can see whom you voted for. Only that your flat voted is recorded.",
    gvAnon: "Your choice is not shown to anyone.", gvNamed: "The committee can see each flat's choice in this poll.", gvWho: { flat_owner: "One vote per flat – the owner votes", flat_any: "One vote per flat – any member", member: "Every member votes" },
    gvTenants: " (tenants included)", gvResLive: "Results update live", gvResAfter: "Results after voting closes", gvResElection: "Results when the election officer declares them",
    gvSend: "Submit vote", gvSending: "Submitting…", gvDone: "Thank you – your vote is recorded ✓", gvChanged: "Your vote is changed ✓", gvResults: "Results", gvTurnout: "{b} of {e} voted",
    gvReauthT: "Confirm it is you", gvReauthInfo: "For a secret ballot please enter your password again. Then vote within {m} minutes.", gvPass: "Password", gvConfirm: "Confirm", gvWrongPass: "That password is not right.",
    gvStand: "Stand for election", gvPost: "Post", gvStatement: "A few lines about you (optional)", gvNomSent: "Nomination sent – the committee will check it ✓", gvNomSt: { pending: "Your nomination is being checked", approved: "You are a candidate ✓", rejected: "Nomination not accepted" },
    gvOfficer: "Election officer: {n}", gvDeclared: "Declared {d}", gvSeats: "{n} seat(s)",
    gvAgenda: "Agenda", gvRsvp: "Will you come?", gvYes: "Yes", gvNo: "No", gvMaybe: "Maybe", gvRsvpSaved: "Thanks – noted ✓", gvMinutes: "Minutes", gvDecisions: "Decisions", gvCancelled: "Cancelled: {r}",
    gvKind: { committee: "Committee meeting", agm: "Annual General Meeting", sgm: "Special General Meeting", block: "Block meeting" }, fGvChoice: "Choose an option.", gvReqd: "required",
  });
  Object.assign(TX.gu, {
    tGov: "મતદાન અને મીટિંગ", tGovSub: "મત, ચૂંટણી, AGM સૂચના", gvIntro: "સોસાયટીના મતદાન અને ચૂંટણીમાં મત આપો, મીટિંગની સૂચના અને મિનિટ્સ જુઓ.",
    gvBack: "‹ પાછા", gvOpen: "મતદાન ચાલુ", gvNoms: "ઉમેદવારી ચાલુ", gvPast: "પરિણામ અને જૂના મતદાન", gvMeet: "મીટિંગ", gvNone: "હાલ અહીં કંઈ નથી.",
    gvVote: "મત આપો", gvVoted: "✓ મત આપ્યો", gvChange: "મત બદલો", gvCloses: "{d} સુધી", gvOpens: "{d} થી શરૂ", gvNomUntil: "ઉમેદવારી {d} સુધી",
    gvChooseUpTo: "{n} સુધી પસંદ કરો", gvChooseOne: "એક પસંદ કરો", gvSecret: "🔒 ગુપ્ત મતદાન: આપે કોને મત આપ્યો તે કોઈ (કમિટી પણ) જોઈ શકતું નથી. ફક્ત આપના ફ્લેટે મત આપ્યો તે નોંધાય છે.",
    gvAnon: "આપની પસંદગી કોઈને દેખાતી નથી.", gvNamed: "આ મતદાનમાં કમિટી દરેક ફ્લેટની પસંદગી જોઈ શકે છે.", gvWho: { flat_owner: "ફ્લેટ દીઠ એક મત – માલિક", flat_any: "ફ્લેટ દીઠ એક મત – કોઈ પણ સભ્ય", member: "દરેક સભ્ય મત આપે" },
    gvTenants: " (ભાડૂત સહિત)", gvResLive: "પરિણામ તરત દેખાય", gvResAfter: "મતદાન પૂરું થયા પછી પરિણામ", gvResElection: "ચૂંટણી અધિકારી જાહેર કરે ત્યારે પરિણામ",
    gvSend: "મત મોકલો", gvSending: "મોકલાય છે…", gvDone: "આભાર – આપનો મત નોંધાયો ✓", gvChanged: "આપનો મત બદલાયો ✓", gvResults: "પરિણામ", gvTurnout: "{e} માંથી {b} એ મત આપ્યો",
    gvReauthT: "આપ જ છો તેની ખાતરી", gvReauthInfo: "ગુપ્ત મતદાન માટે પાસવર્ડ ફરી લખો. પછી {m} મિનિટમાં મત આપો.", gvPass: "પાસવર્ડ", gvConfirm: "ખાતરી કરો", gvWrongPass: "પાસવર્ડ ખોટો છે.",
    gvStand: "ઉમેદવારી કરો", gvPost: "હોદ્દો", gvStatement: "આપના વિશે થોડી લીટી (મરજિયાત)", gvNomSent: "ઉમેદવારી મોકલી – કમિટી ચકાસશે ✓", gvNomSt: { pending: "ઉમેદવારી ચકાસાય છે", approved: "આપ ઉમેદવાર છો ✓", rejected: "ઉમેદવારી સ્વીકારાઈ નથી" },
    gvOfficer: "ચૂંટણી અધિકારી: {n}", gvDeclared: "{d} જાહેર", gvSeats: "{n} બેઠક",
    gvAgenda: "કાર્યસૂચિ", gvRsvp: "આપ આવશો?", gvYes: "હા", gvNo: "ના", gvMaybe: "કદાચ", gvRsvpSaved: "આભાર – નોંધ્યું ✓", gvMinutes: "મિનિટ્સ", gvDecisions: "નિર્ણયો", gvCancelled: "રદ: {r}",
    gvKind: { committee: "કમિટી મીટિંગ", agm: "વાર્ષિક સામાન્ય સભા", sgm: "ખાસ સામાન્ય સભા", block: "બ્લોક મીટિંગ" }, fGvChoice: "વિકલ્પ પસંદ કરો.", gvReqd: "જરૂરી",
  });
  let D = null, VIEW = "list", CUR = null, SEL = [], ERR = "", BUSY = false, REAUTH = false;
  const dt = (d) => (d ? new Date(d).toLocaleString("en-GB", { weekday: "short", day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
  const tl = (x, k) => (L === "gu" && x[k + "_gu"]) || x[k];
  async function load() { try { const r = await sb.rpc("gv_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const todo = () => (D?.polls || []).filter((p) => p.status === "open" && p.my.some((m) => !m.voted)).length + (D?.meetings || []).filter((m) => m.status === "notified" && !m.rsvp && new Date(m.at) > new Date()).length;
  function go(tab, id) { APP = "gov"; localStorage.setItem("res_app", "gov"); VIEW = tab || "list"; CUR = id || null; SEL = []; ERR = ""; REAUTH = false; render(); }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return openApp("home"); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEW === "poll") return renderPoll();
    if (VIEW === "meeting") return renderMeeting();
    const live = D.polls.filter((p) => p.status === "open"), noms = D.polls.filter((p) => p.status === "nominations"), past = D.polls.filter((p) => ["closed", "declared"].includes(p.status));
    const card = (p) => { const voted = p.my.length && p.my.every((m) => m.voted);
      return `<button class="bdcard" onclick="Gov.go('poll','${p.id}')"><span class="bdic">${p.kind === "election" ? "🗳️" : "📊"}</span><span class="bdtx"><b>${esc(tl(p, "title"))}</b>
        <small>${p.status === "open" ? t("gvCloses", { d: dt(p.closes_at) }) : p.status === "nominations" ? t("gvNomUntil", { d: dt(p.nom_until) }) : p.status === "declared" ? t("gvDeclared", { d: dt(p.declared_at) }) : t("gvResAfter")}</small></span>
        ${p.status === "open" ? `<span class="st ${voted ? "ok" : "warn"}">${voted ? t("gvVoted") : t("gvVote")}</span>` : ""}</button>`; };
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#7c3aed,#1d4ed8);color:#fff"><div style="font-size:20px;font-weight:800">🗳️ ${t("tGov")}</div><div style="opacity:.9;font-size:13.5px;margin-top:4px">${t("gvIntro")}</div></div>
      ${live.length ? `<div class="card"><h3>${t("gvOpen")}</h3>${live.map(card).join("")}</div>` : ""}
      ${noms.length ? `<div class="card"><h3>${t("gvNoms")}</h3>${noms.map(card).join("")}</div>` : ""}
      <div class="card"><h3>📅 ${t("gvMeet")}</h3>${D.meetings.length ? D.meetings.map((m) => `<button class="bdcard" onclick="Gov.go('meeting','${m.id}')"><span class="bdic">📅</span><span class="bdtx"><b>${esc(tl(m, "title"))}</b><small>${t("gvKind")[m.kind]} · ${dt(m.at)} · ${esc(m.venue)}</small></span>
          ${m.status === "cancelled" ? `<span class="st bad">✖</span>` : m.minutes ? `<span class="st ok">📝</span>` : m.rsvp ? `<span class="st ok">${t("gv" + m.rsvp[0].toUpperCase() + m.rsvp.slice(1))}</span>` : m.status === "notified" && new Date(m.at) > new Date() ? `<span class="st warn">${t("gvRsvp").replace("?", "")}</span>` : ""}</button>`).join("") : `<p class="muted">${t("gvNone")}</p>`}</div>
      ${past.length ? `<div class="card"><h3>${t("gvPast")}</h3>${past.map(card).join("")}</div>` : ""}
      ${!live.length && !noms.length && !past.length ? `<div class="card"><p class="muted">${t("gvNone")}</p></div>` : ""}</div>`;
  }
  function results(p) {
    const r = p.results; if (!r) return "";
    const groups = p.kind === "election" ? p.posts.map((s) => [s.name, r.options.filter((o) => o.post_id === s.id)]) : [["", r.options]];
    return `<div class="card"><h3>📊 ${t("gvResults")}</h3><p class="muted" style="margin:0 0 6px">${t("gvTurnout", { b: r.ballots, e: r.eligible })}</p>
      ${groups.map(([g, os]) => { const tot = os.reduce((s, o) => s + o.n, 0) || 1, max = Math.max(...os.map((o) => o.n));
        return `${g ? `<h4 style="margin:8px 0 4px">${esc(g)}</h4>` : ""}${os.map((o) => `<div style="margin:6px 0"><div style="display:flex;justify-content:space-between;gap:8px"><span>${o.n === max && max > 0 ? "🏆 " : ""}${esc(o.label)}${o.unit ? ` <small class="muted">${esc(o.unit)}</small>` : ""}</span><b>${o.n}</b></div>
          <div style="height:8px;border-radius:99px;background:var(--line)"><div style="height:8px;border-radius:99px;width:${Math.round((o.n / tot) * 100)}%;background:linear-gradient(90deg,#7c3aed,#1d4ed8)"></div></div></div>`).join("")}`; }).join("")}
      ${p.note ? `<p class="muted" style="font-size:12.5px">${esc(p.note)}</p>` : ""}</div>`;
  }
  function renderPoll() {
    const p = D.polls.find((x) => x.id === CUR); if (!p) return go("list");
    const me = p.my[0], voted = me?.voted, canVote = p.status === "open" && me && (!voted || p.can_change);
    if (!SEL.length && voted && me.choices) SEL = [...me.choices];
    const groups = p.kind === "election" ? p.posts.map((s) => [s, p.options.filter((o) => o.post_id === s.id)]) : [[null, p.options]];
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Gov.go('list')">${t("gvBack")}</button>
      <div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">${esc(p.no)} · ${t("gvWho")[p.voter]}${p.tenants ? t("gvTenants") : ""}</div><h2 style="margin:4px 0">${p.kind === "election" ? "🗳️" : "📊"} ${esc(tl(p, "title"))}</h2>
        ${tl(p, "body") ? `<p style="white-space:pre-wrap">${esc(tl(p, "body"))}</p>` : ""}
        <div class="muted" style="font-size:13px">${p.status === "open" ? t("gvCloses", { d: dt(p.closes_at) }) : p.status === "nominations" ? t("gvNomUntil", { d: dt(p.nom_until) }) : ""}${p.officer ? " · " + t("gvOfficer", { n: esc(p.officer) }) : ""}</div>
        <div class="vbav" style="margin-top:8px">${p.kind === "election" ? t("gvSecret") : p.anonymous ? t("gvAnon") : t("gvNamed")} · ${p.kind === "election" ? t("gvResElection") : p.results_mode === "live" ? t("gvResLive") : t("gvResAfter")}</div></div>
      ${p.status === "nominations" ? nomCard(p) : ""}
      ${p.status === "open" && me ? `<div class="card" id="gv_form"><h3>${voted && !p.can_change ? t("gvVoted") : voted ? t("gvChange") : t("gvVote")} ${UIInfo.req()}</h3>
        ${ERR ? `<div class="vbav bad" role="alert">⚠ ${esc(ERR)}</div>` : ""}
        ${groups.map(([s, os]) => `${s ? `<h4 style="margin:10px 0 4px">${esc(s.name)} · ${t("gvSeats", { n: s.seats })}</h4>` : `<p class="muted" style="margin:0 0 6px">${p.max_choices > 1 ? t("gvChooseUpTo", { n: p.max_choices }) : t("gvChooseOne")}</p>`}
          <div class="gvopts">${os.map((o) => `<button type="button" class="gvopt ${SEL.includes(o.id) ? "on" : ""}" aria-pressed="${SEL.includes(o.id)}" ${canVote ? "" : "disabled"} onclick="Gov.pick('${o.id}','${s ? s.id : ""}')">
            <span class="gvdot">${SEL.includes(o.id) ? "✓" : ""}</span><span><b>${esc(tl(o, "label"))}</b>${o.unit ? ` <small class="muted">${esc(o.unit)}</small>` : ""}${o.statement ? `<br><small class="muted">${esc(o.statement)}</small>` : ""}</span></button>`).join("")}</div>`).join("")}
        ${REAUTH ? `<div class="card" id="gv_reauth" style="margin-top:10px;border:2px solid #7c3aed"><h4 style="margin:0">🔒 ${t("gvReauthT")} ${UIInfo.i(t("gvReauthInfo", { m: D.reauth_min }))}</h4><label for="gv_pw">${t("gvPass")} ${UIInfo.req()}</label><input id="gv_pw" type="password" autocomplete="current-password"><button class="btn" style="width:100%;margin-top:8px" onclick="Gov.reauth()">${t("gvConfirm")}</button></div>` : ""}
        ${canVote ? `<button class="btn" id="gvGo" style="width:100%;min-height:48px;margin-top:12px" onclick="Gov.send()" ${BUSY ? "disabled" : ""}>${BUSY ? t("gvSending") : t("gvSend")}</button>` : ""}</div>` : ""}
      ${results(p)}</div>`;
  }
  function pick(id, post) {
    const p = D.polls.find((x) => x.id === CUR); ERR = "";
    if (p.kind === "election") { const s = p.posts.find((x) => x.id === post), inPost = SEL.filter((x) => p.options.find((o) => o.id === x)?.post_id === post);
      if (SEL.includes(id)) SEL = SEL.filter((x) => x !== id); else if (s.seats === 1) SEL = [...SEL.filter((x) => !inPost.includes(x)), id]; else if (inPost.length < s.seats) SEL.push(id); }
    else if (p.max_choices === 1) SEL = SEL.includes(id) ? [] : [id];
    else if (SEL.includes(id)) SEL = SEL.filter((x) => x !== id); else if (SEL.length < p.max_choices) SEL.push(id);
    renderPoll();
  }
  async function send() {
    const p = D.polls.find((x) => x.id === CUR);
    if (!SEL.length) { ERR = t("fGvChoice"); return renderPoll(); }
    BUSY = true; renderPoll();
    const { data, error } = await sb.rpc("gv_vote", { p_poll: p.id, p_choices: SEL, p_unit: p.my[0]?.unit || null });
    BUSY = false;
    if (error) { if (error.hint === "gvReauth") { REAUTH = true; renderPoll(); return document.getElementById("gv_pw")?.focus(); } ERR = E(error); return renderPoll(); }
    toast(data.changed ? t("gvChanged") : t("gvDone")); await load(); SEL = []; renderPoll();
  }
  async function reauth() {
    const pw = document.getElementById("gv_pw").value; const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.auth.signInWithPassword({ email: user.email, password: pw });
    if (error) { ERR = t("gvWrongPass"); return renderPoll(); }
    REAUTH = false; ERR = ""; send();
  }
  function nomCard(p) {
    const mine = p.my_noms[0];
    if (mine) return `<div class="card"><h3>${t("gvStand")}</h3><div class="vbav ${mine.status === "approved" ? "ok" : mine.status === "rejected" ? "bad" : "mid"}">${t("gvNomSt")[mine.status]}${mine.reason ? " – " + esc(mine.reason) : ""}</div></div>`;
    return `<div class="card" id="gv_nom"><h3>${t("gvStand")}</h3>${ERR ? `<div class="vbav bad" role="alert">⚠ ${esc(ERR)}</div>` : ""}
      <label for="gv_post">${t("gvPost")} ${UIInfo.req()}</label><select id="gv_post">${p.posts.map((s) => `<option value="${s.id}">${esc(s.name)} · ${t("gvSeats", { n: s.seats })}</option>`).join("")}</select>
      <label for="gv_st" style="margin-top:8px">${t("gvStatement")}</label><textarea id="gv_st" rows="3" maxlength="500"></textarea>
      <button class="btn" style="width:100%;margin-top:10px" onclick="Gov.nominate()">${t("gvStand")}</button></div>`;
  }
  async function nominate() {
    const p = D.polls.find((x) => x.id === CUR);
    const { error } = await sb.rpc("gv_nominate", { p_poll: p.id, p_post: document.getElementById("gv_post").value, p_statement: document.getElementById("gv_st").value, p_unit: null });
    if (error) { ERR = E(error); return renderPoll(); }
    toast(t("gvNomSent")); await load(); ERR = ""; renderPoll();
  }
  function renderMeeting() {
    const m = D.meetings.find((x) => x.id === CUR); if (!m) return go("list");
    const future = new Date(m.at) > new Date();
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Gov.go('list')">${t("gvBack")}</button>
      <div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">${esc(m.no)} · ${t("gvKind")[m.kind]}</div><h2 style="margin:4px 0">📅 ${esc(tl(m, "title"))}</h2>
        <p style="margin:4px 0"><b>${dt(m.at)}</b> · ${esc(m.venue)}</p>${m.status === "cancelled" ? `<div class="vbav bad">${t("gvCancelled", { r: esc(m.reason || "") })}</div>` : ""}
        <h4 style="margin:10px 0 4px">${t("gvAgenda")}</h4><ol style="margin:0;padding-left:20px">${m.agenda.map((a) => `<li>${esc(a)}</li>`).join("")}</ol></div>
      ${m.status === "notified" && future ? `<div class="card"><h3>${t("gvRsvp")}</h3><div class="chipsrow" role="radiogroup">${["yes", "maybe", "no"].map((a) => `<button type="button" role="radio" aria-checked="${m.rsvp === a}" class="chipbtn ${m.rsvp === a ? "on" : ""}" onclick="Gov.rsvp('${a}')">${t("gv" + a[0].toUpperCase() + a.slice(1))}</button>`).join("")}</div></div>` : ""}
      ${m.minutes ? `<div class="card"><h3>📝 ${t("gvMinutes")}</h3><p style="white-space:pre-wrap">${esc(m.minutes.text)}</p>${(m.minutes.decisions || []).length ? `<h4>${t("gvDecisions")}</h4><ol style="padding-left:20px">${m.minutes.decisions.map((d) => `<li>${esc(d)}</li>`).join("")}</ol>` : ""}</div>` : ""}</div>`;
  }
  async function rsvp(a) { const { error } = await sb.rpc("gv_rsvp_set", { p_meeting: CUR, p_answer: a }); if (error) return toast(E(error), "err"); toast(t("gvRsvpSaved")); await load(); renderMeeting(); }
  return { load, open, go, render, pick, send, reauth, nominate, rsvp, todo, _d: () => D };
})();
