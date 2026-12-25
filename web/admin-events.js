// Serenity Space — Events (sports day + cultural night) for the committee:
// plan (capacity), games & venues setup, registrations, team draw, fixtures & time slots, results, reports.
const EV_MODE = { solo: "Individual", pair_draw: "Pairs by draw", team_draw: "Teams by draw", group_self: "Solo / own group" };
const EV_FMT = { knockout: "Knockout", groups: "Groups + knockout", swiss: "Swiss rounds", league: "League (all play all)", slots: "Stage slots" };
const EV_ST = { confirmed: ["Confirmed", "ok"], waitlist: ["Waitlist", "due"], cancelled: ["Cancelled", "missed"] };
let EVS = { season: null, item: "", status: "confirmed", block: "", q: "" };
let EVC = null;   // cache { seasons, venues, items }

async function evLoad(force) {
  if (EVC && !force) return EVC;
  const [seasons, venues, items, dates, groups] = await Promise.all([q(sb.from("ev_seasons").select("*").order("created_at")), q(sb.from("ev_venues").select("*").order("sort")),
    q(sb.from("ev_items").select("*").order("sort")), q(sb.from("ev_dates").select("*").order("on_date").order("sort")), q(sb.from("ev_groups").select("*").order("sort"))]);
  EVC = { seasons, venues, items, dates, groups };
  if (!EVS.season || !seasons.some((s) => s.id === EVS.season)) EVS.season = seasons.find((s) => s.active)?.id || seasons[0]?.id || null;
  return EVC;
}
const evSeason = () => EVC.seasons.find((s) => s.id === EVS.season) || {};
const evItemsOf = (sid) => EVC.items.filter((i) => i.season_id === (sid || EVS.season));
const evVenue = (id) => EVC.venues.find((v) => v.id === id) || {};
const evItem = (id) => EVC.items.find((i) => i.id === id) || {};
const evGroupsOf = (sid) => (EVC.groups || []).filter((g) => g.season_id === (sid || EVS.season));
const evGroupTxt = (g) => `${g.gender === "male" ? "♂ " : g.gender === "female" ? "♀ " : ""}${g.age_min ?? 0}–${g.age_max ?? "∞"} yrs`;
const evFits = (g, p) => (g.gender === "any" || (g.gender === "male" && p.gender === "M") || (g.gender === "female" && p.gender === "F")) && (g.age_min == null || p.age >= g.age_min) && (g.age_max == null || p.age <= g.age_max);
const evWho = (i) => (i.group_ids || []).length ? (EVC.groups || []).filter((g) => i.group_ids.includes(g.id)).map((g) => esc(g.name)).join(" / ")
  : `${i.gender === "any" ? "All" : i.gender === "male" ? "Boys / men" : "Girls / women"}${i.age_min || i.age_max ? ` · ${i.age_min || 0}–${i.age_max || "∞"} yrs` : ""}`;
const evLabel = (i) => `${i.icon} ${esc(i.game)} – ${esc(i.name)}`;
const evSeasonPick = () => `<div><label>Event</label><select onchange="EVS.season=this.value;EVS.item='';go(tab)">${EVC.seasons.map((s) => `<option value="${s.id}" ${s.id === EVS.season ? "selected" : ""}>${esc(s.name)}</option>`).join("")}</select></div>`;
const ist = (d, hm) => new Date(`${d}T${hm}:00+05:30`);
const hmOf = (d) => fmtTime(d).slice(0, 5);
const dayOf = (d) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" });

// ---------- planning maths ----------
// how many matches a format needs for n units (teams / players / groups)
function evMatches(i, n) {
  if (n < 2) return i.format === "slots" ? n : 0;
  switch (i.format) {
    case "slots": return n;
    case "knockout": return n - 1;
    case "league": return (n * (n - 1)) / 2;
    case "swiss": return Math.ceil(n / 2) * Math.max(1, i.rounds || 1);
    case "groups": { const g = Math.ceil(n / Math.max(2, i.group_size)); let m = 0, left = n;
      for (let k = 0; k < g; k++) { const sz = Math.ceil(left / (g - k)); m += (sz * (sz - 1)) / 2; left -= sz; } return m + (g > 1 ? g - 1 : 0); }
  }
  return 0;
}
const evUnits = (i, persons, groups) => (i.team_mode === "group_self" ? groups : i.team_mode === "solo" ? persons : Math.floor(persons / Math.max(1, i.team_size)));
const venueMinutes = (v) => (v.sessions || []).reduce((a, s) => a + (ist(s.date, s.end) - ist(s.date, s.start)) / 60000, 0) * (v.units || 1);

// =====================================================================
// 📐 Plan – capacity of every game against venue time
// =====================================================================
VIEWS.evPlan = async (m) => {
  await evLoad(true);
  if (!EVS.season) return (m.innerHTML = `<div class="empty">No event yet.</div>`);
  const items = evItemsOf(), ids = items.map((i) => i.id);
  const regs = ids.length ? await q(sb.from("ev_regs").select("id,item_id,status,ev_people(id)").in("item_id", ids).neq("status", "cancelled")) : [];
  const act = {}; regs.forEach((r) => { const a = (act[r.item_id] = act[r.item_id] || { persons: 0, groups: 0, wait: 0 }); if (r.status === "confirmed") { a.persons += r.ev_people.length; a.groups++; } else a.wait += r.ev_people.length || 1; });
  const venues = EVC.venues.filter((v) => v.season_id === EVS.season);
  const load = {}; const rows = items.filter((i) => i.active).map((i) => {
    const capUnits = i.team_mode === "group_self" ? i.max_entries : evUnits(i, i.max_entries, 0);
    const a = act[i.id] || { persons: 0, groups: 0, wait: 0 }, actUnits = evUnits(i, a.persons, a.groups);
    const mPlan = evMatches(i, capUnits), mAct = evMatches(i, actUnits), per = i.slot_min + i.gap_min;
    load[i.venue_id] = (load[i.venue_id] || 0) + mPlan * per;
    return { i, capUnits, actUnits, a, mPlan, mAct, per, minPlan: mPlan * per };
  });
  const unitWord = (i) => (i.team_mode === "team_draw" ? "teams" : i.team_mode === "pair_draw" ? "pairs" : i.team_mode === "group_self" ? "entries" : "players");
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}<span style="flex:1"></span><button class="btn s" onclick="window.print()">🖨️ Print plan</button></div>
      <p class="help" style="margin-top:10px">The plan uses the <b>maximum entries</b> you allow. "Now" shows actual confirmed registrations. Change limits, match time and format in <a href="#" onclick="go('evItems');return false">Games & venues</a>.</p></div>
    <div class="card"><h3>Venue time used by the plan</h3><table><thead><tr><th>Venue</th><th>Sessions</th><th class="r">Parallel</th><th class="r">Time available</th><th class="r">Planned games need</th><th style="width:28%">Load</th></tr></thead><tbody>
      ${venues.map((v) => { const av = venueMinutes(v), need = load[v.id] || 0, pct = av ? (need * 100) / av : 0;
        return `<tr><td><b>${esc(v.name)}</b></td><td style="font-size:12px">${(v.sessions || []).map((s) => `${dayOf(ist(s.date, "12:00"))} ${s.start}–${s.end}`).join("<br>")}</td><td class="r">${v.units}</td>
          <td class="r">${(av / 60).toFixed(1)} h</td><td class="r"><b>${(need / 60).toFixed(1)} h</b></td>
          <td><div class="bar"><i style="width:${Math.min(100, pct)}%;background:${pct > 100 ? "var(--red)" : pct > 85 ? "var(--amber)" : "var(--green)"}"></i></div><small class="${pct > 100 ? "" : "muted"}" style="${pct > 100 ? "color:var(--red);font-weight:700" : ""}">${Math.round(pct)}%${pct > 100 ? " – too many games: lower entries or match time" : ""}</small></td></tr>`; }).join("")}</tbody></table>
      <p class="help" style="margin-top:8px">Time needed = matches × (match + change-over) ÷ parallel tables/boards/courts. Keep load under ~85% for delays and finals.</p></div>
    <div class="card"><h3>Games, entries and matches</h3><table><thead><tr><th>Game</th><th>Type</th><th>Format</th><th class="r">Max entries</th><th class="r">Units</th><th class="r">Matches / slots</th><th class="r">Each</th><th class="r">Time</th><th class="r">Now (confirmed)</th><th class="r">Waitlist</th></tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${evLabel(r.i)}<br><small class="muted">${esc(evVenue(r.i.venue_id).name || "no venue")}</small></td><td>${EV_MODE[r.i.team_mode]}${r.i.team_mode.endsWith("draw") ? ` of ${r.i.team_size}` : r.i.team_mode === "group_self" ? ` ${r.i.group_min}–${r.i.group_max}` : ""}</td>
        <td>${EV_FMT[r.i.format]}${r.i.format === "groups" ? ` (groups of ${r.i.group_size})` : r.i.format === "swiss" ? ` ${r.i.rounds} rounds` : ""}</td>
        <td class="r">${r.i.max_entries} <small class="muted">${r.i.team_mode === "group_self" ? "entries" : "persons"}</small></td><td class="r">${r.capUnits} ${unitWord(r.i)}</td>
        <td class="r"><b>${r.mPlan}</b></td><td class="r">${r.i.slot_min}+${r.i.gap_min} min</td><td class="r">${(r.minPlan / 60 / Math.max(1, evVenue(r.i.venue_id).units || 1)).toFixed(1)} h</td>
        <td class="r">${r.i.team_mode === "group_self" ? r.a.groups : r.a.persons} → ${r.actUnits} ${unitWord(r.i)} · ${r.mAct} m</td><td class="r">${r.a.wait || ""}</td></tr>`).join("")}</tbody></table></div>`;
};

