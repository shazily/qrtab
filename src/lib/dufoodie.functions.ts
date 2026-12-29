import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { parseDufoodieSlug } from "./dufoodie-utm";
import { assertNotDemo } from "./demo-guard";

const input = z.object({ restaurantId: z.string().uuid(), link: z.string().max(300).nullable() });

/**
 * A manager links or unlinks the restaurant's Dufoodie page. A new link always waits
 * for Dufoodie's confirmation; the database refuses a signed-in caller marking it verified.
 */
export const saveDufoodieLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((v) => input.parse(v))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const { data: allowed, error: roleError } = await db.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (roleError || !allowed) throw new Error("Only restaurant managers can do this");

    const slug = data.link === null ? null : parseDufoodieSlug(data.link);
    if (data.link !== null && !slug) return { ok: false as const };

    const { data: current, error: readError } = await db.from("restaurants").select("dufoodie_slug, dufoodie_link_status").eq("id", data.restaurantId).maybeSingle();
    if (readError || !current) throw new Error("Could not load the restaurant");
    if (slug && current.dufoodie_slug === slug && current.dufoodie_link_status !== "removed") {
      return { ok: true as const, slug, status: current.dufoodie_link_status };
    }
    const next = { dufoodie_slug: slug, dufoodie_link_status: slug ? "suggested" : null };
    const { error } = await db.from("restaurants").update(next).eq("id", data.restaurantId);
    if (error) throw new Error("Could not save your Dufoodie page");
    return { ok: true as const, slug, status: next.dufoodie_link_status };
  });
