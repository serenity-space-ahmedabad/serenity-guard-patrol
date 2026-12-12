// Serenity Space — resident registration for sports day & cultural events
const { sb, esc } = SSP;
const app = document.getElementById("app");
let L = localStorage.getItem("ev_lang") || "en";
const TX = {
  en: { login: "Log in", signup: "Create account", email: "Email", pass: "Password (min 6 letters)", forgot: "Forgot password?", haveAcc: "Already have an account? Log in", newAcc: "New here? Create account",
    resetSent: "Password reset link sent to your email", confirmMail: "Account created. Please open the email we sent and confirm, then log in.",
    profile: "Your details", profHelp: "Used as the contact for all your registrations.", name: "Full name", mobile: "Mobile", block: "Block", flat: "Flat no.", save: "Save",
    sports: "🏅 Sports", culture: "🎭 Culture", mine: "📋 My entries", sched: "📅 Schedule", left: "{n} places left", full: "Full – waitlist", free: "Free", fee: "₹{f} per {p}",
    person: "person", entry: "entry", age: "Age", gender: "Gender", male: "Male", female: "Female", other: "Other", parentMob: "Parent's mobile (under 18)",
    captain: "I want to be captain (considered in the draw)", addPerson: "➕ Add another family member", addMember: "➕ Add member", remove: "Remove", groupName: "Group / team name (optional now)",
    register: "Register", rules: "Rules & format", teamsByDraw: "Teams are made by the committee by draw.", pairsByDraw: "Pairs are made by the committee by draw.",
    members: "{a}–{b} members", solo: "Solo", closed: "Registration is closed", back: "⬅ Back", done: "Registered!", wait: "Added to the waitlist – you get a place if someone cancels.",
    myNone: "You have not registered yet.", status_confirmed: "Confirmed", status_waitlist: "Waitlist", status_cancelled: "Cancelled", feeDue: "Fee ₹{f}", paid: "paid ✓", unpaid: "to pay",
    details: "Performance details", saveDetails: "Save details", cancel: "Cancel registration", sure: "Cancel this registration?", team: "Your team: {t}",
    yourTimes: "Your time", noSched: "Schedule will appear here after registrations close.", who: "For", ages: "{a}–{b} years", agesFrom: "{a}+ years", agesTo: "up to {b} years", everyone: "everyone", boys: "boys / men", girls: "girls / women",
    me: "Me", child: "child", logout: "Log out", rulesShort: "Rules", hi: "Hello {n}" },
  gu: { login: "લૉગ ઇન", signup: "એકાઉન્ટ બનાવો", email: "ઈમેલ", pass: "પાસવર્ડ (ઓછામાં ઓછા 6 અક્ષર)", forgot: "પાસવર્ડ ભૂલી ગયા?", haveAcc: "એકાઉન્ટ છે? લૉગ ઇન કરો", newAcc: "નવા છો? એકાઉન્ટ બનાવો",
    resetSent: "પાસવર્ડ બદલવાની લિંક ઈમેલ પર મોકલી છે", confirmMail: "એકાઉન્ટ બન્યું. ઈમેલ ખોલીને કન્ફર્મ કરો, પછી લૉગ ઇન કરો.",
    profile: "તમારી વિગત", profHelp: "તમારા બધા રજીસ્ટ્રેશન માટે સંપર્ક તરીકે વપરાશે.", name: "પૂરું નામ", mobile: "મોબાઇલ", block: "બ્લોક", flat: "ફ્લેટ નં.", save: "સેવ કરો",
    sports: "🏅 રમતો", culture: "🎭 સાંસ્કૃતિક", mine: "📋 મારા નામ", sched: "📅 સમયપત્રક", left: "{n} જગ્યા બાકી", full: "ભરાઈ ગયું – વેઇટિંગ", free: "ફ્રી", fee: "₹{f} પ્રતિ {p}",
    person: "વ્યક્તિ", entry: "એન્ટ્રી", age: "ઉંમર", gender: "જાતિ", male: "પુરુષ", female: "સ્ત્રી", other: "અન્ય", parentMob: "માતા-પિતાનો મોબાઇલ (18 થી નાના)",
    captain: "હું કેપ્ટન બનવા માંગું છું (ડ્રો વખતે ધ્યાનમાં લેવાશે)", addPerson: "➕ પરિવારના બીજા સભ્ય ઉમેરો", addMember: "➕ સભ્ય ઉમેરો", remove: "કાઢો", groupName: "ગ્રુપ / ટીમનું નામ (પછી પણ આપી શકો)",
    register: "રજીસ્ટર કરો", rules: "નિયમો અને ફોર્મેટ", teamsByDraw: "ટીમો કમિટી ડ્રો દ્વારા બનાવશે.", pairsByDraw: "જોડીઓ કમિટી ડ્રો દ્વારા બનાવશે.",
    members: "{a}–{b} સભ્યો", solo: "એકલા", closed: "રજીસ્ટ્રેશન બંધ છે", back: "⬅ પાછળ", done: "રજીસ્ટર થઈ ગયું!", wait: "વેઇટિંગમાં ઉમેર્યું – કોઈ રદ કરશે તો જગ્યા મળશે.",
    myNone: "તમે હજી રજીસ્ટર કર્યું નથી.", status_confirmed: "કન્ફર્મ", status_waitlist: "વેઇટિંગ", status_cancelled: "રદ", feeDue: "ફી ₹{f}", paid: "ભરી ✓", unpaid: "ભરવાની બાકી",
    details: "પ્રસ્તુતિની વિગત", saveDetails: "વિગત સેવ કરો", cancel: "રજીસ્ટ્રેશન રદ કરો", sure: "આ રજીસ્ટ્રેશન રદ કરવું છે?", team: "તમારી ટીમ: {t}",
    yourTimes: "તમારો સમય", noSched: "રજીસ્ટ્રેશન બંધ થયા પછી સમયપત્રક અહીં દેખાશે.", who: "કોના માટે", ages: "{a}–{b} વર્ષ", agesFrom: "{a}+ વર્ષ", agesTo: "{b} વર્ષ સુધી", everyone: "બધા", boys: "છોકરા / પુરુષ", girls: "છોકરી / સ્ત્રી",
    me: "હું", child: "બાળક", logout: "લૉગ આઉટ", rulesShort: "નિયમો", hi: "નમસ્તે {n}" },
};
const t = (k, v) => { let s = (TX[L] && TX[L][k]) || TX.en[k] || k; if (v) for (const x in v) s = s.replace(`{${x}}`, v[x]); return s; };
function toggleLang() { L = L === "en" ? "gu" : "en"; localStorage.setItem("ev_lang", L); document.getElementById("langBtn").textContent = L === "en" ? "ગુજરાતી" : "English"; render(); }
document.getElementById("langBtn").textContent = L === "en" ? "ગુજરાતી" : "English";
function toast(m, kind) { const x = document.getElementById("toast"); x.textContent = m; x.className = kind || ""; x.style.display = "block"; clearTimeout(x._t); x._t = setTimeout(() => (x.style.display = "none"), 3500); }
const BLOCKS = "ABCDEFGHI".split("");
let CAT = null, MY = [], TAB = localStorage.getItem("ev_tab") || "sport", VIEW = null, SCH = null;

