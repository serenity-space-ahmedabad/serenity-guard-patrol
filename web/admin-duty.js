// Serenity Space — Daily duties for the committee (Guard Patrol → 📋 Daily duties)
// Each duty happens once a day at its time. Done / done late / missed for the last days, and the duty list editor.
let DUA = { days: 7 };

async function dutyLoad() {
  const from = addDays(todayISO(), -DUA.days);
  const [tasks, logs, sets] = await Promise.all([
    q(sb.from("duty_tasks").select("*").order("due_time").order("sort")),
    q(sb.from("duty_logs").select("*, guards(name,code)").gte("due_at", dayStart(from)).order("due_at", { ascending: false })),
    q(sb.from("app_settings").select("key,value").like("key", "duty_%")),
  ]);
  Object.assign(DUA, { tasks, logs, settings: Object.fromEntries(sets.map((s) => [s.key, s.value])) });
  return DUA;
}
const duTitle = (t) => `${t.icon || ""} ${esc(t.title)}`;
const duAt = (iso, t) => new Date(`${iso}T${t.due_time.slice(0, 5)}:00+05:30`);
// state of one duty on one calendar day
function duState(t, iso) {
  const at = duAt(iso, t), late = Number(DUA.settings.duty_late_minutes || 30);
  const log = DUA.logs.find((l) => l.task_id === t.id && new Date(l.due_at).getTime() === at.getTime());
  if (log) return { s: log.late ? "late" : "done", log };
  const now = SSP.serverNow();
  if (now < at) return { s: "upcoming" };
  if (now <= new Date(at.getTime() + late * 60e3)) return { s: "due" };
  return { s: "missed" };
}
const DU_CELL = { done: ["ok", "✓"], late: ["review", "✓ late"], missed: ["missed", "✗"], due: ["", "due"], upcoming: ["", "–"] };

VIEWS.duties = async (m) => {
  const L = await dutyLoad(), today = todayISO();
  const act = L.tasks.filter((t) => t.active);
  const days = [...Array(DUA.days)].map((_, i) => addDays(today, -i));
  const st = act.map((t) => duState(t, today));
  const n = (k) => st.filter((x) => x.s === k).length;
  const missed7 = days.slice(1).reduce((a, d) => a + act.filter((t) => duState(t, d).s === "missed").length, 0) + n("missed");
  m.innerHTML = `
    <div class="kpis">
      <div class="kpi ${n("missed") ? "kr" : "kg"}"><div class="v">${n("done") + n("late")}/${act.length - n("upcoming")}</div><div class="l">Duties done today (so far)</div></div>
      <div class="kpi ${n("late") ? "ka" : ""}"><div class="v">${n("late")}</div><div class="l">Done late today</div></div>
      <div class="kpi ${n("missed") ? "kr" : ""}"><div class="v">${n("missed")}</div><div class="l">Missed today</div></div>
      <div class="kpi ${missed7 ? "kr" : "kg"}"><div class="v">${missed7}</div><div class="l">Missed in ${DUA.days} days</div></div>
    </div>
    <div class="card"><h3>Done / late / missed · last ${DUA.days} days</h3>
      <p class="help">Each duty happens once a day at its time. <b>Late</b> = ticked more than ${esc(L.settings.duty_late_minutes || "30")} min after the time. Hover a tick to see who and when.</p>
      <div style="overflow:auto"><table><thead><tr><th>Time</th><th>Duty</th>${days.map((d) => `<th style="text-align:center">${d === today ? "Today" : DAYS[new Date(d + "T12:00:00+05:30").getDay()] + " " + d.slice(8)}</th>`).join("")}</tr></thead><tbody>
      ${act.map((t) => `<tr><td><b>${t.due_time.slice(0, 5)}</b></td><td>${duTitle(t)}${t.notify ? "" : ' <span class="flag">no alert</span>'}</td>
        ${days.map((d) => { const x = duState(t, d), [c, txt] = DU_CELL[x.s];
          const tip = x.log ? `${x.log.guards?.name || ""} · ${fmtDateTime(x.log.done_at)}` : "";
          return `<td style="text-align:center">${c ? `<span class="chip ${c}" title="${esc(tip)}">${txt}</span>` : `<span class="muted">${txt}</span>`}</td>`; }).join("")}</tr>`).join("")}
      </tbody></table></div></div>
    <div class="card"><h3>Duty list (what guards see and when the phone rings)</h3>
      <p class="help">Time is 24-hour (18:00 = 6 pm). Write the duty short and simple; add Hindi and Gujarati so each guard sees his language. Untick <b>Alert</b> for duties that need no ring. Shifts start at <b>${esc(L.settings.duty_shift_starts || "08:00,20:00")}</b> – change in ⚙️ Settings → Patrol rules (duty_…).</p>
      <div style="overflow:auto"><table><thead><tr><th>Time</th><th>Icon</th><th>English</th><th>Hindi</th><th>Gujarati</th><th>Alert</th><th>On</th><th></th></tr></thead><tbody>
      ${L.tasks.map((t) => duEditRow(t)).join("")}
      ${duEditRow({ id: "", due_time: "", icon: "✅", title: "", title_hi: "", title_gu: "", notify: true, active: true })}
      </tbody></table></div></div>`;
};
const duEditRow = (t) => `<tr data-id="${t.id}" ${t.active ? "" : 'style="opacity:.55"'}>
  <td><input data-k="due_time" type="time" value="${t.due_time ? t.due_time.slice(0, 5) : ""}" style="width:96px"></td>
  <td><input data-k="icon" value="${esc(t.icon || "")}" style="width:44px"></td>
  <td><input data-k="title" value="${esc(t.title || "")}" placeholder="${t.id ? "" : "New duty…"}" style="width:220px"></td>
  <td><input data-k="title_hi" value="${esc(t.title_hi || "")}" style="width:180px"></td>
  <td><input data-k="title_gu" value="${esc(t.title_gu || "")}" style="width:180px"></td>
  <td style="text-align:center"><input data-k="notify" type="checkbox" ${t.notify ? "checked" : ""}></td>
  <td style="text-align:center"><input data-k="active" type="checkbox" ${t.active ? "checked" : ""}></td>
  <td style="white-space:nowrap"><button class="btn s xs" onclick="saveDuty(this)">${t.id ? "Save" : "Add"}</button>
    ${t.id ? `<button class="btn d xs" onclick="deleteDuty('${t.id}')">Delete</button>` : ""}</td></tr>`;

async function saveDuty(btn) {
  const tr = btn.closest("tr"), v = (k) => tr.querySelector(`[data-k="${k}"]`);
  const row = { due_time: v("due_time").value, icon: v("icon").value.trim() || "✅", title: v("title").value.trim(),
    title_hi: v("title_hi").value.trim() || null, title_gu: v("title_gu").value.trim() || null,
    notify: v("notify").checked, active: v("active").checked };
  if (!row.due_time || !row.title) return toast("Please enter the time and the English text to continue.", "err");
  if (tr.dataset.id) await q(sb.from("duty_tasks").update(row).eq("id", tr.dataset.id));
  else await q(sb.from("duty_tasks").insert({ ...row, sort: DUA.tasks.length + 1 }));
  toast(tr.dataset.id ? "Saved" : "Duty added"); go(tab);
}
async function deleteDuty(id) {
  if (!confirm("Delete this duty and its done history? To stop it only for now, untick 'On' instead.")) return;
  await q(sb.from("duty_tasks").delete().eq("id", id)); toast("Deleted"); go(tab);
}
