import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { GOOGLE_SYNC_BATCH, GOOGLE_SYNC_INTERVAL, googleSyncState } from "@/lib/google-sync";

export const Route = createFileRoute("/api/public/google-reviews-sync")({
  server: { handlers: { POST: async ({ request }) => {
    const failure = await authenticateCronRequest(request);
    if (failure) return failure;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { syncGoogleSnapshot } = await import("@/lib/google-sync.server");
    // Shares this schedule so demo clean-up needs no second recurring job.
    const { data: demoPurged } = await supabaseAdmin.rpc("purge_demo_sandbox");
    const cutoff = new Date(Date.now() - GOOGLE_SYNC_INTERVAL).toISOString();
    const { data: configs, error } = await supabaseAdmin.from("analytics_cache").select("restaurant_id,cache_key,payload").like("cache_key", "google-sync:%").eq("payload->>enabled", "true").or(`payload->>lastAttempt.is.null,payload->>lastAttempt.lt.${cutoff}`).order("updated_at").limit(GOOGLE_SYNC_BATCH);
    if (error) return Response.json({ error: "Sync settings could not be read" }, { status: 500 });
    let processed = 0, failed = 0;
    for (const config of configs ?? []) {
      if (!googleSyncState(config.payload).enabled) continue;
      try {
        const { data: restaurant, error: restaurantError } = await supabaseAdmin.from("restaurants").select("google_place_id").eq("id", config.restaurant_id).single();
        if (restaurantError) throw new Error(restaurantError.message);
        const placeId = restaurant.google_place_id;
        if (!placeId || config.cache_key !== `google-sync:${placeId}`) {
          await supabaseAdmin.from("analytics_cache").update({ payload: { ...googleSyncState(config.payload), enabled: false } }).eq("restaurant_id", config.restaurant_id).eq("cache_key", config.cache_key);
          continue;
        }
        await syncGoogleSnapshot(supabaseAdmin, config.restaurant_id, placeId, true);
        processed++;
      } catch { failed++; }
    }
    return Response.json({ processed, failed, demoPurged: demoPurged ?? 0 });
  } } },
});