// =====================================================================
// ⚙️ Games & venues
// =====================================================================
VIEWS.evItems = async (m) => {
  await evLoad(true);
  const s = evSeason(), venues = EVC.venues.filter((v) => v.season_id === EVS.season), items = evItemsOf();
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}<button class="btn s" onclick="evNewSeason()">➕ New event</button></div></div>
    ${s.id ? `<div class="card"><h3>Registration</h3><div class="fgrid">
      <div><label>Event name</label><input id="esName" value="${esc(s.name)}"></div><div><label>Event name (ગુજરાતી)</label><input id="esNameGu" value="${esc(s.name_gu || "")}"></div>
      <div><label>Registration</label><select id="esOpen"><option value="1" ${s.reg_open ? "selected" : ""}>Open</option><option value="0" ${s.reg_open ? "" : "selected"}>Closed</option></select></div>
      <div><label>Closes automatically at</label><input id="esClose" type="datetime-local" value="${s.reg_close_at ? new Date(new Date(s.reg_close_at).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16) : ""}"></div>
      <div><label>Timings & team details announced by</label><input id="esDet" type="date" value="${s.details_by || ""}"></div>
      <div><label>One category per game</label><select id="esOneG" title="Yes: a person can enter only one category of a game, e.g. Singing Solo OR Group"><option value="1" ${s.one_per_game !== false ? "selected" : ""}>Yes</option><option value="0" ${s.one_per_game === false ? "selected" : ""}>No</option></select></div>
      <div><label>Stage change-over between performances (min)</label><input id="esGap" type="number" min="0" max="30" value="${s.stage_gap_min ?? 2}"></div>
      <div><label>Max different cultural events per person</label><input id="esMaxC" type="number" min="1" max="20" value="${s.max_culture_items ?? ""}" placeholder="no limit"></div>
      <div><label>Shown to residents</label><select id="esAct"><option value="1" ${s.active ? "selected" : ""}>Yes</option><option value="0" ${s.active ? "" : "selected"}>No (hidden)</option></select></div></div>
      <label style="margin-top:10px">Message to residents (timings, fee payment, contact)</label><textarea id="esInfo" rows="2" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(s.info || "")}</textarea>
      <label style="margin-top:10px">Message in ગુજરાતી</label><textarea id="esInfoGu" rows="2" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(s.info_gu || "")}</textarea>
      <label style="margin-top:10px">📝 Registration rules for every category of this event <span class="muted">(one per line – shown on each registration screen after the rules the app makes from your settings)</span></label><textarea id="esRR" rows="4" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(s.reg_rules || "")}</textarea>
      <label style="margin-top:10px">Registration rules in ગુજરાતી</label><textarea id="esRRGu" rows="4" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(s.reg_rules_gu || "")}</textarea>
      <div class="factions"><button class="btn" onclick="evSaveSeason()">Save</button></div></div>
    <div class="card"><h3>Venues & timings</h3><p class="help">Sessions one per line: <b>2027-01-23 07:00-12:00</b>. "Parallel" = tables / boards / courts used at the same time.</p>
      <table class="btable"><thead><tr><th>Venue</th><th>Parallel</th><th>Sessions</th><th></th></tr></thead><tbody>
      ${venues.map((v) => `<tr><td data-l="Venue"><input id="vn_${v.id}" value="${esc(v.name)}" style="min-width:200px"></td><td data-l="Parallel"><input id="vu_${v.id}" type="number" min="1" value="${v.units}" style="width:60px"></td>
        <td data-l="Sessions"><textarea id="vs_${v.id}" rows="${Math.max(2, (v.sessions || []).length)}" style="width:230px;font-family:monospace;font-size:12px">${(v.sessions || []).map((x) => `${x.date} ${x.start}-${x.end}`).join("\n")}</textarea></td>
        <td><button class="btn xs" onclick="evSaveVenue('${v.id}')">Save</button></td></tr>`).join("")}</tbody></table>
      <div class="row" style="margin-top:8px"><div><label>New venue</label><input id="nvn" placeholder="e.g. Second TT table"></div><button class="btn" onclick="evAddVenue()">➕ Add venue</button></div></div>
    ${evDatesCard()}
    ${evGroupsCard()}
    <div class="card"><div class="ghead"><h3>Games / categories (${items.length})</h3><button class="btn" onclick="evEditItem(null)">➕ Add game / category</button></div>
      <p class="help">Switch a game <b>On / Off</b> to show or hide it for residents (registrations are kept). Change the fee here – <b>0 = free</b> – and press ✓. Press <b>✏️ Edit</b> for all other settings.</p>
      <table class="btable"><thead><tr><th>On</th><th>Game</th><th>Who</th><th>Entry</th><th class="r">Max</th><th>Format</th><th>Time</th><th class="r">Fee ₹</th><th></th></tr></thead><tbody>
      ${items.map((i) => `<tr style="${i.active ? "" : "opacity:.55"}"><td data-l="On"><label class="sw"><input type="checkbox" ${i.active ? "checked" : ""} onchange="evQuick('${i.id}',{active:this.checked})"><span></span></label></td><td data-l="Game">${evLabel(i)}${(i.exclusive_ids || []).length ? `<br><small class="muted">⛔ not with ${(i.exclusive_ids || []).map((x) => esc(evItem(x)?.name || "?")).join(", ")}</small>` : ""}</td>
        <td data-l="Who">${evWho(i)}</td>
        <td data-l="Entry">${EV_MODE[i.team_mode]}${i.team_mode.endsWith("draw") ? ` (${i.team_size})` : i.team_mode === "group_self" ? ` (${i.group_min}–${i.group_max})` : ""}</td>
        <td class="r" data-l="Max">${i.max_entries}</td><td data-l="Format">${EV_FMT[i.format]}</td><td data-l="Time">${i.slot_min}+${i.gap_min} min · ${esc(evVenue(i.venue_id).name || "–")}</td>
        <td class="r" data-l="Fee" style="white-space:nowrap"><input id="qf_${i.id}" type="number" min="0" step="10" value="${Number(i.fee)}" style="width:70px"> <button class="btn xs s" title="Save fee" onclick="evQuickFee('${i.id}')">✓</button><br><small class="muted">${Number(i.fee) ? `per ${i.fee_per}` : Number(i.cash_fee) ? `₹${Number(i.cash_fee)} via captain` : "Free"}</small></td>
        <td><button class="btn xs" onclick="evEditItem('${i.id}')">✏️ Edit</button></td></tr>`).join("")}</tbody></table></div>` : ""}`;
};
async function evQuick(id, patch) { await q(sb.from("ev_items").update(patch).eq("id", id)); toast(patch.active === false ? "Switched off – hidden from residents" : patch.active ? "Switched on" : "Saved"); go("evItems"); }
async function evQuickFee(id) { const v = Number(document.getElementById("qf_" + id).value); if (!(v >= 0)) return toast("The fee cannot be negative – enter 0 for free.", "err"); await evQuick(id, { fee: v }); }
// ---- important dates (shown to residents in the "Dates" tab; ⭐ = big day with countdown)
function evDatesCard() {
  const ds = EVC.dates || [];
  const row = (d) => `<tr><td data-l="Date"><input type="date" id="dd_${d.id}" value="${d.on_date || ""}"></td><td data-l="To"><input type="date" id="de_${d.id}" value="${d.end_date || ""}"></td>
    <td data-l="Icon"><input id="di_${d.id}" value="${esc(d.icon || "📌")}" style="width:50px"></td><td data-l="Title"><input id="dt_${d.id}" value="${esc(d.title || "")}" style="min-width:180px"><input id="dg_${d.id}" value="${esc(d.title_gu || "")}" placeholder="ગુજરાતી" style="min-width:180px;margin-top:4px"></td>
    <td data-l="Time"><input id="dm_${d.id}" value="${esc(d.time_text || "")}" placeholder="e.g. 7 – 10 pm" style="min-width:130px"></td>
    <td data-l="Note"><input id="dn_${d.id}" value="${esc(d.note || "")}" style="min-width:180px"><input id="dq_${d.id}" value="${esc(d.note_gu || "")}" placeholder="ગુજરાતી" style="min-width:180px;margin-top:4px"></td>
    <td data-l="Big day"><input type="checkbox" id="dh_${d.id}" ${d.highlight ? "checked" : ""}></td>
    <td><button class="btn xs" onclick="evSaveDate('${d.id}')">Save</button> <button class="btn xs s" onclick="evDelDate('${d.id}')">✕</button></td></tr>`;
  return `<div class="card"><div class="ghead"><h3>🗓️ Important dates (${ds.length})</h3><button class="btn" onclick="evAddDate()">➕ Add date</button></div>
    <p class="help">Shown to all residents in the <b>Dates</b> tab, in date order. Tick <b>Big day</b> for the main event days – they get the countdown on top. Time is free text, e.g. <b>7:00 am – 12:00 noon</b>.</p>
    <div style="overflow-x:auto"><table class="btable"><thead><tr><th>Date</th><th>To (optional)</th><th>Icon</th><th>Title (EN / GU)</th><th>Time</th><th>Note (EN / GU)</th><th>Big day</th><th></th></tr></thead><tbody>${ds.map(row).join("")}</tbody></table></div></div>`;
}
// ---- age & gender groups (per event). A category can allow one or more groups; or be split into one category per group.
function evGroupsCard() {
  const gs = evGroupsOf(), others = EVC.seasons.filter((x) => x.id !== EVS.season && evGroupsOf(x.id).length);
  const used = (g) => EVC.items.filter((i) => (i.group_ids || []).includes(g.id)).length;
  const row = (g) => `<tr><td data-l="Name"><input id="gn_${g.id}" value="${esc(g.name)}" style="min-width:140px"><input id="gg_${g.id}" value="${esc(g.name_gu || "")}" placeholder="ગુજરાતી" style="min-width:140px;margin-top:4px"></td>
    <td data-l="Gender"><select id="gx_${g.id}">${[["any", "All"], ["male", "Boys / men"], ["female", "Girls / women"]].map(([a, b]) => `<option value="${a}" ${g.gender === a ? "selected" : ""}>${b}</option>`).join("")}</select></td>
    <td data-l="Age from"><input id="ga_${g.id}" type="number" min="0" max="120" value="${g.age_min ?? ""}" style="width:70px"></td><td data-l="Age to"><input id="gb_${g.id}" type="number" min="0" max="120" value="${g.age_max ?? ""}" style="width:70px"></td>
    <td data-l="Order"><input id="go_${g.id}" type="number" value="${g.sort}" style="width:60px"></td><td data-l="Used in">${used(g) ? `${used(g)} categories` : "–"}</td>
    <td><button class="btn xs" onclick="evSaveGroup('${g.id}')">Save</button> <button class="btn xs s" onclick="evDelGroup('${g.id}')">✕</button></td></tr>`;
  return `<div class="card"><div class="ghead"><h3>👥 Age & gender groups (${gs.length})</h3><div class="row" style="gap:6px">${others.length ? `<select id="gCopy"><option value="">Copy groups from…</option>${others.map((x) => `<option value="${x.id}">${esc(x.name)}</option>`).join("")}</select><button class="btn s" onclick="evCopyGroups()">Copy</button>` : ""}<button class="btn" onclick="evAddGroup()">➕ Add group</button></div></div>
    <p class="help">Make the combinations you want for this event, e.g. <b>Boys 8–14</b>, <b>Women 15+</b>, <b>Seniors 50+</b>, <b>Kids up to 12</b>. Then open a game below and tick the groups that may enter, or use <b>One category per group</b> to create a separate category (and winner) for each group. Leave age empty for no limit.</p>
    <div style="overflow-x:auto"><table class="btable"><thead><tr><th>Group name (EN / GU)</th><th>Gender</th><th>Age from</th><th>Age to</th><th>Order</th><th>Used in</th><th></th></tr></thead><tbody>${gs.map(row).join("") || `<tr><td colspan="7" class="muted">No groups yet.</td></tr>`}</tbody></table></div></div>`;
}
async function evSaveGroup(id) {
  const v = (k) => document.getElementById(k + "_" + id).value.trim(), n = (k) => (v(k) === "" ? null : Number(v(k)));
  if (!v("gn")) return toast("Please enter the group name to continue.", "err");
  if (n("ga") != null && n("gb") != null && n("ga") > n("gb")) return toast("'Age from' must be less than 'Age to'", "err");
  await q(sb.from("ev_groups").update({ name: v("gn"), name_gu: v("gg") || null, gender: v("gx"), age_min: n("ga"), age_max: n("gb"), sort: n("go") || 0 }).eq("id", id));
  toast("Saved"); go("evItems");
}
async function evAddGroup() { await q(sb.from("ev_groups").insert({ season_id: EVS.season, name: "New group", gender: "any", sort: 99 })); go("evItems"); }
async function evDelGroup(id) {
  const n = EVC.items.filter((i) => (i.group_ids || []).includes(id));
  if (!confirm(n.length ? `This group is used in ${n.length} categories. Remove it from them and delete?` : "Delete this group?")) return;
  for (const i of n) await q(sb.from("ev_items").update({ group_ids: i.group_ids.filter((x) => x !== id) }).eq("id", i.id));
  await q(sb.from("ev_groups").delete().eq("id", id)); go("evItems");
}
async function evCopyGroups() {
  const from = document.getElementById("gCopy").value; if (!from) return;
  const have = new Set(evGroupsOf().map((g) => g.name.toLowerCase()));
  const rows = evGroupsOf(from).filter((g) => !have.has(g.name.toLowerCase())).map(({ id, season_id, ...g }) => ({ ...g, season_id: EVS.season }));
  if (rows.length) await q(sb.from("ev_groups").insert(rows));
  toast(`${rows.length} groups copied`); go("evItems");
}
async function evSaveDate(id) {
  const v = (k) => document.getElementById(k + "_" + id).value.trim();
  if (!v("dd") || !v("dt")) return toast("Please enter the date and the title to continue.", "err");
  await q(sb.from("ev_dates").update({ on_date: v("dd"), end_date: v("de") || null, icon: v("di") || "📌", title: v("dt"), title_gu: v("dg") || null, time_text: v("dm") || null,
    note: v("dn") || null, note_gu: v("dq") || null, highlight: document.getElementById("dh_" + id).checked }).eq("id", id));
  toast("Saved"); go("evItems");
}
async function evAddDate() {
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  await q(sb.from("ev_dates").insert({ season_id: EVS.season, on_date: today, title: "New date", icon: "📌", sort: 99 })); go("evItems");
}
async function evDelDate(id) { if (!confirm("Delete this date?")) return; await q(sb.from("ev_dates").delete().eq("id", id)); go("evItems"); }
async function evNewSeason() {
  const name = prompt("Name of the new event (e.g. Diwali Rangoli 2027)"); if (!name) return;
  const s = await q(sb.from("ev_seasons").insert({ name, reg_open: false }).select().single()); EVS.season = s.id; go("evItems");
}
async function evSaveSeason() {
  const v = (k) => document.getElementById(k).value, c = v("esClose");
  await q(sb.from("ev_seasons").update({ name: v("esName").trim(), reg_open: v("esOpen") === "1", active: v("esAct") === "1", info: v("esInfo").trim() || null, name_gu: v("esNameGu").trim() || null, info_gu: v("esInfoGu").trim() || null,
    reg_close_at: c ? new Date(c + ":00+05:30").toISOString() : null, one_per_game: v("esOneG") !== "0", stage_gap_min: Math.max(0, Math.min(30, Number(v("esGap")) || 0)), max_culture_items: v("esMaxC") === "" ? null : Number(v("esMaxC")),
    details_by: v("esDet") || null, reg_rules: v("esRR").trim() || null, reg_rules_gu: v("esRRGu").trim() || null }).eq("id", EVS.season));
  toast("Saved"); go("evItems");
}
function parseSessions(txt) {
  const out = [];
  for (const line of txt.split(/\n/).map((x) => x.trim()).filter(Boolean)) {
    const mm = /^(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})\s*-\s*(\d{1,2}:\d{2})$/.exec(line);
    if (!mm) { toast("Wrong session line: " + line, "err"); return null; }
    const pad = (t) => t.padStart(5, "0"); out.push({ date: mm[1], start: pad(mm[2]), end: pad(mm[3]) });
  }
  return out;
}
async function evSaveVenue(id) {
  const ss = parseSessions(document.getElementById("vs_" + id).value); if (!ss) return;
  await q(sb.from("ev_venues").update({ name: document.getElementById("vn_" + id).value.trim(), units: Number(document.getElementById("vu_" + id).value) || 1, sessions: ss }).eq("id", id));
  toast("Saved"); EVC = null;
}
async function evAddVenue() {
  const n = document.getElementById("nvn").value.trim(); if (!n) return;
  const first = EVC.venues.find((v) => v.season_id === EVS.season);
  await q(sb.from("ev_venues").insert({ season_id: EVS.season, name: n, units: 1, sessions: first?.sessions || [], sort: 99 })); go("evItems");
}
function evEditItem(id) {
  const i = id ? evItem(id) : { kind: EVC.items.find((x) => x.season_id === EVS.season)?.kind || "sport", game: "", name: "", icon: "🏅", team_mode: "solo", team_size: 1, group_min: 1, group_max: 1, gender: "any",
    fee: 0, fee_per: "person", max_entries: 16, slot_min: 15, gap_min: 5, format: "knockout", group_size: 3, rounds: 4, venue_id: null, rules: "", perf_fields: [], sort: 100, active: true };
  const sel = (k, opts, v) => `<select id="ei_${k}">${opts.map(([a, b]) => `<option value="${a}" ${String(v) === String(a) ? "selected" : ""}>${b}</option>`).join("")}</select>`;
  const inp = (k, v, t = "text", w) => `<input id="ei_${k}" type="${t}" value="${esc(v ?? "")}" ${w ? `style="width:${w}"` : ""}>`;
  modal(`<h2>${id ? "Edit" : "New"} game / category</h2><div class="fgrid">
      <div><label>Sport or culture</label>${sel("kind", [["sport", "🏅 Sport"], ["culture", "🎭 Culture"]], i.kind)}</div>
      <div><label>Game</label>${inp("game", i.game)}</div><div><label>Category</label>${inp("name", i.name)}</div><div><label>Icon</label>${inp("icon", i.icon, "text", "60px")}</div>
      <div><label>Game (ગુજરાતી)</label>${inp("game_gu", i.game_gu)}</div><div><label>Category (ગુજરાતી)</label>${inp("name_gu", i.name_gu)}</div>
      <div><label>How people enter</label>${sel("team_mode", Object.entries(EV_MODE), i.team_mode)}</div>
      <div><label>Team / pair size (draw)</label>${inp("team_size", i.team_size, "number")}</div>
      <div><label>Group: min members</label>${inp("group_min", i.group_min, "number")}</div><div><label>Group: max members</label>${inp("group_max", i.group_max, "number")}</div>
      <div><label>Gender (simple limit)</label>${sel("gender", [["any", "All"], ["male", "Boys / men"], ["female", "Girls / women"]], i.gender)}</div>
      <div><label>Age from</label>${inp("age_min", i.age_min, "number")}</div><div><label>Age up to</label>${inp("age_max", i.age_max, "number")}</div>
      <div><label>Fee ₹</label>${inp("fee", i.fee, "number")}</div><div><label>Fee per</label>${sel("fee_per", [["person", "Person"], ["entry", "Entry / group"]], i.fee_per)}</div>
      <div><label>Fee collected by captain (₹ per player, not in app)</label>${inp("cash_fee", i.cash_fee ?? "", "number")}</div>
      <div><label>Max entries (persons; groups for own-group)</label>${inp("max_entries", i.max_entries, "number")}</div>
      <div><label>Format</label>${sel("format", Object.entries(EV_FMT), i.format)}</div><div><label>Group size (groups format)</label>${inp("group_size", i.group_size, "number")}</div>
      <div><label>Swiss rounds</label>${inp("rounds", i.rounds, "number")}</div>
      <div><label>Match / performance minutes</label>${inp("slot_min", i.slot_min, "number")}</div><div><label>Change-over / set-up minutes</label>${inp("gap_min", i.gap_min, "number")}</div>
      <div><label>Venue</label>${sel("venue_id", [["", "–"], ...EVC.venues.filter((v) => v.season_id === EVS.season).map((v) => [v.id, v.name])], i.venue_id || "")}</div>
      <div><label>Same person in more than one entry</label>${sel("multi_entry", [["false", "No – one entry per person"], ["true", "Yes – allowed"]], !!i.multi_entry)}</div>
      <div><label>Order</label>${inp("sort", i.sort, "number")}</div><div><label>Shown</label>${sel("active", [["true", "Yes"], ["false", "No"]], i.active)}</div></div>
    ${evGroupsOf().length ? `<label style="margin-top:10px">👥 Age & gender groups allowed <span class="muted">(optional – if ticked, each person must fit one of them)</span></label>
      <div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px">${evGroupsOf().map((g) => `<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" class="eiG" value="${g.id}" ${(i.group_ids || []).includes(g.id) ? "checked" : ""}> ${esc(g.name)} <small class="muted">${evGroupTxt(g)}</small></label>`).join("")}</div>
      <p class="help">Tip: tick several groups and press <b>One category per group</b> to create e.g. Carrom – Boys 8–14, Carrom – Girls 8–14, Carrom – Women 15+, each with its own entries, draw and winner.</p>` : ""}
    ${(() => { const others = evItemsOf().filter((o) => o.id !== id); return others.length ? `<label style="margin-top:10px">⛔ People in this category cannot also enter <span class="muted">(applies both ways)</span></label>
      <div style="display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:4px">${others.map((o) => `<label style="display:flex;gap:6px;align-items:center;font-weight:500"><input type="checkbox" class="eiX" value="${o.id}" ${(i.exclusive_ids || []).includes(o.id) || (id && (o.exclusive_ids || []).includes(id)) ? "checked" : ""}> ${esc(o.game)} – ${esc(o.name)}</label>`).join("")}</div>` : ""; })()}
    <label style="margin-top:10px">📝 Extra registration rules for this category <span class="muted">(one per line; age, fee, teams, one-entry and similar rules are added by the app from the settings above)</span></label><textarea id="ei_reg_rules" rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(i.reg_rules || "")}</textarea>
    <label style="margin-top:10px">Extra registration rules in ગુજરાતી</label><textarea id="ei_reg_rules_gu" rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(i.reg_rules_gu || "")}</textarea>
    <label style="margin-top:10px">Game rules shown to residents</label><textarea id="ei_rules" rows="4" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(i.rules || "")}</textarea>
    <label style="margin-top:10px">Rules in ગુજરાતી</label><textarea id="ei_rules_gu" rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc(i.rules_gu || "")}</textarea>
    <label style="margin-top:10px">Details asked later (one per line, e.g. Song name)</label><textarea id="ei_perf" rows="3" style="width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:8px">${esc((i.perf_fields || []).join("\n"))}</textarea>
    <div class="factions">${id ? `<button class="btn d" onclick="evDelItem('${id}')">Delete</button>` : ""}<span style="flex:1"></span><button class="btn s" onclick="closeModal()">Cancel</button>${id ? `<button class="btn s" onclick="closeModal();scCfg('${id}')">🥇 Scoring rules</button>` : ""}${evGroupsOf().length ? `<button class="btn s" onclick="evSplitItem(${id ? `'${id}'` : "null"})">👥 One category per group</button>` : ""}<button class="btn" onclick="evSaveItem(${id ? `'${id}'` : "null"})">Save</button></div>`);
}
function evItemRow() {
  const v = (k) => document.getElementById("ei_" + k).value, n = (k) => (v(k) === "" ? null : Number(v(k)));
  const row = { season_id: EVS.season, kind: v("kind"), game: v("game").trim(), name: v("name").trim(), icon: v("icon").trim() || "🏅", team_mode: v("team_mode"), team_size: n("team_size") || 1,
    group_min: n("group_min") || 1, group_max: n("group_max") || 1, gender: v("gender"), age_min: n("age_min"), age_max: n("age_max"), fee: n("fee") || 0, fee_per: v("fee_per"), cash_fee: n("cash_fee") || null,
    max_entries: n("max_entries") || 1, format: v("format"), group_size: n("group_size") || 3, rounds: n("rounds") || 1, slot_min: n("slot_min") || 1, gap_min: n("gap_min") ?? 0,
    reg_rules: v("reg_rules").trim() || null, reg_rules_gu: v("reg_rules_gu").trim() || null,
    venue_id: v("venue_id") || null, multi_entry: v("multi_entry") === "true", sort: n("sort") || 0, active: v("active") === "true", rules: v("rules").trim() || null,
    perf_fields: v("perf").split("\n").map((x) => x.trim()).filter(Boolean),
    game_gu: v("game_gu").trim() || null, name_gu: v("name_gu").trim() || null, rules_gu: v("rules_gu").trim() || null,
    group_ids: [...document.querySelectorAll(".eiG")].filter((x) => x.checked).map((x) => x.value),
    exclusive_ids: [...document.querySelectorAll(".eiX")].filter((x) => x.checked).map((x) => x.value) };
  return row;
}
async function evSaveItem(id) {
  const row = evItemRow(); if (!row.game || !row.name) return toast("Please enter the game and the category name to continue.", "err");
  const saved = id ? await q(sb.from("ev_items").update(row).eq("id", id).select().single()) : await q(sb.from("ev_items").insert(row).select().single());
  // keep "cannot also enter" the same in both directions
  for (const o of evItemsOf().filter((o) => o.id !== saved.id)) {
    const want = row.exclusive_ids.includes(o.id), has = (o.exclusive_ids || []).includes(saved.id);
    if (want !== has) await q(sb.from("ev_items").update({ exclusive_ids: want ? [...(o.exclusive_ids || []), saved.id] : o.exclusive_ids.filter((x) => x !== saved.id) }).eq("id", o.id));
  }
  closeModal(); toast("Saved"); go("evItems");
}
// one category per ticked group: the first group keeps this category, the others become copies
async function evSplitItem(id) {
  const row = evItemRow(), gs = evGroupsOf().filter((g) => row.group_ids.includes(g.id));
  if (!row.game) return toast("Please enter the game name to continue.", "err");
  if (gs.length < 2) return toast("Please tick at least two groups first.", "err");
  if (!confirm(`Create ${gs.length} separate categories of ${row.game}: ${gs.map((g) => g.name).join(", ")}?`)) return;
  const make = (g) => ({ ...row, name: g.name, name_gu: g.name_gu || null, group_ids: [g.id], gender: "any", age_min: null, age_max: null });
  if (id) await q(sb.from("ev_items").update(make(gs[0])).eq("id", id)); else await q(sb.from("ev_items").insert(make(gs[0])));
  await q(sb.from("ev_items").insert(gs.slice(1).map(make)));
  closeModal(); toast(`${gs.length} categories ready – check their limits and fees`); go("evItems");
}
async function evDelItem(id) {
  if (!confirm("Delete this game with all its registrations, teams and fixtures?")) return;
  await q(sb.from("ev_items").delete().eq("id", id)); closeModal(); go("evItems");
}

