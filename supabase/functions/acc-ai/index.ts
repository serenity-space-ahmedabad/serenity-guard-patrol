// Serenity Society Management — AI help for the accounts module
//  * ask: answer a committee member's question in plain words from the year's budget / actuals summary
//  * read_bill: read a photo of a bill or receipt into amount, vendor, date and department
// Needs the secret ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets). Only committee members who can see Accounts may call it.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const MODEL = Deno.env.get("ACC_AI_MODEL") ?? "claude-haiku-5-5";

async function claude(key: string, system: string, content: unknown[], max = 900) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, max_tokens: max, system, messages: [{ role: "user", content }] }),
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message ?? `AI error ${r.status}`);
  return (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n").trim();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, { global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } } });
    const { data: ok } = await sb.rpc("can_view", { p_module: "accounts" });
    if (!ok) return json({ error: "Only committee members with access to Accounts can use this." }, 403);
    const key = Deno.env.get("ANTHROPIC_API_KEY");
    if (!key) return json({ error: "no_key" });
    const body = await req.json();

    if (body.action === "ask") {
      const q = String(body.question ?? "").slice(0, 800);
      const ctx = JSON.stringify(body.context ?? {}).slice(0, 60000);
      const system = `You are the accounts assistant of Serenity Space, a 416-flat housing society in Ahmedabad, India. Financial year runs April–March.
Answer the committee member's question using ONLY the JSON data given (budget, actuals so far, year-end projections, maintenance forecast).
Amounts are Indian rupees; write them like ₹1,25,000 or ₹1.25 L. Be short and clear: 2–6 sentences or a few bullet points, plain language, no jargon.
If the data does not contain the answer, say what is missing. Never invent numbers. Reply in the language of the question (Gujarati if asked in Gujarati).`;
      const answer = await claude(key, system, [{ type: "text", text: `DATA:\n${ctx}\n\nQUESTION: ${q}` }]);
      return json({ answer });
    }

    if (body.action === "read_bill") {
      const img = String(body.image ?? "");
      if (!img || img.length > 7_000_000) return json({ error: "Please choose a clearer, smaller photo." });
      const depts: string[] = Array.isArray(body.departments) ? body.departments.slice(0, 60) : [];
      const system = `You read photos of Indian vendor bills and receipts. Reply with ONLY a JSON object, no other text:
{"vendor": string|null, "bill_no": string|null, "date": "YYYY-MM-DD"|null, "description": string|null (what was bought or done, under 80 chars), "total": number|null (final amount payable in rupees, including GST), "gst": number|null, "department": one of ${JSON.stringify(depts)} or null}`;
      const txt = await claude(key, system, [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: img } }, { type: "text", text: "Read this bill." }], 500);
      const m = txt.match(/\{[\s\S]*\}/);
      let bill = {};
      try { bill = m ? JSON.parse(m[0]) : {}; } catch (_) { bill = {}; }
      return json({ bill });
    }
    return json({ error: "Unknown action" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message ?? e) }, 500);
  }
});
