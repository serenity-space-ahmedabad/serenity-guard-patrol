// Refuse to run inside another site's frame (clickjacking protection for all pages).
if (window.top !== window.self) { try { window.top.location = window.self.location.href; } catch (_) { document.documentElement.style.display = "none"; } }
// Tap feedback: the tapped button shows a spinner and dims; a bar runs at the top while the server is working.
(function () {
  const css = `
    button { transition: transform .08s ease, filter .15s ease, opacity .15s ease; }
    button:active { transform: scale(.96); }
    button.busy { position: relative; pointer-events: none; opacity: .78; filter: saturate(.75); }
    button.busy::after { content: ""; display: inline-block; width: .95em; height: .95em; margin-left: .55em; vertical-align: -.12em;
      border: .17em solid currentColor; border-right-color: transparent; border-radius: 50%; animation: sspspin .7s linear infinite; flex: none; }
    @keyframes sspspin { to { transform: rotate(360deg); } }
    #sspbar { position: fixed; left: 0; top: 0; height: 4px; width: 100%; z-index: 99999; pointer-events: none; display: none;
      background: linear-gradient(90deg, transparent, #38bdf8, #22c55e, transparent) no-repeat; background-size: 45% 100%; animation: sspbar 1s linear infinite; }
    @keyframes sspbar { from { background-position: -45% 0; } to { background-position: 145% 0; } }`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);
  const bar = document.createElement("div"); bar.id = "sspbar"; (document.body || document.documentElement).appendChild(bar);
  let inflight = 0;
  const clearBusy = () => document.querySelectorAll("button.busy").forEach((b) => b.classList.remove("busy"));
  const orig = window.fetch.bind(window);
  window.fetch = async (...a) => {
    inflight++; bar.style.display = "block";
    try { return await orig(...a); }
    finally { inflight--; if (!inflight) setTimeout(() => { if (!inflight) { bar.style.display = "none"; clearBusy(); } }, 250); }
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("button");
    if (!b || b.disabled || b.hasAttribute("data-nobusy")) return;
    navigator.vibrate?.(25);
    b.classList.add("busy");
    setTimeout(() => { if (!inflight) b.classList.remove("busy"); }, 700);   // instant actions
    setTimeout(() => b.classList.remove("busy"), 10000);                     // safety
  }, true);
  window.SSP_BUSY = { clear: clearBusy };
})();

