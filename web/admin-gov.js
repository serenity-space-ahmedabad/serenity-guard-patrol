// Phase 7 – committee side: Polls & elections, Meetings (notice, RSVP, attendance, quorum, minutes → tasks), Committee task board with spending approval, settings.
const GV = { d: null, at: 0, tf: { who: "all", q: "" }, cur: null };
const GV_ST = { draft: ["Draft", ""], nominations: ["Nominations", "pending"], open: ["Voting open", "info"], closed: ["Closed", "pending"], declared: ["Declared", "approved"], cancelled: ["Cancelled", ""] };
const GV_TS = [["new", "🆕 New"], ["assigned", "👤 Assigned"], ["in_progress", "🔧 In progress"], ["waiting", "⏸ Waiting"], ["done", "✅ Done"], ["verified", "🏁 Verified"]];
const GV_PRI = { urgent: "🔴 Urgent", high: "🟠 High", medium: "🟡 Medium", low: "⚪ Low" };
const GV_WHO = { flat_owner: "One vote per flat – owner", flat_any: "One vote per flat – any member", member: "Every member" };
const GV_MK = { committee: "Committee meeting", agm: "Annual General Meeting", sgm: "Special General Meeting", block: "Block meeting" };
async function gvLoad(force) { if (force || !GV.d || Date.now() - GV.at > 10000) { GV.d = await q(sb.rpc("gv_admin_home")); GV.at = Date.now(); } return GV.d; }
const gvOff = (d) => (d.module_on ? "" : `<div class="vbav">ℹ️ The Polls & meetings switch is off – residents do not see it yet (committee tasks and committee polls work already). Turn it on in Settings → Modules.</div>`);
const gvLocal = (iso) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16) : "");
const gvIso = (v) => (v ? v + ":00+05:30" : null);
const gvMember = (id) => (GV.d?.committee || []).find((x) => x.user_id === id)?.name || "–";
async function gvDo(rpc, args, okMsg) { const { data, error } = await sb.rpc(rpc, args); if (error) { toast(friendly(error), "err"); return null; } if (okMsg) toast(okMsg); GV.at = 0; return data || true; }

