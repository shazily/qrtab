import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { summarizeDiscovery } from "./ai-discovery";

/** Last 30 days of search and AI assistant activity; the database only returns rows to this restaurant's team. */
export const getDiscoveryActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v) => z.object({ restaurantId: z.string().uuid() }).parse(v))
  .handler(async ({ data, context }) => {
    const since = new Date(Date.now() - 30 * 86400_000).toISOString().slice(0, 10);
    const { data: rows, error } = await context.supabase
      .from("menu_discovery_daily")
      .select("platform, event_type, hit_count")
      .eq("restaurant_id", data.restaurantId)
      .gte("day", since)
      .order("day", { ascending: true })
      .limit(1000);
    if (error) throw new Error("Could not load discovery activity");
    return summarizeDiscovery(rows ?? []);
  });