// Shared helpers for guard app and admin dashboard
(function () {
  const cfg = window.SSP_CONFIG || {};
  const domain = (cfg.GUARD_EMAIL_DOMAIN && !cfg.GUARD_EMAIL_DOMAIN.startsWith("__"))
    ? cfg.GUARD_EMAIL_DOMAIN : "guards.serenityspace.in";

  const sb = (window.supabase && cfg.SUPABASE_URL && !cfg.SUPABASE_URL.startsWith("__"))
    ? window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
        // Stay logged in on this phone: keep the session in the phone's storage and renew it automatically
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage: window.localStorage },
      })
    : null;

  const MON = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const TZ = "Asia/Kolkata";

  // Parts of a date in India time regardless of the phone's own timezone setting
  function istParts(d) {
    const p = {};
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })
      .formatToParts(new Date(d)).forEach((x) => (p[x.type] = x.value));
    if (p.hour === "24") p.hour = "00";
    return p;
  }
  const fmtDate = (d) => { const p = istParts(d); return `${p.day}-${MON[+p.month - 1]}-${p.year}`; };
  const fmtTime = (d, sec) => { const p = istParts(d); return sec ? `${p.hour}:${p.minute}:${p.second}` : `${p.hour}:${p.minute}`; };
  const fmtDateTime = (d) => `${fmtDate(d)} ${fmtTime(d, true)}`;
  const isoDateIST = (d) => { const p = istParts(d); return `${p.year}-${p.month}-${p.day}`; };

  // Server clock: phone time is never trusted, only used to tick between server syncs
  let offset = 0;
  const syncServer = (serverIso) => { offset = new Date(serverIso).getTime() - Date.now(); };
  const serverNow = () => new Date(Date.now() + offset);

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function toast(msg, kind) {
    let t = document.getElementById("toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.className = "show " + (kind || "");
    clearTimeout(t._h); t._h = setTimeout(() => (t.className = ""), 3500);
  }

  const FLAG_TEXT = {
    NO_QR: "QR not scanned – video + reason",
    OLD_QR: "Old / copied QR used (fraud attempt)",
    UNKNOWN_QR: "Not a patrol QR",
    NOT_ON_ROUTE: "Checkpoint not in this round",
    DUPLICATE: "Already scanned",
    NO_MEDIA: "Photo/video missing",
    EXPIRED: "Took too long",
    NO_GPS: "GPS off",
    OUT_OF_ZONE: "Not at the checkpoint (GPS)",
    LOW_GPS: "Weak GPS",
    TOO_FAST: "Too quick from previous point",
    OUT_OF_ORDER: "Out of route order",
    OTHER_PHONE: "Different phone used",
    LATE: "After round time",
  };
  const FRAUD_FLAGS = ["OLD_QR", "UNKNOWN_QR", "OUT_OF_ZONE", "TOO_FAST", "OTHER_PHONE"];

  // Ask the phone not to clear this app's saved data (keeps the login), and renew the login when the app comes back to the screen
  try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
  if (sb) document.addEventListener("visibilitychange", () => {
    try { document.hidden ? sb.auth.stopAutoRefresh() : sb.auth.startAutoRefresh(); } catch (e) {}
  });
  // Was someone logged in on this phone before? (used to avoid showing the login screen when only the internet is down)
  const hadLogin = () => Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k));

  window.SSP = { hadLogin, sb, domain, fmtDate, fmtTime, fmtDateTime, isoDateIST, syncServer, serverNow, esc, toast,
                 FLAG_TEXT, FRAUD_FLAGS, guardEmail: (code) => `${code.trim().toLowerCase()}@${domain}`,
                 // links shared outside the app (QR stickers, passes): the website address, also when the app runs packaged (Capacitor)
                 publicUrl: (page) => (window.SSP_CONFIG?.PUBLIC_URL || (/^https?:$/.test(location.protocol) ? location.origin + location.pathname.replace(/[^/]*$/, "") : "https://serenity-space-ahmedabad.github.io/serenity-guard-patrol/")) + page };
})();

