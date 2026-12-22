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
                 FLAG_TEXT, FRAUD_FLAGS, guardEmail: (code) => `${code.trim().toLowerCase()}@${domain}` };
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
