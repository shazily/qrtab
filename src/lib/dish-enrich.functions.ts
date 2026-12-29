import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { DISH_ENRICH_SCHEMA, type DishText } from "./dish-enrich";
import { assertNotDemo } from "./demo-guard";

/** Manager-only: drafts guest-facing copy for one dish from its name and category. */
export const enrichDish = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; name: string; category?: string }) => {
    const name = String(d?.name ?? "").trim().slice(0, 120);
    if (!name || !d?.restaurantId) throw new Error("Dish name is required");
    return { restaurantId: d.restaurantId, name, category: String(d.category ?? "").slice(0, 80) };
  })
  .handler(async ({ data, context }): Promise<DishText> => {
    const { data: ok } = await context.supabase.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (!ok) throw new Error("Only a manager can use the AI writer");
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("AI is not configured for this app.");
    const res = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}`, "Lovable-API-Key": key, "X-Lovable-AIG-SDK": "fetch" },
      body: JSON.stringify({
        model: "openai/gpt-6-astra", stream: true, store: false, reasoning: { effort: "low" },
        instructions: "You write short, appetising restaurant menu copy. description: one sentence under 25 words. ingredients: comma-separated likely main ingredients. preparation: one short sentence on how it is typically cooked. Do not claim allergens or certifications.",
        input: [{ role: "user", content: [{ type: "input_text", text: `Dish: ${data.name}${data.category ? `\nCategory: ${data.category}` : ""}` }] }],
        text: { format: { type: "json_schema", name: "dish_copy", strict: true, schema: DISH_ENRICH_SCHEMA } },
      }),
    });
    if (!res.ok || !res.body) {
      if (res.status === 402) throw new Error("AI credits have run out. Please try again later.");
      if (res.status === 429) throw new Error("The AI writer is busy. Try again in a minute.");
      console.error("dish enrich", res.status, (await res.text().catch(() => "")).slice(0, 300));
      throw new Error(`AI writer failed (${res.status}).`);
    }
    const reader = res.body.getReader(); const dec = new TextDecoder();
    let buf = "", text = "";
    for (;;) {
      const { done, value } = await reader.read(); if (done) break;
      buf += dec.decode(value, { stream: true });
      let i;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const frame = buf.slice(0, i); buf = buf.slice(i + 2);
        for (const line of frame.split("\n")) {
          if (!line.startsWith("data:")) continue;
          const p = line.slice(5).trim(); if (!p || p === "[DONE]") continue;
          try {
            const ev = JSON.parse(p);
            if (ev.type === "response.output_text.delta") text += ev.delta ?? "";
            else if (ev.type === "error" || ev.type === "response.failed") throw new Error("AI writer failed.");
          } catch (e) { if (e instanceof Error && e.message === "AI writer failed.") throw e; }
        }
      }
    }
    try { const j = JSON.parse(text); return { description: String(j.description ?? ""), ingredients: String(j.ingredients ?? ""), preparation: String(j.preparation ?? "") }; }
    catch { throw new Error("The AI writer returned an unreadable answer."); }
  });
