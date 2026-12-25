// Serenity Space — sends queued notice emails (email_outbox) through Resend.
// Called by the database (board_email_kick / board_tick) with the shared secret header. Never called from browsers.
// The Resend key is the Supabase secret RESEND_API_KEY (set by the super admin); without it, emails wait.
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  try {
    const { data: rows } = await sb.from("app_secrets").select("key,value").in("key", ["notify_secret"]);
    const secret = rows?.[0]?.value;
    if (!secret || req.headers.get("x-patrol-secret") !== secret) return json({ error: "unauthorized" }, 401);
    const key = Deno.env.get("RESEND_API_KEY");
    const { data: cfg } = await sb.from("board_config").select("email_from").eq("id", 1).single();
    const from = cfg?.email_from || "Serenity Space <onboarding@resend.dev>";
    const { data: queue } = await sb.from("email_outbox").select("*").in("status", key ? ["queued", "waiting"] : ["queued"]).order("id").limit(80);
    if (!key) {
      const ids = (queue ?? []).map((q) => q.id);
      if (ids.length) await sb.from("email_outbox").update({ status: "waiting", error: "Email service not connected yet (add the Resend key in Supabase secrets)." }).in("id", ids);
      return json({ ok: true, waiting: ids.length });
    }
    let sent = 0, failed = 0;
    for (const m of queue ?? []) {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [m.to_email], subject: m.subject, html: m.html, reply_to: m.reply_to || undefined }),
      });
      if (r.ok) { sent++; await sb.from("email_outbox").update({ status: "sent", sent_at: new Date().toISOString(), error: null, tries: m.tries + 1 }).eq("id", m.id); }
      else {
        failed++;
        const t = (await r.text()).slice(0, 300);
        await sb.from("email_outbox").update({ status: m.tries + 1 >= 3 ? "failed" : "queued", error: `Email service said: ${t}`, tries: m.tries + 1 }).eq("id", m.id);
      }
      await new Promise((ok) => setTimeout(ok, 550));   // free plan: about 2 emails a second
    }
    return json({ ok: true, sent, failed });
  } catch (e) {
    return json({ error: String(e) }, 500);
  }
});