// ---------- "Install app" button (Android/desktop Chrome prompt, iPhone instructions) ----------
(function () {
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  if (standalone()) {
    // Running inside an installed app. Opened from its own icon (start_url has ?app=…) → already installed.
    // Otherwise this page is showing inside ANOTHER app's window (e.g. the guard or residents' app) → offer to open it in Chrome to install.
    const own = (() => { try { const k = "ssp_pwa_" + location.pathname.split("/").pop(); if (/[?&]app=/.test(location.search)) sessionStorage.setItem(k, "1"); return sessionStorage.getItem(k) === "1"; } catch (e) { return false; } })();
    window.sspInstall = () => {
      if (own) return (window.SSP?.toast || alert)("This app is already installed on this phone ✓");
      const url = location.href.split("#")[0];
      if (/android/i.test(navigator.userAgent)) { location.href = `intent://${url.replace(/^https?:\/\//, "")}#Intent;scheme=https;package=com.android.chrome;end`; return; }
      try { navigator.clipboard.writeText(url); } catch (e) {}
      alert("Link copied. Open it in Safari / Chrome, then use Share → Add to Home Screen (iPhone) or ⋮ → Install app.");
    };
    return;
  }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const L = (document.documentElement.lang || "en").slice(0, 2);
  const lang = (() => { try { return localStorage.getItem("ev_lang") && /events\.html/.test(location.pathname) ? localStorage.getItem("ev_lang") : localStorage.getItem("ssp_lang") || L; } catch (e) { return L; } })();
  const T = {
    en: { btn: "📲 Install app", ios: "To install on iPhone: tap <b>Share</b> <span style='font-size:20px'>⎋</span> at the bottom of Safari, then <b>Add to Home Screen</b>.", ok: "OK",
          other: "Open this link in <b>Chrome</b>, then tap <b>⋮</b> (top right) → <b>Install app</b> / <b>Add to Home screen</b>." },
    hi: { btn: "📲 ऐप इंस्टॉल करें", ios: "iPhone पर: Safari में नीचे <b>Share</b> दबाएँ, फिर <b>Add to Home Screen</b>।", ok: "ठीक है",
          other: "यह लिंक <b>Chrome</b> में खोलें, फिर ऊपर दाएँ <b>⋮</b> → <b>Install app</b> / <b>Add to Home screen</b> दबाएँ।" },
    gu: { btn: "📲 ઍપ ઇન્સ્ટોલ કરો", ios: "iPhone પર: Safari માં નીચે <b>Share</b> દબાવો, પછી <b>Add to Home Screen</b>.", ok: "બરાબર",
          other: "આ લિંક <b>Chrome</b> માં ખોલો, પછી ઉપર જમણે <b>⋮</b> → <b>Install app</b> / <b>Add to Home screen</b> દબાવો." },
  }[["hi", "gu"].includes(lang) ? lang : "en"];
  let deferred = null;
  const btn = document.createElement("button");
  btn.id = "installBtn"; btn.setAttribute("data-nobusy", ""); btn.innerHTML = T.btn;
  btn.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:14px;white-space:nowrap;z-index:9999;border:0;border-radius:999px;padding:12px 18px;font:700 16px system-ui,sans-serif;" +
    "background:#facc15;color:#422006;box-shadow:0 4px 14px rgba(0,0,0,.35);display:none;cursor:pointer";
  const help = (html) => {
    const o = document.createElement("div");
    o.style.cssText = "position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:10000;display:flex;align-items:flex-end;justify-content:center;padding:16px";
    o.innerHTML = `<div style="background:#fff;color:#0f172a;border-radius:16px;padding:20px;max-width:420px;font:17px/1.5 system-ui,sans-serif">${html}
      <button style="margin-top:14px;width:100%;padding:12px;border:0;border-radius:10px;background:#0f172a;color:#fff;font-weight:700;font-size:16px">${T.ok}</button></div>`;
    o.onclick = () => o.remove(); document.body.appendChild(o);
  };
  btn.onclick = async () => {
    if (deferred) { deferred.prompt(); const r = await deferred.userChoice; deferred = null; if (r.outcome === "accepted") btn.remove(); return; }
    help(ios ? T.ios : T.other);
  };
  // small ✕ to hide the button for 7 days (so it never covers a guard's work)
  const x = document.createElement("span"); x.textContent = " ✕"; x.style.cssText = "margin-left:10px;padding:0 4px;opacity:.7";
  x.onclick = (e) => { e.stopPropagation(); try { localStorage.setItem("ssp_install_hide", String(Date.now() + 7 * 864e5)); } catch (er) {} btn.remove(); };
  btn.appendChild(x);
  const hidden = () => { try { return Number(localStorage.getItem("ssp_install_hide") || 0) > Date.now(); } catch (e) { return false; } };
  const show = () => { if (hidden()) return; if (!document.body.contains(btn)) document.body.appendChild(btn); btn.style.display = "block"; };
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; show(); });
  addEventListener("appinstalled", () => btn.remove());
  window.sspInstall = () => btn.onclick();   // pages can offer their own "Install app" link
  // iPhone never fires the prompt – show the button with instructions instead
  if (ios) addEventListener("load", show);
})();

