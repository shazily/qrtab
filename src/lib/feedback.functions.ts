import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { curateFeedback, type Feedback } from "./customer-feedback";
import { googleSyncState } from "./google-sync";
import { googleListingDestination, validGooglePlaceId } from "./google-listing";
import { assertNotDemo } from "./demo-guard";

export type GoogleSnapshot = { name: string; address: string; rating: number | null; count: number; url: string; fetchedAt: string; reviews: Feedback[] };

export const searchGoogleListings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; query: string }) => z.object({ restaurantId: z.string().uuid(), query: z.string().trim().min(3).max(2048) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (!allowed) throw new Error("Only managers can search restaurant listings");
    const { googleRequest } = await import("./google-reviews.server");
    const { resolveListingQuery } = await import("./google-listing.server");
    const query = await resolveListingQuery(data.query);
    const fields = "id,displayName,formattedAddress,googleMapsUri";
    try {
      const places = query.id
        ? [await googleRequest(`/places/v1/places/${encodeURIComponent(query.id)}`, fields)]
        : (await googleRequest("/places/v1/places:searchText", "places.id,places.displayName,places.formattedAddress,places.googleMapsUri", { textQuery: query.text, pageSize: 5 })).places ?? [];
      return places.map((p: { id: string; displayName?: { text: string }; formattedAddress?: string }) => ({ id: p.id, name: p.displayName?.text ?? "", address: p.formattedAddress ?? "", url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.displayName?.text ?? "Restaurant")}&query_place_id=${encodeURIComponent(p.id)}` }));
    } catch {
      throw new Error("Google listings are unavailable right now. Please try again later; your saved listing has not changed.");
    }
  });

export const getCustomerVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; days: number; branchId?: string; refreshGoogle?: boolean }) => z.object({ restaurantId: z.string().uuid(), days: z.number().int().min(7).max(90), branchId: z.string().uuid().optional(), refreshGoogle: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: allowed } = await supabase.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (!allowed) throw new Error("Only managers can view customer analytics");
    if (data.refreshGoogle) await (await import("./demo-guard.server")).assertUserNotDemo(userId);
    const since = new Date(Date.now() - data.days * 86400000).toISOString();
    let ratingsQuery = supabase.from("order_ratings").select("id,rating,comment,created_at").eq("restaurant_id", data.restaurantId).gte("created_at", since).order("created_at", { ascending: false });
    if (data.branchId) ratingsQuery = ratingsQuery.eq("branch_id", data.branchId);
    const [ratings, restaurant, menu] = await Promise.all([
      ratingsQuery, supabase.from("restaurants").select("google_place_id,google_listing_url").eq("id", data.restaurantId).single(),
      supabase.from("menu_items").select("name").eq("restaurant_id", data.restaurantId),
    ]);
    if (ratings.error) throw new Error(ratings.error.message);
    if (restaurant.error) throw new Error(restaurant.error.message);
    const guest: Feedback[] = (ratings.data ?? []).map((r) => ({ id: `guest:${r.id}`, source: "guest", rating: r.rating, text: r.comment ?? "", date: r.created_at }));
    const placeId = restaurant.data.google_place_id;
    let google: GoogleSnapshot | null = null, googleError: string | null = null;
    let sync = googleSyncState(null);
    if (placeId && validGooglePlaceId(placeId)) {
      const { readGoogleSync, syncGoogleSnapshot } = await import("./google-sync.server");
      const { data: cache, error } = await supabase.from("analytics_cache").select("payload").eq("restaurant_id", data.restaurantId).eq("cache_key", `google:${placeId}`).maybeSingle();
      if (error) throw new Error(error.message);
      google = cache?.payload as GoogleSnapshot | null ?? null;
      // Viewing analytics is free of paid lookups; explicit refresh and opted-in scheduling own syncing.
      if (data.refreshGoogle) google = await syncGoogleSnapshot(supabase, data.restaurantId, placeId);
      sync = (await readGoogleSync(supabase, data.restaurantId, placeId)).state;
      googleError = sync.error;
    }
    const reviewSample = [...guest.filter((r) => r.text.trim()), ...(google?.reviews ?? []).filter((r) => r.text.trim())];
    return { guest, google, googleError, sync, linked: Boolean(googleListingDestination(placeId, restaurant.data.google_listing_url)), canSync: validGooglePlaceId(placeId), listingUrl: googleListingDestination(placeId, restaurant.data.google_listing_url), ...curateFeedback(reviewSample, (menu.data ?? []).map((i) => i.name)) };
  });
export const setGoogleAutoSync = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; enabled: boolean }) => z.object({ restaurantId: z.string().uuid(), enabled: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (roleError || !allowed) throw new Error("Only managers can change Google syncing");
    const { data: restaurant, error } = await context.supabase.from("restaurants").select("google_place_id,google_listing_url").eq("id", data.restaurantId).single();
    if (error) throw new Error(error.message);
    const placeId = restaurant.google_place_id;
    if (!placeId || !validGooglePlaceId(placeId)) throw new Error("Your Google link is connected. A Place ID is needed only for automatic rating updates.");
    const { readGoogleSync } = await import("./google-sync.server");
    const { googleSyncKey } = await import("./google-sync");
    for (let attempt = 0; attempt < 3; attempt++) {
      const { state, row } = await readGoogleSync(context.supabase, data.restaurantId, placeId);
      const value = { restaurant_id: data.restaurantId, cache_key: googleSyncKey(placeId), payload: { ...state, enabled: data.enabled }, updated_at: new Date().toISOString() };
      if (!row) {
        const { error: createError } = await context.supabase.from("analytics_cache").upsert(value, { onConflict: "restaurant_id,cache_key", ignoreDuplicates: true });
        if (createError) throw new Error(createError.message);
        continue;
      }
      const { data: saved, error: saveError } = await context.supabase.from("analytics_cache").update({ payload: value.payload, updated_at: value.updated_at }).eq("restaurant_id", data.restaurantId).eq("cache_key", value.cache_key).eq("updated_at", row.updated_at).select("cache_key");
      if (saveError) throw new Error(saveError.message);
      if (saved?.length) return { enabled: data.enabled };
    }
    throw new Error("Sync settings changed during saving; please try again");
  });