// ---------- polls & elections ----------
VIEWS.gvPolls = async (m) => {
  const d = await gvLoad(true);
  m.innerHTML = `${gvOff(d)}<div class="card"><div class="row" style="justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px"><h3 style="margin:0">🗳️ Polls & elections ${mtI("Each poll has its own settings: who votes, blocks, tenants, committee only, choices, anonymous or named, results timing, voting window and vote change. Elections always use a secret ballot.")}</h3>
    ${d.can_admin ? `<div class="row" style="gap:6px"><button class="btn" onclick="gvPoll()">➕ New poll</button><button class="btn s" onclick="gvPoll(null,'election')">🗳️ New election</button></div>` : ""}</div>
    ${d.polls.length ? `<table class="btable"><thead><tr><th>No.</th><th>Title</th><th>Who votes</th><th>Window</th><th>Turnout</th><th>Status</th><th>Actions</th></tr></thead><tbody>
      ${d.polls.map((p) => `<tr><td class="mono" style="font-size:12.5px">${esc(p.no)}</td><td>${p.kind === "election" ? "🗳️" : "📊"} <b>${esc(p.title)}</b>${p.committee_only ? ' <span class="chip">committee</span>' : ""}${p.pending_noms ? ` <span class="chip pending">${p.pending_noms} nomination(s)</span>` : ""}</td>
        <td style="font-size:13px">${GV_WHO[p.voter]}${p.tenants ? " + tenants" : ""}${p.blocks.length ? ` · ${p.blocks.join(", ")}` : ""}</td><td style="font-size:13px">${p.opens_at ? fmtDateTime(p.opens_at) + " → " : ""}${fmtDateTime(p.closes_at)}</td>
        <td>${p.turnout.ballots} / ${p.turnout.eligible}</td><td><span class="chip ${GV_ST[p.status][1]}">${GV_ST[p.status][0]}</span></td>
        <td><div class="row" style="gap:4px;flex-wrap:wrap"><button class="btn s xs" data-ro="ok" onclick="gvReport('${p.id}')">👁 View</button>${d.can_admin ? gvPollBtns(p) : ""}</div></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No polls yet.</div>`}</div>
    ${d.my_polls.length ? `<div class="card"><h3>✋ Committee polls you can vote in</h3>${d.my_polls.map((p) => `<button class="btn s" style="margin:4px" onclick="gvVoteAdmin('${p.id}')">${esc(p.title)}${p.my.some((x) => x.voted) ? " ✓" : ""}</button>`).join("")}</div>` : ""}`;
};
const gvPollBtns = (p) => ({ draft: `<button class="btn s xs" onclick="gvPoll('${p.id}')">✏️ Edit</button><button class="btn xs" onclick="gvPollAct('${p.id}','publish')">📣 Publish</button><button class="btn s xs" onclick="gvPollAct('${p.id}','cancel')">✖</button>`,
  nominations: `<button class="btn xs" onclick="gvPollAct('${p.id}','open')">▶ Open voting</button><button class="btn s xs" onclick="gvPollAct('${p.id}','cancel')">✖</button>`,
  open: `<button class="btn s xs" onclick="gvPollAct('${p.id}','close')">⏹ Close</button><button class="btn s xs" onclick="gvPollAct('${p.id}','cancel')">✖</button>`,
  closed: `<button class="btn xs" onclick="gvPollAct('${p.id}','declare')">📢 Declare result</button>` })[p.status] || "";
async function gvPollAct(id, action, opt) {
  let note = null;
  if (action === "cancel" || action === "nom_reject") { note = prompt(action === "cancel" ? "Reason for cancelling (members see it):" : "Reason for not accepting the nomination:"); if (note === null) return; if (note.trim().length < 5) return toast("Write a reason of at least 5 letters.", "err"); }
  if (action === "declare") { note = prompt("Note on the result (optional), e.g. Checked by the election officer:") ?? ""; }
  if (action === "publish" && !confirm("Publish now? Members are told and it can no longer be edited.")) return;
  if (await gvDo("gv_poll_act", { p_id: id, p_action: action, p_note: note, p_option: opt || null }, "Done ✓")) { closeModal(); go("gvPolls"); }
}
function gvPoll(id, kind) {
  const p = (GV.d.polls || []).find((x) => x.id === id) || { kind: kind || "poll", voter: "flat_owner", max_choices: 1, anonymous: true, results_mode: "after", results_to: "all", blocks: [], options: [], posts: [] };
  const el_ = p.kind === "election";
  const optsTxt = el_ ? "" : (p.options || []).map((o) => o.label).join("\n");
  const postsTxt = el_ ? (p.posts || []).map((s) => `${s.name} | ${s.seats}${(p.options || []).filter((o) => o.post_id === s.id).map((o) => ` | ${o.label}${o.unit ? " (" + o.unit + ")" : ""}`).join("")}`).join("\n") : "";
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit" : "➕ New"} ${el_ ? "election" : "poll"}</h3><p class="muted"><span class="req">*</span> = required</p><div id="gpTop"></div>
    <div data-f><label for="gp_title">${el_ ? "Election title" : "Question"} ${mtR()}</label><input id="gp_title" maxlength="200" value="${esc(p.title || "")}"></div>
    <div data-f><label for="gp_title_gu">In Gujarati</label><input id="gp_title_gu" maxlength="200" value="${esc(p.title_gu || "")}"></div>
    <div data-f><label for="gp_body">Details</label><textarea id="gp_body" rows="2" maxlength="2000">${esc(p.body || "")}</textarea></div>
    <h4>Who votes</h4><div class="g2"><div data-f><label for="gp_voter">Votes ${mtR()} ${mtI("One vote per flat by the owner (co-op practice), one per flat by any member (first vote locks the flat), or every app user (good for surveys).")}</label>
      <select id="gp_voter">${Object.entries(GV_WHO).map(([k, l]) => `<option value="${k}" ${p.voter === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div data-f><label for="gp_blocks">Blocks ${mtI("Leave empty for all blocks, e.g. E or A, B")}</label><input id="gp_blocks" value="${esc((p.blocks || []).join(", "))}" placeholder="All blocks"></div></div>
    <label class="chk"><input type="checkbox" id="gp_tenants" ${p.tenants ? "checked" : ""}> Tenants may vote too</label><label class="chk"><input type="checkbox" id="gp_committee_only" ${p.committee_only ? "checked" : ""}> Committee members only</label>
    ${el_ ? `<h4>Posts & candidates</h4><div data-f><label for="gp_posts">One post per line: <code>Post | seats | candidate (flat) | candidate (flat)</code> ${mtR()} ${mtI("Candidates are optional when nominations are on; residents then file nominations and you approve them.")}</label>
        <textarea id="gp_posts" rows="4" placeholder="Block E representative | 2">${esc(postsTxt)}</textarea></div>
      <label class="chk"><input type="checkbox" id="gp_nominations" ${p.nominations ? "checked" : ""}> Owners can file nominations in the app</label>
      <div class="g2"><div data-f><label for="gp_nom_until">Nominations until</label><input id="gp_nom_until" type="datetime-local" value="${gvLocal(p.nom_until)}"></div><div data-f><label for="gp_officer_name">Election officer ${mtR()}</label><input id="gp_officer_name" value="${esc(p.officer || "")}"></div></div>
      <div class="vbav">🔒 Secret ballot: only the fact that a flat voted is saved, never the choice. Voters confirm with their password. Results appear only after you declare them.</div>`
    : `<h4>Choices</h4><div data-f><label for="gp_options">Options – one per line ${mtR()}</label><textarea id="gp_options" rows="4" placeholder="Yes&#10;No">${esc(optsTxt)}</textarea></div>
      <div class="g2"><div data-f><label for="gp_max_choices">Choices per voter</label><input id="gp_max_choices" type="number" min="1" value="${p.max_choices}"></div>
        <div data-f><label for="gp_results">Results</label><select id="gp_results"><option value="after" ${p.results_mode === "after" ? "selected" : ""}>After voting closes</option><option value="live" ${p.results_mode === "live" ? "selected" : ""}>Live while voting</option></select></div></div>
      <div class="g2"><div data-f><label for="gp_results_to">Results shown to</label><select id="gp_results_to"><option value="all" ${p.results_to === "all" ? "selected" : ""}>Everyone who can vote</option><option value="committee" ${p.results_to === "committee" ? "selected" : ""}>Committee only</option></select></div><div></div></div>
      <label class="chk"><input type="checkbox" id="gp_anonymous" ${p.anonymous ? "checked" : ""}> Anonymous (committee sees who voted, not the choice)</label><label class="chk"><input type="checkbox" id="gp_can_change" ${p.can_change ? "checked" : ""}> Voters can change their vote until it closes</label>`}
    <h4>When</h4><div class="g2"><div data-f><label for="gp_opens_at">Opens ${el_ ? mtR() : ""} ${mtI(el_ ? "Voting starts. Nominations must end before this." : "Leave empty to open at once when published.")}</label><input id="gp_opens_at" type="datetime-local" value="${gvLocal(p.opens_at)}"></div>
      <div data-f><label for="gp_closes_at">Closes ${mtR()}</label><input id="gp_closes_at" type="datetime-local" value="${gvLocal(p.closes_at)}"></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="gpGo">Save draft</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#gpGo").onclick = async () => {
    const v = (k) => el.querySelector("#gp_" + k), val = (k) => v(k)?.value ?? "", chk = (k) => !!v(k)?.checked;
    el.querySelectorAll(".ferr").forEach((x) => x.remove()); el.querySelectorAll(".inv").forEach((x) => x.classList.remove("inv"));
    const pl = { id: id || null, kind: p.kind, title: val("title"), title_gu: val("title_gu"), body: val("body"), voter: val("voter"), blocks: val("blocks").toUpperCase().split(/[\s,]+/).filter(Boolean), tenants: chk("tenants"), committee_only: chk("committee_only"),
      opens_at: gvIso(val("opens_at")), closes_at: gvIso(val("closes_at")) };
    if (el_) Object.assign(pl, { nominations: chk("nominations"), nom_until: gvIso(val("nom_until")), officer_name: val("officer_name"),
      posts: val("posts").split("\n").map((l) => l.split("|").map((s) => s.trim())).filter((x) => x[0]).map(([name, seats, ...c]) => ({ name, seats: +seats || 1, candidates: c.filter(Boolean).map((cc) => { const mm = cc.match(/^(.*?)\s*\(([^)]+)\)\s*$/); return mm ? { label: mm[1], unit: mm[2] } : { label: cc }; }) })) });
    else Object.assign(pl, { options: val("options").split("\n").map((s) => s.trim()).filter(Boolean), max_choices: +val("max_choices") || 1, results: val("results"), results_to: val("results_to"), anonymous: chk("anonymous"), can_change: chk("can_change") });
    const { error } = await sb.rpc("gv_poll_save", { p: pl });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((x) => bdErr("gp_" + x.f, x.m)); return bdTop("gpTop", fe.length); } return toast(friendly(error), "err"); }
    closeModal(); toast("Saved as draft ✓ – publish when ready"); GV.at = 0; go("gvPolls");
  };
}
async function gvReport(id) {
  const r = await q(sb.rpc("gv_poll_report", { p_id: id })), p = r.poll, res = r.results, ad = GV.d?.can_admin; GV.cur = r;
  const resHtml = res ? (p.kind === "election" ? p.posts.map((s) => [s.name, res.options.filter((o) => o.post_id === s.id)]) : [["", res.options]]).map(([g, os]) =>
    `${g ? `<h4>${esc(g)}</h4>` : ""}<table class="btable"><thead><tr><th>Option</th><th>Votes</th></tr></thead><tbody>${os.sort((a, b) => b.n - a.n).map((o) => `<tr><td>${esc(o.label)}${o.unit ? ` <span class="muted">${esc(o.unit)}</span>` : ""}</td><td><b>${o.n}</b></td></tr>`).join("")}</tbody></table>`).join("")
    : `<div class="vbav">${p.kind === "election" ? "🔒 Results stay sealed until voting closes (only the Chairman / Secretary see them before declaring)." : "Results are shown after voting closes."}</div>`;
  modal(`<h3 style="margin-top:0">${p.kind === "election" ? "🗳️" : "📊"} ${esc(p.title)} <span class="chip ${GV_ST[p.status][1]}">${GV_ST[p.status][0]}</span></h3>
    <p class="muted">${esc(p.no)} · ${GV_WHO[p.voter]}${p.tenants ? " + tenants" : ""} · turnout <b>${r.turnout.ballots} / ${r.turnout.eligible}</b>${p.officer ? ` · officer ${esc(p.officer)}` : ""}</p>
    ${r.nominations.length ? `<h4>Nominations</h4><table class="btable"><thead><tr><th>Candidate</th><th>Post</th><th>Statement</th><th>Status</th><th></th></tr></thead><tbody>${r.nominations.map((n) => `<tr><td><b>${esc(n.label)}</b> ${esc(n.unit || "")}</td><td>${esc(n.post || "")}</td><td style="font-size:13px">${esc(n.statement || "")}</td><td>${esc(n.status)}${n.reason ? ` – ${esc(n.reason)}` : ""}</td>
      <td>${ad && n.status === "pending" ? `<button class="btn xs" onclick="gvPollAct('${p.id}','nom_approve','${n.id}')">✅</button> <button class="btn s xs" onclick="gvPollAct('${p.id}','nom_reject','${n.id}')">✖</button>` : ""}</td></tr>`).join("")}</tbody></table>` : ""}
    <h4>Results</h4>${resHtml}
    <h4>Who has voted (${r.voters.length}) ${mtI(p.kind === "election" ? "Secret ballot: only the flat and time are recorded, never the choice." : p.anonymous ? "Anonymous poll: choices are not shown." : "Named poll: the choice is shown.")}</h4>
    <div style="max-height:220px;overflow:auto">${r.voters.length ? `<table class="btable"><thead><tr><th>Flat / member</th><th>By</th><th>When</th>${!p.anonymous && p.kind !== "election" ? "<th>Choice</th>" : ""}</tr></thead><tbody>${r.voters.map((v) => `<tr><td>${esc(v.key.length > 20 ? "member" : v.key)}</td><td>${esc(v.by || "")}</td><td>${fmtDateTime(v.at)}</td>${!p.anonymous && p.kind !== "election" ? `<td>${esc(v.choices || "")}</td>` : ""}</tr>`).join("")}</tbody></table>` : `<p class="muted">Nobody yet.</p>`}</div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn s" data-ro="ok" onclick="gvPrint()">🖨️ Result sheet</button><button class="btn s" onclick="closeModal()">Close</button></div>`);
}
function gvPrint() {
  const r = GV.cur, p = r.poll, res = r.results;
  AppPrint.report({ title: (p.kind === "election" ? "Election result – " : "Poll result – ") + p.title, sub: `${p.no} · ${GV_WHO[p.voter]} · turnout ${r.turnout.ballots} of ${r.turnout.eligible}${p.officer ? " · Election officer: " + p.officer : ""}`, sign: true,
    tables: res ? (p.kind === "election" ? p.posts.map((s) => [s.name, res.options.filter((o) => o.post_id === s.id)]) : [["Votes", res.options]]).map(([g, os]) => ({ title: g, cols: ["Option / candidate", "Votes"], num: [0, 1], rows: os.sort((a, b) => b.n - a.n).map((o) => [o.label + (o.unit ? ` (${o.unit})` : ""), o.n]) })) : [{ cols: ["Note"], rows: [["Results are sealed until voting closes."]] }],
    note: p.kind === "election" ? "Secret ballot: the app stores only that a flat voted, never its choice." : "" });
}
async function gvVoteAdmin(id) {
  const p = GV.d.my_polls.find((x) => x.id === id); if (!p) return;
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">✋ ${esc(p.title)}</h3><p class="muted">${p.max_choices > 1 ? `Choose up to ${p.max_choices}` : "Choose one"}</p>
    ${p.options.map((o) => `<label class="chk" style="min-height:44px"><input type="${p.max_choices > 1 ? "checkbox" : "radio"}" name="gvv" value="${o.id}" ${(p.my[0]?.choices || []).includes(o.id) ? "checked" : ""}> ${esc(o.label)}</label>`).join("")}
    <div id="gvvErr"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="gvvGo">Submit vote</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#gvvGo").onclick = async () => { const ch = [...el.querySelectorAll("input[name=gvv]:checked")].map((x) => x.value);
    if (!ch.length) return (el.querySelector("#gvvErr").innerHTML = `<div class="ferr" role="alert">⚠ Choose an option.</div>`);
    if (await gvDo("gv_vote", { p_poll: id, p_choices: ch, p_unit: null }, "Vote recorded ✓")) { closeModal(); go("gvPolls"); } };
}