// =====================================================================
// 📝 Registrations
// =====================================================================
async function evRegsData(itemIds) {
  if (!itemIds.length) return [];
  return (await Promise.all(chunkE(itemIds, 80).map((c) => q(sb.from("ev_regs").select(`*, ev_people(${PH_COLS.ev_people})`).in("item_id", c).order("created_at")).then(phMask)))).flat();
}
const chunkE = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
// game-wise tiles: one tile per category with entries, persons and places; tap a tile to see only that category
function evRegTiles(items, regs) {
  items = items.filter((i) => i.active);           // switched-off games are not shown
  const live = regs.filter((r) => r.status !== "cancelled"), games = [...new Set(items.map((i) => i.game))];
  if (!items.length) return "";
  return `<div class="card"><div class="ghead"><h3>📊 Registrations by game</h3>${EVS.item ? `<button class="btn s xs" onclick="EVS.item='';go('evRegs')">Show all games</button>` : ""}</div>
    ${games.map((g) => { const its = items.filter((i) => i.game === g), rs = live.filter((r) => its.some((i) => i.id === r.item_id));
      const ppl = rs.reduce((a, r) => a + r.ev_people.length, 0);
      return `<div class="gtile"><div class="gt-h"><span>${its[0].icon || ""} <b>${esc(g)}</b></span><span class="muted">${rs.length} entries · ${ppl} persons</span></div><div class="gt-row">
        ${its.map((i) => { const r = live.filter((x) => x.item_id === i.id), conf = r.filter((x) => x.status === "confirmed"), wait = r.length - conf.length,
            p = r.reduce((a, x) => a + x.ev_people.length, 0), taken = i.team_mode === "group_self" ? conf.length : conf.reduce((a, x) => a + x.ev_people.length, 0), pct = Math.min(100, Math.round((taken / Math.max(1, i.max_entries)) * 100));
          return `<button class="ctile ${EVS.item === i.id ? "on" : ""} ${i.active ? "" : "off"}" onclick="EVS.item='${i.id}';go('evRegs')">
            <div class="ct-n">${esc(i.name)}${i.active ? "" : " · off"}</div><div class="ct-v">${r.length}</div><div class="ct-l">${i.team_mode === "group_self" ? "entries" : "players"}${i.team_mode === "group_self" ? ` · ${p} persons` : ""}</div>
            <div class="bar" style="margin:6px 0 4px;min-width:0"><i style="width:${pct}%"></i></div><div class="ct-l">${taken} / ${i.max_entries} places${wait ? ` · <b style="color:var(--amber)">${wait} waiting</b>` : ""}</div></button>`; }).join("")}</div></div>`; }).join("")}</div>`;
}
// cultural program time from live registrations: confirmed entries × minutes per performance + change-over between them,
// compared with the stage session time of the venue(s)
const evHm = (t) => { const [h, mi] = String(t || "0:0").split(":").map(Number); return h * 60 + (mi || 0); };
const minTxt = (n) => (n >= 60 ? `${Math.floor(n / 60)} h ${n % 60 ? (n % 60) + " min" : ""}` : `${n} min`).trim();
function evCultTime(items, regs) {
  const cult = items.filter((i) => i.active && i.kind === "culture"); if (!cult.length) return "";
  const s = EVC.seasons.find((x) => x.id === EVS.season) || {}, gap = Number(s.stage_gap_min ?? 2);
  const live = regs.filter((r) => r.status !== "cancelled");
  const rows = cult.map((i) => { const c = live.filter((r) => r.item_id === i.id && r.status === "confirmed").length, w = live.filter((r) => r.item_id === i.id && r.status === "waitlist").length;
    return { i, c, w, slot: Number(i.slot_min) || 0, max: Number(i.max_entries) || 0 }; });
  const n = rows.reduce((a, x) => a + x.c, 0), perf = rows.reduce((a, x) => a + x.c * x.slot, 0), total = perf + Math.max(0, n - 1) * gap;
  const nW = rows.reduce((a, x) => a + x.w, 0), withW = total + rows.reduce((a, x) => a + x.w * (x.slot + gap), 0);
  const nMax = rows.reduce((a, x) => a + x.max, 0), full = rows.reduce((a, x) => a + x.max * x.slot, 0) + Math.max(0, nMax - 1) * gap;
  const vids = [...new Set(cult.map((i) => i.venue_id).filter(Boolean))];
  const sess = EVC.venues.filter((v) => vids.includes(v.id)).flatMap((v) => v.sessions || []);
  const avail = sess.reduce((a, x) => a + Math.max(0, evHm(x.end) - evHm(x.start)), 0), left = avail - total, pct = avail ? Math.min(100, Math.round((total / avail) * 100)) : 0;
  const when = sess.map((x) => `${x.date ? fmtDate(x.date) + " " : ""}${x.start}–${x.end}`).join(", ");
  return `<div class="card"><div class="ghead"><h3>🎭 Cultural program time (live)</h3><span class="muted">${minTxt(gap)} change-over between performances</span></div>
    <div class="kpis"><div class="kpi"><div class="v">${minTxt(total)}</div><div class="l">Needed now · ${n} performance${n === 1 ? "" : "s"}</div></div>
      <div class="kpi"><div class="v">${avail ? minTxt(avail) : "–"}</div><div class="l">Stage time${when ? " · " + esc(when) : ""}</div></div>
      <div class="kpi ${!avail ? "" : left < 0 ? "kr" : left < 15 ? "ka" : "kg"}"><div class="v">${avail ? (left < 0 ? "−" + minTxt(-left) : minTxt(left)) : "–"}</div><div class="l">${left < 0 ? "Over the stage time" : "Still free"}</div></div>
      <div class="kpi"><div class="v">${minTxt(full)}</div><div class="l">If every place is filled (${nMax})</div></div></div>
    ${avail ? `<div class="bar" style="margin:4px 0 10px"><i style="width:${pct}%;${left < 0 ? "background:var(--red)" : ""}"></i></div>` : ""}
    ${nW ? `<p class="muted" style="margin:0 0 8px">With the ${nW} waiting entr${nW === 1 ? "y" : "ies"} it would be ${minTxt(withW)}.</p>` : ""}
    ${evSlotTips(rows, avail ? left : null, gap)}
    <details><summary style="cursor:pointer;font-weight:700;padding:4px 0">Breakdown by category</summary><div style="overflow-x:auto"><table class="cmin"><thead><tr><th>Category</th><th class="r">Entries</th><th class="r">Min</th><th class="r">Total</th></tr></thead><tbody>
      ${rows.map((x) => `<tr><td>${x.i.icon || ""} ${esc(x.i.game)} – ${esc(x.i.name)}</td><td class="r">${x.c}/${x.max}${x.w ? ` <span class="muted">+${x.w} waiting</span>` : ""}</td><td class="r">${x.slot}</td><td class="r"><b>${x.c * x.slot}</b></td></tr>`).join("")}
      <tr><td>Change-over (${Math.max(0, n - 1)} × ${gap} min)</td><td></td><td></td><td class="r"><b>${Math.max(0, n - 1) * gap}</b></td></tr>
      <tr><td><b>Total</b></td><td class="r"><b>${n}</b></td><td></td><td class="r"><b>${total}</b></td></tr></tbody></table></div></details></div>`;
}
// busy categories (waiting list) can get more places from the time left by quiet ones
function evSlotTips(rows, left, gap) {
  const busy = rows.filter((x) => x.w > 0), quiet = rows.filter((x) => x.max > 0 && x.c < x.max / 2);
  if (!busy.length && !quiet.length) return "";
  let spare = left ?? 0;
  const tips = busy.map((x) => { const per = x.slot + gap, fit = left == null ? x.w : Math.max(0, Math.min(x.w, Math.floor(spare / Math.max(1, per)))); spare -= fit * per;
    return `<div class="tiprow"><span>${x.i.icon || ""} <b>${esc(x.i.game)} – ${esc(x.i.name)}</b> is full (${x.c}/${x.max}) with <b>${x.w} waiting</b>.
      ${fit ? `Time is free for ${fit} more (${fit * per} min).` : `<span style="color:var(--red)">No free stage time left.</span>`}</span>
      <span class="tipb">${fit ? `<button class="btn xs" onclick="evOpenSlots('${x.i.id}', ${fit})">➕ Open ${fit} place${fit === 1 ? "" : "s"}</button>` : ""}<button class="btn s xs" onclick="evOpenSlots('${x.i.id}', 1)">➕ 1</button></span></div>`; }).join("");
  return `<div class="tipbox"><b>💡 Move places to the busy events</b>
    ${quiet.length ? `<p class="muted" style="margin:4px 0 8px">Few entries so far: ${quiet.map((x) => `${esc(x.i.game)} – ${esc(x.i.name)} (${x.c}/${x.max})`).join(", ")}. Their unused time can go to the events below.</p>` : ""}
    ${tips || `<p class="muted" style="margin:4px 0 0">No waiting list yet. When an event fills up, residents still register on the waiting list and are confirmed automatically, oldest first, as soon as you open more places here.</p>`}</div>`;
}
async function evOpenSlots(id, n) {
  const i = EVC.items.find((x) => x.id === id); if (!i || !(n > 0)) return;
  if (!confirm(`Open ${n} more place${n === 1 ? "" : "s"} in ${i.game} – ${i.name}? (${i.max_entries} → ${i.max_entries + n}) Waiting entries are confirmed automatically, oldest first.`)) return;
  await q(sb.from("ev_items").update({ max_entries: i.max_entries + n }).eq("id", id));
  toast(`${i.game} – ${i.name}: now ${i.max_entries + n} places. Waiting entries confirmed.`); go("evRegs");
}
VIEWS.evRegs = async (m) => {
  await evLoad(true);
  const items = evItemsOf(), ids = items.map((i) => i.id);
  const [all, profs] = await Promise.all([evRegsData(ids), q(sb.from("ev_profiles").select(PH_COLS.ev_profiles)).then(phMask)]);
  const regs = EVS.item ? all.filter((r) => r.item_id === EVS.item) : all;
  const prof = Object.fromEntries(profs.map((p) => [p.user_id, p]));
  const qq = EVS.q.toLowerCase();
  const rows = regs.filter((r) => (!EVS.status || r.status === EVS.status) && (!EVS.block || r.ev_people.some((p) => p.block === EVS.block))
    && (!qq || JSON.stringify(r.ev_people).toLowerCase().includes(qq) || (r.entry_name || "").toLowerCase().includes(qq)));
  const persons = rows.reduce((a, r) => a + r.ev_people.length, 0), due = rows.filter((r) => r.status === "confirmed").reduce((a, r) => a + Number(r.fee_due), 0),
        paid = rows.filter((r) => r.status === "confirmed" && r.paid).reduce((a, r) => a + Number(r.fee_due), 0);
  window._evRegs = { rows, prof };
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}
      <div><label>Game</label><select onchange="EVS.item=this.value;go('evRegs')"><option value="">All</option>${items.map((i) => `<option value="${i.id}" ${EVS.item === i.id ? "selected" : ""}>${i.icon} ${esc(i.game)} – ${esc(i.name)}</option>`).join("")}</select></div>
      <div><label>Status</label><select onchange="EVS.status=this.value;go('evRegs')"><option value="">All</option>${Object.entries(EV_ST).map(([k, [l]]) => `<option value="${k}" ${EVS.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <div><label>Block</label><select onchange="EVS.block=this.value;go('evRegs')"><option value="">All</option>${"ABCDEFGHI".split("").map((b) => `<option ${EVS.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>Search</label><input value="${esc(EVS.q)}" placeholder="name / last 4 digits of mobile" onchange="EVS.q=this.value;go('evRegs')"></div>
      <span style="flex:1"></span><button class="btn s" onclick="evExportRegs()">⬇️ Excel</button></div></div>
    ${evCultTime(items, all)}
    ${evRegTiles(items, all)}
    <div class="kpis"><div class="kpi"><div class="v">${rows.length}</div><div class="l">Registrations</div></div><div class="kpi"><div class="v">${persons}</div><div class="l">Persons</div></div>
      <div class="kpi"><div class="v">₹${due}</div><div class="l">Fee due (confirmed)</div></div><div class="kpi ${paid < due ? "ka" : "kg"}"><div class="v">₹${paid}</div><div class="l">Fee received</div></div></div>
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Game</th><th>Entry / persons</th><th>Booked by</th><th>Status</th><th class="r">Fee</th><th>Details</th><th></th></tr></thead><tbody>
      ${rows.map((r) => { const i = evItem(r.item_id), b = prof[r.user_id];
        return `<tr><td data-l="Game">${evLabel(i)}<br><small class="muted">${fmtDateTime(r.created_at)}</small></td>
        <td data-l="Persons">${r.entry_name ? `<b>${esc(r.entry_name)}</b><br>` : ""}${r.ev_people.sort((a, z) => a.sort - z.sort).map((p) => `${esc(p.name)} <small class="muted">${p.age}${p.gender} · ${esc(p.block)}${p.flat ? "-" + esc(p.flat) : ""} · ${esc(p.mobile || "parent " + (p.parent_mobile || ""))}${p.mobile ? phShow("ev_person", p.id, p.name, "events") : p.parent_mobile ? phShow("ev_parent", p.id, p.name, "events") : ""}</small>${p.captain_wish ? " ⭐" : ""}`).join("<br>")}</td>
        <td data-l="Booked by"><small>${esc(b?.name || "")}<br>${esc(b?.mobile || "")}${b?.mobile ? phShow("ev_profile", b.user_id, b.name, "events") : ""} ${b ? `· ${esc(b.block)}-${esc(b.flat)}` : ""}</small></td>
        <td data-l="Status"><span class="chip ${EV_ST[r.status][1]}">${EV_ST[r.status][0]}</span></td>
        <td class="r" data-l="Fee">${Number(r.fee_due) ? `₹${Number(r.fee_due)} ${r.status === "confirmed" ? `<label style="display:inline-flex;gap:4px;color:var(--text)"><input type="checkbox" ${r.paid ? "checked" : ""} onchange="evPaid('${r.id}',this.checked)"> paid</label>` : ""}` : "–"}</td>
        <td data-l="Details" style="font-size:12px">${Object.entries(r.perf || {}).filter(([, v]) => v).map(([k, v]) => `<b>${esc(k)}:</b> ${esc(v)}`).join("<br>") || '<span class="muted">–</span>'}</td>
        <td>${r.status !== "cancelled" ? `<button class="btn s xs" onclick="evCancelReg('${r.id}')">Cancel</button>` : ""}${r.status === "waitlist" ? ` <button class="btn xs" onclick="evConfirm('${r.id}')">Confirm</button>` : ""}</td></tr>`; }).join("")}</tbody></table>`
      : `<div class="empty">No registrations here yet. Share the registration link: <b>${location.origin}${location.pathname.replace(/admin\.html$/, "")}events.html</b></div>`}</div>`;
};
// =====================================================================
// 💳 Payments (UPI) – resident submits reference no. / screenshot, committee confirms within 48 h
// =====================================================================
let EVP = { status: "submitted" };
VIEWS.evPay = async (m) => {
  await evLoad(true);
  const [pays, profs] = await Promise.all([q(sb.from("ev_payments").select("*").order("submitted_at", { ascending: EVP.status === "submitted" })), q(sb.from("ev_profiles").select(PH_COLS.ev_profiles)).then(phMask)]);
  const prof = Object.fromEntries(profs.map((p) => [p.user_id, p])), regIds = [...new Set(pays.flatMap((y) => y.reg_ids))];
  const regs = regIds.length ? (await Promise.all(chunkE(regIds, 80).map((c) => q(sb.from("ev_regs").select("id, item_id, entry_name, fee_due, ev_people(name, sort)").in("id", c))))).flat() : [];
  const reg = Object.fromEntries(regs.map((r) => [r.id, r])), now = Date.now(), H = (y) => (now - new Date(y.submitted_at)) / 36e5;
  const wait = pays.filter((y) => y.status === "submitted"), late = wait.filter((y) => H(y) > 48), conf = pays.filter((y) => y.status === "confirmed");
  const rows = pays.filter((y) => !EVP.status || y.status === EVP.status);
  m.innerHTML = `<div class="kpis"><div class="kpi ${wait.length ? "ka" : ""}"><div class="v">${wait.length}</div><div class="l">Waiting to check · ₹${wait.reduce((a, y) => a + Number(y.amount), 0)}</div></div>
      <div class="kpi ${late.length ? "kr" : "kg"}"><div class="v">${late.length}</div><div class="l">Older than 48 hours</div></div>
      <div class="kpi kg"><div class="v">₹${conf.reduce((a, y) => a + Number(y.amount), 0)}</div><div class="l">Confirmed (${conf.length})</div></div></div>
    <div class="card"><div class="row"><div><label>Show</label><select onchange="EVP.status=this.value;go('evPay')">${[["submitted", "Waiting to check"], ["confirmed", "Confirmed"], ["rejected", "Rejected"], ["", "All"]].map(([k, l]) => `<option value="${k}" ${EVP.status === k ? "selected" : ""}>${l}</option>`).join("")}</select></div>
      <span style="flex:1"></span><div class="help" style="max-width:520px">Check each payment in the society bank account (GSC Bank statement / UPI app) by amount and reference no., then <b>Confirm</b>. Residents were told it is confirmed within <b>48 hours</b>.</div></div></div>
    ${await payCfgCard('evPay')}
    <div class="card">${rows.length ? `<table class="btable"><thead><tr><th>Sent</th><th>Resident</th><th class="r">Amount</th><th>Reference</th><th>Screenshot</th><th>Entries</th><th></th></tr></thead><tbody>
      ${rows.map((y) => { const b = prof[y.user_id] || {}, h = H(y);
        return `<tr><td data-l="Sent">${fmtDateTime(y.submitted_at)}<br>${y.status === "submitted" ? `<span class="chip ${h > 48 ? "missed" : h > 24 ? "due" : ""}">${h < 1 ? "just now" : Math.floor(h) + " h ago"}${h > 48 ? " · late" : ""}</span>` : `<span class="chip ${y.status === "confirmed" ? "ok" : "missed"}">${y.status}</span>${y.note ? `<br><small>${esc(y.note)}</small>` : ""}`}</td>
          <td data-l="Resident"><b>${esc(b.name || "?")}</b><br><small>${esc(b.block || "")}-${esc(b.flat || "")} · ${esc(b.mobile || "")}${b.mobile ? phShow("ev_profile", b.user_id, b.name, "events") : ""}</small></td>
          <td class="r" data-l="Amount"><b>₹${Number(y.amount)}</b></td><td data-l="Reference" style="font-family:monospace">${esc(y.ref || "–")}</td>
          <td data-l="Screenshot">${y.proof_path ? `<button class="btn s xs" onclick="evShowProof('${esc(y.proof_path)}')">🖼️ View</button>` : "–"}</td>
          <td data-l="Entries" style="font-size:12px">${y.reg_ids.map((id) => { const r = reg[id]; if (!r) return "?"; return `${evLabel(evItem(r.item_id))} · ${esc(r.entry_name || (r.ev_people || []).sort((a, z) => a.sort - z.sort).map((p) => p.name).join(", "))} · ₹${Number(r.fee_due)}`; }).join("<br>")}</td>
          <td>${y.status === "submitted" ? `<button class="btn xs" onclick="evPayDecide('${y.id}',true)">✅ Confirm</button> <button class="btn s xs" onclick="evPayDecide('${y.id}',false)">✕ Reject</button>` : ""}</td></tr>`; }).join("")}</tbody></table>`
      : `<div class="empty">${EVP.status === "submitted" ? "No payments waiting. 🎉" : "Nothing here."}</div>`}</div>`;
};
async function evPayDecide(id, ok) {
  let note = null;
  if (!ok) { note = prompt("Reason for rejecting (the resident will see this), e.g. Amount not received in bank account"); if (!note) return; }
  else if (!confirm("Confirm this payment? The entries will be marked paid.")) return;
  await q(sb.rpc("ev_pay_decide", { p_pay: id, p_ok: ok, p_note: note })); toast(ok ? "Payment confirmed" : "Payment rejected"); go("evPay");
}
async function evShowProof(path) {
  const { data, error } = await sb.storage.from("ev-pay").createSignedUrl(path, 900);
  if (error) return toast(error.message, "err"); window.open(data.signedUrl, "_blank");
}
// ---- society UPI details (one setting for Events and Meal Pass) ----
async function payCfgCard(back) {
  const [c, cfgLog] = await Promise.all([sb.from("pay_config").select("*").maybeSingle().then((r) => r.data || {}), sb.from("ev_pay_cfg_log").select("*").order("changed_at", { ascending: false }).limit(10).then((r) => r.data || [])]);
  const sup = !!MYROLE?.is_super, dis = sup ? "" : "disabled";
  return `<div class="card"><h3>🔒 UPI details shown to residents (all modules)</h3>
      <p class="help">${sup ? "Only the super admin can change these. Every change is recorded below." : "Only the super admin can change the UPI ID or payee name."} Residents see the payee name and are told not to pay if their UPI app shows a different name.</p><div class="fgrid">
      <div><label>UPI ID</label><input id="pyU" value="${esc(c.pay_upi || "")}" placeholder="name@bank" ${dis}></div><div><label>Payee name</label><input id="pyN" value="${esc(c.pay_name || "")}" ${dis}></div>
      <div style="grid-column:span 2"><label>Line under the QR</label><input id="pyT" value="${esc(c.pay_note || "")}"></div></div>
      <div class="factions"><button class="btn" onclick="savePayCfg('${back}')">Save</button></div>
      ${cfgLog.length ? `<details style="margin-top:10px"><summary style="cursor:pointer;font-weight:700">Change history (${cfgLog.length})</summary><table class="btable" style="margin-top:6px"><thead><tr><th>When</th><th>UPI ID</th><th>Payee name</th></tr></thead><tbody>
        ${cfgLog.map((l) => `<tr><td>${fmtDateTime(l.changed_at)}</td><td>${esc(l.old_upi || "–")} → <b>${esc(l.new_upi || "–")}</b></td><td>${esc(l.old_name || "–")} → <b>${esc(l.new_name || "–")}</b></td></tr>`).join("")}</tbody></table></details>` : ""}</div>`;
}
async function savePayCfg(back) {
  const v = (k) => document.getElementById(k).value.trim();
  const row = { pay_note: v("pyT") || null };
  if (MYROLE?.is_super) {
    if (v("pyU") && !/^[A-Za-z0-9._-]{2,64}@[A-Za-z]{2,32}$/.test(v("pyU"))) return toast("The UPI ID looks wrong. It should look like name@bank, for example serenity@okhdfc.", "err");
    if (/[<>"'`\\]/.test(v("pyN"))) return toast("Payee name has characters that are not allowed", "err");
    const cur = (await sb.from("pay_config").select("*").maybeSingle()).data || {};
    if ((v("pyU") || null) !== (cur.pay_upi || null) && !confirm(`Change the UPI ID residents pay to?\n\n${cur.pay_upi || "–"}  →  ${v("pyU") || "–"}\n\nMake sure this is the society's own bank account.`)) return;
    Object.assign(row, { pay_upi: v("pyU") || null, pay_name: v("pyN") || null });
  }
  await q(sb.from("pay_config").update(row).eq("id", 1));
  toast("Saved"); go(back);
}
async function evPaid(id, paid) { await q(sb.from("ev_regs").update({ paid }).eq("id", id)); toast(paid ? "Marked paid" : "Marked unpaid"); }
async function evCancelReg(id) { if (!confirm("Cancel this registration? The first waitlisted entry moves up.")) return; await q(sb.rpc("ev_cancel", { p_reg: id })); go("evRegs"); }
async function evConfirm(id) { await q(sb.from("ev_regs").update({ status: "confirmed" }).eq("id", id)); go("evRegs"); }
async function evExportRegs() {
  const { rows, prof } = window._evRegs; await loadXlsx();
  const out = [["Game", "Category", "Status", "Entry / group name", "Person", "Age", "Gender", "Block", "Flat", "Mobile", "Parent mobile", "Captain wish", "Fee due", "Paid", "Booked by", "Booker mobile", "Details", "Registered at"]];
  rows.forEach((r) => { const i = evItem(r.item_id), b = prof[r.user_id] || {};
    r.ev_people.forEach((p) => out.push([i.game, i.name, r.status, r.entry_name || "", p.name, p.age, p.gender, p.block, p.flat || "", p.mobile || "", p.parent_mobile || "", p.captain_wish ? "Yes" : "",
      Number(r.fee_due), r.paid ? "Yes" : "", b.name || "", b.mobile || "", Object.entries(r.perf || {}).map(([k, v]) => `${k}: ${v}`).join("; "), fmtDateTime(r.created_at)])); });
  const wb = XLSX.utils.book_new(), ws = XLSX.utils.aoa_to_sheet(out); XLSX.utils.book_append_sheet(wb, ws, "Registrations");
  XLSX.writeFile(wb, `Registrations_${(evSeason().name || "event").replace(/[^\w]+/g, "_")}.xlsx`);
}

// =====================================================================
// 🎲 Teams by draw
// =====================================================================
VIEWS.evTeams = async (m) => {
  await evLoad(true);
  const items = evItemsOf().filter((i) => i.team_mode === "team_draw" || i.team_mode === "pair_draw");
  if (!EVS.item || !items.some((i) => i.id === EVS.item)) EVS.item = items[0]?.id || "";
  const i = evItem(EVS.item);
  if (!i.id) return (m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}</div></div><div class="empty">No team / pair game in this event.</div>`);
  const [regs, teams, fx] = await Promise.all([evRegsData([i.id]), q(sb.from("ev_teams").select("*, ev_team_members(person_id)").eq("item_id", i.id).order("sort")),
    q(sb.from("ev_fixtures").select("id").eq("item_id", i.id).limit(1))]);
  const people = regs.filter((r) => r.status === "confirmed").flatMap((r) => r.ev_people);
  const pById = Object.fromEntries(people.map((p) => [p.id, p])), inTeam = new Set(teams.flatMap((t) => t.ev_team_members.map((x) => x.person_id)));
  const free = people.filter((p) => !inTeam.has(p.id)), nTeams = Math.floor(people.length / i.team_size), extra = people.length % i.team_size;
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}
      <div><label>Game</label><select onchange="EVS.item=this.value;go('evTeams')">${items.map((x) => `<option value="${x.id}" ${x.id === i.id ? "selected" : ""}>${x.icon} ${esc(x.game)} – ${esc(x.name)}</option>`).join("")}</select></div>
      <span style="flex:1"></span>${teams.length ? `<button class="btn s" onclick="evPrintTeams()">🖨️ Print teams</button>` : ""}</div>
    <p class="help" style="margin-top:10px">${people.length} confirmed players → <b>${nTeams} ${i.team_mode === "pair_draw" ? "pairs" : "teams"} of ${i.team_size}</b>${extra ? ` (${extra} extra player${extra > 1 ? "s" : ""} added to teams as substitutes)` : ""}.
      ⭐ ${people.filter((p) => p.captain_wish).length} want to be captain – one captain is drawn for each team first; captains and players are spread fairly by age and gender.</p>
      ${fx.length ? `<div class="warn">Fixtures are already made for this game – delete fixtures before re-drawing.</div>` : `<button class="btn" onclick="evDraw('${i.id}')">🎲 ${teams.length ? "Draw again" : "Make teams by draw"}</button>`}</div>
    ${teams.length ? `<div class="rgrid">${teams.map((t) => `<div class="card" style="margin:0"><div class="ghead"><input value="${esc(t.name)}" onchange="evRenameTeam('${t.id}',this.value)" style="font-weight:700;width:60%">
        <span class="muted">${t.ev_team_members.length} players</span></div>
        ${t.ev_team_members.map((x) => pById[x.person_id]).filter(Boolean).sort((a, z) => (z.id === t.captain_id) - (a.id === t.captain_id)).map((p) => `<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--line)">
          <span>${p.id === t.captain_id ? "👑 " : ""}${esc(p.name)} <small class="muted">${p.age}${p.gender} · ${esc(p.block)}</small>${p.captain_wish && p.id !== t.captain_id ? " ⭐" : ""}</span>
          <span style="white-space:nowrap">${p.id !== t.captain_id ? `<button class="btn s xs" title="Make captain" onclick="evCaptain('${t.id}','${p.id}')">👑</button>` : ""}
          <select onchange="evMove('${p.id}','${t.id}',this.value)" style="padding:2px;font-size:12px"><option value="">Move…</option>${teams.filter((z) => z.id !== t.id).map((z) => `<option value="${z.id}">${esc(z.name)}</option>`).join("")}</select></span></div>`).join("")}</div>`).join("")}</div>
      ${free.length ? `<div class="card"><h3>Not in a team yet (${free.length})</h3>${free.map((p) => `${esc(p.name)} <small class="muted">${p.age}${p.gender} · ${p.block}</small> <select onchange="evMove('${p.id}','',this.value)" style="font-size:12px"><option value="">Add to…</option>${teams.map((z) => `<option value="${z.id}">${esc(z.name)}</option>`).join("")}</select>`).join("<br>")}</div>` : ""}` : ""}`;
  window._evTeams = { i, teams, pById };
};
const shuffle = (a) => { a = a.slice(); for (let k = a.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [a[k], a[j]] = [a[j], a[k]]; } return a; };
async function evDraw(itemId) {
  const i = evItem(itemId);
  const regs = await evRegsData([i.id]), people = regs.filter((r) => r.status === "confirmed").flatMap((r) => r.ev_people);
  const n = Math.floor(people.length / i.team_size);
  if (n < 2) return toast(`Need at least ${i.team_size * 2} confirmed players`, "err");
  if (!confirm(`Make ${n} ${i.team_mode === "pair_draw" ? "pairs" : "teams"} by draw? Existing teams of this game will be replaced.`)) return;
  await q(sb.from("ev_teams").delete().eq("item_id", i.id));
  // captains first (from those who ticked), then snake-draft the rest sorted by gender and age so teams are balanced
  const wish = shuffle(people.filter((p) => p.captain_wish)), caps = wish.slice(0, n);
  const rest = shuffle(people.filter((p) => !caps.includes(p))).sort((a, z) => (a.gender === z.gender ? z.age - a.age : a.gender < z.gender ? -1 : 1));
  const T = Array.from({ length: n }, (_, k) => ({ id: crypto.randomUUID(), name: `${i.team_mode === "pair_draw" ? "Pair" : "Team"} ${k + 1}`, members: [], captain: caps[k]?.id || null }));
  caps.forEach((p, k) => T[k].members.push(p.id));
  const cap = Math.ceil(people.length / n), snake = []; for (let r = 0; snake.length < people.length * 2; r++) for (let k = 0; k < n; k++) snake.push(r % 2 ? n - 1 - k : k);
  let pos = 0;
  for (const p of rest) { while (T[snake[pos]].members.length >= cap) pos++; T[snake[pos++]].members.push(p.id); }
  // team without a volunteer captain: the eldest member leads
  T.forEach((t) => { if (!t.captain) t.captain = t.members.map((id) => people.find((p) => p.id === id)).sort((a, z) => z.age - a.age)[0]?.id || null; });
  await q(sb.from("ev_teams").insert(T.map((t, s) => ({ id: t.id, item_id: i.id, name: t.name, captain_id: t.captain, sort: s }))));
  await q(sb.from("ev_team_members").insert(T.flatMap((t) => t.members.map((pid) => ({ team_id: t.id, person_id: pid })))));
  toast("Teams drawn"); go("evTeams");
}
async function evRenameTeam(id, name) { await q(sb.from("ev_teams").update({ name: name.trim() || "Team" }).eq("id", id)); toast("Renamed"); }
async function evCaptain(tid, pid) { await q(sb.from("ev_teams").update({ captain_id: pid }).eq("id", tid)); go("evTeams"); }
async function evMove(pid, from, to) {
  if (!to) return;
  if (from) await q(sb.from("ev_team_members").delete().eq("team_id", from).eq("person_id", pid));
  await q(sb.from("ev_team_members").insert({ team_id: to, person_id: pid })); go("evTeams");
}
function evPrintTeams() {
  const { i, teams, pById } = window._evTeams, w = window.open("", "_blank");
  w.document.write(`<!doctype html><title>Teams</title><style>body{font:14px system-ui;margin:24px}.g{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.t{border:1px solid #94a3b8;border-radius:8px;padding:10px}h1{font-size:18px}</style>
    <h1>${esc(i.game)} – ${esc(i.name)} · teams by draw</h1><div class="g">${teams.map((t) => `<div class="t"><b>${esc(t.name)}</b><ol>${t.ev_team_members.map((x) => pById[x.person_id]).filter(Boolean)
      .map((p) => `<li>${p.id === t.captain_id ? "<b>(C)</b> " : ""}${esc(p.name)} · ${p.block}</li>`).join("")}</ol></div>`).join("")}</div><script>print()<\/script>`);
  w.document.close();
}

// =====================================================================
// 📅 Fixtures, time slots & results
// =====================================================================
const roundName = (left) => (left === 2 ? "Final" : left === 4 ? "Semi-final" : left === 8 ? "Quarter-final" : `Round of ${left}`);
// knockout bracket from a list of refs (byes go to the top seeds); returns fixture rows (ids pre-made so later rounds can point at them)
function koRows(itemId, refs, startRound = 1, prefix = "") {
  const rows = []; if (refs.length < 2) return rows;
  let size = 1; while (size < refs.length) size *= 2;
  const seeds = refs.concat(Array(size - refs.length).fill(null));
  let cur = []; for (let j = 0; j < size / 2; j++) cur.push([seeds[j], seeds[size - 1 - j]]);
  // reorder pairs so seeds 1 and 2 can only meet in the final
  const order = (n) => (n === 1 ? [0] : order(n / 2).flatMap((x) => [x, n - 1 - x]));
  cur = order(size / 2).map((x) => cur[x]);
  let round = startRound, left = size, adv = [];
  cur.forEach(([a, b], s) => {
    if (a && b) { const id = crypto.randomUUID(); rows.push({ id, item_id: itemId, round, seq: s, label: `${prefix}${roundName(left)} ${s + 1}`, a_ref: a, b_ref: b }); adv.push("W:" + id); }
    else adv.push(a || b);
  });
  while (adv.length > 1) {
    round++; left /= 2; const nxt = [];
    for (let s = 0; s < adv.length; s += 2) { const id = crypto.randomUUID(); rows.push({ id, item_id: itemId, round, seq: s / 2, label: `${prefix}${roundName(left)}${left > 2 ? " " + (s / 2 + 1) : ""}`, a_ref: adv[s], b_ref: adv[s + 1] }); nxt.push("W:" + id); }
    adv = nxt;
  }
  return rows;
}
const rrPairs = (refs) => { const r = refs.length % 2 ? refs.concat([null]) : refs.slice(), n = r.length, out = [];
  for (let rd = 0; rd < n - 1; rd++) { for (let k = 0; k < n / 2; k++) { const a = r[k], b = r[n - 1 - k]; if (a && b) out.push([rd, a, b]); } r.splice(1, 0, r.pop()); } return out; };

async function evUnitsOf(i) {
  if (i.team_mode === "team_draw" || i.team_mode === "pair_draw") return (await q(sb.from("ev_teams").select("id").eq("item_id", i.id).order("sort"))).map((t) => "T:" + t.id);
  const regs = (await evRegsData([i.id])).filter((r) => r.status === "confirmed");
  return i.team_mode === "group_self" ? regs.map((r) => "R:" + r.id) : regs.flatMap((r) => r.ev_people.map((p) => "P:" + p.id));
}
async function evMakeFixtures(itemId) {
  const i = evItem(itemId), units = await evUnitsOf(i);
  if (units.length < (i.format === "slots" ? 1 : 2)) return toast(i.team_mode.endsWith("draw") ? "Make the teams by draw first" : "Not enough confirmed entries", "err");
  const ex = await q(sb.from("ev_fixtures").select("id").eq("item_id", i.id).limit(1));
  if (ex.length && !confirm("Fixtures exist for this game. Delete them (and results) and make new ones?")) return;
  await q(sb.from("ev_fixtures").delete().eq("item_id", i.id));
  const U = i.format === "slots" ? units : shuffle(units); let rows = [];
  if (i.format === "slots") rows = U.map((r, s) => ({ item_id: i.id, round: 1, seq: s, label: `${i.game} ${i.name} ${s + 1}`, a_ref: r }));
  else if (i.format === "knockout") rows = koRows(i.id, U);
  else if (i.format === "league") rows = rrPairs(U).map(([rd, a, b], s) => ({ item_id: i.id, round: rd + 1, seq: s, label: `League round ${rd + 1}`, a_ref: a, b_ref: b }));
  else if (i.format === "swiss") rows = evSwissRound(i, U, [], 1);
  else if (i.format === "groups") {
    const g = Math.max(1, Math.ceil(U.length / Math.max(2, i.group_size))), G = Array.from({ length: g }, () => []);
    U.forEach((u, k) => G[k % g].push(u));
    G.forEach((grp, gi) => rrPairs(grp).forEach(([rd, a, b], s) => rows.push({ item_id: i.id, round: rd + 1, seq: gi * 100 + s, group_no: gi + 1, label: `Group ${String.fromCharCode(65 + gi)}`, a_ref: a, b_ref: b })));
    const gr = Math.max(...rows.map((r) => r.round), 0);
    if (g > 1) rows = rows.concat(koRows(i.id, G.map((_, gi) => `G:${i.id}:${gi + 1}`), gr + 1));
  }
  rows.forEach((r) => (r.venue_id = i.venue_id));
  await q(sb.from("ev_fixtures").insert(rows));
  toast(`${rows.length} ${i.format === "slots" ? "slots" : "matches"} made – now set the times`); go("evFix");
}
// Swiss pairing: by points, avoiding repeat opponents; odd player gets a bye (counts as a win)
function evSwissRound(i, units, done, round) {
  const pts = Object.fromEntries(units.map((u) => [u, 0])), met = {};
  done.forEach((f) => { if (!f.b_ref) { pts[f.a_ref] = (pts[f.a_ref] || 0) + 1; return; }
    (met[f.a_ref] = met[f.a_ref] || new Set()).add(f.b_ref); (met[f.b_ref] = met[f.b_ref] || new Set()).add(f.a_ref);
    if (f.winner === "A") pts[f.a_ref] += 1; else if (f.winner === "B") pts[f.b_ref] += 1; else if (f.winner === "D") { pts[f.a_ref] += 0.5; pts[f.b_ref] += 0.5; } });
  let pool = shuffle(units).sort((a, z) => pts[z] - pts[a]); const rows = []; let s = 0;
  if (pool.length % 2) { const byeIdx = [...pool].reverse().findIndex((u) => !done.some((f) => f.a_ref === u && !f.b_ref)); const bye = pool.splice(pool.length - 1 - Math.max(0, byeIdx), 1)[0];
    rows.push({ item_id: i.id, round, seq: 999, label: `Round ${round} – bye`, a_ref: bye, b_ref: null, winner: "A" }); }
  while (pool.length) { const a = pool.shift(); let j = pool.findIndex((b) => !met[a]?.has(b)); if (j < 0) j = 0; const b = pool.splice(j, 1)[0];
    rows.push({ item_id: i.id, round, seq: s++, label: `Round ${round}`, a_ref: a, b_ref: b }); }
  return rows;
}
async function evNextSwiss(itemId) {
  const i = evItem(itemId), fx = await q(sb.from("ev_fixtures").select("*").eq("item_id", i.id)), last = Math.max(...fx.map((f) => f.round));
  if (fx.some((f) => f.round === last && f.b_ref && !f.winner)) return toast(`Enter all results of round ${last} first`, "err");
  if (last >= i.rounds) return toast("All Swiss rounds are done", "err");
  const units = await evUnitsOf(i), rows = evSwissRound(i, units, fx, last + 1); rows.forEach((r) => (r.venue_id = i.venue_id));
  await q(sb.from("ev_fixtures").insert(rows)); toast(`Round ${last + 1} paired`); go("evFix");
}
// put every fixture of the event into time slots: venue sessions × parallel lanes; a match starts only after the matches it depends on
async function evSchedule() {
  if (!confirm("Set times for all matches and stage slots of this event? Times already set will be re-calculated (results are kept).")) return;
  const items = evItemsOf(), ids = items.map((i) => i.id);
  const fx = ids.length ? await q(sb.from("ev_fixtures").select("*").in("item_id", ids)) : [];
  const byId = Object.fromEntries(fx.map((f) => [f.id, f])), end = {}, laneFree = {}, upd = [];
  const iById = Object.fromEntries(items.map((i) => [i.id, i]));
  const order = fx.filter((f) => f.round > 0 && (f.b_ref !== null || iById[f.item_id].format === "slots"))
    .sort((a, z) => a.round - z.round || iById[a.item_id].sort - iById[z.item_id].sort || a.seq - z.seq);
  // interleave categories at the same venue, round by round (kids early, finals last)
  let unplaced = 0; const playerBusy = {};
  for (const f of order) {
    const i = iById[f.item_id], v = evVenue(f.venue_id || i.venue_id); if (!v.id) { unplaced++; continue; }
    const dur = i.slot_min * 60000, step = (i.slot_min + i.gap_min) * 60000;
    let earliest = 0;
    for (const r of [f.a_ref, f.b_ref]) {
      if (r?.startsWith("W:") && end[r.slice(2)]) earliest = Math.max(earliest, end[r.slice(2)]);
      if (r?.startsWith("G:")) fx.filter((g) => g.item_id === f.item_id && g.group_no === +r.split(":")[2] && g.round > 0).forEach((g) => (earliest = Math.max(earliest, end[g.id] || 0)));
      if (r && playerBusy[r]) earliest = Math.max(earliest, playerBusy[r] + 10 * 60000);   // 10-min rest for the same player / team
    }
    const lanes = Array.from({ length: v.units }, (_, k) => k + 1);
    const sess = (v.sessions || []).map((s) => [ist(s.date, s.start).getTime(), ist(s.date, s.end).getTime()]).sort((a, z) => a[0] - z[0]);
    // finals are kept for the last session (crowd + prize distribution)
    if (/^(.*– )?Final$/.test(f.label || "") && sess.length > 1) earliest = Math.max(earliest, sess[sess.length - 1][0]);
    let best = null;
    for (const ln of lanes) {
      let t = Math.max(laneFree[v.id + ln] || 0, earliest);
      for (const [s0, s1] of sess) { const st = Math.max(t, s0); if (st + dur <= s1) { if (!best || st < best.st) best = { st, ln }; break; } }
    }
    if (!best) { unplaced++; continue; }
    laneFree[v.id + best.ln] = best.st + step; end[f.id] = best.st + dur;
    for (const r of [f.a_ref, f.b_ref]) if (r && !r.startsWith("W:") && !r.startsWith("G:")) playerBusy[r] = best.st + dur;
    upd.push({ id: f.id, lane: best.ln, starts_at: new Date(best.st).toISOString(), ends_at: new Date(best.st + dur).toISOString() });
  }
  for (const c of chunkE(upd, 50)) await Promise.all(c.map((u) => sb.from("ev_fixtures").update({ lane: u.lane, starts_at: u.starts_at, ends_at: u.ends_at }).eq("id", u.id)));
  toast(unplaced ? `${upd.length} timed · ${unplaced} could not fit – add sessions / parallel boards or reduce entries` : `${upd.length} matches / slots timed`, unplaced ? "err" : "");
  go("evFix");
}
async function evNames(fx) {
  // resolve names on the server (follows winners through the bracket)
  const refs = [...new Set(fx.flatMap((f) => [f.a_ref, f.b_ref]).filter(Boolean))];
  if (!refs.length) return {};
  const { data } = await sb.rpc("ev_ref_names", { p_refs: refs });
  return data || {};
}
VIEWS.evFix = async (m) => {
  await evLoad(true);
  const items = evItemsOf().filter((i) => i.active), ids = items.map((i) => i.id);
  const fx = ids.length ? await q(sb.from("ev_fixtures").select("*").in("item_id", ids).gt("round", 0)) : [];
  const N = await evNames(fx), cnt = (id) => fx.filter((f) => f.item_id === id).length;
  const timed = fx.filter((f) => f.starts_at).sort((a, z) => new Date(a.starts_at) - new Date(z.starts_at) || (evVenue(a.venue_id).sort || 0) - (evVenue(z.venue_id).sort || 0) || a.lane - z.lane);
  const days = [...new Set(timed.map((f) => dayOf(f.starts_at)))];
  window._evFix = { timed, N };
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}<span style="flex:1"></span>
      <button class="btn" onclick="evSchedule()">🕒 Set times for all</button>${timed.length ? `<button class="btn s" onclick="evPrintSchedule()">🖨️ Print schedule</button>` : ""}</div>
      <p class="help" style="margin-top:10px">Steps: ① close registration → ② make teams by draw (team games) → ③ make fixtures per game below → ④ set times for all → ⑤ print / share. Residents see their own times in the app.</p></div>
    <div class="card"><h3>Fixtures per game</h3><table class="btable"><thead><tr><th>Game</th><th>Format</th><th class="r">Made</th><th class="r">Results in</th><th></th></tr></thead><tbody>
      ${items.map((i) => { const f = fx.filter((x) => x.item_id === i.id), dn = f.filter((x) => x.winner || i.format === "slots").length;
        return `<tr><td data-l="Game">${evLabel(i)}</td><td data-l="Format">${EV_FMT[i.format]}</td><td class="r" data-l="Made">${f.length || "–"}</td><td class="r" data-l="Results">${i.format === "slots" ? "" : `${f.filter((x) => x.winner).length}/${f.filter((x) => x.b_ref).length}`}</td>
          <td style="white-space:nowrap"><button class="btn xs ${f.length ? "s" : ""}" onclick="evMakeFixtures('${i.id}')">${f.length ? "Re-make" : "Make fixtures"}</button>
          ${i.format === "swiss" && f.length ? ` <button class="btn xs" onclick="evNextSwiss('${i.id}')">Pair next round</button>` : ""}${i.format === "slots" && f.length ? ` <button class="btn s xs" onclick="evOrder('${i.id}')">Order</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>
    ${days.map((d) => `<div class="card"><h3>📅 ${d}</h3><table class="btable"><thead><tr><th>Time</th><th>Venue</th><th>Game</th><th>Match</th><th>Result</th></tr></thead><tbody>
      ${timed.filter((f) => dayOf(f.starts_at) === d).map((f) => { const i = evItem(f.item_id), v = evVenue(f.venue_id);
        return `<tr><td data-l="Time"><b>${hmOf(f.starts_at)}</b>–${hmOf(f.ends_at)}</td><td data-l="Venue">${esc(v.name || "")}${v.units > 1 ? ` #${f.lane}` : ""}</td><td data-l="Game">${i.icon} ${esc(i.game)} – ${esc(i.name)}<br><small class="muted">${esc(f.label || "")}</small></td>
          <td data-l="Match">${esc(N[f.a_ref] || "–")}${f.b_ref ? ` <span class="muted">vs</span> ${esc(N[f.b_ref] || "–")}` : ""}</td>
          <td data-l="Result">${f.b_ref ? `<select onchange="evResult('${f.id}',this.value)" style="font-size:12px"><option value="">–</option><option value="A" ${f.winner === "A" ? "selected" : ""}>${esc((N[f.a_ref] || "A").slice(0, 22))} won</option>
            <option value="B" ${f.winner === "B" ? "selected" : ""}>${esc((N[f.b_ref] || "B").slice(0, 22))} won</option>${i.format === "swiss" || i.format === "league" || i.format === "groups" ? `<option value="D" ${f.winner === "D" ? "selected" : ""}>Draw</option>` : ""}</select>
            <input placeholder="score" value="${esc(f.score || "")}" style="width:80px;font-size:12px" onchange="evScore('${f.id}',this.value)">` : ""}</td></tr>`; }).join("")}</tbody></table></div>`).join("")}
    ${fx.length && !timed.length ? `<div class="empty">Fixtures are made. Press 🕒 Set times for all.</div>` : ""}
    ${await evGroupTables(items, fx, N)}`;
};
async function evGroupTables(items, fx, N) {
  const out = [];
  for (const i of items.filter((x) => x.format === "groups" || x.format === "swiss" || x.format === "league")) {
    const f = fx.filter((x) => x.item_id === i.id); if (!f.length) continue;
    const groups = i.format === "groups" ? [...new Set(f.filter((x) => x.group_no).map((x) => x.group_no))] : [0];
    const over = i.format === "groups" ? await q(sb.from("ev_fixtures").select("*").eq("item_id", i.id).eq("round", 0)) : [];
    out.push(`<div class="card"><h3>${evLabel(i)} – points table</h3><div class="grid2">${groups.map((g) => {
      const gf = f.filter((x) => (g ? x.group_no === g : true)), T = {};
      gf.forEach((x) => [x.a_ref, x.b_ref].forEach((r) => r && !r.startsWith("W:") && !r.startsWith("G:") && (T[r] = T[r] || { p: 0, w: 0, d: 0, l: 0, pts: 0 })));
      gf.forEach((x) => { if (!x.b_ref) { if (T[x.a_ref]) { T[x.a_ref].pts += 1; T[x.a_ref].w++; } return; } if (!x.winner || !T[x.a_ref] || !T[x.b_ref]) return; T[x.a_ref].p++; T[x.b_ref].p++;
        if (x.winner === "D") { T[x.a_ref].d++; T[x.b_ref].d++; T[x.a_ref].pts += i.format === "swiss" ? 0.5 : 1; T[x.b_ref].pts += i.format === "swiss" ? 0.5 : 1; }
        else { const w = x.winner === "A" ? x.a_ref : x.b_ref, l = x.winner === "A" ? x.b_ref : x.a_ref; T[w].w++; T[l].l++; T[w].pts += i.format === "swiss" ? 1 : 2; } });
      const rows = Object.entries(T).sort((a, z) => z[1].pts - a[1].pts || z[1].w - a[1].w), chosen = over.find((o) => o.group_no === g);
      return `<div>${g ? `<b>Group ${String.fromCharCode(64 + g)}</b>` : ""}<table><thead><tr><th>#</th><th>Name</th><th class="r">P</th><th class="r">W</th><th class="r">D</th><th class="r">L</th><th class="r">Pts</th>${g ? "<th></th>" : ""}</tr></thead><tbody>
        ${rows.map(([r, s], k) => `<tr ${chosen?.a_ref === r ? 'style="background:#ecfdf5"' : ""}><td>${k + 1}</td><td>${esc(N[r] || r)}</td><td class="r">${s.p}</td><td class="r">${s.w}</td><td class="r">${s.d}</td><td class="r">${s.l}</td><td class="r"><b>${s.pts}</b></td>
          ${g ? `<td><button class="btn s xs" onclick="evGroupWinner('${i.id}',${g},'${r}')">${chosen?.a_ref === r ? "✓ qualified" : "Qualify"}</button></td>` : ""}</tr>`).join("")}</tbody></table></div>`; }).join("")}</div>
      ${i.format === "groups" ? `<p class="help" style="margin-top:8px">Win = 2 points, draw = 1. Press <b>Qualify</b> for each group winner (decide ties by toss / score) – the knockout fills in automatically.</p>` : ""}</div>`);
  }
  return out.join("");
}
async function evGroupWinner(itemId, g, ref) {
  await q(sb.from("ev_fixtures").delete().eq("item_id", itemId).eq("round", 0).eq("group_no", g));
  await q(sb.from("ev_fixtures").insert({ item_id: itemId, round: 0, seq: 0, group_no: g, label: `Group ${String.fromCharCode(64 + g)} winner`, a_ref: ref, winner: "A" }));
  toast("Qualified"); go("evFix");
}
async function evResult(id, w) { await q(sb.from("ev_fixtures").update({ winner: w || null }).eq("id", id)); toast("Result saved"); go("evFix"); }
async function evScore(id, s) { await q(sb.from("ev_fixtures").update({ score: s.trim() || null }).eq("id", id)); toast("Score saved"); }
async function evOrder(itemId) {
  const fx = (await q(sb.from("ev_fixtures").select("*").eq("item_id", itemId).order("seq"))), N = await evNames(fx);
  modal(`<h2>Running order – ${evLabel(evItem(itemId))}</h2><p class="help">Move performances up / down, then press 🕒 Set times for all again.</p>
    <div id="ordList">${fx.map((f, k) => `<div class="row" style="align-items:center;padding:6px 0;border-bottom:1px solid var(--line)" data-id="${f.id}"><span class="seqn">${k + 1}</span><span style="flex:1">${esc(N[f.a_ref] || "")}</span>
      <button class="btn s xs" onclick="evMoveRow(this,-1)">⬆️</button><button class="btn s xs" onclick="evMoveRow(this,1)">⬇️</button></div>`).join("")}</div>
    <div class="factions"><button class="btn s" onclick="closeModal()">Cancel</button><button class="btn" onclick="evSaveOrder()">Save order</button></div>`);
}
function evMoveRow(btn, d) { const r = btn.closest("[data-id]"), s = d < 0 ? r.previousElementSibling : r.nextElementSibling; if (!s) return; d < 0 ? r.parentNode.insertBefore(r, s) : r.parentNode.insertBefore(s, r);
  [...document.querySelectorAll("#ordList [data-id] .seqn")].forEach((x, k) => (x.textContent = k + 1)); }
async function evSaveOrder() {
  const ids = [...document.querySelectorAll("#ordList [data-id]")].map((x) => x.dataset.id);
  await Promise.all(ids.map((id, k) => sb.from("ev_fixtures").update({ seq: k }).eq("id", id))); closeModal(); toast("Order saved – set times again"); go("evFix");
}
function evPrintSchedule() {
  const { timed, N } = window._evFix, w = window.open("", "_blank");
  const days = [...new Set(timed.map((f) => dayOf(f.starts_at)))];
  w.document.write(`<!doctype html><title>Schedule</title><style>body{font:13px system-ui;margin:22px}table{width:100%;border-collapse:collapse;margin-bottom:18px}td,th{border:1px solid #cbd5e1;padding:5px 7px;text-align:left}th{background:#f1f5f9}h1{font-size:18px}h2{font-size:15px;margin:16px 0 6px}</style>
    <h1>${esc(evSeason().name || "")} – schedule</h1>${days.map((d) => `<h2>${d}</h2><table><tr><th>Time</th><th>Venue</th><th>Game</th><th>Match / performance</th><th>Result</th></tr>
    ${timed.filter((f) => dayOf(f.starts_at) === d).map((f) => { const i = evItem(f.item_id), v = evVenue(f.venue_id); return `<tr><td>${hmOf(f.starts_at)}–${hmOf(f.ends_at)}</td><td>${esc(v.name || "")}${v.units > 1 ? " #" + f.lane : ""}</td>
      <td>${esc(i.game)} – ${esc(i.name)}<br><small>${esc(f.label || "")}</small></td><td>${esc(N[f.a_ref] || "")}${f.b_ref ? " vs " + esc(N[f.b_ref] || "") : ""}</td><td>${f.winner ? (f.winner === "D" ? "Draw" : esc(N[f.winner === "A" ? f.a_ref : f.b_ref] || "")) : ""} ${esc(f.score || "")}</td></tr>`; }).join("")}</table>`).join("")}<script>print()<\/script>`);
  w.document.close();
}

// =====================================================================
// 📊 Reports
// =====================================================================
VIEWS.evReports = async (m) => {
  await evLoad(true);
  const items = evItemsOf(), regs = (await evRegsData(items.map((i) => i.id))).filter((r) => r.status === "confirmed");
  const people = regs.flatMap((r) => r.ev_people.map((p) => ({ ...p, item: evItem(r.item_id), reg: r })));
  const uniq = new Map(); people.forEach((p) => uniq.set((p.name.trim().toLowerCase()) + "|" + (p.mobile || p.parent_mobile), p));
  const blocks = "ABCDEFGHI".split(""), byBlock = (b) => people.filter((p) => p.block === b);
  const ageBand = (a) => (a < 10 ? "under 10" : a < 15 ? "10–14" : a < 18 ? "15–17" : a < 40 ? "18–39" : a < 60 ? "40–59" : "60+");
  const bands = ["under 10", "10–14", "15–17", "18–39", "40–59", "60+"];
  const fee = regs.reduce((a, r) => a + Number(r.fee_due), 0), got = regs.filter((r) => r.paid).reduce((a, r) => a + Number(r.fee_due), 0);
  const maxB = Math.max(1, ...blocks.map((b) => byBlock(b).length));
  m.innerHTML = `<div class="card"><div class="row">${evSeasonPick()}<span style="flex:1"></span><button class="btn s" onclick="go('evRegs')">⬇️ Detailed Excel → Registrations</button><button class="btn s" onclick="window.print()">🖨️ Print</button></div></div>
    <div class="kpis"><div class="kpi"><div class="v">${regs.length}</div><div class="l">Confirmed entries</div></div><div class="kpi"><div class="v">${people.length}</div><div class="l">Participations</div></div>
      <div class="kpi"><div class="v">${uniq.size}</div><div class="l">Different people</div></div><div class="kpi"><div class="v">₹${got} / ₹${fee}</div><div class="l">Fee received / due</div></div></div>
    <div class="grid2"><div class="card"><h3>Block-wise participation</h3><table>${blocks.map((b) => `<tr><td><b>Block ${b}</b></td><td class="r">${byBlock(b).length}</td><td style="width:60%"><div class="bar"><i style="width:${(byBlock(b).length * 100) / maxB}%"></i></div></td></tr>`).join("")}</table></div>
      <div class="card"><h3>Age & gender</h3><table><thead><tr><th>Age</th><th class="r">Male</th><th class="r">Female</th><th class="r">Other</th></tr></thead><tbody>${bands.map((bd) => `<tr><td>${bd}</td>${["M", "F", "O"].map((g) => `<td class="r">${people.filter((p) => ageBand(p.age) === bd && p.gender === g).length}</td>`).join("")}</tr>`).join("")}</tbody></table></div></div>
    ${evGroupsOf().length ? `<div class="card"><h3>👥 By age & gender group</h3><table class="btable"><thead><tr><th>Group</th><th>Who</th><th class="r">Participations</th><th class="r">Different people</th>${blocks.map((b) => `<th class="r">${b}</th>`).join("")}</tr></thead><tbody>
      ${evGroupsOf().map((g) => { const ps = people.filter((p) => evFits(g, p)), u = new Set(ps.map((p) => p.name.trim().toLowerCase() + "|" + (p.mobile || p.parent_mobile)));
        return `<tr><td><b>${esc(g.name)}</b></td><td>${evGroupTxt(g)}</td><td class="r">${ps.length}</td><td class="r">${u.size}</td>${blocks.map((b) => `<td class="r">${ps.filter((p) => p.block === b).length || ""}</td>`).join("")}</tr>`; }).join("")}</tbody></table>
      <p class="help">A person is counted in every group they fit (groups may overlap).</p></div>` : ""}
    <div class="card"><h3>Per game</h3><table class="btable"><thead><tr><th>Game</th><th class="r">Entries</th><th class="r">Persons</th><th class="r">Limit</th><th class="r">Fee due</th><th class="r">Received</th>${blocks.map((b) => `<th class="r">${b}</th>`).join("")}</tr></thead><tbody>
      ${items.map((i) => { const rs = regs.filter((r) => r.item_id === i.id), ps = rs.flatMap((r) => r.ev_people);
        return `<tr><td data-l="Game">${evLabel(i)}</td><td class="r" data-l="Entries">${rs.length}</td><td class="r" data-l="Persons">${ps.length}</td><td class="r" data-l="Limit">${i.max_entries}</td>
          <td class="r" data-l="Fee due">₹${rs.reduce((a, r) => a + Number(r.fee_due), 0)}</td><td class="r" data-l="Received">₹${rs.filter((r) => r.paid).reduce((a, r) => a + Number(r.fee_due), 0)}</td>
          ${blocks.map((b) => `<td class="r" data-l="${b}">${ps.filter((p) => p.block === b).length || ""}</td>`).join("")}</tr>`; }).join("")}</tbody></table></div>
    <div class="card"><h3>Culture – performance details still missing</h3>${regs.filter((r) => evItem(r.item_id).kind === "culture" && (evItem(r.item_id).perf_fields || []).some((k) => !(r.perf || {})[k])).map((r) => {
      const i = evItem(r.item_id); return `${i.icon} ${esc(i.game)} ${esc(i.name)} – <b>${esc(r.entry_name || r.ev_people[0]?.name || "")}</b> <span class="muted">(missing: ${(i.perf_fields || []).filter((k) => !(r.perf || {})[k]).map(esc).join(", ")}) · ${esc(r.ev_people[0]?.mobile || r.ev_people[0]?.parent_mobile || "")}</span>`; }).join("<br>") || '<span class="muted">All details received 👍</span>'}</div>`;
};