// ---------------- Auth ----------------
let authMode = "login";
async function boot() {
  if (!sb) return (app.innerHTML = `<div class="card">Setup pending.</div>`);
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return renderAuth();
  document.getElementById("outBtn").style.display = "";
  await loadAll();
  if (!CAT.profile) return renderProfile();
  render();
}
sb?.auth.onAuthStateChange((ev) => { if (ev === "PASSWORD_RECOVERY") renderNewPass(); });
function renderAuth(msg) {
  document.getElementById("outBtn").style.display = "none";
  app.innerHTML = `<div class="card"><h2>${authMode === "login" ? t("login") : t("signup")}</h2>
    <label>${t("email")}</label><input id="em" type="email" autocomplete="email" inputmode="email">
    <label>${t("pass")}</label><input id="pw" type="password" autocomplete="${authMode === "login" ? "current-password" : "new-password"}">
    <button class="btn" onclick="doAuth()">${authMode === "login" ? t("login") : t("signup")}</button>
    ${msg ? `<p class="${/sent|created|મોકલી|બન્યું/.test(msg) ? "muted" : "err"}">${esc(msg)}</p>` : ""}
    <p class="center"><a href="#" onclick="authMode='${authMode === "login" ? "signup" : "login"}';renderAuth();return false">${authMode === "login" ? t("newAcc") : t("haveAcc")}</a></p>
    ${authMode === "login" ? `<p class="center"><a href="#" onclick="forgot();return false">${t("forgot")}</a></p>` : ""}</div>`;
}
async function doAuth() {
  const email = document.getElementById("em").value.trim().toLowerCase(), password = document.getElementById("pw").value;
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 6) return renderAuth(t("pass"));
  if (authMode === "login") {
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return renderAuth(error.message);
  } else {
    const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.href.split("#")[0] } });
    if (error) return renderAuth(error.message);
    if (!data.session) { authMode = "login"; return renderAuth(t("confirmMail")); }
  }
  boot();
}
async function forgot() {
  const email = document.getElementById("em").value.trim(); if (!email) return renderAuth(t("email"));
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
  renderAuth(error ? error.message : t("resetSent"));
}
function renderNewPass() {
  app.innerHTML = `<div class="card"><h2>${t("pass")}</h2><input id="np" type="password" autocomplete="new-password"><button class="btn" onclick="setNewPass()">${t("save")}</button></div>`;
}
async function setNewPass() { const { error } = await sb.auth.updateUser({ password: document.getElementById("np").value }); if (error) return toast(error.message, "err"); toast("✓"); boot(); }
async function logout() { await sb.auth.signOut(); CAT = null; renderAuth(); }

