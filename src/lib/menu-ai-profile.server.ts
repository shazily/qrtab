import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export async function requireDiscoveryManager(db: SupabaseClient<Database>, userId: string, restaurantId: string) {
  const { data, error } = await db.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: restaurantId, _role: "manager" });
  if (error || !data) throw new Error("Only restaurant owners and managers can do this");
}

// Deliberately public, allowlisted menu export. Existing menu tables have no anonymous SELECT policy.
// The privileged client stays server-only; never return full restaurant/table/staff rows.
export async function loadAiMenu(slug: string) {
  const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
  const { data: restaurant, error } = await db.from("restaurants").select("id,slug,name,description,is_demo,is_test_restaurant,ai_profile").eq("slug", slug).maybeSingle();
  if (error) throw new Error("Couldn't load the menu");
  if (!restaurant) return null;
  const branches = await db.from("branches").select("address").eq("restaurant_id", restaurant.id).order("id").limit(100);
  const categories = await db.from("menu_categories").select("id,name").eq("restaurant_id", restaurant.id).order("sort_order").order("id").limit(500);
  if (branches.error || categories.error) throw new Error("Couldn't load the menu");
  const items = [];
  const variants = [];
  // Bounded export, paged past the Data API cap; never silently return a partial report.
  for (let offset = 0; ; ) {
    const page = await db.from("menu_items").select("id,category_id,name,base_price,notes,ingredients,preparation,allergens,is_veg,is_available").eq("restaurant_id", restaurant.id).eq("is_active", true).order("sort_order").order("id").range(offset, offset + 199);
    if (page.error) throw new Error("Couldn't load the menu");
    if (!page.data?.length) break;
    items.push(...page.data); offset += page.data.length;
    if (offset > 5000) throw new Error("This menu is too large for the text export");
  }
  for (let offset = 0; ; ) {
    const page = await db.from("menu_item_variants").select("menu_item_id,variant_name,price").eq("restaurant_id", restaurant.id).order("sort_order").order("id").range(offset, offset + 199);
    if (page.error) throw new Error("Couldn't load menu options");
    if (!page.data?.length) break;
    variants.push(...page.data); offset += page.data.length;
    if (offset > 10000) throw new Error("This menu has too many options for the text export");
  }
  return { restaurant, branches: branches.data ?? [], categories: categories.data ?? [], items, variants };
}

export async function serveAiMenu(slug: string, markdown = false) {
  try {
    const menu = await loadAiMenu(slug);
    if (!menu) return new Response("Restaurant not found", { status: 404 });
    const { buildAiMenuMarkdown } = await import("./menu-ai-profile");
    return new Response(buildAiMenuMarkdown(menu, menu.restaurant.ai_profile), { headers: {
      "Content-Type": `${markdown ? "text/markdown" : "text/plain"}; charset=utf-8`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff",
      ...(menu.restaurant.is_demo || menu.restaurant.is_test_restaurant ? { "X-Robots-Tag": "noindex, nofollow" } : {}),
    } });
  } catch { return new Response("Menu temporarily unavailable", { status: 503 }); }
}
