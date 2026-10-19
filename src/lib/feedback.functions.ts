import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { curateFeedback, type Feedback } from "./customer-feedback";

export type GoogleSnapshot = { name: string; address: string; rating: number | null; count: number; url: string; fetchedAt: string; reviews: Feedback[] };

export const searchGoogleListings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; query: string }) => z.object({ restaurantId: z.string().uuid(), query: z.string().trim().min(3).max(200) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("has_restaurant_role", { _uid: context.userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (!allowed) throw new Error("Only managers can search restaurant listings");
    const { googleRequest } = await import("./google-reviews.server");
    const result = await googleRequest("/places/v1/places:searchText", "places.id,places.displayName,places.formattedAddress", { textQuery: data.query, pageSize: 5 });
    return (result.places ?? []).map((p: { id: string; displayName?: { text: string }; formattedAddress?: string }) => ({ id: p.id, name: p.displayName?.text ?? "", address: p.formattedAddress ?? "" }));
  });

export const getCustomerVoice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; days: number; branchId?: string; refreshGoogle?: boolean }) => z.object({ restaurantId: z.string().uuid(), days: z.number().int().min(7).max(90), branchId: z.string().uuid().optional(), refreshGoogle: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: allowed } = await supabase.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: data.restaurantId, _role: "manager" });
    if (!allowed) throw new Error("Only managers can view customer analytics");
    const since = new Date(Date.now() - data.days * 86400000).toISOString();
    let ratingsQuery = supabase.from("order_ratings").select("id,rating,comment,created_at").eq("restaurant_id", data.restaurantId).gte("created_at", since).order("created_at", { ascending: false });
    if (data.branchId) ratingsQuery = ratingsQuery.eq("branch_id", data.branchId);
    const [ratings, restaurant, menu] = await Promise.all([
      ratingsQuery, supabase.from("restaurants").select("google_place_id").eq("id", data.restaurantId).single(),
      supabase.from("menu_items").select("name").eq("restaurant_id", data.restaurantId),
    ]);
    if (ratings.error) throw new Error(ratings.error.message);
    if (restaurant.error) throw new Error(restaurant.error.message);
    const guest: Feedback[] = (ratings.data ?? []).map((r) => ({ id: `guest:${r.id}`, source: "guest", rating: r.rating, text: r.comment ?? "", date: r.created_at }));
    const placeId = restaurant.data.google_place_id;
    let google: GoogleSnapshot | null = null, googleError: string | null = null;
    if (placeId) {
      const cacheKey = `google:${placeId}`;
      const { data: cache } = await supabase.from("analytics_cache").select("payload,updated_at").eq("restaurant_id", data.restaurantId).eq("cache_key", cacheKey).maybeSingle();
      google = cache?.payload as GoogleSnapshot | null ?? null;
      if (!cache || data.refreshGoogle) {
        // Explicit refresh cannot generate repeated paid lookups within the snapshot lifetime.
        if (!cache || Date.now() - new Date(cache.updated_at).getTime() >= 86400000) {
          try {
            const { googleRequest } = await import("./google-reviews.server");
            const p = await googleRequest(`/places/v1/places/${encodeURIComponent(placeId)}`, "displayName,formattedAddress,rating,userRatingCount,reviews,googleMapsUri");
            google = { name: p.displayName?.text ?? "", address: p.formattedAddress ?? "", rating: p.rating ?? null, count: p.userRatingCount ?? 0, url: p.googleMapsUri ?? "", fetchedAt: new Date().toISOString(), reviews: (p.reviews ?? []).slice(0, 5).map((r: { name?: string; rating: number; text?: { text: string }; publishTime: string; authorAttribution?: { displayName: string; uri?: string } }, i: number) => ({ id: r.name ?? `google:${i}`, source: "google", rating: r.rating, text: r.text?.text ?? "", date: r.publishTime, author: r.authorAttribution?.displayName, authorUrl: r.authorAttribution?.uri })) };
            const { error } = await supabase.from("analytics_cache").upsert({ restaurant_id: data.restaurantId, cache_key: cacheKey, payload: JSON.parse(JSON.stringify(google)), updated_at: google.fetchedAt });
            if (error) throw new Error(error.message);
          } catch (e) { googleError = e instanceof Error ? e.message : "Google reviews could not be loaded"; }
        }
      }
    }
    const reviewSample = [...guest.filter((r) => r.text.trim()), ...(google?.reviews ?? []).filter((r) => r.text.trim())];
    return { guest, google, googleError, linked: Boolean(placeId), ...curateFeedback(reviewSample, (menu.data ?? []).map((i) => i.name)) };
  });