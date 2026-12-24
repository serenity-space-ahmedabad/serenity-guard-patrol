// Serenity Society Management — Notices for residents (pilot flats; module switch in admin settings)
// Notices from the committee for my flat: read (the committee sees when), reply / objection / payment proof
// with an automatic inward number, the full thread, a printable copy, and any facility on hold.
const Notices = (() => {
  Object.assign(TX.en, {
    tNotices: "Notices", tNoticesSub: "Letters from the committee for your flat", ntUnread: "{n} new", ntIntro: "Official notices from the managing committee for your flat. Each has an outward number; your replies get an inward number.",
    ntNone: "No notices for your flat. 🎉", ntHoldT: "On hold for your flat", ntHoldTxt: "{f} – since {d}, under notice {n}.", ntHoldHelp: "Essential services – water, electricity, lift, security and garbage collection – are never stopped. Clear the matter with the committee and it is restored.",
    ntNew: "New", ntReplyBy: "Reply / pay by {d}", ntOverdue: "Reply date passed", ntReplied: "You replied", ntClosed: "Closed", ntOpen: "Open", ntBack: "‹ Back",
    ntFrom: "From the managing committee", ntOut: "Outward no.", ntDate: "Date", ntFiles: "Attachments", ntThread: "Thread", ntYouSent: "Your {k}", ntCommRecd: "{k} received by the committee",
    ntReplyT: "Reply to this notice", ntReplyInfo: "Your reply goes to the committee with an inward number (SS/NOTICE/IN/…). Attach the receipt or screenshot if you have paid.",
    ntKind: "Type", ntK: { reply: "Reply", objection: "Objection", payment_proof: "Payment proof" }, ntMsg: "Your message", ntMsgPh: "e.g. Paid ₹6,250 by UPI on 20-Dec, reference 4123…", ntAttach: "Photo or PDF (up to 3)",
    ntSend: "Send reply", ntSending: "Sending…", ntSent: "Sent ✓ Inward no. {n}", ntPrint: "🖨️ Save / print", ntReqd: "Required", ntFix: "Please correct the {n} field(s) marked in red.",
    fNtKind: "Please choose reply, objection or payment proof.", fNtMsg: "Please write your message (at least 3 letters).", fNtFile: "Please attach the payment receipt or screenshot.", fNtBig: "{f} is larger than 5 MB – please attach a smaller file.", fNtType: "{f}: only photos (JPG, PNG) or PDF can be attached.",
    ntFac: { hall: "Hall / common-area booking", evc: "EV charger registration", meal: "Event meal passes", gym: "Gym access" }, ntReadAt: "You read it on {d}",
  });
  Object.assign(TX.gu, {
    tNotices: "નોટિસ", tNoticesSub: "આપના ફ્લેટ માટે કમિટીના પત્રો", ntUnread: "{n} નવી", ntIntro: "આપના ફ્લેટ માટે મેનેજિંગ કમિટીની સત્તાવાર નોટિસ. દરેકને જાવક નંબર છે; આપના જવાબને આવક નંબર મળે છે.",
    ntNone: "આપના ફ્લેટ માટે કોઈ નોટિસ નથી. 🎉", ntHoldT: "આપના ફ્લેટ માટે બંધ", ntHoldTxt: "{f} – {d} થી, નોટિસ {n} હેઠળ.", ntHoldHelp: "પાણી, વીજળી, લિફ્ટ, સુરક્ષા અને કચરાનો નિકાલ જેવી આવશ્યક સેવાઓ ક્યારેય બંધ થતી નથી. કમિટી સાથે બાબત ઉકેલો એટલે ફરી શરૂ થશે.",
    ntNew: "નવી", ntReplyBy: "{d} સુધીમાં જવાબ / ચુકવણી", ntOverdue: "જવાબની તારીખ વીતી ગઈ", ntReplied: "આપે જવાબ આપ્યો", ntClosed: "બંધ", ntOpen: "ખોલો", ntBack: "‹ પાછા",
    ntFrom: "મેનેજિંગ કમિટી તરફથી", ntOut: "જાવક નં.", ntDate: "તારીખ", ntFiles: "જોડાણો", ntThread: "પત્રવ્યવહાર", ntYouSent: "આપનો {k}", ntCommRecd: "કમિટીને મળેલ {k}",
    ntReplyT: "આ નોટિસનો જવાબ આપો", ntReplyInfo: "આપનો જવાબ આવક નંબર (SS/NOTICE/IN/…) સાથે કમિટીને જશે. ચુકવણી કરી હોય તો રસીદ કે સ્ક્રીનશૉટ જોડો.",
    ntKind: "પ્રકાર", ntK: { reply: "જવાબ", objection: "વાંધો", payment_proof: "ચુકવણીનો પુરાવો" }, ntMsg: "આપનો સંદેશ", ntMsgPh: "દા.ત. 20-ડિસે.એ UPI થી ₹6,250 ભર્યા, રેફરન્સ 4123…", ntAttach: "ફોટો કે PDF (3 સુધી)",
    ntSend: "જવાબ મોકલો", ntSending: "મોકલાય છે…", ntSent: "મોકલ્યું ✓ આવક નં. {n}", ntPrint: "🖨️ સાચવો / છાપો", ntReqd: "જરૂરી", ntFix: "કૃપા કરીને લાલ નિશાનવાળા {n} ખાના સુધારો.",
    fNtKind: "કૃપા કરીને જવાબ, વાંધો કે ચુકવણીનો પુરાવો પસંદ કરો.", fNtMsg: "કૃપા કરીને આપનો સંદેશ લખો (ઓછામાં ઓછા 3 અક્ષર).", fNtFile: "કૃપા કરીને ચુકવણીની રસીદ કે સ્ક્રીનશૉટ જોડો.", fNtBig: "{f} 5 MB થી મોટી છે – નાની ફાઇલ જોડો.", fNtType: "{f}: ફક્ત ફોટો (JPG, PNG) કે PDF જોડી શકાય.",
    ntFac: { hall: "હૉલ / કોમન એરિયા બુકિંગ", evc: "EV ચાર્જર નોંધણી", meal: "કાર્યક્રમના મીલ પાસ", gym: "જિમ" }, ntReadAt: "આપે {d} એ વાંચી",
  });
  let D = null, CUR = null, R = null, ERR = {};
  const fd = (d) => (d ? new Date(String(d).length === 10 ? d + "T00:00:00" : d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }) : "");
  async function load() { try { const r = await sb.rpc("notice_res_home"); D = r.error ? null : r.data; } catch (_) { D = null; } return D; }
  const open = () => D?.pilot_ok === true;
  const unread = () => (D?.notices || []).filter((n) => !n.my_read && n.status !== "closed").length;
  function go(v) { APP = "notices"; localStorage.setItem("res_app", "notices"); if (v !== "keep") CUR = null; R = null; ERR = {}; render(); window.scrollTo({ top: 0 }); }
  async function signed(p) { const { data } = await sb.storage.from("notices").createSignedUrl(p, 300); if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener"); else toast(t("net") || "Please try again.", "err"); }
  const files = (fs) => (fs || []).map((f) => `<button class="btn s sm" onclick="Notices.file('${esc(f.path)}')">📎 ${esc(f.name || "file")}</button>`).join(" ");
  const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const chip = (n) => n.status === "closed" ? `<span class="tb">${t("ntClosed")}</span>` : n.status === "replied" ? `<span class="tb ok">${t("ntReplied")}</span>`
    : n.reply_by && n.reply_by < today() ? `<span class="tb due">${t("ntOverdue")}</span>` : n.reply_by ? `<span class="tb">${t("ntReplyBy", { d: fd(n.reply_by) })}</span>` : "";
  const holds = () => (D.blocks || []).length ? `<div class="nthold" role="status"><b>⛔ ${t("ntHoldT")}</b>${D.blocks.map((b) => `<div style="margin-top:4px">${t("ntHoldTxt", { f: esc(L === "gu" ? b.name_gu : b.name), d: fd(b.since), n: `<span class="mono">${esc(b.out_no || "")}</span>` })}</div>`).join("")}
      <div class="muted" style="font-size:12.5px;margin-top:6px">${t("ntHoldHelp")}</div></div>` : "";
  async function render() {
    clearInterval(TICK); setBack();
    if (!D) await load();
    if (!open()) { APP = "home"; localStorage.setItem("res_app", "home"); return CAT?.profile ? openApp("home") : null; }
    document.getElementById("nav").style.display = "none"; app.classList.add("noNav");
    if (CUR) return renderOne();
    app.innerHTML = `<div class="rise"><div class="card" data-keep style="background:linear-gradient(135deg,#6d28d9,#1e3a8a);color:#fff"><div style="font-size:22px;font-weight:800">📨 ${t("tNotices")}</div><div style="opacity:.9;font-size:13.5px;margin-top:6px">${t("ntIntro")}</div></div>
      ${holds()}
      <div class="card">${(D.notices || []).length ? D.notices.map((n) => `<button class="ntcard ${!n.my_read && n.status !== "closed" ? "unread" : ""}" style="display:block;width:100%;text-align:left;background:transparent;color:inherit;font:inherit;cursor:pointer" onclick="Notices.view('${n.id}')">
          <div style="display:flex;gap:8px;align-items:center"><b style="flex:1">${!n.my_read && n.status !== "closed" ? `<span class="tb due">${t("ntNew")}</span> ` : ""}${esc(n.subject)}</b><span style="opacity:.5">›</span></div>
          <div class="muted" style="font-size:12.5px;margin-top:3px"><span class="mono">${esc(n.out_no)}</span> · ${fd(n.created_at)} · ${esc(n.unit)}</div><div style="margin-top:4px">${chip(n)}${(n.blocks || []).some((b) => b.active) ? ' <span class="tb due">⛔</span>' : ""}</div></button>`).join("")
        : `<p class="muted">${t("ntNone")}</p>`}</div></div>`;
  }
  async function view(id) {
    CUR = id; R = { kind: "", summary: "", files: [] }; ERR = {};
    const n = (D.notices || []).find((x) => x.id === id);
    if (n && !n.my_read) { await sb.rpc("notice_res_read", { p_id: id }); n.my_read = new Date().toISOString(); }
    APP = "notices"; render(); window.scrollTo({ top: 0 });
  }
  function renderOne() {
    const n = (D.notices || []).find((x) => x.id === CUR); if (!n) return go();
    const items = [...(n.inward || []).map((i) => ({ at: i.at, html: `${i.mode === "app" ? "📤 " + t("ntYouSent", { k: t("ntK")[i.kind] || i.kind }) : "📥 " + t("ntCommRecd", { k: t("ntK")[i.kind] || i.kind })} · <span class="mono">${esc(i.in_no)}</span> · ${fd(i.received_on)}<div>${esc(i.summary)}</div>${files(i.files)}` })),
      ...(n.blocks || []).map((b) => ({ at: b.since, html: `${b.active ? "⛔" : "✅"} ${esc(t("ntFac")[b.facility] || b.facility)} · ${fd(b.since)}${b.active ? "" : " → " + fd(b.lifted_at)}` }))].sort((a, b) => (a.at < b.at ? -1 : 1));
    const er = (k) => (ERR[k] ? `<div class="ferr" id="nerr_${k}" role="alert">⚠ ${ERR[k]}</div>` : "");
    app.innerHTML = `<div class="rise"><button class="btn s" onclick="Notices.go()">${t("ntBack")}</button>
      <div class="card" style="margin-top:10px"><div class="muted" style="font-size:12.5px">${t("ntFrom")}</div><h2 style="margin:4px 0">${esc(n.subject)}</h2>
        <div class="muted" style="font-size:13px">${t("ntOut")} <b class="mono">${esc(n.out_no)}</b> · ${t("ntDate")} ${fd(n.created_at)} · ${esc(n.unit)}</div><div style="margin-top:6px">${chip(n)}</div>
        <div class="ntbody">${esc(n.body)}</div>${(n.files || []).length ? `<div><b>${t("ntFiles")}:</b> ${files(n.files)}</div>` : ""}
        <div class="muted" style="font-size:12.5px;margin-top:8px">${n.my_read ? t("ntReadAt", { d: fd(n.my_read) }) : ""}</div>
        <button class="btn s" style="margin-top:8px" onclick="Notices.print('${n.id}')">${t("ntPrint")}</button></div>
      ${items.length ? `<div class="card"><h3>🧵 ${t("ntThread")}</h3>${items.map((x) => `<div style="border-top:1px solid var(--line,#e7e5e4);padding:8px 0;font-size:14px">${x.html}</div>`).join("")}</div>` : ""}
      ${n.status !== "closed" ? `<div class="card" id="nt_form"><h3>✉️ ${t("ntReplyT")} ${UIInfo.i(t("ntReplyInfo"))}</h3><p class="muted" style="font-size:12.5px;margin:0 0 6px"><span class="req">*</span> = ${t("ntReqd")}</p>
        ${Object.keys(ERR).length ? `<div class="vbav bad" role="alert">⚠ ${t("ntFix", { n: Object.keys(ERR).length })}</div>` : ""}
        <div id="nf_kind"><label>${t("ntKind")} ${UIInfo.req()}</label><div class="ntkinds ${ERR.kind ? "inv" : ""}" role="radiogroup">${["reply", "objection", "payment_proof"].map((k) => `<button type="button" role="radio" aria-checked="${R.kind === k}" class="${R.kind === k ? "on" : ""}" onclick="Notices.kind('${k}')">${t("ntK")[k]}</button>`).join("")}</div>${er("kind")}</div>
        <div id="nf_summary" style="margin-top:10px"><label for="ntMsg">${t("ntMsg")} ${UIInfo.req()}</label><textarea id="ntMsg" rows="3" maxlength="2000" placeholder="${esc(t("ntMsgPh"))}"${ERR.summary ? ' class="inv" aria-invalid="true"' : ""}>${esc(R.summary)}</textarea>${er("summary")}</div>
        <div id="nf_files" style="margin-top:10px"><label for="ntFl">${t("ntAttach")}${R.kind === "payment_proof" ? " " + UIInfo.req() : ""}</label><input id="ntFl" type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf"${ERR.files ? ' class="inv"' : ""}>${er("files")}</div>
        <button class="btn" id="ntGo" style="width:100%;margin-top:12px" onclick="Notices.send()">${t("ntSend")}</button></div>` : ""}</div>`;
  }
  function kind(k) { R.summary = document.getElementById("ntMsg")?.value || R.summary; R.kind = k; delete ERR.kind; renderOne(); }
  async function send() {
    const n = (D.notices || []).find((x) => x.id === CUR), fl = [...(document.getElementById("ntFl")?.files || [])].slice(0, 3);
    R.summary = document.getElementById("ntMsg").value; ERR = {};
    if (!R.kind) ERR.kind = t("fNtKind");
    if (R.summary.trim().length < 3) ERR.summary = t("fNtMsg");
    if (R.kind === "payment_proof" && !fl.length) ERR.files = t("fNtFile");
    for (const f of fl) { if (f.size > 5242880) ERR.files = t("fNtBig", { f: f.name }); else if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.type)) ERR.files = t("fNtType", { f: f.name }); }
    if (Object.keys(ERR).length) { renderOne(); toast(t("ntFix", { n: Object.keys(ERR).length }), "err"); return document.querySelector("#nt_form .ferr")?.closest("[id^=nf_]")?.scrollIntoView({ behavior: "smooth", block: "center" }); }
    const b = document.getElementById("ntGo"); b.disabled = true; b.textContent = t("ntSending");
    try {
      const { data: { user } } = await sb.auth.getUser(), up = [];
      for (const f of fl) {
        const blob = f.type === "application/pdf" ? f : (await UICam.shrink(f, 1600, 0.8)) || f, path = `${user.id}/${crypto.randomUUID()}-${f.name.replace(/[^\w.\-]+/g, "_").slice(-60)}`;
        const { error } = await sb.storage.from("notices").upload(path, blob, { contentType: f.type === "application/pdf" ? "application/pdf" : "image/jpeg" });
        if (error) throw error; up.push({ path, name: f.name });
      }
      const { data, error } = await sb.rpc("notice_res_reply", { p: { notice_id: n.id, kind: R.kind, summary: R.summary.trim(), files: up } });
      if (error) throw error;
      toast(t("ntSent", { n: data.in_no })); await load(); CUR = n.id; R = { kind: "", summary: "", files: [] }; renderOne();
    } catch (e) { toast(E(e), "err"); b.disabled = false; b.textContent = t("ntSend"); }
  }
  function print(id) { const n = (D.notices || []).find((x) => x.id === id); if (n) AppPrint.notice({ ...n, signatories: D.signatories || [] }); }
  return { load, open, go, render, view, kind, send, print, file: signed, unread };
})();
