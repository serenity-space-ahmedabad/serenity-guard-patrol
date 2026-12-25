// Serenity Society Management — Notice board for residents (pilot flats; "Notice board" switch in admin settings)
// Pinned and latest notices from the committee, by category; image / PDF attachments; English + Gujarati; read receipt.
// Emergency notices ring like a duty alert until the resident taps "I have seen it".
const Board = (() => {
  const BCAT = {
    general: ["📢", "General", "સામાન્ય"], maintenance: ["🛠️", "Maintenance", "જાળવણી"], shutdown: ["🚱", "Water / power shutdown", "પાણી / વીજળી બંધ"],
    events: ["🎉", "Events", "કાર્યક્રમો"], rules: ["📜", "Rules", "નિયમો"], emergency: ["🚨", "Emergency", "કટોકટી"],
  };
  Object.assign(TX.en, {
    tBoard: "Notice board", tBoardSub: "Circulars from the committee", bdIntro: "Circulars and announcements from the managing committee. Pinned notices stay on top.",
    bdAll: "All", bdPinned: "📌 Pinned", bdLatest: "Latest", bdArchive: "Archive", bdNone: "No notices here yet.", bdNew: "New", bdBack: "‹ Back", bdFiles: "Attachments",
    bdReadAt: "Seen", bdRef: "Ref.", bdUntil: "Valid till {d}", bdLang: "ગુજરાતીમાં વાંચો", bdLangEn: "Read in English", bdEmT: "EMERGENCY", bdEmOk: "✅ I have seen it",
    bdEmInfo: "An emergency notice keeps ringing until you tap the button. Your committee can see that you have seen it.", bdUnread: "{n} new", bdArchInfo: "Notices past their expiry date move here.",
    bdOpenFile: "Open", bdCat: "Category",
  });
  Object.assign(TX.gu, {
    tBoard: "નોટિસ બોર્ડ", tBoardSub: "કમિટીના પરિપત્રો", bdIntro: "મેનેજિંગ કમિટીના પરિપત્રો અને જાહેરાતો. પિન કરેલી નોટિસ ઉપર રહે છે.",
    bdAll: "બધી", bdPinned: "📌 પિન કરેલી", bdLatest: "તાજેતરની", bdArchive: "જૂની", bdNone: "અહીં હજી કોઈ નોટિસ નથી.", bdNew: "નવી", bdBack: "‹ પાછા", bdFiles: "જોડાણો",
    bdReadAt: "જોઈ", bdRef: "સંદર્ભ", bdUntil: "{d} સુધી માન્ય", bdLang: "Read in English", bdLangEn: "ગુજરાતીમાં વાંચો", bdEmT: "કટોકટી", bdEmOk: "✅ મેં જોઈ લીધું",
    bdEmInfo: "કટોકટીની નોટિસ આપ બટન દબાવો ત્યાં સુધી વાગતી રહે છે. આપે જોઈ લીધી તે કમિટી જોઈ શકે છે.", bdUnread: "{n} નવી", bdArchInfo: "માન્યતાની તારીખ પૂરી થયેલી નોટિસ અહીં આવે છે.",
    bdOpenFile: "ખોલો", bdCat: "પ્રકાર",
  });
  let D = null, CUR = null, F = "all", SHOWALT = false, ringTimer = null, audio = null;
  const fd = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00+05:30" : d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
  const gu = () => (SHOWALT ? L !== "gu" : L === "gu");
  const tt = (p) => (gu() && p.title_gu) || p.title_en, bb = (p) => (gu() && p.body_gu) || p.body_en;
  const catName = (k) => (BCAT[k] || ["📢", k, k])[L === "gu" ? 2 : 1];
  async function load() { try { const r = await sb.rpc("board_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } if (D?.emergency?.length) setTimeout(alarm, 400); return D; }
  const open = () => D?.pilot_ok === true;
  const unread = () => D?.unread || 0;
  function go(id) { APP = "board"; localStorage.setItem("res_app", "board"); CUR = id || null; SHOWALT = false; render(); window.scrollTo({ top: 0 }); }
  async function file(p) { const { data } = await sb.storage.from("board").createSignedUrl(p, 300); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); else toast(t("net") || "Please try again.", "err"); }
  async function markRead(id) {
    const p = (D?.posts || []).find((x) => x.id === id); if (p && p.read) return;
    if (p) { p.read = true; D.unread = Math.max(0, (D.unread || 0) - 1); }
    try { await sb.rpc("board_res_read", { p_id: id }); } catch (_) {}
  }
  const card = (p) => `<button class="bdcard ${p.read ? "" : "unread"} ${p.category === "emergency" ? "em" : ""}" onclick="Board.go('${p.id}')" aria-label="${esc(tt(p))}">
      <span class="bdic" aria-hidden="true">${(BCAT[p.category] || ["📢"])[0]}</span>
      <span class="bdtx"><b>${p.pinned ? "📌 " : ""}${!p.read ? `<span class="tb due">${t("bdNew")}</span> ` : ""}${esc(tt(p))}</b>
        <small>${esc(catName(p.category))} · ${fd(p.at)}${p.files?.length ? " · 📎" + p.files.length : ""}</small></span><span style="opacity:.45">›</span></button>`;
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT_HOME(); }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (CUR) return renderOne();
    const live = D.posts.filter((p) => !p.archived), arch = D.posts.filter((p) => p.archived);
    const list = F === "archive" ? arch : F === "all" ? live : live.filter((p) => p.category === F);
    const pinned = F === "all" ? list.filter((p) => p.pinned) : [], rest = F === "all" ? list.filter((p) => !p.pinned) : list;
    const cats = ["all", ...Object.keys(BCAT).filter((k) => live.some((p) => p.category === k)), "archive"];
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#1d4ed8,#0f766e);color:#fff"><div style="font-size:20px;font-weight:800">📌 ${t("tBoard")}</div><div style="opacity:.9;font-size:13.5px;margin-top:4px">${t("bdIntro")}</div></div>
      <div class="bdchips" role="tablist" aria-label="${t("bdCat")}">${cats.map((k) => `<button role="tab" aria-selected="${F === k}" class="${F === k ? "on" : ""}" onclick="Board.filter('${k}')">${k === "all" ? t("bdAll") : k === "archive" ? "🗄️ " + t("bdArchive") : (BCAT[k][0] + " " + catName(k))}</button>`).join("")}</div>
      ${F === "archive" ? `<p class="muted" style="font-size:12.5px;margin:6px 4px">${t("bdArchInfo")}</p>` : ""}
      ${pinned.length ? `<div class="card"><h3>${t("bdPinned")}</h3>${pinned.map(card).join("")}</div>` : ""}
      <div class="card">${pinned.length ? `<h3>${t("bdLatest")}</h3>` : ""}${rest.length ? rest.map(card).join("") : `<p class="muted">${t("bdNone")}</p>`}</div></div>`;
  }
  function renderOne() {
    const p = (D.posts || []).find((x) => x.id === CUR); if (!p) { CUR = null; return render(); }
    markRead(p.id);
    const alt = L === "gu" ? !!p.title_en : !!(p.title_gu || p.body_gu);
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Board.go()">${t("bdBack")}</button>
      <div class="card ${p.category === "emergency" ? "bdem" : ""}" style="margin-top:10px">
        <div class="muted" style="font-size:12.5px">${(BCAT[p.category] || ["📢"])[0]} ${esc(catName(p.category))}${p.pinned ? " · 📌" : ""}${p.out_no ? ` · ${t("bdRef")} <span class="mono">${esc(p.out_no)}</span>` : ""}</div>
        <h2 style="margin:6px 0" lang="${gu() ? "gu" : "en"}">${esc(tt(p))}</h2>
        <div class="muted" style="font-size:13px">${fd(p.at)}${p.expires_on ? " · " + t("bdUntil", { d: fd(p.expires_on) }) : ""}</div>
        ${alt ? `<button class="btn s sm" style="margin-top:8px" onclick="Board.alt()">🔤 ${SHOWALT ? t("bdLangEn") : t("bdLang")}</button>` : ""}
        <div class="ntbody" lang="${gu() ? "gu" : "en"}">${esc(bb(p))}</div>
        ${(p.files || []).length ? `<div style="margin-top:8px"><b>${t("bdFiles")}:</b><div class="bdfiles">${p.files.map((f) => `<button class="btn s sm" onclick="Board.file('${esc(f.path)}')">${/pdf/.test(f.mime || f.name || "") ? "📄" : "🖼️"} ${esc(f.name || "file")}</button>`).join("")}</div></div>` : ""}
        <div class="muted" style="font-size:12px;margin-top:10px">✓ ${t("bdReadAt")}</div></div></div>`;
  }
  // ---------- emergency: ring like a duty alert until acknowledged ----------
  function beepOnce() {
    try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); const o = audio.createOscillator(), g = audio.createGain();
      o.type = "square"; o.frequency.value = 880; o.connect(g); g.connect(audio.destination); g.gain.setValueAtTime(0.25, audio.currentTime);
      o.start(); o.frequency.setValueAtTime(660, audio.currentTime + 0.25); o.stop(audio.currentTime + 0.5); } catch (_) {}
    navigator.vibrate?.([500, 200, 500]);
  }
  function alarm() {
    const e = D?.emergency?.[0]; if (!e || document.getElementById("bdAlarm")) return;
    const el = document.createElement("div"); el.id = "bdAlarm"; el.className = "bdalarm"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", t("bdEmT"));
    el.innerHTML = `<div class="box"><div class="bdpulse">🚨</div><div class="bdemt">${t("bdEmT")}</div><h2 lang="${L}">${esc((L === "gu" && e.title_gu) || e.title_en)}</h2>
      <div class="bdembody" lang="${L}">${esc((L === "gu" && e.body_gu) || e.body_en)}</div><div class="muted" style="font-size:12px;margin:8px 0">${fd(e.at)} ${UIInfo.i(t("bdEmInfo"))}</div>
      <button class="btn" id="bdEmOk" style="width:100%;min-height:52px;font-size:17px" onclick="Board.ack('${e.id}')">${t("bdEmOk")}</button></div>`;
    document.body.appendChild(el); beepOnce(); clearInterval(ringTimer); ringTimer = setInterval(beepOnce, 1600);
    document.getElementById("bdEmOk").focus();
  }
  async function ack(id) {
    clearInterval(ringTimer); ringTimer = null; document.getElementById("bdAlarm")?.remove();
    D.emergency = (D.emergency || []).filter((x) => x.id !== id); await markRead(id);
    if (D.emergency.length) setTimeout(alarm, 300); else if (APP === "board") render(); else if (APP === "home") renderHome();
  }
  const CAT_HOME = () => openApp("home");
  return { load, open, unread, go, render, file, ack, alarm,
    filter: (k) => { F = k; render(); }, alt: () => { SHOWALT = !SHOWALT; renderOne(); }, _d: () => D };
})();
