// Serenity Space Patrol service worker: installable app + phone alerts. Always uses the network for pages and data.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// Network first; if the phone is offline, show the last copy of the app screens (never cached: data, photos, login)
const SHELL = "ssp-shell-v1";
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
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
    vibrate: [500, 200, 500, 200, 500], icon: "icon.svg", badge: "icon.svg", data: { url: d.url || "./" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of all) { if (c.url.startsWith(self.registration.scope)) { await c.focus(); return; } }
    await self.clients.openWindow(url);
  })());
});
