import { createFileRoute } from "@tanstack/react-router";

/** Public read-only readiness check for Dufoodie integration. Reports menu publication status. */
export const Route = createFileRoute("/api/integration/v1/restaurants/$slug/readiness")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { slug } = params;

        const { data: restaurant, error: restaurantError } = await db
          .from("restaurants")
          .select("id, slug")
          .eq("slug", slug)
          .maybeSingle();

        if (restaurantError || !restaurant) {
          return Response.json({ error: "Restaurant not found" }, { status: 404 });
        }

        const [{ data: categories }, { data: items }] = await Promise.all([
          db.from("menu_categories")
            .select("id")
            .eq("restaurant_id", restaurant.id),
          db.from("menu_items")
            .select("id, base_price")
            .eq("restaurant_id", restaurant.id)
            .eq("is_active", true),
        ]);

        const categoryCount = (categories ?? []).length;
        const itemCount = (items ?? []).length;
        const pricedItems = (items ?? []).filter((i) => Number(i.base_price) > 0).length;
        const pricedItemRatio = itemCount > 0 ? pricedItems / itemCount : 0;
        const hasPublishedMenu = itemCount > 0 && categoryCount > 0;

        const readiness = {
          slug: restaurant.slug,
          hasPublishedMenu,
          itemCount,
          categoryCount,
          pricedItemRatio: Math.round(pricedItemRatio * 100) / 100,
          hasStructuredData: true,
          updatedAt: new Date().toISOString(),
        };

        return Response.json(readiness, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
          },
        });
      },
    },
  },
});
