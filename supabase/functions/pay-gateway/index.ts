// Serenity Space — online maintenance payment through Razorpay payment links. SWITCHED OFF until the super admin
// turns on "Online card / net-banking payment" in Maintenance → Settings AND adds these Supabase secrets:
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET  (and APP_URL, e.g. https://<site>/)
// Two calls:
//   • from the residents' app (signed-in user):  { action: "link", intimation }  → { url }   (intimation made by mt_gateway_start)
//   • from Razorpay (webhook, event payment_link.paid), checked with the webhook secret → mt_gateway_paid makes the receipt once.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!, SR = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const sb = createClient(URL_, SR, { auth: { persistSession: false } });
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function hmac(secret: string, body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)));
}
const same = (a: string, b: string) => a.length === b.length && [...a].reduce((d, c, i) => d | (c.charCodeAt(0) ^ b.charCodeAt(i)), 0) === 0;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const { data: cfg } = await sb.from("mt_config").select("gateway_on").eq("id", 1).single();
    if (!cfg?.gateway_on) return json({ error: "Online payment is switched off." }, 403);
    const keyId = Deno.env.get("RAZORPAY_KEY_ID"), keySecret = Deno.env.get("RAZORPAY_KEY_SECRET"), whSecret = Deno.env.get("RAZORPAY_WEBHOOK_SECRET");
    if (!keyId || !keySecret || !whSecret) return json({ error: "Payment gateway keys are not added yet." }, 503);
    const raw = await req.text();

    // ---- webhook from Razorpay ----
    const sig = req.headers.get("x-razorpay-signature");
    if (sig) {
      if (!same(await hmac(whSecret, raw), sig)) return json({ error: "bad signature" }, 401);
      const ev = JSON.parse(raw);
      if (ev.event !== "payment_link.paid") return json({ ok: true, ignored: ev.event });
      const link = ev.payload?.payment_link?.entity, pay = ev.payload?.payment?.entity;
      const { data, error } = await sb.rpc("mt_gateway_paid", { p_intim: link?.reference_id, p_payment: pay?.id || link?.id, p_amount: Number(pay?.amount || link?.amount_paid || 0) / 100 });
      if (error) return json({ error: error.message }, 500);
      return json(data);
    }

    // ---- create a payment link for a signed-in resident ----
    const jwt = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await sb.auth.getUser(jwt);
    if (!u?.user) return json({ error: "Please sign in again." }, 401);
    const b = JSON.parse(raw || "{}");
    if (b.action !== "link" || !b.intimation) return json({ error: "bad request" }, 400);
    const { data: x } = await sb.from("mt_intimations").select("id,block,flat,amount,status,mode,by_user").eq("id", b.intimation).single();
    if (!x || x.mode !== "gateway" || x.status !== "pending" || x.by_user !== u.user.id) return json({ error: "Payment not found." }, 404);
    const app = (Deno.env.get("APP_URL") || "").replace(/\/$/, "");
    const r = await fetch("https://api.razorpay.com/v1/payment_links", {
      method: "POST", headers: { Authorization: "Basic " + btoa(`${keyId}:${keySecret}`), "Content-Type": "application/json" },
      body: JSON.stringify({ amount: Math.round(Number(x.amount) * 100), currency: "INR", reference_id: x.id, description: `Maintenance ${x.block}-${x.flat}`,
        notify: { sms: false, email: false }, callback_url: app ? `${app}/events.html?app=mpay` : undefined, callback_method: app ? "get" : undefined }),
    });
    const j = await r.json();
    if (!r.ok) return json({ error: j?.error?.description || "Gateway error" }, 502);
    await sb.from("mt_intimations").update({ gateway_order: j.id }).eq("id", x.id);
    return json({ url: j.short_url });
  } catch (e) { return json({ error: String((e as Error)?.message || e) }, 500); }
});
