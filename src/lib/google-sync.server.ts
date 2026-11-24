import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { GoogleSnapshot } from "./feedback.functions";
import { googleSyncDue, googleSyncKey, googleSyncState } from "./google-sync";
import { googleRequest } from "./google-reviews.server";

type Client = SupabaseClient<Database>;
export async function readGoogleSync(db: Client, restaurantId: string, placeId: string) {
  const { data, error } = await db.from("analytics_cache").select("payload,updated_at").eq("restaurant_id", restaurantId).eq("cache_key", googleSyncKey(placeId)).maybeSingle();
  if (error) throw new Error(error.message);
  return { state: googleSyncState(data?.payload), row: data };
}
export async function syncGoogleSnapshot(db: Client, restaurantId: string, placeId: string, background = false) {
  const cacheKey = `google:${placeId}`;
  const { data: cache, error: cacheError } = await db.from("analytics_cache").select("payload,updated_at").eq("restaurant_id", restaurantId).eq("cache_key", cacheKey).maybeSingle();
  if (cacheError) throw new Error(cacheError.message);
  let { state, row } = await readGoogleSync(db, restaurantId, placeId);
  const snapshot = cache?.payload as GoogleSnapshot | null ?? null;
  if (background && !state.enabled) return snapshot;
  if (!googleSyncDue(state.lastAttempt)) return snapshot;
  if (!row) {
    const { error } = await db.from("analytics_cache").upsert({ restaurant_id: restaurantId, cache_key: googleSyncKey(placeId), payload: state }, { onConflict: "restaurant_id,cache_key", ignoreDuplicates: true });
    if (error) throw new Error(error.message);
    ({ state, row } = await readGoogleSync(db, restaurantId, placeId));
  }
  if (!row || (background && !state.enabled) || !googleSyncDue(state.lastAttempt)) return snapshot;
  const attemptedAt = new Date().toISOString();
  const claimedState = { ...state, lastAttempt: attemptedAt, error: null };
  // Compare-and-swap ensures a manual refresh and scheduled worker cannot both bill the same lookup.
  const { data: claimed, error: claimError } = await db.from("analytics_cache").update({ payload: claimedState, updated_at: attemptedAt }).eq("restaurant_id", restaurantId).eq("cache_key", googleSyncKey(placeId)).eq("updated_at", row.updated_at).select("cache_key");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) return snapshot;
  if (!googleSyncDue(cache?.updated_at ?? null)) return snapshot;
  try {
    const p = await googleRequest(`/places/v1/places/${encodeURIComponent(placeId)}`, "displayName,formattedAddress,rating,userRatingCount,reviews,googleMapsUri");
    const google: GoogleSnapshot = { name: p.displayName?.text ?? "", address: p.formattedAddress ?? "", rating: p.rating ?? null, count: p.userRatingCount ?? 0, url: p.googleMapsUri ?? "", fetchedAt: new Date().toISOString(), reviews: (p.reviews ?? []).slice(0, 5).map((r: { name?: string; rating: number; text?: { text: string }; publishTime: string; authorAttribution?: { displayName: string; uri?: string } }, i: number) => ({ id: r.name ?? `google:${i}`, source: "google", rating: r.rating, text: r.text?.text ?? "", date: r.publishTime, ...(r.authorAttribution ? { author: r.authorAttribution.displayName, ...(r.authorAttribution.uri ? { authorUrl: r.authorAttribution.uri } : {}) } : {}) })) };
    const { error } = await db.from("analytics_cache").upsert({ restaurant_id: restaurantId, cache_key: cacheKey, payload: JSON.parse(JSON.stringify(google)), updated_at: google.fetchedAt });
    if (error) throw new Error(error.message);
    return google;
  } catch (e) {
    const message = e instanceof Error ? e.message : "Google reviews could not be loaded";
    const { error } = await db.from("analytics_cache").update({ payload: { ...claimedState, error: message } }).eq("restaurant_id", restaurantId).eq("cache_key", googleSyncKey(placeId)).eq("updated_at", attemptedAt);
    if (error) throw new Error(error.message);
    return snapshot; // Keep the last good snapshot rather than replacing it with an empty result.
  }
}
