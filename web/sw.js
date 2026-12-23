// Serenity Space Patrol service worker: installable app + phone alerts. Always uses the network for pages and data.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// Loading: files of this release (their links carry ?v=<release>), libraries, fonts and icons come from the phone's
// cache at once – no network wait – and are fetched only once per release. Pages, settings and anything else:
// network first, the last copy if the phone is offline. Data, photos and login never pass through here.
const REL = "__RELEASE__", SHELL = "ssp-shell-v2", FIXED = "ssp-fixed-" + REL;
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("ssp-fixed-") && k !== FIXED || k === "ssp-shell-v1").map((k) => caches.delete(k))))));
const fixed = (u) => u.searchParams.has("v") || /\/(vendor|icons)\//.test(u.pathname) || /\.(woff2|png|svg)$/.test(u.pathname);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (fixed(u)) {
    e.respondWith((async () => {
      const c = await caches.open(FIXED), hit = await c.match(e.request);
      if (hit) return hit;
      const r = await fetch(e.request);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    })());
    return;
  }
  e.respondWith((async () => {
    try {
      const r = await fetch(e.request);
      if (r.ok) { const c = await caches.open(SHELL); c.put(e.request, r.clone()); }
      return r;
    } catch (err) {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { title: "Serenity Society Management", body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || "Serenity Society Management", {
    body: d.body || "", tag: d.tag || "patrol", renotify: true, requireInteraction: true,
    vibrate: [500, 200, 500, 200, 500], icon: "icon.svg", badge: "icon.svg", data: { url: d.url || "./" }, actions: d.actions || [],
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  // gate request buttons: open the app with the answer; the app sends it (needs the resident's login)
  const base = e.notification.data?.url || "./";
  const url = new URL(e.action ? base + (base.includes("?") ? "&" : "?") + "do=" + e.action : base, self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const gate = url.includes("gate=");
    for (const c of all) {
      if (!c.url.startsWith(self.registration.scope) || (gate && !c.url.includes("events.html"))) continue;
      if (gate) { try { await c.navigate(url); } catch (err) {} }
      await c.focus(); return;
    }
    await self.clients.openWindow(url);
  })());
});
