// Serenity Society Management — Helpdesk for residents (pilot flats + committee; "Helpdesk" switch in admin settings)
// Raise a complaint (inside my flat / common area), photos or one short video, track status with ETA and comments,
// confirm (rate) or reopen within the set days, and "Me too" on common-area complaints of my block.
const Hd = (() => {
  Object.assign(TX.en, {
    tHd: "Helpdesk", tHdSub: "Complaints & service requests", hdIntro: "Report a problem in your flat or in a common area. You can follow it here until it is fixed.",
    hdNew: "➕ Raise a complaint", hdMine: "My flat", hdBlock: "In my block", hdBack: "‹ Back", hdNone: "No complaints here.", hdNoneBlock: "No open common-area complaints in your block.",
    hdKind: "Where is the problem?", hdKFlat: "🏠 Inside my flat", hdKCommon: "🏢 Common area", hdUnit: "Flat", hdCat: "Category", hdSub: "What exactly?", hdBlk: "Block", hdWhole: "Whole society area (gate, garden, club house …)",
    hdArea: "Place", hdAreaPh: "e.g. E block lift lobby", hdFloor: "Floor", hdDesc: "Describe the problem", hdDescPh: "e.g. Kitchen tap drips all night; water collects under the sink",
    hdMedia: "Photos or video", hdMediaInfo: "Up to 3 photos, or one video of up to 30 seconds. Photos help the staff bring the right tools.", hdVisit: "Best time to visit", hdVisitPh: "e.g. after 6 pm, or Sunday morning",
    hdSend: "Send complaint", hdSending: "Sending…", hdSent: "Sent ✓ Complaint {n}", hdReqd: "required", hdFix: "Please correct the {n} field(s) marked in red.",
    hdKindInfo: "Inside my flat: plumbing, electrical etc. in your home. Common area: lifts, corridors, garden, parking – others in your block can add 'Me too'.",
    hdSafety: "Safety problems (lift stuck, fire, leakage, sparking) are marked urgent and reach the team at once.",
    hdSt: { new: "New", assigned: "Assigned", in_progress: "In progress", on_hold: "On hold", resolved: "Resolved", closed: "Closed", cancelled: "Withdrawn" },
    hdPri: { low: "Low", medium: "Medium", high: "High", urgent: "Urgent" }, hdEta: "Expected by {d}", hdDue: "Target {d}", hdBy: "Raised by {n}", hdWith: "With {n}",
    hdMeToo: "👍 Me too", hdMeTooOn: "👍 You +1'd", hdMeTooInfo: "Tap if you face the same problem. It moves the complaint up instead of a new one.", hdN: "{n} flats",
    hdThread: "Updates", hdMsg: "Write a message", hdMsgPh: "e.g. Please come after 6 pm", hdMsgSend: "Send", hdConfirmT: "Is it fixed?", hdConfirmInfo: "Confirm with stars to close it, or reopen within {d} days if the problem is still there.",
    hdYes: "✅ Yes, fixed", hdNo: "↩️ Not fixed – reopen", hdStars: "Rate the work", hdNote: "Comment (optional)", hdWhy: "What is still wrong?", hdClosedT: "Closed · {r}★",
    hdWithdraw: "Withdraw", hdWithdrawQ: "Withdraw this complaint?", hdHold: "On hold: {r}", hdResolution: "Done: {r}", hdBefore: "Before", hdAfter: "After",
    fHdKind: "Choose inside my flat or common area.", fHdCat: "Choose a category.", fHdSub: "Choose what exactly is wrong.", fHdDesc: "Describe the problem (at least 10 letters).",
    fHdArea: "Write where it is.", fHdBlk: "Choose the block, or tick whole society area.", fHdMedia: "Up to 3 photos, or one video of up to 30 seconds (not both).", fHdStars: "Choose 1 to 5 stars.", fHdWhy: "Write what is still wrong (at least 5 letters).",
    hdOpenN: "{n} open", hdNeedConfirm: "{n} complaint(s) fixed – please confirm",
  });
  Object.assign(TX.gu, {
    tHd: "હેલ્પડેસ્ક", tHdSub: "ફરિયાદ અને સેવા વિનંતી", hdIntro: "આપના ફ્લેટ કે કોમન વિસ્તારની તકલીફ જણાવો. ઉકેલ આવે ત્યાં સુધી અહીં જોઈ શકો.",
    hdNew: "➕ ફરિયાદ નોંધાવો", hdMine: "મારો ફ્લેટ", hdBlock: "મારા બ્લોકમાં", hdBack: "‹ પાછા", hdNone: "અહીં કોઈ ફરિયાદ નથી.", hdNoneBlock: "આપના બ્લોકમાં કોમન વિસ્તારની કોઈ ખુલ્લી ફરિયાદ નથી.",
    hdKind: "તકલીફ ક્યાં છે?", hdKFlat: "🏠 મારા ફ્લેટમાં", hdKCommon: "🏢 કોમન વિસ્તાર", hdUnit: "ફ્લેટ", hdCat: "પ્રકાર", hdSub: "બરાબર શું?", hdBlk: "બ્લોક", hdWhole: "આખી સોસાયટીનો વિસ્તાર (ગેટ, બગીચો, ક્લબ હાઉસ …)",
    hdArea: "જગ્યા", hdAreaPh: "દા.ત. E બ્લોક લિફ્ટ લોબી", hdFloor: "માળ", hdDesc: "તકલીફ લખો", hdDescPh: "દા.ત. રસોડાનો નળ આખી રાત ટપકે છે",
    hdMedia: "ફોટા કે વિડિયો", hdMediaInfo: "3 ફોટા સુધી, અથવા 30 સેકન્ડ સુધીનો એક વિડિયો.", hdVisit: "આવવાનો યોગ્ય સમય", hdVisitPh: "દા.ત. સાંજે 6 પછી",
    hdSend: "ફરિયાદ મોકલો", hdSending: "મોકલાય છે…", hdSent: "મોકલ્યું ✓ ફરિયાદ {n}", hdReqd: "જરૂરી", hdFix: "લાલ નિશાનવાળી {n} વિગત સુધારો.",
    hdKindInfo: "મારા ફ્લેટમાં: ઘરની અંદરની તકલીફ. કોમન વિસ્તાર: લિફ્ટ, પેસેજ, બગીચો, પાર્કિંગ – બ્લોકના બીજા 'મને પણ' કહી શકે.",
    hdSafety: "સલામતીની તકલીફ (લિફ્ટ અટકી, આગ, લીકેજ, તણખા) તાત્કાલિક ગણાય છે.",
    hdSt: { new: "નવી", assigned: "સોંપાઈ", in_progress: "કામ ચાલુ", on_hold: "રોકાયેલ", resolved: "ઉકેલાઈ", closed: "બંધ", cancelled: "પાછી ખેંચી" },
    hdPri: { low: "ઓછી", medium: "મધ્યમ", high: "ઊંચી", urgent: "તાત્કાલિક" }, hdEta: "{d} સુધીમાં", hdDue: "લક્ષ્ય {d}", hdBy: "{n} એ નોંધાવી", hdWith: "{n} પાસે",
    hdMeToo: "👍 મને પણ", hdMeTooOn: "👍 આપે +1 કર્યું", hdMeTooInfo: "આપને પણ આ તકલીફ હોય તો દબાવો.", hdN: "{n} ફ્લેટ",
    hdThread: "અપડેટ", hdMsg: "સંદેશ લખો", hdMsgPh: "દા.ત. સાંજે 6 પછી આવજો", hdMsgSend: "મોકલો", hdConfirmT: "ઉકેલ આવ્યો?", hdConfirmInfo: "સ્ટાર આપી બંધ કરો, અથવા {d} દિવસમાં ફરી ખોલો.",
    hdYes: "✅ હા, ઉકેલાયું", hdNo: "↩️ નથી – ફરી ખોલો", hdStars: "કામને રેટ કરો", hdNote: "ટિપ્પણી (મરજિયાત)", hdWhy: "હજી શું ખોટું છે?", hdClosedT: "બંધ · {r}★",
    hdWithdraw: "પાછી ખેંચો", hdWithdrawQ: "આ ફરિયાદ પાછી ખેંચવી છે?", hdHold: "રોકાયેલ: {r}", hdResolution: "કર્યું: {r}", hdBefore: "પહેલાં", hdAfter: "પછી",
    fHdKind: "ફ્લેટમાં કે કોમન વિસ્તાર પસંદ કરો.", fHdCat: "પ્રકાર પસંદ કરો.", fHdSub: "બરાબર શું તે પસંદ કરો.", fHdDesc: "તકલીફ લખો (ઓછામાં ઓછા 10 અક્ષર).",
    fHdArea: "જગ્યા લખો.", fHdBlk: "બ્લોક પસંદ કરો, અથવા આખી સોસાયટી.", fHdMedia: "3 ફોટા અથવા 30 સેકન્ડનો એક વિડિયો (બંને નહીં).", fHdStars: "1 થી 5 સ્ટાર પસંદ કરો.", fHdWhy: "હજી શું ખોટું છે તે લખો.",
    hdOpenN: "{n} ખુલ્લી", hdNeedConfirm: "{n} ફરિયાદ ઉકેલાઈ – કૃપા કરીને ખાતરી કરો",
  });
  const HD_Q = new URLSearchParams(location.search).get("hd");
  let D = null, VIEW = "list", TABK = "mine", CUR = null, F = {}, ERR = {}, BUSY = false, MEDIA = [], CF = null;
  const OPEN = ["new", "assigned", "in_progress", "on_hold"];
  const fdt = (d) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "Asia/Kolkata" }) : "");
  const stc = (s) => ({ new: "warn", assigned: "info", in_progress: "info", on_hold: "warn", resolved: "ok", closed: "ok", cancelled: "" })[s] || "";
  const chip = (s) => `<span class="st ${stc(s)}">${t("hdSt")[s] || s}</span>`;
  const catL = (c) => (L === "gu" && c.name_gu) || c.name, subL = (s) => (L === "gu" && s.gu) || s.en;
  const cat = (id) => (D?.cats || []).find((c) => c.id === id);
  async function load() { try { const r = await sb.rpc("hd_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const openCount = () => (D?.mine || []).filter((x) => OPEN.includes(x.status)).length;
  const toConfirm = () => (D?.mine || []).filter((x) => x.status === "resolved").length;
  function go(tab) {
    APP = "helpdesk"; localStorage.setItem("res_app", "helpdesk");
    if (tab === "new") { VIEW = "new"; F = { unit: D?.units?.[0]?.unit || "", kind: "", category: "", subcat: "", area_block: "", society_wide: false }; ERR = {}; MEDIA = []; }
    else if (tab && tab.length > 20) { VIEW = "one"; CUR = tab; CF = null; } else { VIEW = "list"; if (tab) TABK = tab; }
    render();
  }
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return openApp("home"); }
    if (HD_Q && VIEW === "list" && !CUR) { history.replaceState(null, "", location.pathname); VIEW = "one"; CUR = HD_Q; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (VIEW === "new") return renderNew();
    if (VIEW === "one") return renderOne();
    const list = TABK === "mine" ? D.mine : D.block;
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#b45309,#7c2d12);color:#fff"><div style="font-size:20px;font-weight:800">🛠️ ${t("tHd")}</div><div style="opacity:.9;font-size:13.5px;margin-top:4px">${t("hdIntro")}</div></div>
      <button class="btn" id="hdNewBtn" style="width:100%;min-height:48px;margin:4px 0 8px" onclick="Hd.go('new')">${t("hdNew")}</button>
      <div class="bdchips" role="tablist"><button role="tab" aria-selected="${TABK === "mine"}" class="${TABK === "mine" ? "on" : ""}" onclick="Hd.go('mine')">🏠 ${t("hdMine")}${openCount() ? ` · ${openCount()}` : ""}</button>
        <button role="tab" aria-selected="${TABK === "block"}" class="${TABK === "block" ? "on" : ""}" onclick="Hd.go('block')">🏢 ${t("hdBlock")}${D.block.length ? ` · ${D.block.length}` : ""}</button></div>
      <div class="card">${list.length ? list.map(card).join("") : `<p class="muted">${TABK === "mine" ? t("hdNone") : t("hdNoneBlock")}</p>`}</div></div>`;
  }
  const card = (x) => { const c = cat(x.category) || { icon: "🛠️" };
    return `<button class="bdcard hdcard ${x.safety ? "em" : ""}" onclick="Hd.go('${x.id}')"><span class="bdic" aria-hidden="true">${c.icon}</span><span class="bdtx"><b>${esc((c.name && catL(c)) || x.cat_name)} – ${esc(x.sub_name || "")}</b>
      <small>${esc(x.no)} · ${esc(x.kind === "common" ? x.area || "" : x.unit)} · ${fdt(x.created_at)}</small>
      <small>${chip(x.status)}${x.overdue ? ` <span class="st bad">⏰</span>` : ""}${x.kind === "common" && x.metoo ? ` · 👍 ${x.metoo}` : ""}${x.assignee ? ` · ${t("hdWith", { n: esc(x.assignee.name) })}` : ""}</small></span>
      ${TABK === "block" ? `<span class="hdmt ${x.metoo_me ? "on" : ""}">👍 ${x.metoo}</span>` : ""}</button>`; };
  // ---------- raise ----------
  const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${ERR[k]}</div>` : ""), inv = (k) => (ERR[k] ? ' class="inv" aria-invalid="true"' : "");
  function keep() {
    const v = (id) => document.getElementById(id)?.value;
    if (document.getElementById("hdDesc")) F.description = v("hdDesc");
    if (document.getElementById("hdArea")) F.area = v("hdArea");
    if (document.getElementById("hdFloor")) F.floor = v("hdFloor");
    if (document.getElementById("hdVisit")) F.visit_pref = v("hdVisit");
    if (document.getElementById("hdUnit")) F.unit = v("hdUnit");
  }
  function set(k, v) { keep(); F[k] = v; if (k === "category") F.subcat = ""; if (k === "society_wide") F.area_block = ""; delete ERR[k]; renderNew(); }
  function renderNew() {
    const c = cat(F.category), units = D.units || [];
    const chips = (k, opts, cur) => `<div class="chipsrow" role="radiogroup">${opts.map(([val, lab]) => `<button type="button" role="radio" aria-checked="${cur === val}" class="chipbtn ${cur === val ? "on" : ""}" onclick="Hd.set('${k}','${val}')">${lab}</button>`).join("")}</div>`;
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Hd.go('mine')">${t("hdBack")}</button>
      <div class="card" id="hd_form" style="margin-top:10px"><h3>${t("hdNew")}</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("hdReqd")}</p>
      ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert" id="hdTop">⚠ ${t("hdFix", { n: Object.keys(ERR).length })}</div>` : ""}
      ${units.length > 1 ? `<div data-f style="margin-top:8px"><label for="hdUnit">${t("hdUnit")} ${UIInfo.req()}</label><select id="hdUnit"${inv("unit")}>${units.map((u) => `<option ${F.unit === u.unit ? "selected" : ""}>${esc(u.unit)}</option>`).join("")}</select>${er("unit")}</div>` : ""}
      <div id="hf_kind" style="margin-top:8px"><label>${t("hdKind")} ${UIInfo.req()} ${UIInfo.i(t("hdKindInfo"))}</label>${chips("kind", [["flat", t("hdKFlat")], ["common", t("hdKCommon")]], F.kind)}${er("kind")}</div>
      <div id="hf_category" style="margin-top:10px"><label>${t("hdCat")} ${UIInfo.req()} ${UIInfo.i(t("hdSafety"))}</label><div class="hdcats">${D.cats.map((x) => `<button type="button" class="hdcat ${F.category === x.id ? "on" : ""}" aria-pressed="${F.category === x.id}" onclick="Hd.set('category','${x.id}')"><span>${x.icon}</span>${esc(catL(x))}</button>`).join("")}</div>${er("category")}</div>
      ${c ? `<div id="hf_subcat" style="margin-top:10px"><label>${t("hdSub")} ${UIInfo.req()}</label>${chips("subcat", c.subcats.map((s) => [s.k, (s.safety ? "🚨 " : "") + esc(subL(s))]), F.subcat)}${er("subcat")}</div>` : ""}
      ${F.kind === "common" ? `<div style="margin-top:10px" id="hf_area_block"><label class="chk" style="min-height:44px"><input type="checkbox" id="hdWhole" ${F.society_wide ? "checked" : ""} onchange="Hd.set('society_wide',this.checked)"> ${t("hdWhole")}</label>
          ${F.society_wide ? "" : `<label>${t("hdBlk")} ${UIInfo.req()}</label>${chips("area_block", "ABCDEFGHI".split("").map((b) => [b, b]), F.area_block)}`}${er("area_block")}</div>
        <div class="g2" style="margin-top:10px"><div data-f id="hf_area"><label for="hdArea">${t("hdArea")} ${UIInfo.req()}</label><input id="hdArea" maxlength="120" list="hdAreas" placeholder="${esc(t("hdAreaPh"))}" value="${esc(F.area || "")}"${inv("area")}>
          <datalist id="hdAreas">${(D.areas || []).map((a) => `<option value="${esc(a)}">`).join("")}</datalist>${er("area")}</div>
          <div data-f><label for="hdFloor">${t("hdFloor")}</label><input id="hdFloor" maxlength="20" value="${esc(F.floor || "")}"></div></div>` : ""}
      <div data-f id="hf_description" style="margin-top:10px"><label for="hdDesc">${t("hdDesc")} ${UIInfo.req()}</label><textarea id="hdDesc" rows="4" maxlength="2000" placeholder="${esc(t("hdDescPh"))}"${inv("description")}>${esc(F.description || "")}</textarea>${er("description")}</div>
      <div data-f id="hf_media" style="margin-top:10px"><label for="hdFile">${t("hdMedia")} ${UIInfo.i(t("hdMediaInfo"))}</label><input id="hdFile" type="file" accept="image/*,video/*" multiple onchange="Hd.pick(this)"${inv("media")}>
        ${MEDIA.length ? `<div class="hdthumbs">${MEDIA.map((m, i) => `<span class="hdthumb">${m.type === "video" ? "🎬" : "🖼️"} ${esc(m.file.name.slice(0, 18))} <button type="button" class="btn s sm" aria-label="Remove" onclick="Hd.unpick(${i})">✕</button></span>`).join("")}</div>` : ""}${er("media")}</div>
      ${F.kind === "flat" ? `<div data-f style="margin-top:10px"><label for="hdVisit">${t("hdVisit")}</label><input id="hdVisit" maxlength="80" placeholder="${esc(t("hdVisitPh"))}" value="${esc(F.visit_pref || "")}"></div>` : ""}
      <button class="btn" id="hdGo" style="width:100%;min-height:48px;margin-top:14px" onclick="Hd.send()" ${BUSY ? "disabled" : ""}>${BUSY ? t("hdSending") : t("hdSend")}</button></div></div>`;
  }
  async function vidLen(f) { return new Promise((res) => { const v = document.createElement("video"); v.preload = "metadata"; v.onloadedmetadata = () => { res(v.duration || 0); URL.revokeObjectURL(v.src); }; v.onerror = () => res(0); v.src = URL.createObjectURL(f); }); }
  async function pick(inp) {
    keep(); delete ERR.media;
    for (const f of [...inp.files]) {
      const type = f.type.startsWith("video/") ? "video" : f.type.startsWith("image/") ? "image" : null; if (!type) continue;
      if (type === "video" && ((await vidLen(f)) > 31 || f.size > 20 * 1048576)) { ERR.media = t("fHdMedia"); continue; }
      MEDIA.push({ file: f, type });
    }
    const v = MEDIA.filter((m) => m.type === "video").length;
    if (MEDIA.length > 3 || v > 1 || (v === 1 && MEDIA.length > 1)) { ERR.media = t("fHdMedia"); MEDIA = MEDIA.slice(0, 0); }
    renderNew();
  }
  function unpick(i) { keep(); MEDIA.splice(i, 1); renderNew(); }
  function showErr() { renderNew(); const k = Object.keys(ERR)[0]; (document.querySelector(`#hf_${k} .inv, #hf_${k}`) || document.getElementById("hdTop"))?.scrollIntoView({ block: "center" }); document.querySelector("#hd_form .inv")?.focus(); }
  async function send() {
    keep(); ERR = {};
    if (!F.kind) ERR.kind = t("fHdKind"); if (!F.category) ERR.category = t("fHdCat"); else if (!F.subcat) ERR.subcat = t("fHdSub");
    if (F.kind === "common") { if (!(F.area || "").trim()) ERR.area = t("fHdArea"); if (!F.society_wide && !F.area_block) ERR.area_block = t("fHdBlk"); }
    if ((F.description || "").trim().length < 10) ERR.description = t("fHdDesc");
    if (Object.keys(ERR).length) return showErr();
    BUSY = true; renderNew();
    try {
      const { data: { user } } = await sb.auth.getUser(), media = [];
      for (const m of MEDIA) {
        const blob = m.type === "image" ? await shrink(m.file) : m.file, ext = m.type === "image" ? "jpg" : (m.file.name.split(".").pop() || "mp4").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${user.id}/new/${Date.now()}-${media.length}.${ext}`;
        const up = await sb.storage.from("helpdesk").upload(path, blob, { contentType: m.type === "image" ? "image/jpeg" : m.file.type, upsert: false });
        if (up.error) throw up.error; media.push({ path, type: m.type, name: m.file.name.slice(0, 60) });
      }
      const { data, error } = await sb.rpc("hd_raise", { p: { unit: F.unit, kind: F.kind, category: F.category, subcat: F.subcat, area_block: F.area_block || null, society_wide: !!F.society_wide,
        area: F.area || null, floor: F.floor || null, description: F.description, visit_pref: F.visit_pref || null, media } });
      if (error) {
        BUSY = false;
        if (error.hint === "bFields") { try { JSON.parse(error.details || "[]").forEach((x) => (ERR[x.f] = x.m)); } catch (_) {} return showErr(); }
        renderNew(); return toast(E(error), "err");
      }
      BUSY = false; toast(t("hdSent", { n: data.no })); await load(); go(data.id);
    } catch (e) { BUSY = false; renderNew(); toast(E(e), "err"); }
  }
  // ---------- one complaint ----------
  async function media(p, el) { const { data } = await sb.storage.from("helpdesk").createSignedUrl(p, 600); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); }
  function renderOne() {
    const x = [...D.mine, ...D.block].find((y) => y.id === CUR); if (!x) { VIEW = "list"; return render(); }
    const c = cat(x.category) || { icon: "🛠️" }, mine = D.mine.some((y) => y.id === x.id), steps = ["new", "assigned", "in_progress", "resolved", "closed"];
    const at = steps.indexOf(x.status === "on_hold" ? "in_progress" : x.status);
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Hd.go('${mine ? "mine" : "block"}')">${t("hdBack")}</button>
      <div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">${esc(x.no)} · ${t("hdPri")[x.priority]}${x.safety ? " · 🚨" : ""}</div>
        <h2 style="margin:4px 0">${c.icon} ${esc((c.name && catL(c)) || x.cat_name)} – ${esc(x.sub_name || "")}</h2>
        <div>${chip(x.status)} ${x.overdue ? `<span class="st bad">⏰ ${t("hdDue", { d: fdt(x.due_at) })}</span>` : x.eta && OPEN.includes(x.status) ? `<span class="st info">${t("hdEta", { d: fdt(x.eta) })}</span>` : ""}</div>
        ${x.status !== "cancelled" ? `<ol class="hdsteps">${steps.map((s, i) => `<li class="${i <= at ? "done" : ""}">${t("hdSt")[s]}</li>`).join("")}</ol>` : ""}
        <p style="white-space:pre-wrap;margin:8px 0">${esc(x.description)}</p>
        <div class="muted" style="font-size:13px">${esc(x.kind === "common" ? `${x.area || ""}${x.floor ? ", " + x.floor : ""}${x.area_block ? " · " + x.area_block : ""}` : x.unit)} · ${fdt(x.created_at)} · ${t("hdBy", { n: esc(x.raised_by || "") })}</div>
        ${x.assignee ? `<div style="margin-top:4px">👷 ${t("hdWith", { n: esc(x.assignee.name) })}</div>` : ""}
        ${x.status === "on_hold" && x.hold_reason ? `<div class="vbav" style="margin-top:8px">⏸️ ${t("hdHold", { r: esc(x.hold_reason) })}</div>` : ""}
        ${x.resolution ? `<div class="vbav ok" style="margin-top:8px">✅ ${t("hdResolution", { r: esc(x.resolution) })}</div>` : ""}
        ${x.media.length || x.before_photo || x.after_photo ? `<div class="bdfiles">${x.media.map((m) => `<button class="btn s sm" onclick="Hd.media('${esc(m.path)}')">${m.type === "video" ? "🎬" : "🖼️"} ${esc(m.name || "")}</button>`).join("")}
          ${x.before_photo ? `<button class="btn s sm" onclick="Hd.media('${esc(x.before_photo)}')">📷 ${t("hdBefore")}</button>` : ""}${x.after_photo ? `<button class="btn s sm" onclick="Hd.media('${esc(x.after_photo)}')">📷 ${t("hdAfter")}</button>` : ""}</div>` : ""}
        ${!mine && OPEN.includes(x.status) ? `<button class="btn ${x.metoo_me ? "" : "s"}" id="hdMeToo" style="width:100%;margin-top:10px;min-height:44px" onclick="Hd.metoo('${x.id}')">${x.metoo_me ? t("hdMeTooOn") : t("hdMeToo")} · ${t("hdN", { n: x.metoo })}</button><p class="muted" style="font-size:12px">${t("hdMeTooInfo")}</p>` : ""}
        ${mine && ["new", "assigned"].includes(x.status) && x.mine_raised ? `<button class="btn s sm" style="margin-top:8px" onclick="Hd.withdraw('${x.id}')">${t("hdWithdraw")}</button>` : ""}</div>
      ${mine && x.status === "resolved" ? confirmCard(x) : ""}
      ${mine && x.status === "closed" && x.rating ? `<div class="card">⭐ ${t("hdClosedT", { r: x.rating })}${x.rating_note ? " – " + esc(x.rating_note) : ""}</div>` : ""}
      ${mine ? `<div class="card"><h3>💬 ${t("hdThread")}</h3>${(x.thread || []).map((m) => `<div class="hdmsg ${m.who}"><small>${esc(m.by || "")} · ${fdt(m.at)}</small><div>${esc(m.body)}</div></div>`).join("")}
        ${!["closed", "cancelled"].includes(x.status) ? `<div data-f style="margin-top:8px"><label for="hdMsg">${t("hdMsg")}</label><textarea id="hdMsg" rows="2" maxlength="1000" placeholder="${esc(t("hdMsgPh"))}"></textarea></div>
          <button class="btn sm" style="margin-top:6px" onclick="Hd.comment('${x.id}')">${t("hdMsgSend")}</button>` : ""}</div>` : ""}</div>`;
  }
  function confirmCard(x) {
    CF = CF || { stars: 0, mode: "" };
    return `<div class="card" id="hd_cf" style="border:2px solid #16a34a"><h3>${t("hdConfirmT")} ${UIInfo.i(t("hdConfirmInfo", { d: D.reopen_days }))}</h3>
      <div class="row" style="gap:8px;flex-wrap:wrap"><button class="btn ${CF.mode === "yes" ? "" : "s"}" onclick="Hd.cf('mode','yes')">${t("hdYes")}</button><button class="btn ${CF.mode === "no" ? "" : "s"}" onclick="Hd.cf('mode','no')">${t("hdNo")}</button></div>
      ${CF.mode === "yes" ? `<div id="hf_stars" style="margin-top:10px"><label>${t("hdStars")} ${UIInfo.req()}</label><div class="hdstars" role="radiogroup">${[1, 2, 3, 4, 5].map((n) => `<button type="button" role="radio" aria-checked="${CF.stars === n}" aria-label="${n}" class="${CF.stars >= n ? "on" : ""}" onclick="Hd.cf('stars',${n})">★</button>`).join("")}</div>${CF.err ? `<div class="ferr" role="alert">⚠ ${CF.err}</div>` : ""}
        <label for="hdCfNote" style="margin-top:8px">${t("hdNote")}</label><input id="hdCfNote" maxlength="300"><button class="btn" style="width:100%;margin-top:10px" onclick="Hd.confirm('${x.id}',true)">${t("hdYes")}</button></div>` : ""}
      ${CF.mode === "no" ? `<div data-f style="margin-top:10px"><label for="hdCfNote">${t("hdWhy")} ${UIInfo.req()}</label><textarea id="hdCfNote" rows="2" maxlength="300"${CF.err ? ' class="inv" aria-invalid="true"' : ""}></textarea>${CF.err ? `<div class="ferr" role="alert">⚠ ${CF.err}</div>` : ""}
        <button class="btn" style="width:100%;margin-top:10px" onclick="Hd.confirm('${x.id}',false)">${t("hdNo")}</button></div>` : ""}</div>`;
  }
  function cf(k, v) { CF = { ...(CF || {}), [k]: v, err: "" }; renderOne(); }
  async function confirm_(id, okk) {
    const note = document.getElementById("hdCfNote")?.value || "";
    if (okk && !CF.stars) { CF.err = t("fHdStars"); return renderOne(); }
    if (!okk && note.trim().length < 5) { CF.err = t("fHdWhy"); renderOne(); return document.getElementById("hdCfNote")?.focus(); }
    const { error } = await sb.rpc("hd_confirm", { p_id: id, p_ok: okk, p_rating: okk ? CF.stars : null, p_note: note });
    if (error) return toast(E(error), "err");
    CF = null; await load(); renderOne();
  }
  async function metoo(id) { const { error } = await sb.rpc("hd_metoo_toggle", { p_id: id }); if (error) return toast(E(error), "err"); await load(); renderOne(); }
  async function comment(id) {
    const b = document.getElementById("hdMsg").value.trim(); if (b.length < 2) return document.getElementById("hdMsg").focus();
    const { error } = await sb.rpc("hd_comment", { p_id: id, p_body: b, p_photo: null, p_internal: false }); if (error) return toast(E(error), "err");
    await load(); renderOne();
  }
  async function withdraw(id) { if (!confirm(t("hdWithdrawQ"))) return; const { error } = await sb.rpc("hd_cancel", { p_id: id, p_reason: null }); if (error) return toast(E(error), "err"); await load(); go("mine"); }
  return { load, open, openCount, toConfirm, go, render, set, pick, unpick, send, media, metoo, comment, withdraw, cf, confirm: confirm_, _d: () => D };
})();