// ---------- meetings ----------
VIEWS.gvMeet = async (m) => {
  const d = await gvLoad(true);
  m.innerHTML = `<div class="card"><div class="row" style="justify-content:space-between;align-items:center"><h3 style="margin:0">📅 Meetings</h3>${d.can_admin ? `<button class="btn" onclick="gvMeeting()">➕ Call a meeting</button>` : ""}</div>
    ${d.meetings.length ? `<table class="btable"><thead><tr><th>No.</th><th>Meeting</th><th>When · where</th><th>RSVP</th><th>Attendance</th><th>Minutes</th><th>Actions</th></tr></thead><tbody>
      ${d.meetings.map((x) => `<tr><td class="mono" style="font-size:12.5px">${esc(x.no)}</td><td><b>${esc(x.title)}</b><div class="muted" style="font-size:12.5px">${GV_MK[x.kind]} · ${x.audience}${x.status === "cancelled" ? " · ❌ cancelled" : x.status === "draft" ? " · draft" : ""}</div></td>
        <td style="font-size:13px">${fmtDateTime(x.at)}<div class="muted">${esc(x.venue)}</div></td><td style="font-size:13px">✓ ${x.rsvp.yes} · ? ${x.rsvp.maybe} · ✗ ${x.rsvp.no}</td>
        <td style="font-size:13px">${x.quorum.present} present${x.quorum.need ? ` · quorum ${x.quorum.need} <span class="chip ${x.quorum.met ? "approved" : "bad"}">${x.quorum.met ? "met" : "not met"}</span>` : ""}</td>
        <td><span class="chip ${x.minutes_status === "published" ? "approved" : x.minutes_status === "none" ? "" : "pending"}">${x.minutes_status}</span></td>
        <td><div class="row" style="gap:4px;flex-wrap:wrap">${gvMeetBtns(x, d)}</div></td></tr>`).join("")}</tbody></table>` : `<div class="empty">No meetings yet.</div>`}</div>`;
};
const gvMeetBtns = (x, d) => {
  const b = [];
  if (d.can_admin && ["draft", "notified"].includes(x.status)) b.push(`<button class="btn s xs" onclick="gvMeeting('${x.id}')">✏️</button>`, `<button class="btn xs" onclick="gvMeetAct('${x.id}','notify')">📣 ${x.status === "draft" ? "Send notice" : "Resend"}</button>`, `<button class="btn s xs" onclick="gvMeetAct('${x.id}','cancel')">✖</button>`);
  if (["notified", "held"].includes(x.status)) b.push(`<button class="btn s xs" onclick="gvAttend('${x.id}')">🙋 Attendance</button>`);
  if (["notified", "held"].includes(x.status) && x.minutes_status !== "published") b.push(`<button class="btn s xs" onclick="gvMinutes('${x.id}')">📝 Minutes</button>`);
  if (d.can_admin && x.minutes_status === "draft") b.push(`<button class="btn xs" onclick="gvMinAct('${x.id}','approve')">✅ Approve</button>`);
  if (d.can_admin && x.minutes_status === "approved") b.push(`<button class="btn xs" onclick="gvMinAct('${x.id}','publish')">📢 Publish</button>`);
  b.push(`<button class="btn s xs" data-ro="ok" onclick="gvMeetPrint('${x.id}')">🖨️</button>`);
  return b.join("");
};
async function gvMeetAct(id, action) { let note = null; if (action === "cancel") { note = prompt("Reason for cancelling (members are told):"); if (note === null) return; } if (await gvDo("gv_meeting_act", { p_id: id, p_action: action, p_note: note }, action === "notify" ? "Notice sent ✓" : "Done ✓")) go("gvMeet"); }
async function gvMinAct(id, action) { const r = await gvDo("gv_minutes_act", { p_id: id, p_action: action }, null); if (r) { toast(action === "publish" ? `Published ✓ ${r.tasks} action point(s) added to the task board` : "Approved ✓"); go("gvMeet"); } }
function gvMeeting(id) {
  const x = (GV.d.meetings || []).find((y) => y.id === id) || { kind: "committee", audience: "committee", agenda: [], blocks: [], quorum_kind: "count", quorum_n: 0 };
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit meeting" : "➕ Call a meeting"}</h3><p class="muted"><span class="req">*</span> = required</p><div id="gmTop"></div>
    <div class="g2"><div data-f><label for="gm_kind">Type ${mtR()}</label><select id="gm_kind">${Object.entries(GV_MK).map(([k, l]) => `<option value="${k}" ${x.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div data-f><label for="gm_audience">Who is invited</label><select id="gm_audience"><option value="committee" ${x.audience === "committee" ? "selected" : ""}>Committee</option><option value="all" ${x.audience === "all" ? "selected" : ""}>All members</option><option value="blocks" ${x.audience === "blocks" ? "selected" : ""}>Chosen blocks</option></select></div></div>
    <div data-f><label for="gm_title">Title ${mtR()}</label><input id="gm_title" value="${esc(x.title || "")}"></div><div data-f><label for="gm_title_gu">In Gujarati</label><input id="gm_title_gu" value="${esc(x.title_gu || "")}"></div>
    <div class="g2"><div data-f><label for="gm_at">Date & time ${mtR()}</label><input id="gm_at" type="datetime-local" value="${gvLocal(x.at)}"></div><div data-f><label for="gm_venue">Venue ${mtR()}</label><input id="gm_venue" value="${esc(x.venue || "")}"></div></div>
    <div data-f><label for="gm_blocks">Blocks (for a block meeting)</label><input id="gm_blocks" value="${esc((x.blocks || []).join(", "))}"></div>
    <div data-f><label for="gm_agenda">Agenda – one item per line ${mtR()}</label><textarea id="gm_agenda" rows="4">${esc((x.agenda || []).join("\n"))}</textarea></div>
    <div class="g2"><div data-f><label for="gm_quorum_kind">Quorum ${mtI("Check your bye-laws, e.g. one-third of members for a general meeting.")}</label><select id="gm_quorum_kind"><option value="count" ${x.quorum_kind === "count" ? "selected" : ""}>Number of people</option><option value="pct" ${x.quorum_kind === "pct" ? "selected" : ""}>% of members / flats</option></select></div>
      <div data-f><label for="gm_quorum_n">Quorum value</label><input id="gm_quorum_n" type="number" min="0" value="${x.quorum_n}"></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="gmGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#gmGo").onclick = async () => {
    const val = (k) => el.querySelector("#gm_" + k).value; el.querySelectorAll(".ferr").forEach((y) => y.remove()); el.querySelectorAll(".inv").forEach((y) => y.classList.remove("inv"));
    const { error } = await sb.rpc("gv_meeting_save", { p: { id: id || null, kind: val("kind"), audience: val("audience"), title: val("title"), title_gu: val("title_gu"), at: gvIso(val("at")), venue: val("venue"),
      blocks: val("blocks").toUpperCase().split(/[\s,]+/).filter(Boolean), agenda: val("agenda").split("\n").map((s) => s.trim()).filter(Boolean), quorum_kind: val("quorum_kind"), quorum_n: +val("quorum_n") || 0 } });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((y) => bdErr("gm_" + y.f, y.m)); return bdTop("gmTop", fe.length); } return toast(friendly(error), "err"); }
    closeModal(); toast("Saved ✓ – send the notice when ready"); GV.at = 0; go("gvMeet");
  };
}
function gvAttend(id) {
  const x = GV.d.meetings.find((y) => y.id === id), cur = x.attendance || [], com = GV.d.committee;
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">🙋 Attendance – ${esc(x.title)}</h3>
    ${x.audience === "committee" ? `<p class="muted">Tick the committee members present.</p>${com.map((c) => `<label class="chk"><input type="checkbox" data-u="${c.user_id}" data-n="${esc(c.name)}" ${cur.some((a) => a.user_id === c.user_id) ? "checked" : ""}> ${esc(c.name)} <span class="muted">${esc(c.role)}</span></label>`).join("")}`
      : `<p class="muted">One per line: <code>Name, Flat, proxy for (optional)</code></p>`}
    <div data-f><label for="gaList">${x.audience === "committee" ? "Others present (one per line: Name, Flat)" : "Present"}</label><textarea id="gaList" rows="6">${esc(cur.filter((a) => !a.user_id).map((a) => [a.name, a.unit, a.proxy_for].filter(Boolean).join(", ")).join("\n"))}</textarea></div>
    <div id="gaQ" class="muted"></div><div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="gaGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#gaGo").onclick = async () => {
    const list = [...el.querySelectorAll("[data-u]:checked")].map((c) => ({ name: c.dataset.n, user_id: c.dataset.u })).concat(el.querySelector("#gaList").value.split("\n").map((l) => l.split(",").map((s) => s.trim())).filter((a) => a[0]).map(([name, unit, proxy_for]) => ({ name, unit, proxy_for })));
    const r = await gvDo("gv_attendance_save", { p_id: id, p_list: list }, null);
    if (r) { toast(`Saved ✓ ${r.present} present${r.need ? ` · quorum ${r.met ? "met" : "NOT met"} (${r.need} needed)` : ""}`); closeModal(); go("gvMeet"); }
  };
}
function gvMinutes(id) {
  const x = GV.d.meetings.find((y) => y.id === id), com = GV.d.committee;
  const acts = (x.actions || []).length ? x.actions : [{}];
  const actRow = (a, i) => `<div class="g2" data-act="${i}" style="align-items:end"><div data-f><label>Action point</label><input class="ga_t" value="${esc(a.title || "")}"></div><div class="row" style="gap:6px"><select class="ga_o"><option value="">Owner…</option>${com.map((c) => `<option value="${c.user_id}" ${a.owner_user === c.user_id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select><input class="ga_d" type="date" value="${esc(a.due_on || "")}"></div></div>`;
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">📝 Minutes – ${esc(x.title)}</h3><p class="muted">Agenda: ${x.agenda.map((a, i) => `${i + 1}. ${esc(a)}`).join(" · ")}</p><div id="gnTop"></div>
    <div data-f><label for="gn_minutes">Minutes ${mtR()}</label><textarea id="gn_minutes" rows="8">${esc(x.minutes || "")}</textarea></div>
    <div data-f><label for="gn_decisions">Decisions – one per line</label><textarea id="gn_decisions" rows="4">${esc((x.decisions || []).join("\n"))}</textarea></div>
    <h4>Action points ${mtI("Each becomes a task on the committee task board when the minutes are published.")}</h4><div id="gn_actions">${acts.map(actRow).join("")}</div>
    <button class="btn s xs" onclick="document.getElementById('gn_actions').insertAdjacentHTML('beforeend', gvActRow())">➕ Add action point</button>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="gnGo">Save draft</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  window.gvActRow = () => actRow({}, Date.now());
  el.querySelector("#gnGo").onclick = async () => {
    el.querySelectorAll(".ferr").forEach((y) => y.remove()); el.querySelectorAll(".inv").forEach((y) => y.classList.remove("inv"));
    const actions = [...el.querySelectorAll("[data-act]")].map((r) => ({ title: r.querySelector(".ga_t").value.trim(), owner_user: r.querySelector(".ga_o").value || null, due_on: r.querySelector(".ga_d").value || null })).filter((a) => a.title || a.owner_user);
    const { error } = await sb.rpc("gv_minutes_save", { p_id: id, p: { minutes: el.querySelector("#gn_minutes").value, decisions: el.querySelector("#gn_decisions").value.split("\n").map((s) => s.trim()).filter(Boolean), actions } });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((y) => { if (y.f === "actions") el.querySelector("#gn_actions").insertAdjacentHTML("beforeend", `<div class="ferr" role="alert">⚠ ${esc(y.m)}</div>`); else bdErr("gn_" + y.f, y.m); }); return bdTop("gnTop", fe.length); } return toast(friendly(error), "err"); }
    closeModal(); toast("Minutes saved as draft ✓ – the Chairman / Secretary approves, then publishes"); GV.at = 0; go("gvMeet");
  };
}
function gvMeetPrint(id) {
  const x = GV.d.meetings.find((y) => y.id === id);
  AppPrint.report({ title: (x.minutes_status !== "none" ? "Minutes – " : "Notice – ") + x.title, sub: `${x.no} · ${GV_MK[x.kind]} · ${fmtDateTime(x.at)} · ${x.venue}`, sign: true,
    tables: [{ title: "Agenda", cols: ["#", "Item"], rows: x.agenda.map((a, i) => [i + 1, a]) },
      ...(x.attendance.length ? [{ title: `Present (${x.quorum.present}${x.quorum.need ? `, quorum ${x.quorum.need} – ${x.quorum.met ? "met" : "not met"}` : ""})`, cols: ["Name", "Flat", "Proxy for"], rows: x.attendance.map((a) => [a.name, a.unit || "", a.proxy_for || ""]) }] : []),
      ...(x.minutes ? [{ title: "Minutes", cols: ["Text"], rows: [[x.minutes]] }] : []), ...((x.decisions || []).length ? [{ title: "Decisions", cols: ["#", "Decision"], rows: x.decisions.map((d, i) => [i + 1, d]) }] : []),
      ...((x.actions || []).length ? [{ title: "Action points", cols: ["Action", "Owner", "Due"], rows: x.actions.map((a) => [a.title, gvMember(a.owner_user), a.due_on ? fmtDate(a.due_on) : ""]) }] : [])] });
}

// ---------- tasks ----------
VIEWS.gvTasks = async (m) => {
  const d = await gvLoad(true), F = GV.tf;
  const list = d.tasks.filter((t) => (F.who === "mine" ? t.owner_user === d.me : F.who === "overdue" ? t.overdue : F.who === "approve" ? t.approval === "pending" : t.status !== "cancelled") && (!F.q || `${t.no} ${t.title} ${t.owner_name || ""} ${t.block || ""}`.toLowerCase().includes(F.q.toLowerCase())));
  m.innerHTML = `<div class="card"><div class="row" style="gap:8px;flex-wrap:wrap;align-items:flex-end;justify-content:space-between">
      <div class="bdchips">${[["all", "All"], ["mine", "My tasks"], ["overdue", "⏰ Overdue"], ["approve", "💰 To approve"]].map(([k, l]) => `<button class="${F.who === k ? "on" : ""}" data-ro="ok" onclick="GV.tf.who='${k}';go('gvTasks')">${l} · ${d.tasks.filter((t) => (k === "mine" ? t.owner_user === d.me : k === "overdue" ? t.overdue : k === "approve" ? t.approval === "pending" : t.status !== "cancelled")).length}</button>`).join("")}</div>
      <div class="row" style="gap:6px"><input placeholder="Search" value="${esc(F.q)}" onchange="GV.tf.q=this.value;go('gvTasks')"><button class="btn" onclick="gvTask()">➕ New task</button></div></div>
      <p class="muted" style="font-size:12.5px;margin:6px 0 0">Spending above ${mtRs(d.cfg.spend_limit)} needs approval by ${d.cfg.spend_approvers.join(" / ")} (${d.cfg.spend_need} needed).</p></div>
    <div class="gvboard">${GV_TS.map(([s, l]) => { const col = list.filter((t) => t.status === s);
      return `<div class="gvcol"><div class="gvch">${l} <span class="muted">${col.length}</span></div>${col.map((t) => `<button class="gvcard ${t.overdue ? "late" : ""}" onclick="gvTaskView('${t.id}')"><b>${esc(t.title)}</b>
        <small>${esc(t.no)} · ${GV_PRI[t.priority]}${t.block ? ` · ${esc(t.block)}` : ""}</small><small>👤 ${esc(t.owner_name || "Not assigned")}${t.due_on ? ` · ${t.overdue ? "⏰ " : ""}${fmtDate(t.due_on)}` : ""}</small>
        ${Number(t.amount) ? `<small>💰 ${mtRs(t.amount)} ${t.approval === "pending" ? '<span class="chip pending">to approve</span>' : t.approval === "approved" ? '<span class="chip approved">approved</span>' : t.approval === "rejected" ? '<span class="chip bad">rejected</span>' : ""}</small>` : ""}
        ${t.source_label ? `<small class="muted">🔗 ${esc(t.source_label)}</small>` : ""}</button>`).join("") || `<div class="muted" style="font-size:12.5px;padding:8px">–</div>`}</div>`; }).join("")}</div>`;
};
function gvTask(id) {
  const t = (GV.d.tasks || []).find((x) => x.id === id) || { priority: "medium", amount: 0 };
  const el = modal(`<div class="bdform"><h3 style="margin-top:0">${id ? "✏️ Edit task " + esc(t.no) : "➕ New task"}</h3><p class="muted"><span class="req">*</span> = required</p><div id="gtTop"></div>
    <div data-f><label for="gt_title">What needs to be done ${mtR()}</label><input id="gt_title" value="${esc(t.title || "")}"></div>
    <div data-f><label for="gt_body">Details</label><textarea id="gt_body" rows="3">${esc(t.body || "")}</textarea></div>
    <div class="g2"><div data-f><label for="gt_owner_user">Owner ${mtI("One committee member is responsible.")}</label><select id="gt_owner_user"><option value="">Not assigned</option>${GV.d.committee.map((c) => `<option value="${c.user_id}" ${t.owner_user === c.user_id ? "selected" : ""}>${esc(c.name)} (${esc(c.role)})</option>`).join("")}</select></div>
      <div data-f><label for="gt_due_on">Due date</label><input id="gt_due_on" type="date" value="${esc(t.due_on || "")}"></div></div>
    <div class="g2"><div data-f><label for="gt_priority">Priority</label><select id="gt_priority">${Object.entries(GV_PRI).map(([k, l]) => `<option value="${k}" ${t.priority === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div data-f><label for="gt_amount">Expected spending (₹) ${mtI(`Above ${mtRs(GV.d.cfg.spend_limit)} the task needs approval before work starts.`)}</label><input id="gt_amount" type="number" min="0" value="${t.amount}"></div></div>
    <div class="g2"><div data-f><label for="gt_block">Block</label><input id="gt_block" maxlength="1" value="${esc(t.block || "")}" placeholder="A–I"></div><div data-f><label for="gt_area">Area</label><input id="gt_area" value="${esc(t.area || "")}"></div></div>
    <div class="row" style="gap:8px;margin-top:12px"><button class="btn" id="gtGo">Save</button><button class="btn s" onclick="closeModal()">Cancel</button></div></div>`);
  el.querySelector("#gtGo").onclick = async () => {
    const val = (k) => el.querySelector("#gt_" + k).value; el.querySelectorAll(".ferr").forEach((y) => y.remove()); el.querySelectorAll(".inv").forEach((y) => y.classList.remove("inv"));
    if (val("title").trim().length < 3) { bdErr("gt_title", "Write what needs to be done."); return bdTop("gtTop", 1); }
    const { error } = await sb.rpc("gv_task_save", { p: { id: id || null, title: val("title"), body: val("body"), owner_user: val("owner_user") || null, due_on: val("due_on") || null, priority: val("priority"), amount: +val("amount") || 0, block: val("block").toUpperCase(), area: val("area") } });
    if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((y) => bdErr("gt_" + y.f, y.m)); return bdTop("gtTop", fe.length); } return toast(friendly(error), "err"); }
    closeModal(); toast("Saved ✓"); GV.at = 0; go("gvTasks");
  };
}
function gvTaskView(id) {
  const t = GV.d.tasks.find((x) => x.id === id), d = GV.d;
  const nexts = { new: ["in_progress"], assigned: ["in_progress", "waiting", "done"], in_progress: ["waiting", "done"], waiting: ["in_progress", "done"], done: ["verified", "in_progress"], verified: ["assigned"] }[t.status] || [];
  const NL = { in_progress: "🔧 Start / resume", waiting: "⏸ Waiting", done: "✅ Done", verified: "🏁 Verify", assigned: "↩️ Reopen" };
  modal(`<h3 style="margin-top:0">${esc(t.title)} <span class="chip">${GV_TS.find(([s]) => s === t.status)?.[1] || t.status}</span></h3>
    <p class="muted">${esc(t.no)} · ${GV_PRI[t.priority]} · 👤 ${esc(t.owner_name || "Not assigned")}${t.due_on ? ` · due ${fmtDate(t.due_on)}` : ""}${t.block ? ` · Block ${esc(t.block)}` : ""}${t.source_label ? ` · 🔗 ${esc(t.source_label)}` : ""}</p>
    ${t.body ? `<p style="white-space:pre-wrap">${esc(t.body)}</p>` : ""}
    ${Number(t.amount) ? `<div class="vbav ${t.approval === "approved" ? "ok" : t.approval === "rejected" ? "bad" : t.approval === "pending" ? "mid" : ""}">💰 ${mtRs(t.amount)} · ${t.approval === "none" ? "within the limit" : t.approval}${(t.approvals || []).map((a) => ` · ${a.ok ? "✅" : "❌"} ${esc(a.name)}${a.note ? ` (${esc(a.note)})` : ""}`).join("")}</div>
      ${t.approval === "pending" && d.can_approve && !(t.approvals || []).some((a) => a.user_id === d.me) ? `<div class="row" style="gap:6px;margin-top:6px"><button class="btn xs" onclick="gvApprove('${t.id}',true)">✅ Approve spending</button><button class="btn s xs" onclick="gvApprove('${t.id}',false)">✖ Reject</button></div>` : ""}` : ""}
    <div class="row" style="gap:6px;flex-wrap:wrap;margin:10px 0">${nexts.map((s) => `<button class="btn s xs" onclick="gvMove('${t.id}','${s}')">${NL[s]}</button>`).join("")}${!["verified", "cancelled"].includes(t.status) ? `<button class="btn s xs" onclick="closeModal();gvTask('${t.id}')">✏️ Edit</button><button class="btn s xs" onclick="gvMove('${t.id}','cancelled')">✖ Cancel task</button>` : ""}</div>
    <h4>History</h4><div style="max-height:220px;overflow:auto">${(t.log || []).map((l) => `<div style="font-size:13px;margin:4px 0">${fmtDateTime(l.at)} · <b>${esc(l.by_name || "")}</b> · ${esc(l.action)}${l.to_status ? ` → ${esc(l.to_status)}` : ""}${l.note ? ` – ${esc(l.note)}` : ""}</div>`).join("")}</div>
    <div data-f style="margin-top:8px"><label for="gtC">Comment</label><div class="row" style="gap:6px"><input id="gtC" style="flex:1"><button class="btn s" onclick="gvComment('${t.id}')">Add</button></div></div>
    <div style="margin-top:12px"><button class="btn s" onclick="closeModal()">Close</button></div>`);
}
async function gvMove(id, s) { let note = null; if (["waiting", "cancelled", "assigned"].includes(s)) { note = prompt(s === "waiting" ? "Waiting for what?" : s === "assigned" ? "Why reopen?" : "Why cancel?"); if (note === null) return; }
  if (await gvDo("gv_task_move", { p_id: id, p_status: s, p_note: note }, "Moved ✓")) { closeModal(); await gvLoad(true); gvTaskView(id); go("gvTasks"); } }
async function gvApprove(id, ok) { let note = null; if (!ok) { note = prompt("Reason for not approving:"); if (note === null) return; }
  if (await gvDo("gv_task_approve", { p_id: id, p_ok: ok, p_note: note }, ok ? "Approved ✓" : "Rejected")) { closeModal(); go("gvTasks"); } }
async function gvComment(id) { const v = document.getElementById("gtC").value; if (await gvDo("gv_task_comment", { p_id: id, p_note: v }, "Added ✓")) { closeModal(); await gvLoad(true); gvTaskView(id); } }

// ---------- settings ----------
VIEWS.gvSet = async (m) => {
  const d = await gvLoad(true), c = d.cfg;
  m.innerHTML = `<div class="card bdform"><h3>⚙️ Polls, meetings & tasks settings</h3><div id="gsTop"></div>
    <div class="g2"><div data-f><label for="gs_spend_limit">Spending that needs approval – above (₹) ${mtI("Chairman's rule: ₹5,000.")}</label><input id="gs_spend_limit" type="number" min="0" value="${c.spend_limit}"></div>
      <div data-f><label for="gs_spend_need">Approvals needed</label><input id="gs_spend_need" type="number" min="1" max="5" value="${c.spend_need}"></div></div>
    <div data-f id="gs_spend_approvers"><label>Approver roles</label><div class="row" style="gap:8px;flex-wrap:wrap">${["chairman", "treasurer", "secretary", "super"].map((r) => `<label class="chk"><input type="checkbox" data-r="${r}" ${c.spend_approvers.includes(r) ? "checked" : ""}> ${r}</label>`).join("")}</div></div>
    <div class="g2"><div data-f><label for="gs_election_reauth_min">Secret ballot: password confirmed within (minutes) ${mtI("Voters re-enter their password before voting in an election. 0 = not needed.")}</label><input id="gs_election_reauth_min" type="number" min="0" max="120" value="${c.election_reauth_min}"></div>
      <div data-f><label for="gs_task_remind_days">Task reminder (days before due)</label><input id="gs_task_remind_days" type="number" min="0" max="14" value="${c.task_remind_days}"></div></div>
    <div data-f><label for="gs_pilot_flats">Pilot flats (residents' app)</label><input id="gs_pilot_flats" value="${esc(c.pilot_flats.join(", "))}"></div><label class="chk"><input type="checkbox" id="gs_pilot_all" ${c.pilot_all ? "checked" : ""}> Open to all flats</label>
    <button class="btn" style="margin-top:12px" onclick="gvSaveSet()">Save</button></div>`;
};
async function gvSaveSet() {
  const v = (k) => document.getElementById("gs_" + k); ["spend_limit", "spend_need", "election_reauth_min", "pilot_flats"].forEach((k) => bdErr("gs_" + k, ""));
  const { error } = await sb.rpc("gv_settings", { p: { spend_limit: +v("spend_limit").value, spend_need: +v("spend_need").value, spend_approvers: [...document.querySelectorAll("#gs_spend_approvers [data-r]:checked")].map((x) => x.dataset.r),
    election_reauth_min: +v("election_reauth_min").value, task_remind_days: +v("task_remind_days").value, pilot_flats: v("pilot_flats").value.split(",").map((s) => s.trim().toUpperCase()).filter(Boolean), pilot_all: v("pilot_all").checked } });
  if (error) { const fe = bdFieldErrs(error); if (fe.length) { fe.forEach((y) => bdErr("gs_" + y.f, y.m)); return bdTop("gsTop", fe.length); } return toast(friendly(error), "err"); }
  toast("Saved ✓"); GV.at = 0; go("gvSet");
}