// ---------- light / dark theme (light is the default; the choice is kept on this phone / computer) ----------
const UITheme = {
  get: () => (document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light"),
  set(t) {
    t = t === "dark" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", t);
    try { localStorage.setItem("ui_theme", t); } catch (_) {}
    UITheme.sync();
  },
  toggle() { UITheme.set(UITheme.get() === "dark" ? "light" : "dark"); },
  // button icon shows what you switch TO; the browser bar colour follows the theme
  sync() {
    const dark = UITheme.get() === "dark";
    document.querySelectorAll(".thm").forEach((b) => { b.textContent = dark ? "☀️" : "🌙"; b.title = b.ariaLabel = dark ? "Light theme" : "Dark theme"; });
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", dark ? "#0b0a1f" : "#f5f3fc");
  },
};
UITheme.sync();

// ---------- app standards: ⓘ information on tricky fields, * on mandatory fields ----------
// UIInfo.i("text") → a small ⓘ button; tapping it shows the explanation under the field (tap again or elsewhere to close).
const UIInfo = {
  i(text, title) {
    const t = String(text || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    return `<button type="button" class="uii" aria-label="${title ? String(title).replace(/"/g, "") : "More information"}" aria-expanded="false" data-info="${t}" onclick="UIInfo.show(this,event)">ⓘ</button>`;
  },
  req: (label) => `<span class="req" title="Required" aria-label="required">*</span>`,
  show(b, ev) {
    ev?.stopPropagation();
    const open = b.nextElementSibling?.classList?.contains("uiib");
    document.querySelectorAll(".uiib").forEach((x) => { x.previousElementSibling?.setAttribute("aria-expanded", "false"); x.remove(); });
    if (open) return;
    const d = document.createElement("div"); d.className = "uiib"; d.setAttribute("role", "note"); d.textContent = b.dataset.info;
    b.after(d); b.setAttribute("aria-expanded", "true");
  },
};
document.addEventListener("click", (e) => { if (!e.target.closest?.(".uii,.uiib")) document.querySelectorAll(".uiib").forEach((x) => x.remove()); });

// ---------- live camera capture + identity uploads (daily help) ----------
// UICam.live(): opens the camera (no gallery), returns a JPEG Blob or null. Falls back to the phone's camera picker when the browser has no camera access.
const UICam = {
  shrink(file, max = 1100, q = 0.75) {
    return new Promise(async (res) => {
      try { const img = await createImageBitmap(file), s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => res(b), "image/jpeg", q);
      } catch (_) { res(null); }
    });
  },
  live({ facing = "environment", title = "Take a live photo", cancel = "Cancel", shoot = "📸 Capture", noCam = "Camera not available – please allow camera access in the browser settings." } = {}) {
    return new Promise(async (resolve) => {
      if (!navigator.mediaDevices?.getUserMedia) return resolve(UICam._picker(facing));
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 } }, audio: false }); }
      catch (_) { alert(noCam); return resolve(null); }
      const ov = document.createElement("div"); ov.className = "camov"; ov.setAttribute("role", "dialog"); ov.setAttribute("aria-label", title);
      ov.innerHTML = `<div class="camb"><b>${title}</b><video autoplay playsinline muted></video><div class="camr"><button type="button" class="btn s" data-x>${cancel}</button><button type="button" class="btn" data-s>${shoot}</button></div></div>`;
      document.body.appendChild(ov); const v = ov.querySelector("video"); v.srcObject = st;
      const done = (b) => { st.getTracks().forEach((t) => t.stop()); ov.remove(); resolve(b); };
      ov.querySelector("[data-x]").onclick = () => done(null);
      ov.querySelector("[data-s]").onclick = async () => {
        if (!v.videoWidth) return; const c = document.createElement("canvas"), s = Math.min(1, 1100 / Math.max(v.videoWidth, v.videoHeight));
        c.width = Math.round(v.videoWidth * s); c.height = Math.round(v.videoHeight * s); c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
        c.toBlob((b) => done(b), "image/jpeg", 0.78);
      };
    });
  },
  _picker(facing) {
    return new Promise((resolve) => {
      const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.setAttribute("capture", facing === "user" ? "user" : "environment");
      i.onchange = async () => resolve(i.files?.[0] ? await UICam.shrink(i.files[0]) : null); i.click();
    });
  },
  // uploads to the private "staff" store: kind = "photo" | "id"; returns the stored path
  async upload(kind, blob, ext = "jpg") {
    const { data: { user } } = await sb.auth.getUser(); if (!user) throw new Error("Please sign in again.");
    const path = `${kind}/${user.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from("staff").upload(path, blob, { contentType: ext === "pdf" ? "application/pdf" : "image/jpeg" });
    if (error) throw new Error("Upload failed – please check the internet and try again.");
    return path;
  },
  // ID types with the number format each needs
  ID_TYPES: [["aadhaar", "Aadhaar card", "આધાર કાર્ડ", /^[2-9][0-9]{11}$/, "12 digits, e.g. 2345 6789 0123", "12 અંક, દા.ત. 2345 6789 0123"],
             ["voter", "Voter ID (EPIC)", "મતદાર ઓળખપત્ર", /^[A-Z]{3}[0-9]{7}$/, "3 letters + 7 digits, e.g. ABC1234567", "3 અક્ષર + 7 અંક, દા.ત. ABC1234567"],
             ["dl", "Driving licence", "ડ્રાઇવિંગ લાઇસન્સ", /^[A-Z]{2}[0-9]{13}$/, "2 letters + 13 digits, e.g. GJ01 2019 0012345", "2 અક્ષર + 13 અંક, દા.ત. GJ01 2019 0012345"],
             ["pan", "PAN card", "પાન કાર્ડ", /^[A-Z]{5}[0-9]{4}[A-Z]$/, "10 characters, e.g. ABCDE1234F", "10 અક્ષર, દા.ત. ABCDE1234F"],
             ["passport", "Passport", "પાસપોર્ટ", /^[A-Z][0-9]{7}$/, "1 letter + 7 digits, e.g. K1234567", "1 અક્ષર + 7 અંક, દા.ત. K1234567"],
             ["other", "Other government ID", "અન્ય સરકારી ઓળખપત્ર", /^[A-Z0-9]{6,20}$/, "6 to 20 letters or digits", "6 થી 20 અક્ષર કે અંક"]],
  idNorm: (n) => String(n || "").toUpperCase().replace(/[^A-Z0-9]/g, ""),
  // signed address for a staff photo stored as "staff:<path>" (new) or a plain gate path (older entries)
  async sign(p, secs = 3600) {
    const st = String(p || "").startsWith("staff:"); const { data } = await sb.storage.from(st ? "staff" : "gate").createSignedUrl(st ? p.slice(6) : p, secs);
    return data?.signedUrl || "";
  },
};

// ---------- phone back gesture / back button: one step back inside the app ----------
// Phones with gesture navigation have no back key: the swipe goes back in the browser's history. Without this, one swipe
// left the app. Now a swipe closes the open pop-up, else the page's own "one step back" (AppBack.add), else it says
// "swipe again to close" and the next swipe leaves. SOS / alarm pop-ups are never closed this way.
const AppBack = (() => {
  const steps = []; let armed = false;
  const vis = (el) => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
  const CLOSE = /^(✕|×|✖|❌|x$|close|cancel|back|not now|no$|બંધ|રદ|પાછા|ના$)/i;
  const label = (b) => (b.textContent || b.getAttribute("aria-label") || "").replace(/^[\s⬅️←‹]+/u, "").trim();
  function closeTop() {
    const ovs = [...document.querySelectorAll(".camov, .csk, .modal, .gModal, .panel")]
      .filter((o) => vis(o) && !o.matches('[role="alertdialog"], [data-noback], #g2Sos, .bdalarm'));
    const o = ovs.pop(); if (!o) return false;
    const btns = [...o.querySelectorAll("button")].filter(vis);
    const b = o.querySelector("[data-x]") || btns.find((x) => /closest\(['"]\.(modal|gModal)['"]\)\.remove\(\)|closeModal\(\)/.test(x.getAttribute("onclick") || ""))
      || btns.find((x) => CLOSE.test(label(x)));
    if (b) { b.click(); return true; }
    if (o.matches(".panel")) return false;   // full-screen guard panels without a close button stay
    o.querySelectorAll("video").forEach((v) => v.srcObject?.getTracks?.().forEach((t) => t.stop()));
    o.remove(); return true;
  }
  function step() {
    try { if (closeTop()) return true; for (const f of steps) if (f()) return true; } catch (e) { console.warn("back", e); }
    return false;
  }
  function arm() { if (armed) return; try { history.pushState({ ssBack: 1 }, ""); armed = true; } catch (_) {} }
  window.addEventListener("popstate", () => {
    armed = false;
    if (step()) return arm();
    if (matchMedia("(pointer: coarse)").matches) SSP.toast("Swipe back again to close the app · બંધ કરવા ફરી પાછળ સ્વાઇપ કરો");
    // not armed again: the next back leaves the app; any tap arms it again
  });
  ["pointerdown", "keydown"].forEach((ev) => document.addEventListener(ev, arm, { capture: true, passive: true }));
  return { add: (f) => steps.push(f), vis, step };
})();

// ---------- typing: keep the keyboard open when a page redraws while you type ----------
// Some search boxes refresh the list (and the box itself) after each letter; on a phone that closed the keyboard.
// The box that was being typed in gets the focus and the cursor back at once, in the same moment, so the keyboard stays.
(function () {
  const TEXT = 'input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=time]):not([type=file]):not([type=range]):not([type=button]):not([type=submit]),textarea';
  const sel = (el) => { if (el.id) return "#" + CSS.escape(el.id);
    for (const a of ["name", "aria-label", "placeholder", "data-search"]) { const v = el.getAttribute(a); if (v) return `${el.tagName.toLowerCase()}[${a}="${CSS.escape(v)}"]`; } return ""; };
  let last = null;
  document.addEventListener("input", (e) => { const t = e.target; if (!t.matches?.(TEXT)) return; const s = sel(t); last = s ? { s, a: t.selectionStart, b: t.selectionEnd, at: Date.now() } : null; }, true);
  document.addEventListener("pointerdown", (e) => { if (last && !e.target.closest?.(last.s)) last = null; }, true);
  const mo = new MutationObserver(() => {
    if (!last || Date.now() - last.at > 3000) return;
    const a = document.activeElement; if (a && a !== document.body && a.isConnected) return;   // still typing, or the user moved on
    const el = document.querySelector(last.s); if (!el || !el.matches(TEXT)) return;
    try { el.focus({ preventScroll: true }); const n = el.value.length; el.setSelectionRange(Math.min(last.a ?? n, n), Math.min(last.b ?? n, n)); } catch (_) {}
  });
  const start = () => mo.observe(document.body, { childList: true, subtree: true });
  document.body ? start() : document.addEventListener("DOMContentLoaded", start);
})();

// ---------- search boxes: a search icon that stays while you type ----------
// Any box that searches (hint starting with 🔍, or a "Search" label / name) gets a fixed magnifier on the left.
(function () {
  const st = document.createElement("style");
  st.textContent = `html body input.srchi.srchi, html[data-theme] body input.srchi.srchi { background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='%2394a3b8' stroke-width='2.4' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='7'/%3E%3Cpath d='m20 20-3.5-3.5'/%3E%3C/svg%3E") !important;
    background-repeat:no-repeat !important; background-position:10px 50% !important; background-size:18px 18px !important; padding-left:36px !important; }`;
  document.head.appendChild(st);
  const isSearch = (i) => { const ph = i.getAttribute("placeholder") || "", al = (i.getAttribute("aria-label") || "") + " " + (i.getAttribute("name") || "");
    const lab = i.id && document.querySelector(`label[for="${CSS.escape(i.id)}"]`), prev = i.previousElementSibling;
    return i.type === "search" || i.hasAttribute("data-search") || /^\s*🔍/u.test(ph) || /search|find/i.test(al) || /^\s*(🔍\s*)?search\b/i.test((lab || (prev && prev.tagName === "LABEL" ? prev : null))?.textContent || ""); };
  const tag = (root) => (root.querySelectorAll ? root : document).querySelectorAll('input:not(.srchi):not([type=checkbox]):not([type=radio]):not([type=date]):not([type=number])').forEach((i) => {
    if (!isSearch(i)) return; i.classList.add("srchi"); const ph = i.getAttribute("placeholder"); if (ph) i.setAttribute("placeholder", ph.replace(/^\s*🔍\s*/u, "")); });
  const run = () => { tag(document); new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) tag(n.matches?.("input") ? n.parentNode || document : n); }).observe(document.body, { childList: true, subtree: true }); };
  document.body ? run() : document.addEventListener("DOMContentLoaded", run);
})();