// ---------------- Data ----------------
async function loadAll() {
  const [c, m] = await Promise.all([sb.rpc("ev_catalog"), sb.rpc("ev_my")]);
  if (c.error) toast(c.error.message, "err");
  CAT = c.data || { seasons: [] }; MY = m.data || [];
}
const allItems = () => CAT.seasons.flatMap((s) => s.items.map((i) => ({ ...i, season: s })));
const itemById = (id) => allItems().find((i) => i.id === id);

// ---------------- Profile ----------------
function renderProfile() {
  const p = CAT.profile || {};
  app.innerHTML = `<div class="card"><h2>${t("profile")}</h2><p class="muted">${t("profHelp")}</p>
    <label>${t("name")}</label><input id="pn" value="${esc(p.name || "")}" autocomplete="name">
    <label>${t("mobile")}</label><input id="pm" value="${esc(p.mobile || "")}" inputmode="tel" autocomplete="tel">
    <div class="g2"><div><label>${t("block")}</label><select id="pb">${BLOCKS.map((b) => `<option ${p.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div>
      <div><label>${t("flat")}</label><input id="pf" value="${esc(p.flat || "")}" inputmode="numeric"></div></div>
    <button class="btn" onclick="saveProfile()">${t("save")}</button>${CAT.profile ? `<button class="btn s" onclick="render()">${t("back")}</button>` : ""}</div>`;
}
async function saveProfile() {
  const v = (k) => document.getElementById(k).value.trim();
  if (!v("pn") || !/^[0-9+ ]{10,14}$/.test(v("pm")) || !v("pf")) return toast(`${t("name")}, ${t("mobile")}, ${t("flat")}`, "err");
  const { data: { user } } = await sb.auth.getUser();
  const { error } = await sb.from("ev_profiles").upsert({ user_id: user.id, name: v("pn"), mobile: v("pm"), block: v("pb"), flat: v("pf"), updated_at: new Date().toISOString() });
  if (error) return toast(error.message, "err");
  await loadAll(); render();
}

// ---------------- Main ----------------
function render() {
  VIEW = null; localStorage.setItem("ev_tab", TAB);
  const p = CAT.profile;
  app.innerHTML = `<div class="tabs">${[["sport", t("sports")], ["culture", t("culture")], ["mine", t("mine")], ["sched", t("sched")]].map(([k, l]) => `<button class="${TAB === k ? "on" : ""}" onclick="TAB='${k}';render()">${l}</button>`).join("")}</div>
    <p class="muted" style="margin:-6px 4px 10px;font-size:13px">${t("hi", { n: esc(p.name) })} · ${esc(p.block)}-${esc(p.flat)} · <a href="#" onclick="renderProfile();return false">✏️</a></p>
    <div id="body"></div>`;
  if (TAB === "mine") return renderMine();
  if (TAB === "sched") return renderSched();
  const seasons = CAT.seasons.filter((s) => s.items.some((i) => i.kind === TAB));
  document.getElementById("body").innerHTML = seasons.map((s) => {
    const games = [...new Set(s.items.filter((i) => i.kind === TAB).map((i) => i.game))];
    return `<div class="card"><h2>${esc(s.name)}</h2>${s.info ? `<div class="info">${esc(s.info)}</div>` : ""}${!s.open ? `<div class="info" style="background:var(--rbg);color:var(--red)">🔒 ${t("closed")}</div>` : ""}
      ${games.map((g) => { const its = s.items.filter((i) => i.kind === TAB && i.game === g);
        return `<div class="game"><div class="gh">${its[0].icon} ${esc(g)}</div>${its.map((i) => { const left = Math.max(0, i.max_entries - i.taken), mine = MY.filter((r) => r.item_id === i.id && r.status !== "cancelled").length;
          return `<div class="item" onclick="openItem('${i.id}')"><div><div class="nm">${esc(i.name)}</div><div class="meta">${whoText(i)} · ${feeText(i)}</div></div>
            <div class="go">${mine ? `<span class="chip ok">✓ ${mine}</span><br>` : ""}<span class="${left ? "left" : "full"}">${left ? t("left", { n: left }) : t("full")}</span></div></div>`; }).join("")}</div>`; }).join("")}</div>`;
  }).join("") || `<div class="card muted center">–</div>`;
}
function whoText(i) {
  const g = i.gender === "male" ? t("boys") : i.gender === "female" ? t("girls") : t("everyone");
  const a = i.age_min && i.age_max ? t("ages", { a: i.age_min, b: i.age_max }) : i.age_min ? t("agesFrom", { a: i.age_min }) : i.age_max ? t("agesTo", { b: i.age_max }) : "";
  const m = i.team_mode === "group_self" ? (i.group_max === 1 ? t("solo") : t("members", { a: i.group_min, b: i.group_max })) : "";
  return [g, a, m].filter(Boolean).join(" · ");
}
const feeText = (i) => (Number(i.fee) ? t("fee", { f: Number(i.fee), p: t(i.fee_per) }) : t("free"));

// ---------------- Register ----------------
let FORM = null;
function blankPerson(me) { const p = CAT.profile; return me ? { name: p.name, mobile: p.mobile, age: "", gender: "", block: p.block, flat: p.flat, parent_mobile: "", captain: false } : { name: "", mobile: "", age: "", gender: "", block: p.block, flat: p.flat, parent_mobile: p.mobile, captain: false }; }
function openItem(id) {
  const i = itemById(id); VIEW = id;
  const group = i.team_mode === "group_self";
  FORM = { item: i, entry: "", people: group ? Array.from({ length: Math.max(1, i.group_min) }, (_, k) => blankPerson(k === 0)) : [blankPerson(true)] };
  drawForm();
}
function drawForm(msg) {
  const i = FORM.item, s = i.season, group = i.team_mode === "group_self", n = FORM.people.length;
  const left = Math.max(0, i.max_entries - i.taken);
  document.getElementById("body").innerHTML = `<div class="card"><button class="btn s sm" onclick="render()">${t("back")}</button>
    <h2 style="margin-top:12px">${i.icon} ${esc(i.game)} – ${esc(i.name)}</h2>
    <p class="muted" style="margin:0">${whoText(i)} · ${feeText(i)} · <span class="${left ? "left" : "full"}">${left ? t("left", { n: left }) : t("full")}</span></p>
    ${i.team_mode === "team_draw" ? `<p class="info" style="margin-top:10px">👥 ${t("teamsByDraw")}</p>` : i.team_mode === "pair_draw" ? `<p class="info" style="margin-top:10px">👥 ${t("pairsByDraw")}</p>` : ""}
    ${i.rules ? `<details style="margin-top:10px"><summary style="font-weight:700;cursor:pointer">📖 ${t("rules")}</summary><div class="rules" style="margin-top:8px">${esc(i.rules)}</div></details>` : ""}
    ${!s.open ? `<p class="err">🔒 ${t("closed")}</p>` : `
    ${group && i.group_max > 1 ? `<label>${t("groupName")}</label><input value="${esc(FORM.entry)}" oninput="FORM.entry=this.value">` : ""}
    ${FORM.people.map((p, k) => personHtml(p, k, i)).join("")}
    ${(group ? n < i.group_max : n < 6) ? `<button class="btn s" onclick="FORM.people.push(blankPerson(false));drawForm()">${group ? t("addMember") : t("addPerson")}</button>` : ""}
    ${msg ? `<p class="err">${esc(msg)}</p>` : ""}
    <button class="btn" onclick="submitReg()">✅ ${t("register")}${Number(i.fee) ? ` · ₹${i.fee_per === "entry" ? Number(i.fee) : Number(i.fee) * n}` : ""}</button>`}</div>`;
}
function personHtml(p, k, i) {
  const minor = p.age !== "" && Number(p.age) < 18, group = i.team_mode === "group_self";
  const canRemove = group ? FORM.people.length > i.group_min : FORM.people.length > 1;
  return `<div class="person"><div class="ph"><span>👤 ${k + 1}${k === 0 ? ` · ${t("me")}` : ""}</span>${canRemove ? `<button class="btn s sm" onclick="FORM.people.splice(${k},1);drawForm()">${t("remove")}</button>` : ""}</div>
    <label>${t("name")}</label><input value="${esc(p.name)}" oninput="FORM.people[${k}].name=this.value">
    <div class="g2"><div><label>${t("age")}</label><input type="number" inputmode="numeric" min="2" max="110" value="${p.age}" onchange="FORM.people[${k}].age=this.value;drawForm()"></div>
      <div><label>${t("block")}</label><select onchange="FORM.people[${k}].block=this.value">${BLOCKS.map((b) => `<option ${p.block === b ? "selected" : ""}>${b}</option>`).join("")}</select></div></div>
    <label>${t("gender")}</label><div class="seg">${[["M", t("male")], ["F", t("female")], ["O", t("other")]].map(([g, l]) => `<button class="${p.gender === g ? "on" : ""}" data-nobusy onclick="FORM.people[${k}].gender='${g}';drawForm()">${l}</button>`).join("")}</div>
    <div class="g2"><div><label>${minor ? t("parentMob") : t("mobile")}</label><input inputmode="tel" value="${esc(minor ? p.parent_mobile : p.mobile)}" oninput="FORM.people[${k}].${minor ? "parent_mobile" : "mobile"}=this.value"></div>
      <div><label>${t("flat")}</label><input value="${esc(p.flat || "")}" oninput="FORM.people[${k}].flat=this.value"></div></div>
    ${i.team_mode === "team_draw" ? `<label class="cap"><input type="checkbox" ${p.captain ? "checked" : ""} onchange="FORM.people[${k}].captain=this.checked"> ⭐ ${t("captain")}</label>` : ""}</div>`;
}
async function submitReg() {
  const i = FORM.item;
  for (const p of FORM.people) {
    if (!p.name.trim() || p.age === "" || !p.gender) return drawForm(`${t("name")}, ${t("age")}, ${t("gender")}`);
    if (Number(p.age) < 18 && !String(p.parent_mobile || "").trim()) return drawForm(t("parentMob"));
    if (Number(p.age) >= 18 && !String(p.mobile || "").trim()) return drawForm(t("mobile"));
  }
  const people = FORM.people.map((p) => ({ ...p, age: Number(p.age), mobile: Number(p.age) >= 18 ? p.mobile : "", parent_mobile: Number(p.age) < 18 ? p.parent_mobile : "" }));
  const { data, error } = await sb.rpc("ev_register", { p_item: i.id, p_entry_name: FORM.entry || null, p_people: people });
  if (error) return drawForm(error.message);
  await loadAll();
  toast(data.status === "waitlist" ? t("wait") : t("done"));
  TAB = "mine"; render();
}

// ---------------- My entries ----------------
function renderMine() {
  const b = document.getElementById("body");
  if (!MY.length) return (b.innerHTML = `<div class="card center muted">${t("myNone")}</div>`);
  b.innerHTML = MY.map((r) => { const i = itemById(r.item_id) || { game: "?", name: "", perf_fields: [] };
    const st = { confirmed: "ok", waitlist: "due", cancelled: "missed" }[r.status];
    return `<div class="card" style="${r.status === "cancelled" ? "opacity:.55" : ""}"><div style="display:flex;justify-content:space-between;gap:8px"><h3>${i.icon || ""} ${esc(i.game)} – ${esc(i.name)}</h3><span class="chip ${st}">${t("status_" + r.status)}</span></div>
      ${r.entry_name ? `<b>${esc(r.entry_name)}</b><br>` : ""}<span class="muted">${(r.people || []).map((p) => `${esc(p.name)} (${p.age}${p.gender}, ${esc(p.block)})${p.captain ? " ⭐" : ""}`).join(", ")}</span>
      ${Number(r.fee_due) && r.status === "confirmed" ? `<p style="margin:6px 0 0">${t("feeDue", { f: Number(r.fee_due) })} · <b style="color:${r.paid ? "var(--green)" : "var(--amber)"}">${r.paid ? t("paid") : t("unpaid")}</b></p>` : ""}
      ${r.team ? `<p style="margin:6px 0 0">👥 ${t("team", { t: esc(r.team) })}</p>` : ""}
      ${(r.slots || []).length ? `<div style="margin-top:8px"><b>${t("yourTimes")}</b>${r.slots.map((s) => `<div class="sched">🕒 ${SSP.fmtDate(s.starts_at)} ${SSP.fmtTime(s.starts_at).slice(0, 5)} · ${esc(s.label || "")}</div>`).join("")}</div>` : ""}
      ${r.status !== "cancelled" && (i.perf_fields || []).length ? `<details ${(i.perf_fields || []).some((k) => !(r.perf || {})[k]) ? "" : ""} style="margin-top:10px"><summary style="font-weight:700;cursor:pointer">🎵 ${t("details")} ${(i.perf_fields || []).every((k) => (r.perf || {})[k]) ? "✓" : "…"}</summary>
        ${i.team_mode === "group_self" && (i.group_max > 1) ? `<label>${t("groupName")}</label><input id="en_${r.id}" value="${esc(r.entry_name || "")}">` : ""}
        ${(i.perf_fields || []).map((k, x) => `<label>${esc(k)}</label><input id="pf_${r.id}_${x}" value="${esc((r.perf || {})[k] || "")}">`).join("")}
        <button class="btn" onclick="savePerf('${r.id}')">${t("saveDetails")}</button></details>` : ""}
      ${r.status !== "cancelled" ? `<button class="btn s" style="margin-top:10px" onclick="cancelReg('${r.id}')">${t("cancel")}</button>` : ""}</div>`; }).join("");
}
async function savePerf(id) {
  const r = MY.find((x) => x.id === id), i = itemById(r.item_id), perf = {};
  (i.perf_fields || []).forEach((k, x) => (perf[k] = document.getElementById(`pf_${id}_${x}`).value.trim()));
  const en = document.getElementById("en_" + id);
  const { error } = await sb.rpc("ev_save_perf", { p_reg: id, p_perf: perf, p_entry_name: en ? en.value : null });
  if (error) return toast(error.message, "err");
  await loadAll(); toast("✓"); render();
}
async function cancelReg(id) {
  if (!confirm(t("sure"))) return;
  const { error } = await sb.rpc("ev_cancel", { p_reg: id });
  if (error) return toast(error.message, "err");
  await loadAll(); render();
}

// ---------------- Schedule ----------------
async function renderSched() {
  const b = document.getElementById("body");
  const { data, error } = await sb.rpc("ev_schedule");
  if (error) return (b.innerHTML = `<div class="card err">${esc(error.message)}</div>`);
  if (!data.length) return (b.innerHTML = `<div class="card center muted">${t("noSched")}</div>`);
  const mineNames = new Set(MY.flatMap((r) => (r.people || []).map((p) => p.name.toLowerCase())));
  const day = (d) => new Date(d).toLocaleDateString(L === "gu" ? "gu-IN" : "en-IN", { timeZone: "Asia/Kolkata", weekday: "long", day: "numeric", month: "short" });
  const days = [...new Set(data.map((f) => day(f.starts_at)))];
  b.innerHTML = days.map((d) => `<div class="card"><h2>📅 ${d}</h2>${data.filter((f) => day(f.starts_at) === d).map((f) => {
    const me = [f.a, f.b].some((x) => x && [...mineNames].some((n) => x.toLowerCase().includes(n)));
    return `<div class="sched" style="${me ? "background:#fde68a" : ""}"><b>${SSP.fmtTime(f.starts_at).slice(0, 5)}</b> · ${f.icon} ${esc(f.item)} <span class="muted">· ${esc(f.venue || "")}</span><br>
      ${esc(f.a || "")}${f.b ? ` <span class="muted">vs</span> ${esc(f.b)}` : ""}${f.winner ? ` · 🏆 ${esc(f.winner === "A" ? f.a : f.winner === "B" ? f.b : "draw")}` : ""}</div>`; }).join("")}</div>`).join("");
}
boot();
