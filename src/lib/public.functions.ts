import { createServerFn } from "@tanstack/react-start";

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

/** Public, unauthenticated brand homepage: browse a restaurant's menu before scanning a table QR. */
export const getRestaurantHome = createServerFn({ method: "POST" })
  .inputValidator((d: { slug: string }) => {
    if (!d?.slug) throw new Error("Missing restaurant");
    return d;
  })
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { data: restaurant } = await db
      .from("restaurants")
      .select(
        "id, slug, name, description, logo_url, primary_color, accent_color, default_prep_minutes, guest_status_message, social_links, guest_wizard, allergen_settings, is_demo, is_test_restaurant, google_place_id, google_listing_url, dufoodie_slug, dufoodie_link_status",
      )
      .eq("slug", data.slug)
      .maybeSingle();
    // The page answers "not found" itself, so a missing restaurant is not a server failure.
    if (!restaurant) return null;
    // Demo menus are never counted; the helper itself ignores everything except the public menu page.
    if (!restaurant.is_demo) {
      const { trackMenuDiscovery } = await import("./ai-discovery.server");
      await trackMenuDiscovery(restaurant.id);
    }

    const [{ data: branches }, { data: categories }, { data: items }, { data: variants }, { data: offers }] =
      await Promise.all([
        db.from("branches").select("id, name, address").eq("restaurant_id", restaurant.id).order("created_at"),
        db.from("menu_categories").select("id, name, icon, sort_order, image_urls").eq("restaurant_id", restaurant.id).order("sort_order"),
        db
          .from("menu_items")
          .select("id, category_id, name, base_price, notes, ingredients, preparation, image_url, is_veg, is_spicy, is_popular, is_available, sort_order, prep_minutes, allergens")
          .eq("restaurant_id", restaurant.id)
          .eq("is_active", true)
          .order("sort_order"),
        db.from("menu_item_variants").select("id, menu_item_id, variant_name, price").eq("restaurant_id", restaurant.id),
        db
          .from("restaurant_offers")
          .select("id, kind, title, body")
          .eq("restaurant_id", restaurant.id)
          .eq("is_active", true)
          .order("sort_order"),
      ]);

    return {
      restaurant,
      branches: branches ?? [],
      categories: categories ?? [],
      items: items ?? [],
      variants: variants ?? [],
      offers: offers ?? [],
    };
  });

/** Brand directory for the landing page. */
export const listRestaurants = createServerFn({ method: "GET" }).handler(async () => {
  const db = await getAdmin();
  const { data } = await db
    .from("restaurants")
    .select("slug, name, description, logo_url, primary_color")
    .order("created_at");
  return data ?? [];
});
