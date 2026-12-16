// Serenity Space — offline outbox (water plant rounds done where there is no network, e.g. the basement).
// Photos / sound are kept in the phone's own storage (IndexedDB) the moment they are taken.
// A finished round waits in the outbox; when the phone has network it is uploaded by itself
// (files first, then one server call), and then deleted from the phone.
const OUTBOX = (() => {
  let dbp = null, busy = false;
  const open = () => dbp || (dbp = new Promise((res, rej) => {
    const r = indexedDB.open("ssp-offline", 1);
    r.onupgradeneeded = () => { const d = r.result; d.createObjectStore("media"); d.createObjectStore("outbox", { keyPath: "id" }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  // write: resolves when the transaction is committed
  const tx = async (store, mode, fn) => {
    const d = await open();
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); fn(t.objectStore(store));
      t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error);
    });
  };
  // read: resolves with the request result
  const rd = async (store, fn) => {
    const d = await open();
    return new Promise((res, rej) => { const r = fn(d.transaction(store, "readonly").objectStore(store)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  };
  const uid = async () => (await sb.auth.getSession()).data.session?.user?.id || null;   // no network needed
  const isNetErr = (e) => !navigator.onLine || /fetch|network|timeout|load failed|abort|503|502|504/i.test(String(e?.message || e || ""));

  const putMedia = (key, blob) => tx("media", "readwrite", (s) => { s.put(blob, key); });
  const getMedia = (key) => rd("media", (s) => s.get(key));
  const delMedia = (key) => tx("media", "readwrite", (s) => { s.delete(key); });
  const list = async () => (await rd("outbox", (s) => s.getAll())) || [];
  const add = (entry) => tx("outbox", "readwrite", (s) => { s.put(entry); });
  const remove = (id) => tx("outbox", "readwrite", (s) => { s.delete(id); });

  async function pending() { const me = await uid(); return (await list()).filter((x) => x.uid === me); }

  // upload one entry: its files, then the round. Returns the server reply, or throws.
  async function send(x, me) {
    const paths = {};
    for (const f of x.files) {
      const blob = await getMedia(f.key);
      if (!blob) continue;                                   // lost on the phone → server flags it as missing
      const path = `${me}/plant/${x.id}_${f.name}`;
      const { error } = await sb.storage.from("patrol-media").upload(path, blob, { contentType: f.type, upsert: false });
      if (error && !/exists|duplicate/i.test(error.message)) throw error;
      paths[f.name] = path;
    }
    const body = JSON.parse(JSON.stringify(x.bundle));
    for (const it of body.items || []) if (it.photo_file) { it.photo_path = paths[it.photo_file] || null; delete it.photo_file; }
    for (const it of body.items || []) if (it.amp_photo_file) { it.amp_photo_path = paths[it.amp_photo_file] || null; delete it.amp_photo_file; }
    if (body.pumps?.audio_file) { body.pumps.audio_path = paths[body.pumps.audio_file] || null; delete body.pumps.audio_file; }
    const { data, error } = await sb.rpc(x.rpc, { p: body });
    if (error) throw error;
    return data;
  }

  // try to upload everything waiting for the logged-in guard
  async function flush() {
    if (busy || !navigator.onLine) return [];
    busy = true; const done = [];
    try {
      const me = await uid(); if (!me) return done;
      for (const x of await list()) {
        if (x.uid !== me) continue;
        try {
          const r = await send(x, me);
          for (const f of x.files) await delMedia(f.key).catch(() => {});
          await remove(x.id); done.push({ entry: x, reply: r });
        } catch (e) {
          if (isNetErr(e)) break;                            // still no network – try again later
          x.tries = (x.tries || 0) + 1; x.error = String(e.message || e); await add(x);
        }
      }
    } finally { busy = false; }
    if (done.length) { try { window.onOutboxSent?.(done); } catch (e) {} }
    return done;
  }

  // keep trying in the background
  window.addEventListener("online", () => setTimeout(flush, 1500));
  setInterval(() => { if (document.visibilityState === "visible") flush(); }, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") flush(); });

  return { putMedia, getMedia, delMedia, add, list, pending, flush, isNetErr, uid };
})();
