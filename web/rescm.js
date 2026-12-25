// Serenity Society Management — Phase 9 for residents (pilot flat; each part has its own switch):
// 🅿️ Parking (my vehicles, slots, two-wheeler zone, sticker / slot requests), 👥 Groups, 🛍️ Buy & sell (inside the society only),
// 🐾 Pets (register, vaccinations with reminders), 🧑‍🔧 Local services (on-call people from the daily-help directory, with ratings).
const Cm = (() => {
  Object.assign(TX.en, {
    tPark: "Parking", tParkSub: "Vehicles, slot, stickers", tGroups: "Groups", tGroupsSub: "Yoga, cricket, seniors…", tAds: "Buy & sell", tAdsSub: "Inside the society only", tPets: "Pets", tPetsSub: "Register, vaccinations", tSvc: "Local services", tSvcSub: "Plumber, electrician… ratings",
    cmBack: "‹ Back", cmSave: "Save", cmSaving: "Saving…", cmSaved: "Saved ✓", cmCancel: "Cancel", cmNone: "Nothing here yet.", cmReq: "required",
    pkMy: "My vehicles", pkSlots: "My car parking", pkNoSlot: "No car slot is given to your flat yet.", pkAdd: "➕ Add a vehicle", pkType: "Type", pkNumber: "Number (as on the plate)", pkNumPh: "GJ01AB1234",
    pkTypes: { car: "🚗 Car", ev_car: "🔌 Electric car", bike: "🏍️ Bike", scooter: "🛵 Scooter", ev_bike: "🔋 Electric two-wheeler", cycle: "🚲 Cycle", other: "🚙 Other" },
    pkSticker: "Sticker", pkNoSticker: "No sticker yet", pkZone: "Two-wheeler zone", pkRemove: "Remove", pkRemoveQ: "Remove this vehicle from your flat?", pkNeed: "Ask the committee", pkKinds: { slot: "A car slot", extra_slot: "An extra car slot", sticker: "A sticker / RFID", change: "A change in my parking" },
    pkNote: "Details", pkNotePh: "e.g. New car from 1 January", pkSend: "Send request", pkReqs: "My requests", pkSt: { pending: "Waiting", done: "Done", rejected: "Not approved", withdrawn: "Withdrawn" }, pkWithdraw: "Withdraw",
    pkRules: "Cars park only in the slot given to your flat; two-wheelers in your block's zone; visitors park outside the society (society rules 2.1–2.2). Up to {n} two-wheelers per flat.",
    grJoin: "Join", grLeave: "Leave", grAsk: "Ask to join", grPending: "Waiting for approval", grMember: "✓ Member", grMembers: "{n} members", grPost: "Write to the group", grSend: "Post", grNew: "➕ Suggest a new group", grName: "Group name", grAbout: "What is it for?", grMode: "Who can join", grOpen: "Anyone", grApproval: "With admin's approval", grSentNew: "Sent – the committee will check it ✓", grOnlyMembers: "Join to see and write messages.", grWaitApprove: "{n} waiting to join", grApprove: "Approve",
    adAll: "All", adMine: "My posts", adNew: "➕ New post", adType: "Type", adKind: { sell: "For sale", buy: "Want to buy", free: "Free", rent: "For rent" }, adCat: "Category", adTitle: "What is it?", adDetails: "Details", adPrice: "Price (₹)", adPricePh: "0 = discuss", adPhotos: "Photos (up to 4)",
    adInterested: "🙋 I'm interested", adMsg: "Message to the seller (optional)", adAsked: "✓ You showed interest", adReport: "⚑ Report", adReportQ: "Why should the committee check this post?", adSold: "Mark sold", adClose: "Close post", adRenew: "Renew 30 days", adAsks: "Interested", adUntil: "Till {d}", adSt: { active: "Live", sold: "Sold", closed: "Closed", removed: "Removed by committee", expired: "Expired" }, adFree: "Free", adDiscuss: "Price on talk", adOnly: "Only residents of the society see these posts.",
    ptAdd: "➕ Add a pet", ptName: "Name", ptSpecies: "Animal", ptSpeciesL: { dog: "🐕 Dog", cat: "🐈 Cat", bird: "🦜 Bird", fish: "🐟 Fish", other: "🐾 Other" }, ptBreed: "Breed", ptGender: "Gender", ptMale: "Male", ptFemale: "Female", ptDob: "Birth date", ptColour: "Colour",
    ptReg: "Registration no. (AMC)", ptFriendly: "Friendly with people", ptNeutered: "Neutered / spayed", ptVax: "Vaccinations", ptVaxAdd: "➕ Add vaccination", ptVaccine: "Vaccine", ptGiven: "Given on", ptNext: "Next due", ptVet: "Vet / clinic", ptDue: "Next: {v} on {d}", ptRemove: "Remove pet", ptRemoveQ: "Remove this pet from the register?", ptRemind: "We remind you 7 days before and on the due date.",
    svRate: "Rate", svYour: "Your rating: {n}★", svStars: "Stars", svComment: "Comment (optional)", svCall: "📞 Call", svNewOnly: "Shown after {n} ratings", svRatings: "{n} ratings", svFrom: "From {r}", svReviews: "What residents say", svUsed: "Rate only if you have used this person's service.",
    fCmType: "Choose the type.", fCmNumber: "Write the number as on the plate.", fCmNote: "Write a few words (at least 5 letters).", fCmName: "Write the name.", fCmTitle: "Write what it is (at least 4 letters).", fCmStars: "Choose 1 to 5 stars.", fCmBody: "Write the message.",
  });
  Object.assign(TX.gu, {
    tPark: "પાર્કિંગ", tParkSub: "વાહન, જગ્યા, સ્ટીકર", tGroups: "ગ્રુપ", tGroupsSub: "યોગ, ક્રિકેટ, વડીલો…", tAds: "લે-વેચ", tAdsSub: "ફક્ત સોસાયટીની અંદર", tPets: "પાળતુ પ્રાણી", tPetsSub: "નોંધણી, રસી", tSvc: "સ્થાનિક સેવા", tSvcSub: "પ્લમ્બર, ઇલેક્ટ્રિશિયન… રેટિંગ",
    cmBack: "‹ પાછા", cmSave: "સાચવો", cmSaving: "સાચવે છે…", cmSaved: "સાચવ્યું ✓", cmCancel: "રદ", cmNone: "હજી અહીં કંઈ નથી.", cmReq: "ફરજિયાત",
    pkMy: "મારા વાહન", pkSlots: "મારું કાર પાર્કિંગ", pkNoSlot: "આપના ફ્લેટને હજી કાર પાર્કિંગ ફાળવેલ નથી.", pkAdd: "➕ વાહન ઉમેરો", pkType: "પ્રકાર", pkNumber: "નંબર (પ્લેટ પ્રમાણે)",
    pkTypes: { car: "🚗 કાર", ev_car: "🔌 ઇલેક્ટ્રિક કાર", bike: "🏍️ બાઇક", scooter: "🛵 સ્કૂટર", ev_bike: "🔋 ઇલેક્ટ્રિક ટુ-વ્હીલર", cycle: "🚲 સાયકલ", other: "🚙 અન્ય" },
    pkSticker: "સ્ટીકર", pkNoSticker: "સ્ટીકર બાકી", pkZone: "ટુ-વ્હીલર જગ્યા", pkRemove: "કાઢો", pkRemoveQ: "આ વાહન આપના ફ્લેટમાંથી કાઢવું?", pkNeed: "કમિટીને વિનંતી", pkKinds: { slot: "કાર પાર્કિંગ", extra_slot: "વધારાનું કાર પાર્કિંગ", sticker: "સ્ટીકર / RFID", change: "પાર્કિંગમાં ફેરફાર" },
    pkNote: "વિગત", pkSend: "વિનંતી મોકલો", pkReqs: "મારી વિનંતીઓ", pkSt: { pending: "બાકી", done: "પૂરી", rejected: "નામંજૂર", withdrawn: "પાછી ખેંચી" }, pkWithdraw: "પાછી ખેંચો",
    pkRules: "કાર ફક્ત ફ્લેટને ફાળવેલ જગ્યામાં; ટુ-વ્હીલર બ્લોકની નક્કી જગ્યામાં; મુલાકાતીઓ સોસાયટીની બહાર (નિયમ 2.1–2.2). ફ્લેટ દીઠ {n} ટુ-વ્હીલર સુધી.",
    grJoin: "જોડાઓ", grLeave: "છોડો", grAsk: "જોડાવા વિનંતી", grPending: "મંજૂરી બાકી", grMember: "✓ સભ્ય", grMembers: "{n} સભ્ય", grPost: "ગ્રુપમાં લખો", grSend: "મોકલો", grNew: "➕ નવું ગ્રુપ સૂચવો", grName: "ગ્રુપનું નામ", grAbout: "શેના માટે?", grMode: "કોણ જોડાઈ શકે", grOpen: "કોઈ પણ", grApproval: "એડમિનની મંજૂરીથી", grSentNew: "મોકલ્યું – કમિટી ચકાસશે ✓", grOnlyMembers: "સંદેશ જોવા અને લખવા જોડાઓ.", grWaitApprove: "{n} જોડાવા રાહ જુએ છે", grApprove: "મંજૂર",
    adAll: "બધું", adMine: "મારી પોસ્ટ", adNew: "➕ નવી પોસ્ટ", adType: "પ્રકાર", adKind: { sell: "વેચવાનું", buy: "ખરીદવાનું", free: "મફત", rent: "ભાડે" }, adCat: "વિભાગ", adTitle: "શું છે?", adDetails: "વિગત", adPrice: "કિંમત (₹)", adPhotos: "ફોટા (4 સુધી)",
    adInterested: "🙋 મને રસ છે", adMsg: "વેચનારને સંદેશ (મરજિયાત)", adAsked: "✓ આપે રસ બતાવ્યો", adReport: "⚑ ફરિયાદ", adSold: "વેચાઈ ગયું", adClose: "પોસ્ટ બંધ", adRenew: "30 દિવસ લંબાવો", adAsks: "રસ ધરાવનાર", adUntil: "{d} સુધી", adSt: { active: "ચાલુ", sold: "વેચાયું", closed: "બંધ", removed: "કમિટીએ કાઢી", expired: "મુદત પૂરી" }, adFree: "મફત", adDiscuss: "વાત કરીને", adOnly: "આ પોસ્ટ ફક્ત સોસાયટીના રહેવાસીઓ જુએ છે.",
    ptAdd: "➕ પ્રાણી ઉમેરો", ptName: "નામ", ptSpecies: "પ્રાણી", ptSpeciesL: { dog: "🐕 કૂતરો", cat: "🐈 બિલાડી", bird: "🦜 પક્ષી", fish: "🐟 માછલી", other: "🐾 અન્ય" }, ptBreed: "જાતિ", ptGender: "જાતિ (નર/માદા)", ptMale: "નર", ptFemale: "માદા", ptDob: "જન્મ તારીખ", ptColour: "રંગ",
    ptReg: "નોંધણી નં. (AMC)", ptFriendly: "લોકો સાથે મિલનસાર", ptNeutered: "ખસીકરણ થયેલ", ptVax: "રસીકરણ", ptVaxAdd: "➕ રસી ઉમેરો", ptVaccine: "રસી", ptGiven: "આપી તારીખ", ptNext: "આગલી તારીખ", ptVet: "ડૉક્ટર / ક્લિનિક", ptDue: "આગલી: {v} – {d}", ptRemove: "પ્રાણી કાઢો", ptRemind: "તારીખના 7 દિવસ પહેલાં અને તે દિવસે યાદ અપાવીશું.",
    svRate: "રેટિંગ આપો", svYour: "આપનું રેટિંગ: {n}★", svStars: "સ્ટાર", svComment: "ટિપ્પણી (મરજિયાત)", svCall: "📞 ફોન", svNewOnly: "{n} રેટિંગ પછી દેખાશે", svRatings: "{n} રેટિંગ", svFrom: "{r} થી", svReviews: "રહેવાસીઓ શું કહે છે", svUsed: "આ વ્યક્તિની સેવા લીધી હોય તો જ રેટિંગ આપો.",
    fCmType: "પ્રકાર પસંદ કરો.", fCmNumber: "પ્લેટ પ્રમાણે નંબર લખો.", fCmNote: "થોડા શબ્દ લખો.", fCmName: "નામ લખો.", fCmTitle: "શું છે તે લખો.", fCmStars: "1 થી 5 સ્ટાર પસંદ કરો.", fCmBody: "સંદેશ લખો.",
  });
  let D = null, A = "park", VIEW = "list", CUR = null, F = {}, ERR = {}, BUSY = false, FILTER = "all";
  const dt = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
  const tl = (x, k) => (L === "gu" && x[k + "_gu"]) || x[k];
  const rs = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
  async function load() { try { const r = await sb.rpc("cm_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const KEY = { park: "parking", groups: "groups", ads: "ads", pets: "pets", svc: "svc" };
  const has = (a) => D?.pilot_ok === true && D[KEY[a]] != null;
  const todo = () => (has("park") ? D.parking.vehicles.filter((v) => !v.sticker).length : 0);
  function go(a, view, id) { A = a || A; APP = A; localStorage.setItem("res_app", A); VIEW = view || "list"; CUR = id || null; F = {}; ERR = {}; render(); window.scrollTo({ top: 0 }); }
  const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${esc(ERR[k])}</div>` : "");
  const inv = (k) => (ERR[k] ? ' class="inv" aria-invalid="true"' : "");
  const fld = (k, label, html, info) => `<div style="margin-top:10px"><label for="cf_${k}">${label}${info === false ? "" : " " + UIInfo.req()}</label>${html}${er(k)}</div>`;
  const opt = (k, label, info) => `<div style="margin-top:10px"><label for="cf_${k}">${label}${info ? " " + UIInfo.i(info) : ""}</label>`;
  const head = (ic, title, sub, c1, c2) => `<div class="card" data-keep style="background:linear-gradient(135deg,${c1},${c2});color:#fff"><div style="font-size:20px;font-weight:800">${ic} ${title}</div>${sub ? `<div style="opacity:.92;font-size:13.5px;margin-top:4px">${sub}</div>` : ""}</div>`;
  const back = (fn) => `<button class="btn s" onclick="${fn || `Cm.go('${A}')`}">${t("cmBack")}</button>`;
  const v = (id) => document.getElementById("cf_" + id)?.value ?? "";
  function fieldErrs(error) { if (error?.hint !== "bFields") return false; try { JSON.parse(error.details || "[]").forEach((x) => (ERR[x.f] = x.m)); } catch (_) {} return true; }
  async function save(rpc, args, okMsg, after) {
    BUSY = true; const { data, error } = await sb.rpc(rpc, args); BUSY = false;
    if (error) { if (fieldErrs(error)) { render(); setTimeout(() => document.querySelector(".ferr")?.scrollIntoView({ block: "center" }), 50); return null; } toast(E(error), "err"); return null; }
    if (okMsg) toast(okMsg); await load(); if (after) after(data); else go(A); return data || true;
  }
  async function upload(file, folder) {
    if (!file) return null; const { data: { user } } = await sb.auth.getUser();
    const blob = (typeof UICam !== "undefined" && (await UICam.shrink(file, 1400))) || file;
    const path = `${user.id}/${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
    const { error } = await sb.storage.from("community").upload(path, blob, { contentType: "image/jpeg" }); if (error) { toast(E(error), "err"); return false; } return path;
  }
  async function img(el) { for (const x of el.querySelectorAll("img[data-p]")) { const { data } = await sb.storage.from("community").createSignedUrl(x.dataset.p, 3600); if (data?.signedUrl) x.src = data.signedUrl; } }
  async function render() {
    if (typeof setBack === "function") setBack();
    if (!D) await load();
    if (!has(A)) { APP = "home"; localStorage.setItem("res_app", "home"); return openApp("home"); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    const fn = { park: park, groups: groups, ads: ads, pets: pets, svc: svc }[A];
    app.innerHTML = `<div class="rise">${fn()}</div>`; if (typeof tidy === "function") tidy(app); img(app);
  }
  // ---------- parking ----------
  function park() {
    const P = D.parking;
    if (VIEW === "add") return `${back()}<div class="card" style="margin-top:10px"><h3>${t("pkAdd")}</h3>
      ${fld("type", t("pkType"), `<select id="cf_type"${inv("type")}><option value="">–</option>${Object.entries(t("pkTypes")).map(([k, l]) => `<option value="${k}" ${F.type === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
      ${fld("number", t("pkNumber"), `<input id="cf_number" value="${esc(F.number || "")}" placeholder="${t("pkNumPh") || "GJ01AB1234"}" autocapitalize="characters" maxlength="14"${inv("number")}>`)}
      <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.pkAdd()" ${BUSY ? "disabled" : ""}>${BUSY ? t("cmSaving") : t("cmSave")}</button></div>`;
    if (VIEW === "req") return `${back()}<div class="card" style="margin-top:10px"><h3>📨 ${t("pkNeed")}</h3>
      ${fld("kind", t("pkNeed"), `<select id="cf_kind"${inv("kind")}>${Object.entries(t("pkKinds")).map(([k, l]) => `<option value="${k}" ${F.kind === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
      ${fld("note", t("pkNote"), `<textarea id="cf_note" rows="3" placeholder="${t("pkNotePh") || ""}"${inv("note")}>${esc(F.note || "")}</textarea>`)}
      <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.pkReq()">${t("pkSend")}</button></div>`;
    return `${head("🅿️", t("tPark"), t("pkRules", { n: P.limits.tw }), "#0f766e", "#1d4ed8")}
      <div class="card"><h3>🚗 ${t("pkSlots")}</h3>${P.slots.length ? P.slots.map((s) => `<div class="bdcard"><span class="bdic">🅿️</span><span class="bdtx"><b>${esc(s.code)}</b><small>${esc(s.level)}${s.zone ? " · " + esc(s.zone) : ""}${s.block ? " · " + esc(s.block) : ""}</small></span></div>`).join("") : `<p class="muted">${t("pkNoSlot")}</p>`}</div>
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">${t("pkMy")}</h3><button class="chipbtn" style="flex:0 0 auto" onclick="Cm.go('park','add')">${t("pkAdd")}</button></div>
        ${P.vehicles.length ? P.vehicles.map((x) => `<div class="bdcard"><span class="bdic">${(t("pkTypes")[x.type] || "🚙").split(" ")[0]}</span><span class="bdtx"><b class="mono">${esc(x.number)}</b>
          <small>${x.sticker ? `${t("pkSticker")}: ${esc(x.sticker)}` : `<span style="color:#d97706">${t("pkNoSticker")}</span>`}${x.zone ? ` · ${t("pkZone")}: ${esc(x.zone)}` : ""}</small></span>
          <button class="chipbtn" style="flex:0 0 auto;white-space:nowrap" onclick="Cm.pkRemove('${x.id}')" aria-label="${t("pkRemove")}">✖</button></div>`).join("") : `<p class="muted">${t("cmNone")}</p>`}</div>
      <div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h3 style="margin:0">${t("pkReqs")}</h3><button class="chipbtn" style="flex:0 0 auto" onclick="Cm.go('park','req')">📨 ${t("pkNeed")}</button></div>
        ${P.requests.length ? P.requests.map((r) => `<div class="bdcard"><span class="bdic">📨</span><span class="bdtx"><b>${t("pkKinds")[r.kind]}</b><small>${esc(r.note || "")}${r.reply ? ` · 💬 ${esc(r.reply)}` : ""} · ${dt(r.created_at)}</small></span>
          <span class="st ${r.status === "done" ? "ok" : r.status === "pending" ? "warn" : "bad"}">${t("pkSt")[r.status]}</span>${r.status === "pending" ? `<button class="chipbtn" style="flex:0 0 auto;white-space:nowrap" onclick="Cm.pkWithdraw('${r.id}')">${t("pkWithdraw")}</button>` : ""}</div>`).join("") : `<p class="muted">${t("cmNone")}</p>`}</div>`;
  }
  async function pkAdd() { F = { type: v("type"), number: v("number") }; ERR = {}; if (!F.type) ERR.type = t("fCmType"); if (F.number.replace(/\W/g, "").length < 4) ERR.number = t("fCmNumber"); if (Object.keys(ERR).length) return render();
    save("pk_vehicle_save", { p: { unit: D.units[0], type: F.type, number: F.number } }, t("cmSaved")); }
  async function pkRemove(id) { if (!confirm(t("pkRemoveQ"))) return; save("pk_vehicle_save", { p: { unit: D.units[0], remove: id } }, t("cmSaved")); }
  async function pkReq() { F = { kind: v("kind"), note: v("note") }; ERR = {}; if (F.note.trim().length < 5) ERR.note = t("fCmNote"); if (Object.keys(ERR).length) return render();
    save("pk_request", { p: { unit: D.units[0], kind: F.kind, note: F.note } }, t("cmSaved")); }
  async function pkWithdraw(id) { save("pk_request", { p: { unit: D.units[0], withdraw: id } }, t("cmSaved")); }
  // ---------- groups ----------
  function groups() {
    if (VIEW === "new") return `${back()}<div class="card" style="margin-top:10px"><h3>${t("grNew")}</h3>
      ${fld("name", t("grName"), `<input id="cf_name" maxlength="60" value="${esc(F.name || "")}"${inv("name")}>`)}${fld("about", t("grAbout"), `<textarea id="cf_about" rows="3"${inv("about")}>${esc(F.about || "")}</textarea>`)}
      ${fld("join_mode", t("grMode"), `<select id="cf_join_mode"><option value="open">${t("grOpen")}</option><option value="approval" ${F.join_mode === "approval" ? "selected" : ""}>${t("grApproval")}</option></select>`)}
      <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.grNew()">${t("cmSave")}</button></div>`;
    if (VIEW === "one") { const g = D.groups.find((x) => x.id === CUR); if (!g) { VIEW = "list"; return groups(); }
      const my = g.my || "", member = my.startsWith("active"), admin = my.endsWith("admin");
      return `${back()}<div class="card" style="margin-top:10px"><h2 style="margin:0">${g.icon} ${esc(tl(g, "name"))}</h2><p class="muted">${esc(g.about || "")} · ${t("grMembers", { n: g.members })}</p>
          ${g.status === "pending" ? `<div class="vbav">${t("grPending")}</div>` : member ? (admin ? "" : `<button class="btn s" onclick="Cm.grAct('leave')">${t("grLeave")}</button>`) : my.startsWith("pending") ? `<span class="st warn">${t("grPending")}</span>` : `<button class="btn" onclick="Cm.grAct('join')">${g.join_mode === "open" ? t("grJoin") : t("grAsk")}</button>`}</div>
        ${member ? `<div class="card" id="gr_post"><label for="cf_body">${t("grPost")}</label><textarea id="cf_body" rows="2" maxlength="2000"${inv("body")}>${esc(F.body || "")}</textarea>${er("body")}<button class="btn" id="cmGo" style="margin-top:8px" onclick="Cm.grAct('post')">${t("grSend")}</button></div>
          <div class="card">${(g.posts || []).length ? g.posts.map((p) => `<div style="padding:8px 0;border-bottom:1px solid var(--line)"><b>${esc(p.name || "")}</b> <small class="muted">${esc(p.unit || "")} · ${dt(p.at)}</small><div style="white-space:pre-wrap">${esc(p.body)}</div></div>`).join("") : `<p class="muted">${t("cmNone")}</p>`}</div>`
          : `<div class="card"><p class="muted">${t("grOnlyMembers")}</p></div>`}`; }
    const mine = D.groups.filter((g) => (g.my || "").startsWith("active")), other = D.groups.filter((g) => !(g.my || "").startsWith("active"));
    const card = (g) => `<button class="bdcard" onclick="Cm.go('groups','one','${g.id}')"><span class="bdic">${g.icon}</span><span class="bdtx"><b>${esc(tl(g, "name"))}</b><small>${t("grMembers", { n: g.members })}${g.about ? " · " + esc(g.about.slice(0, 60)) : ""}</small></span>
      ${(g.my || "").startsWith("active") ? `<span class="st ok">${t("grMember")}</span>` : (g.my || "").startsWith("pending") || g.status === "pending" ? `<span class="st warn">${t("grPending")}</span>` : ""}</button>`;
    return `${head("👥", t("tGroups"), "", "#9333ea", "#db2777")}${mine.length ? `<div class="card"><h3>${t("grMember")}</h3>${mine.map(card).join("")}</div>` : ""}
      <div class="card">${other.length ? other.map(card).join("") : `<p class="muted">${t("cmNone")}</p>`}<button class="btn s" style="margin-top:8px" onclick="Cm.go('groups','new')">${t("grNew")}</button></div>`;
  }
  async function grNew() { F = { name: v("name"), about: v("about"), join_mode: v("join_mode") }; ERR = {}; if (F.name.trim().length < 3) ERR.name = t("fCmName"); if (F.about.trim().length < 10) ERR.about = t("fCmNote"); if (Object.keys(ERR).length) return render();
    save("cm_group_act", { p: { action: "propose", ...F } }, t("grSentNew")); }
  async function grAct(a) { if (a === "post") { F.body = v("body"); ERR = {}; if (F.body.trim().length < 2) { ERR.body = t("fCmBody"); return render(); } }
    if (a === "leave" && !confirm(t("grLeave") + "?")) return;
    save("cm_group_act", { p: { action: a, group_id: CUR, body: F.body } }, a === "post" ? "✓" : t("cmSaved"), () => go("groups", "one", CUR)); }
  // ---------- buy & sell ----------
  function ads() {
    const S = D.ads, cat = (k) => (S.cats.find((c) => c[0] === k) || [k, k])[1];
    const price = (a) => (a.kind === "free" ? t("adFree") : a.price ? rs(a.price) : a.kind === "buy" ? "" : t("adDiscuss"));
    if (VIEW === "new") return `${back()}<div class="card" style="margin-top:10px"><h3>${t("adNew")}</h3><p class="muted" style="font-size:12.5px">${t("adOnly")}</p>
      ${fld("kind", t("adType"), `<div class="chips" role="radiogroup">${Object.entries(t("adKind")).map(([k, l]) => `<button type="button" class="chipbtn ${F.kind === k ? "on" : ""}" onclick="Cm.adPick('${k}')">${l}</button>`).join("")}</div>`).replace('for="cf_kind"', "")}
      ${fld("category", t("adCat"), `<select id="cf_category"${inv("category")}><option value="">–</option>${S.cats.map(([k, l]) => `<option value="${k}" ${F.category === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
      ${fld("title", t("adTitle"), `<input id="cf_title" maxlength="100" value="${esc(F.title || "")}"${inv("title")}>`)}
      ${opt("details", t("adDetails"))}<textarea id="cf_details" rows="3" maxlength="1500">${esc(F.details || "")}</textarea></div>
      ${F.kind === "sell" || F.kind === "rent" ? fld("price", t("adPrice"), `<input id="cf_price" type="number" min="0" inputmode="numeric" placeholder="${t("adPricePh") || ""}" value="${esc(F.price ?? "")}"${inv("price")}>`) : ""}
      ${opt("photos", t("adPhotos"))}<input id="cf_photos" type="file" accept="image/*" multiple>${er("photos")}</div>
      <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.adSave()" ${BUSY ? "disabled" : ""}>${BUSY ? t("cmSaving") : t("cmSave")}</button></div>`;
    if (VIEW === "one") { const a = S.list.find((x) => x.id === CUR); if (!a) { VIEW = "list"; return ads(); }
      return `${back()}<div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">${t("adKind")[a.kind]} · ${cat(a.category)} · ${esc(a.unit)} · ${dt(a.created_at)}</div><h2 style="margin:4px 0">${esc(a.title)}</h2>
          <div style="font-size:20px;font-weight:800">${price(a)}</div>${a.details ? `<p style="white-space:pre-wrap">${esc(a.details)}</p>` : ""}
          <div style="display:flex;gap:6px;flex-wrap:wrap">${a.photos.map((p) => `<img data-p="${esc(p)}" alt="" style="width:46%;max-width:220px;border-radius:12px;background:var(--line);aspect-ratio:1;object-fit:cover">`).join("")}</div>
          <p class="muted" style="font-size:12.5px">${t("adSt")[a.status]} · ${t("adUntil", { d: dt(a.expires_at) })}</p></div>
        ${a.mine ? `<div class="card"><h3>${t("adAsks")} (${a.interested})</h3>${(a.asks || []).map((x) => `<div class="bdcard"><span class="bdic">🙋</span><span class="bdtx"><b>${esc(x.name || "")} · ${esc(x.unit)}</b><small>${esc(x.msg || "")} · ${dt(x.at)}</small></span></div>`).join("") || `<p class="muted">${t("cmNone")}</p>`}
            ${a.status === "active" ? `<div class="row" style="gap:6px;margin-top:8px"><button class="btn" onclick="Cm.adMine('sold')">${t("adSold")}</button><button class="btn s" onclick="Cm.adMine('closed')">${t("adClose")}</button></div>` : a.status === "expired" ? `<button class="btn" onclick="Cm.adMine('renew')">${t("adRenew")}</button>` : ""}</div>`
          : a.status === "active" ? `<div class="card">${a.i_asked ? `<p>${t("adAsked")}</p>` : `<label for="cf_msg">${t("adMsg")}</label><input id="cf_msg" maxlength="300"><button class="btn" id="cmGo" style="width:100%;margin-top:8px;min-height:48px" onclick="Cm.adAct('interest')">${t("adInterested")}</button>`}
            <button class="chipbtn" style="flex:0 0 auto;white-space:nowrap" style="margin-top:10px" onclick="Cm.adAct('report')">${t("adReport")}</button></div>` : ""}`; }
    const list = S.list.filter((a) => (FILTER === "mine" ? a.mine : FILTER === "all" ? a.status === "active" && !a.mine || (a.status === "active" && a.mine) : a.category === FILTER && a.status === "active"));
    return `${head("🛍️", t("tAds"), t("adOnly"), "#ea580c", "#db2777")}
      <div class="chips" style="margin:8px 0;display:flex;gap:6px;overflow-x:auto">${[["all", t("adAll")], ["mine", t("adMine")], ...S.cats].map(([k, l]) => `<button class="chipbtn ${FILTER === k ? "on" : ""}" onclick="Cm.filter('${k}')">${l}</button>`).join("")}</div>
      <button class="btn" style="width:100%;margin-bottom:10px" onclick="Cm.go('ads','new')">${t("adNew")}</button>
      <div class="card">${list.length ? list.map((a) => `<button class="bdcard" onclick="Cm.go('ads','one','${a.id}')"><span class="bdic">${a.photos[0] ? `<img data-p="${esc(a.photos[0])}" alt="" style="width:42px;height:42px;border-radius:10px;object-fit:cover">` : (cat(a.category).split(" ")[0])}</span>
          <span class="bdtx"><b>${esc(a.title)}</b><small>${t("adKind")[a.kind]} · ${esc(a.unit)}${a.mine && a.status !== "active" ? " · " + t("adSt")[a.status] : ""}</small></span><span class="st ${a.kind === "free" ? "ok" : ""}">${price(a)}</span></button>`).join("") : `<p class="muted">${t("cmNone")}</p>`}</div>`;
  }
  function adKeep() { ["category", "title", "details", "price"].forEach((k) => { const x = document.getElementById("cf_" + k); if (x) F[k] = x.value; }); }
  function adPick(k) { adKeep(); F.kind = k; delete ERR.kind; render(); }
  async function adSave() {
    adKeep(); ERR = {}; if (!F.kind) ERR.kind = t("fCmType"); if (!F.category) ERR.category = t("fCmType"); if ((F.title || "").trim().length < 4) ERR.title = t("fCmTitle");
    const files = [...(document.getElementById("cf_photos")?.files || [])]; if (files.length > 4) ERR.photos = t("adPhotos");
    if (Object.keys(ERR).length) return render();
    BUSY = true; render(); const photos = []; for (const f of files.slice(0, 4)) { const p = await upload(f, "ads"); if (p === false) { BUSY = false; return render(); } if (p) photos.push(p); }
    BUSY = false; save("cm_ad_save", { p: { unit: D.units[0], kind: F.kind, category: F.category, title: F.title, details: F.details, price: F.price === "" ? null : F.price, photos } }, t("cmSaved"));
  }
  async function adAct(a) { let msg = a === "interest" ? v("msg") : prompt(t("adReportQ")); if (msg === null) return;
    const { error } = await sb.rpc("cm_ad_act", { p_id: CUR, p_action: a, p_msg: msg }); if (error) return toast(fieldErrs(error) ? Object.values(ERR)[0] : E(error), "err");
    toast(t("cmSaved")); await load(); go("ads", "one", CUR); }
  async function adMine(a) { save("cm_ad_save", { p: { unit: D.units[0], id: CUR, action: a } }, t("cmSaved"), () => go("ads", "one", CUR)); }
  // ---------- pets ----------
  function pets() {
    const P = D.pets;
    if (VIEW === "add") { const p = P.find((x) => x.id === CUR) || F;
      return `${back()}<div class="card" style="margin-top:10px"><h3>${CUR ? "✏️ " + esc(p.name) : t("ptAdd")}</h3>
        ${fld("name", t("ptName"), `<input id="cf_name" maxlength="40" value="${esc(F.name ?? p.name ?? "")}"${inv("name")}>`)}
        ${fld("species", t("ptSpecies"), `<select id="cf_species"${inv("species")}><option value="">–</option>${Object.entries(t("ptSpeciesL")).map(([k, l]) => `<option value="${k}" ${(F.species ?? p.species) === k ? "selected" : ""}>${l}</option>`).join("")}</select>`)}
        ${opt("breed", t("ptBreed"))}<input id="cf_breed" value="${esc(p.breed || "")}"></div>
        ${opt("gender", t("ptGender"))}<select id="cf_gender"><option value="">–</option><option value="male" ${p.gender === "male" ? "selected" : ""}>${t("ptMale")}</option><option value="female" ${p.gender === "female" ? "selected" : ""}>${t("ptFemale")}</option></select></div>
        ${opt("dob", t("ptDob"))}<input id="cf_dob" type="date" value="${esc(p.dob || "")}"${inv("dob")}>${er("dob")}</div>${opt("colour", t("ptColour"))}<input id="cf_colour" value="${esc(p.colour || "")}"></div>
        ${opt("reg_no", t("ptReg"), "Registration with the Municipal Corporation, if done.")}<input id="cf_reg_no" value="${esc(p.reg_no || "")}"></div>
        <label class="chk" style="margin-top:10px"><input type="checkbox" id="cf_friendly" ${p.friendly ? "checked" : ""}> ${t("ptFriendly")}</label><label class="chk"><input type="checkbox" id="cf_neutered" ${p.neutered ? "checked" : ""}> ${t("ptNeutered")}</label>
        ${opt("photo", "📷")}<input id="cf_photo" type="file" accept="image/*"></div>
        <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.ptSave()">${t("cmSave")}</button>${CUR ? `<button class="btn s" style="width:100%;margin-top:8px" onclick="Cm.ptRemove()">${t("ptRemove")}</button>` : ""}</div>`; }
    if (VIEW === "vax") { const p = P.find((x) => x.id === CUR);
      return `${back()}<div class="card" style="margin-top:10px"><h3>💉 ${esc(p.name)} – ${t("ptVaxAdd")}</h3><p class="muted" style="font-size:12.5px">${t("ptRemind")}</p>
        ${fld("vaccine", t("ptVaccine"), `<input id="cf_vaccine" list="ptvl" value="${esc(F.vaccine || "")}"${inv("vaccine")}><datalist id="ptvl"><option>Anti-rabies</option><option>DHPPi (multi)</option><option>Deworming</option><option>Feline tricat</option></datalist>`)}
        ${fld("given_on", t("ptGiven"), `<input id="cf_given_on" type="date" value="${esc(F.given_on || "")}"${inv("given_on")}>`)}
        ${opt("next_due", t("ptNext"))}<input id="cf_next_due" type="date" value="${esc(F.next_due || "")}"${inv("next_due")}>${er("next_due")}</div>${opt("vet", t("ptVet"))}<input id="cf_vet" value="${esc(F.vet || "")}"></div>
        ${opt("card", "📄")}<input id="cf_card" type="file" accept="image/*"></div>
        <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.ptVax()">${t("cmSave")}</button></div>`; }
    return `${head("🐾", t("tPets"), t("ptRemind"), "#a16207", "#ea580c")}
      ${P.map((p) => `<div class="card"><div style="display:flex;gap:12px;align-items:center">${p.photo_path ? `<img data-p="${esc(p.photo_path)}" alt="" style="width:64px;height:64px;border-radius:16px;object-fit:cover;background:var(--line)">` : `<span style="font-size:42px">${(t("ptSpeciesL")[p.species] || "🐾").split(" ")[0]}</span>`}
          <div style="flex:1"><b style="font-size:18px">${esc(p.name)}</b><div class="muted" style="font-size:13px">${t("ptSpeciesL")[p.species]}${p.breed ? " · " + esc(p.breed) : ""}${p.dob ? " · " + dt(p.dob) : ""}</div>
          ${p.next_due ? `<div style="font-size:13px;color:${new Date(p.next_due) <= new Date(Date.now() + 7 * 864e5) ? "#d97706" : "inherit"}">💉 ${t("ptDue", { v: esc(p.vax.find((x) => x.next_due === p.next_due)?.vaccine || ""), d: dt(p.next_due) })}</div>` : ""}</div>
          <button class="chipbtn" style="flex:0 0 auto;white-space:nowrap" onclick="Cm.go('pets','add','${p.id}')">✏️</button></div>
        <details style="margin-top:8px"><summary>${t("ptVax")} (${p.vax.length})</summary>${p.vax.map((x) => `<div style="font-size:13px;padding:4px 0">💉 ${esc(x.vaccine)} · ${dt(x.given_on)}${x.next_due ? ` → ${dt(x.next_due)}` : ""}${x.vet ? ` · ${esc(x.vet)}` : ""}</div>`).join("")}</details>
        <button class="btn s" style="margin-top:8px" onclick="Cm.go('pets','vax','${p.id}')">${t("ptVaxAdd")}</button></div>`).join("")}
      <button class="btn" style="width:100%" onclick="Cm.go('pets','add')">${t("ptAdd")}</button>`;
  }
  async function ptSave() {
    F = { name: v("name"), species: v("species") }; ERR = {}; if (F.name.trim().length < 2) ERR.name = t("fCmName"); if (!F.species) ERR.species = t("fCmType");
    if (Object.keys(ERR).length) return render();
    const photo = await upload(document.getElementById("cf_photo")?.files[0], "pets"); if (photo === false) return;
    save("cm_pet_save", { p: { unit: D.units[0], id: CUR, name: F.name, species: F.species, breed: v("breed"), gender: v("gender"), dob: v("dob"), colour: v("colour"), reg_no: v("reg_no"),
      friendly: document.getElementById("cf_friendly").checked, neutered: document.getElementById("cf_neutered").checked, photo_path: photo } }, t("cmSaved"));
  }
  async function ptRemove() { if (!confirm(t("ptRemoveQ") || "?")) return; save("cm_pet_save", { p: { unit: D.units[0], id: CUR, remove: true } }, t("cmSaved")); }
  async function ptVax() {
    F = { vaccine: v("vaccine"), given_on: v("given_on"), next_due: v("next_due"), vet: v("vet") }; ERR = {}; if (F.vaccine.trim().length < 2) ERR.vaccine = t("fCmName"); if (!F.given_on) ERR.given_on = t("cmReq");
    if (Object.keys(ERR).length) return render();
    const card = await upload(document.getElementById("cf_card")?.files[0], "pets"); if (card === false) return;
    save("cm_pet_save", { p: { unit: D.units[0], id: CUR, vax: { ...F, file_path: card } } }, t("cmSaved"));
  }
  // ---------- local services ----------
  function svc() {
    const S = D.svc, trade = (k) => S.trades.find((x) => x.k === k);
    if (VIEW === "rate") { const p = S.people.find((x) => x.id === CUR);
      return `${back()}<div class="card" style="margin-top:10px"><h3>⭐ ${esc(p.name)}</h3><p class="muted" style="font-size:12.5px">${t("svUsed")}</p>
        ${fld("stars", t("svStars"), `<div class="chips" id="cf_stars">${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="chipbtn ${Number(F.stars) === n ? "on" : ""}" aria-label="${n}" onclick="Cm.svPick(${n})">${"★".repeat(n)}</button>`).join("")}</div>`)}
        ${opt("comment", t("svComment"))}<textarea id="cf_comment" rows="3" maxlength="500">${esc(F.comment ?? p.my_rating?.comment ?? "")}</textarea>${er("comment")}</div>
        <button class="btn" id="cmGo" style="width:100%;margin-top:14px;min-height:48px" onclick="Cm.svSave()">${t("cmSave")}</button></div>`; }
    const by = {}; S.people.forEach((p) => { const k = (p.trades || []).find((x) => trade(x)) || "other"; (by[k] ||= []).push(p); });
    return `${head("🧑‍🔧", t("tSvc"), "", "#0369a1", "#0f766e")}
      ${Object.entries(by).map(([k, list]) => `<div class="card"><h3>${esc(L === "gu" ? trade(k)?.gu || trade(k)?.name || k : trade(k)?.name || k)}</h3>${list.map((p) => `<div class="bdcard"><span class="bdic">🧑‍🔧</span><span class="bdtx"><b>${esc(p.name)}</b>
          <small>${p.avg_rating ? `⭐ ${p.avg_rating} · ${t("svRatings", { n: p.n_ratings })}` : t("svNewOnly", { n: S.min_ratings })}${p.rates[0] ? ` · ${t("svFrom", { r: rs(p.rates[p.rates.length - 1].rate) })}` : ""}${p.my_rating ? ` · ${t("svYour", { n: p.my_rating.stars })}` : ""}</small>
          ${p.reviews.length ? `<small class="muted">“${esc(p.reviews[0].comment)}”</small>` : ""}</span>
          <span style="display:flex;flex-direction:column;gap:4px;flex:0 0 auto">${p.mobile ? `<a class="chipbtn" style="flex:0 0 auto;white-space:nowrap" href="tel:${esc(p.mobile)}">${t("svCall")}</a>` : ""}<button class="chipbtn" style="flex:0 0 auto;white-space:nowrap" onclick="Cm.go('svc','rate','${p.id}')">${t("svRate")}</button></span></div>`).join("")}</div>`).join("") || `<div class="card"><p class="muted">${t("cmNone")}</p></div>`}`;
  }
  function svPick(n) { F.comment = v("comment"); F.stars = n; delete ERR.stars; render(); }
  async function svSave() { F.comment = v("comment"); ERR = {}; if (!F.stars) { ERR.stars = t("fCmStars"); return render(); }
    const { error } = await sb.rpc("cm_svc_rate", { p_staff: CUR, p_stars: F.stars, p_comment: F.comment }); if (error) { if (fieldErrs(error)) return render(); return toast(E(error), "err"); }
    toast(t("cmSaved")); await load(); go("svc"); }
  function filter(k) { FILTER = k; render(); }
  return { load, has, todo, go, render, open: () => has(A), app: () => A, pkAdd, pkRemove, pkReq, pkWithdraw, grNew, grAct, adPick, adSave, adAct, adMine, ptSave, ptRemove, ptVax, svPick, svSave, filter };
})();
