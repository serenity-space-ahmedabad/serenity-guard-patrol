// Serenity Society Management — Documents for residents (pilot flats; "Documents" switch in admin settings)
// Society (bye-laws, rules, AGM minutes, audit reports) · Block · My flat (owner only: share certificate, NOC, receipts) · Personal (private uploads).
// Every download is logged; older versions stay available.
const Docs = (() => {
  const CATS = {
    byelaws: ["📘", "Bye-laws", "પેટા-નિયમો"], rules: ["📜", "Rules (Suchi Patrak)", "નિયમો (સૂચિ પત્રક)"], agm: ["🗳️", "AGM minutes", "સામાન્ય સભાની મિનિટ્સ"], audit: ["🧾", "Audit reports", "ઓડિટ રિપોર્ટ"],
    notice: ["📢", "Block notices", "બ્લોક નોટિસ"], plan: ["📐", "Plans & drawings", "નકશા"], share: ["📜", "Share certificate", "શેર સર્ટિફિકેટ"], noc: ["📄", "NOC", "NOC"],
    receipt: ["🧾", "Receipts", "રસીદો"], personal: ["🔒", "Personal", "અંગત"], other: ["📁", "Other", "અન્ય"],
  };
  Object.assign(TX.en, {
    tDocs: "Documents", tDocsSub: "Bye-laws, minutes, your papers", dcIntro: "Society papers in one place. Every download is recorded. Personal documents are private – only you can see them.",
    dcSociety: "Society", dcBlock: "My block", dcFlat: "My flat", dcPersonal: "Personal", dcNone: "No documents here yet.", dcVer: "Version {v}", dcOpen: "Open", dcHist: "Versions",
    dcFlatInfo: "Flat papers (share certificate, NOC, receipts) are visible only to the flat's owner and the committee.", dcPersInfo: "Keep your own copies here (sale deed, rent agreement, ID). Up to {n} files; PDF, JPG or PNG up to {mb} MB. Nobody else can open them, not even the committee.",
    dcAdd: "Add a personal document", dcTitle: "Title", dcTitlePh: "e.g. Sale deed", dcFile: "File (PDF, JPG or PNG)", dcSave: "Upload", dcSaving: "Uploading…", dcSaved: "Uploaded ✓", dcRemove: "Remove",
    dcRemoveQ: "Remove this document? You will not see it any more.", dcUsed: "{u} of {n} used", dcReqd: "Required", dcFix: "Please correct the {n} field(s) marked in red.",
    fDcTitle: "Please write a title (at least 3 letters), e.g. Sale deed.", fDcFile: "Please choose a PDF, JPG or PNG file.", fDcBig: "The file must be smaller than {mb} MB.", dcBack: "‹ Back", dcBy: "by",
  });
  Object.assign(TX.gu, {
    tDocs: "દસ્તાવેજો", tDocsSub: "પેટા-નિયમો, મિનિટ્સ, આપના કાગળો", dcIntro: "સોસાયટીના કાગળો એક જગ્યાએ. દરેક ડાઉનલોડની નોંધ થાય છે. અંગત દસ્તાવેજો ખાનગી છે – ફક્ત આપ જ જોઈ શકો.",
    dcSociety: "સોસાયટી", dcBlock: "મારો બ્લોક", dcFlat: "મારો ફ્લેટ", dcPersonal: "અંગત", dcNone: "અહીં હજી કોઈ દસ્તાવેજ નથી.", dcVer: "આવૃત્તિ {v}", dcOpen: "ખોલો", dcHist: "આવૃત્તિઓ",
    dcFlatInfo: "ફ્લેટના કાગળો (શેર સર્ટિફિકેટ, NOC, રસીદો) ફક્ત ફ્લેટના માલિક અને કમિટી જોઈ શકે છે.", dcPersInfo: "આપની નકલો અહીં રાખો (વેચાણ દસ્તાવેજ, ભાડા કરાર, ઓળખપત્ર). {n} ફાઇલ સુધી; PDF, JPG કે PNG, {mb} MB સુધી. કમિટી સહિત બીજું કોઈ ખોલી શકતું નથી.",
    dcAdd: "અંગત દસ્તાવેજ ઉમેરો", dcTitle: "શીર્ષક", dcTitlePh: "દા.ત. વેચાણ દસ્તાવેજ", dcFile: "ફાઇલ (PDF, JPG કે PNG)", dcSave: "અપલોડ કરો", dcSaving: "અપલોડ થાય છે…", dcSaved: "અપલોડ થયું ✓", dcRemove: "કાઢો",
    dcRemoveQ: "આ દસ્તાવેજ કાઢી નાખવો છે? પછી આપને દેખાશે નહીં.", dcUsed: "{n} માંથી {u} વપરાયા", dcReqd: "જરૂરી", dcFix: "કૃપા કરીને લાલ રંગમાં દર્શાવેલ {n} વિગત સુધારો.",
    fDcTitle: "કૃપા કરીને શીર્ષક લખો (ઓછામાં ઓછા 3 અક્ષર), દા.ત. વેચાણ દસ્તાવેજ.", fDcFile: "કૃપા કરીને PDF, JPG કે PNG ફાઇલ પસંદ કરો.", fDcBig: "ફાઇલ {mb} MB થી નાની હોવી જોઈએ.", dcBack: "‹ પાછા", dcBy: "",
  });
  let D = null, TABK = "society", HIST = null, ERR = {}, BUSY = false;
  const fd = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
  const kb = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round((n || 0) / 1024)) + " KB");
  const cat = (k) => CATS[k] || CATS.other;
  async function load() { try { const r = await sb.rpc("doc_list"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  function go(tab) { APP = "docs"; localStorage.setItem("res_app", "docs"); if (tab) TABK = tab; HIST = null; ERR = {}; render(); window.scrollTo({ top: 0 }); }
  async function dl(id, ver) {
    const r = await sb.rpc("doc_download", { p_doc: id, p_ver: ver || null }); if (r.error) return toast(E(r.error), "err");
    const s = await sb.storage.from("docs").createSignedUrl(r.data.path, 300);
    if (s.data?.signedUrl) window.open(s.data.signedUrl, "_blank", "noopener"); else toast(t("net") || "Please try again.", "err");
  }
  const row = (d) => `<div class="dcrow"><span class="bdic" aria-hidden="true">${cat(d.category)[0]}</span>
      <span class="bdtx"><b>${esc((L === "gu" && d.title_gu) || d.title)}</b><small>${esc(cat(d.category)[L === "gu" ? 2 : 1])}${d.unit ? " · " + esc(d.unit) : ""} · ${t("dcVer", { v: d.ver })} · ${fd(d.updated_at)}${d.file ? " · " + kb(d.file.size) : ""}</small></span>
      <span class="dcact"><button class="btn sm" onclick="Docs.dl('${d.id}')">⬇️ ${t("dcOpen")}</button>${d.ver > 1 ? `<button class="btn s sm" onclick="Docs.hist('${d.id}')">🕘 ${t("dcHist")}</button>` : ""}${d.level === "personal" ? `<button class="btn s sm" onclick="Docs.rm('${d.id}')" aria-label="${t("dcRemove")}">🗑️</button>` : ""}</span></div>`;
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return openApp("home"); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (HIST) return renderHist();
    const lvl = { society: "society", block: "block", flat: "flat", personal: "personal" }[TABK];
    const docs = D.docs.filter((d) => d.level === lvl), owner = D.units.some((u) => u.role === "owner");
    const tabs = [["society", "🏢 " + t("dcSociety")], ["block", "🏘️ " + t("dcBlock")], ...(owner || D.docs.some((d) => d.level === "flat") ? [["flat", "🏠 " + t("dcFlat")]] : []), ["personal", "🔒 " + t("dcPersonal")]];
    const er = (k) => (ERR[k] ? `<div class="ferr" role="alert">⚠ ${ERR[k]}</div>` : "");
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#0f766e,#1e3a8a);color:#fff"><div style="font-size:20px;font-weight:800">📁 ${t("tDocs")}</div><div style="opacity:.9;font-size:13.5px;margin-top:4px">${t("dcIntro")}</div></div>
      <div class="bdchips" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${TABK === k}" class="${TABK === k ? "on" : ""}" onclick="Docs.go('${k}')">${l}</button>`).join("")}</div>
      ${TABK === "flat" ? `<p class="muted" style="font-size:12.5px;margin:6px 4px">🔐 ${t("dcFlatInfo")}</p>` : ""}
      <div class="card">${docs.length ? docs.map(row).join("") : `<p class="muted">${t("dcNone")}</p>`}</div>
      ${TABK === "personal" ? `<div class="card" id="dc_form"><h3>➕ ${t("dcAdd")} ${UIInfo.i(t("dcPersInfo", { n: D.cfg.personal_max, mb: D.cfg.max_mb }))}</h3>
        <p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("dcReqd")} · ${t("dcUsed", { u: D.personal_used, n: D.cfg.personal_max })}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert">⚠ ${t("dcFix", { n: Object.keys(ERR).length })}</div>` : ""}
        <div data-f id="df_title"><label for="dcT">${t("dcTitle")} ${UIInfo.req()}</label><input id="dcT" maxlength="120" placeholder="${esc(t("dcTitlePh"))}"${ERR.title ? ' class="inv" aria-invalid="true"' : ""}>${er("title")}</div>
        <div data-f id="df_file" style="margin-top:10px"><label for="dcF">${t("dcFile")} ${UIInfo.req()}</label><input id="dcF" type="file" accept="application/pdf,image/jpeg,image/png"${ERR.file ? ' class="inv" aria-invalid="true"' : ""}>${er("file")}</div>
        <button class="btn" id="dcGo" style="width:100%;margin-top:12px" onclick="Docs.up()" ${BUSY ? "disabled" : ""}>${BUSY ? t("dcSaving") : t("dcSave")}</button></div>` : ""}</div>`;
  }
  async function hist(id) { const r = await sb.rpc("doc_history", { p_doc: id }); if (r.error) return toast(E(r.error), "err"); HIST = { id, ...r.data }; render(); }
  function renderHist() {
    const d = D.docs.find((x) => x.id === HIST.id);
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Docs.go()">${t("dcBack")}</button><div class="card" style="margin-top:10px"><h3>🕘 ${esc(d?.title || "")}</h3>
      ${HIST.versions.map((v) => `<div class="dcrow"><span class="bdtx"><b>${t("dcVer", { v: v.ver })}</b><small>${fd(v.at)} · ${esc(v.name)} · ${kb(v.size)}${v.note ? " · " + esc(v.note) : ""}</small></span>
        <span class="dcact"><button class="btn sm" onclick="Docs.dl('${HIST.id}',${v.ver})">⬇️ ${t("dcOpen")}</button></span></div>`).join("")}</div></div>`;
  }
  async function up() {
    const title = document.getElementById("dcT").value.trim(), f = document.getElementById("dcF").files[0]; ERR = {};
    if (title.length < 3) ERR.title = t("fDcTitle");
    if (!f || !["application/pdf", "image/jpeg", "image/png"].includes(f.type)) ERR.file = t("fDcFile");
    else if (f.size > D.cfg.max_mb * 1048576) ERR.file = t("fDcBig", { mb: D.cfg.max_mb });
    if (Object.keys(ERR).length) { render(); document.getElementById("dcT").value = title; document.querySelector("#dc_form .inv")?.focus(); document.getElementById("dc_form").scrollIntoView({ block: "start" }); return; }
    BUSY = true; render();
    const b = await sb.rpc("doc_begin", { p: { level: "personal", category: "personal", title, file_name: f.name, mime: f.type, size: f.size } });
    if (b.error) { BUSY = false; render(); return toast(E(b.error), "err"); }
    const u = await sb.storage.from("docs").upload(b.data.path, f, { contentType: f.type, upsert: false });
    const fin = u.error ? u : await sb.rpc("doc_finish", { p_doc: b.data.doc_id, p_ver: b.data.ver });
    BUSY = false; if (fin.error) { render(); return toast(E(fin.error), "err"); }
    toast(t("dcSaved")); await load(); render();
  }
  async function rm(id) { if (!confirm(t("dcRemoveQ"))) return; const r = await sb.rpc("doc_remove", { p_doc: id }); if (r.error) return toast(E(r.error), "err"); await load(); render(); }
  return { load, open, go, render, dl, hist, up, rm, cats: CATS };
})();
