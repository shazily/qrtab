import { createFileRoute } from "@tanstack/react-router";
import { SITE_ORIGIN } from "@/lib/menu-json-ld";
import { CURRENCY_CODE } from "@/lib/money";

/** Public read-only menu summary for Dufoodie integration. Never exposes private staff/order/table/wifi/token fields. */
export const Route = createFileRoute("/api/integration/v1/restaurants/$slug/menu-summary")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { slug } = params;

        const { data: restaurant, error: restaurantError } = await db
          .from("restaurants")
          .select("id, slug, name")
          .eq("slug", slug)
          .maybeSingle();

        if (restaurantError || !restaurant) {
          return Response.json({ error: "Restaurant not found" }, { status: 404 });
        }

        const [{ data: categories }, { data: items }] = await Promise.all([
          db.from("menu_categories")
            .select("id, name")
            .eq("restaurant_id", restaurant.id)
            .order("sort_order"),
          db.from("menu_items")
            .select("id, category_id, name, base_price, notes, image_url, is_popular")
            .eq("restaurant_id", restaurant.id)
            .eq("is_active", true)
            .order("sort_order"),
        ]);

        const categoryItems = (categories ?? []).map((cat) => ({
          name: cat.name,
          itemCount: (items ?? []).filter((i) => i.category_id === cat.id).length,
        })).filter((c) => c.itemCount > 0);

        const topDishes = (items ?? [])
          .filter((i) => i.is_popular || i.image_url)
          .slice(0, 8)
          .map((i) => {
            const category = (categories ?? []).find((c) => c.id === i.category_id);
            return {
              name: i.name,
              price: Number(i.base_price),
              currency: CURRENCY_CODE,
              category: category?.name ?? null,
              description: i.notes?.trim() || null,
              imageUrl: i.image_url ?? null,
            };
          });

        if (!topDishes.length) {
          const fallback = (items ?? []).slice(0, 6).map((i) => {
            const category = (categories ?? []).find((c) => c.id === i.category_id);
            return {
              name: i.name,
              price: Number(i.base_price),
              currency: CURRENCY_CODE,
              category: category?.name ?? null,
              description: i.notes?.trim() || null,
              imageUrl: i.image_url ?? null,
            };
          });
          topDishes.push(...fallback);
        }

        const summary = {
          slug: restaurant.slug,
          name: restaurant.name,
          menuUrl: `${SITE_ORIGIN}/r/${encodeURIComponent(restaurant.slug)}`,
          currency: CURRENCY_CODE,
          totalItems: (items ?? []).length,
          categories: categoryItems,
          topDishes,
          updatedAt: new Date().toISOString(),
        };

        return Response.json(summary, {
          headers: {
            "Content-Type": "application/json",
            "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
          },
        });
      },
    },
  },
});
