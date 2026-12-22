// Serenity Society Management — small glass-style widgets shared by the residents' app and the admin dashboard:
// radial tick gauge (like a sleep dial), segmented bar, pill. Pure SVG/HTML, no libraries.
const UIX = (() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const lerp = (a, b, t) => Math.round(a + (b - a) * t);
  // cyan → violet → pink along the dial; tone "warn"/"bad" shifts to amber/rose
  const PAL = { cool: [[34, 211, 238], [139, 92, 246], [232, 121, 249]], warn: [[253, 224, 71], [251, 191, 36], [249, 115, 22]], bad: [[251, 146, 60], [244, 63, 94], [225, 29, 72]], good: [[103, 232, 249], [52, 211, 153], [16, 185, 129]] };
  const col = (t, tone) => { const p = PAL[tone] || PAL.cool, [a, b] = t < 0.5 ? [p[0], p[1]] : [p[1], p[2]], k = t < 0.5 ? t * 2 : (t - 0.5) * 2; return `rgb(${lerp(a[0], b[0], k)},${lerp(a[1], b[1], k)},${lerp(a[2], b[2], k)})`; };
  let gid = 0;
  /** o: { title, icon, value, max, text (big number shown), sub (under number), foot, tone, ticks, size } */
  function gauge(o) {
    const n = o.ticks || 56, size = o.size || 190, cx = size / 2, cy = size / 2, r1 = size * 0.36, r2 = size * 0.46, start = 135, sweep = 270;
    const frac = Math.max(0, Math.min(1, o.max ? Number(o.value || 0) / o.max : 0)), lit = Math.round(frac * n), id = `uixg${++gid}`;
    let ticks = "";
    for (let i = 0; i <= n; i++) {
      const a = ((start + (sweep * i) / n) * Math.PI) / 180, on = i <= lit && frac > 0, long = i % 7 === 0;
      const ra = on ? r1 - (long ? 4 : 0) : r1 + 4, rb = r2;
      ticks += `<line x1="${(cx + ra * Math.cos(a)).toFixed(1)}" y1="${(cy + ra * Math.sin(a)).toFixed(1)}" x2="${(cx + rb * Math.cos(a)).toFixed(1)}" y2="${(cy + rb * Math.sin(a)).toFixed(1)}"
        ${on ? `stroke="${col(i / n, o.tone)}"` : `style="stroke:var(--uix-off,rgba(255,255,255,.16))"`} stroke-width="${on ? 3.2 : 2}" stroke-linecap="round"${on ? ` filter="url(#${id})"` : ""}/>`;
    }
    const ea = ((start + sweep * frac) * Math.PI) / 180, kn = frac > 0 ? `<circle cx="${(cx + (r2 + 6) * Math.cos(ea)).toFixed(1)}" cy="${(cy + (r2 + 6) * Math.sin(ea)).toFixed(1)}" r="4.5" style="fill:var(--uix-knob,#fff)" filter="url(#${id})"/>` : "";
    return `<div class="uix-g">${o.title ? `<div class="t">${o.icon || ""} ${esc(o.title)}</div>` : ""}
      <svg viewBox="0 0 ${size} ${size}" width="100%" style="max-width:${size}px;display:block" role="img" aria-label="${esc(o.title || "")}: ${esc(o.text ?? o.value)}">
        <defs><filter id="${id}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="1.6" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${ticks}${kn}</svg>
      <div class="c"><span class="dig ${String(o.text ?? "").length > 6 ? "md" : "lg"}">${esc(o.text ?? o.value)}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ""}</div>
      ${o.foot ? `<div class="f">${o.foot}</div>` : ""}</div>`;
  }
  /** Activity-style rings. rs: [{ label, value, max, text, note, c1, c2 }] (outer → inner); o: { size } */
  function rings(rs, o = {}) {
    const size = o.size || 180, c = size / 2, w = Math.max(10, size * 0.085), gap = w * 0.38, id = `uixr${++gid}`;
    let svg = "";
    rs.forEach((r, i) => {
      const rad = c - w / 2 - i * (w + gap), L = 2 * Math.PI * rad, f = Math.max(0, Math.min(1, r.max ? Number(r.value || 0) / r.max : 0));
      svg += `<defs><linearGradient id="${id}${i}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${r.c1}"/><stop offset="1" stop-color="${r.c2 || r.c1}"/></linearGradient></defs>
        <circle cx="${c}" cy="${c}" r="${rad.toFixed(1)}" fill="none" stroke="${r.c1}" stroke-opacity=".16" stroke-width="${w}"/>
        ${f > 0 ? `<circle cx="${c}" cy="${c}" r="${rad.toFixed(1)}" fill="none" stroke="url(#${id}${i})" stroke-width="${w}" stroke-linecap="round"
          stroke-dasharray="${(L * f).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 ${c} ${c})" filter="url(#${id}g)"/>` : ""}`;
    });
    const lg = rs.map((r) => `<div><i style="background:${r.c1};color:${r.c1}"></i><span>${esc(r.label)}${r.note ? `<br><b>${esc(r.note)}</b>` : ""}</span><span class="dig" style="color:${r.c1}">${esc(r.text)}</span></div>`).join("");
    return `<div class="uix-rings"><svg viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img" aria-label="${esc(rs.map((r) => `${r.label} ${r.text}`).join(", "))}">
      <defs><filter id="${id}g" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>${svg}</svg><div class="lg">${lg}</div></div>`;
  }
  const segs = (on, total, count = 6) => { const k = total ? Math.round((Math.min(on, total) / total) * count) : 0; return `<div class="uix-segs">${Array.from({ length: count }, (_, i) => `<i class="${i < k ? "on" : ""}"></i>`).join("")}</div>`; };
  const pill = (txt, icon = "") => `<span class="uix-pill">${icon} ${esc(txt)}</span>`;
  const dig = (v, cls = "") => `<span class="dig ${cls}">${esc(v)}</span>`;
  return { gauge, rings, segs, pill, dig };
})();
