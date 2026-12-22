// Serenity Society Management — EV charging: shared helpers (policy text renderer, labels, estimates)
const EVCH = (() => {
  const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inl = (s) => e(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\[_{2,}\]|_{4,}/g, (m) => `<span class="evc-blank">${m}</span>`);
  // small, safe Markdown subset: headings, paragraphs, bullet / numbered lists, pipe tables, bold
  function md(src) {
    const L = String(src || "").replace(/\r/g, "").split("\n"), out = []; let i = 0, n = 0;
    while (i < L.length) {
      const s = L[i];
      if (!s.trim()) { i++; continue; }
      let m;
      if ((m = s.match(/^(#{1,4})\s+(.*)$/))) { const lv = Math.min(4, m[1].length + 1); out.push(`<h${lv}${m[1].length === 2 ? ` id="evc-s${n++}"` : ""}>${inl(m[2])}</h${lv}>`); i++; continue; }
      if (/^\|/.test(s)) {
        const rows = []; while (i < L.length && /^\|/.test(L[i])) { rows.push(L[i]); i++; }
        const cells = (r) => r.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        const body = rows.filter((r) => !/^\|\s*-{3}/.test(r) && !/^\|(-{3}\|)+$/.test(r.replace(/\s/g, "")));
        const head = cells(body[0] || ""), rest = body.slice(1);
        out.push(`<div class="evc-tw"><table class="evc-t"><thead><tr>${head.map((c) => `<th>${inl(c)}</th>`).join("")}</tr></thead><tbody>${rest.map((r) => `<tr>${cells(r).map((c) => `<td>${inl(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
        continue;
      }
      if (/^\s*([-*]|\d+\.)\s+/.test(s)) {
        const ol = /^\s*\d+\./.test(s), items = [];
        while (i < L.length && /^\s*([-*]|\d+\.)\s+/.test(L[i])) { items.push(L[i].replace(/^\s*([-*]|\d+\.)\s+/, "")); i++; }
        out.push(`<${ol ? "ol" : "ul"}>${items.map((x) => `<li>${inl(x)}</li>`).join("")}</${ol ? "ol" : "ul"}>`); continue;
      }
      const para = []; while (i < L.length && L[i].trim() && !/^(#{1,4}\s|\||\s*([-*]|\d+\.)\s+)/.test(L[i])) { para.push(L[i]); i++; }
      out.push(`<p>${inl(para.join(" "))}</p>`);
    }
    return out.join("");
  }
  const toc = (src) => String(src || "").split("\n").filter((s) => /^##\s/.test(s)).map((s) => s.replace(/^##\s+/, ""));
  const CSS = `.evc-doc{font-size:14.5px;line-height:1.55}.evc-doc h2{font-size:19px;margin:6px 0 10px}.evc-doc h3{font-size:16px;margin:18px 0 6px;color:#0f766e}.evc-doc h4{font-size:14.5px;margin:12px 0 4px}
    .evc-doc p{margin:6px 0}.evc-doc ul,.evc-doc ol{margin:6px 0;padding-left:20px}.evc-doc li{margin:3px 0}.evc-tw{overflow-x:auto;margin:8px 0}
    .evc-t{border-collapse:collapse;width:100%;font-size:13px}.evc-t th,.evc-t td{border:1px solid #e2e8f0;padding:6px 8px;text-align:left;vertical-align:top}.evc-t th{background:#f1f5f9}
    .evc-blank{background:#fef3c7;border-radius:4px;padding:0 3px}`;
  if (!document.getElementById("evc-css")) { const st = document.createElement("style"); st.id = "evc-css"; st.textContent = CSS; document.head.appendChild(st); }

  const VT = { "2w": "🛵 Two-wheeler", "3w": "🛺 Three-wheeler", car: "🚗 Car" };
  const CT = { portable: "Portable charger (15/16 A)", socket: "Fixed 15/16 A socket", wallbox_1ph: "AC wall box – single-phase", wallbox_3ph: "AC wall box – three-phase" };
  const SUP = { own_meter: "Own flat meter", sub_meter: "Society sub-meter", common: "Common supply" };
  const ST = { submitted: ["Waiting for committee", "due"], changes: ["Sent back for changes", "review"], approved: ["Approved", "ok"], rejected: ["Not approved", "rejected"], withdrawn: ["Withdrawn", ""] };
  const OCC = { owner: "Owner", tenant: "Tenant" }, REQ = { new: "New installation", existing: "Already installed" };
  const kwBand = (kw) => (kw <= 3.3 ? "≤3.3" : kw <= 7.4 ? "3.3–7.4" : "7.4–11");
  const hrs = (r) => (r.charge_from && r.charge_to ? `${r.charge_from.slice(0, 5)}–${r.charge_to.slice(0, 5)}` : "");
  return { md, toc, VT, CT, SUP, ST, OCC, REQ, kwBand, hrs };
})();
