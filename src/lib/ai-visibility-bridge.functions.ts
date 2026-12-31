import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { buildHandoffRequest, contactRole, hasAvailableDishes, resolveBranchId } from "./ai-visibility-bridge";
import { assertNotDemo } from "./demo-guard";

const input = z.object({ restaurantId: z.string().uuid(), branchId: z.string().uuid().nullable().optional() });
type Db = SupabaseClient<Database>;

async function requireManager(db: Db, userId: string, restaurantId: string) {
  const { data, error } = await db.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: restaurantId, _role: "manager" });
  if (error || !data) throw new Error("Only restaurant managers can do this");
}

async function loadAccess(db: Db, userId: string, restaurantId: string) {
  const [restaurant, staff, branches] = await Promise.all([
    db.from("restaurants").select("id, name, is_demo, google_listing_url, google_place_id, social_links, dufoodie_slug, dufoodie_link_status").eq("id", restaurantId).maybeSingle(),
    db.from("staff_users").select("role").eq("restaurant_id", restaurantId).eq("user_id", userId),
    db.from("branches").select("id, name, address").eq("restaurant_id", restaurantId).order("created_at").order("id"),
  ]);
  if (restaurant.error || !restaurant.data || staff.error || branches.error) throw new Error("Could not load the restaurant");
  return { restaurant: restaurant.data, roles: (staff.data ?? []).map((s) => s.role as string), branches: branches.data ?? [] };
}

/** Reads past the API's 1000-row page so large menus arrive whole. */
async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; from < 10_000; from += 1000) {
    const { data, error } = await page(from, from + 999);
    if (error) throw new Error("Could not load your menu");
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }
  return rows;
}

/** Progress of this restaurant's Dufoodie AI Visibility check. Disabled without the shared secret or for demos. */
export const getAiVisibilityStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((v) => input.parse(v))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    await requireManager(db, context.userId, data.restaurantId);
    const { bridgeConfig, requestStatus, BridgeError } = await import("./ai-visibility-bridge.server");
    const config = bridgeConfig();
    if (!config) return { enabled: false as const };
    const demo = await db.rpc("is_demo_account", { _uid: context.userId });
    if (demo.error || demo.data !== false) return { enabled: false as const };
    const { restaurant, roles, branches } = await loadAccess(db, context.userId, data.restaurantId);
    if (restaurant.is_demo || !contactRole(roles)) return { enabled: false as const };

    const branch = resolveBranchId(branches, data.branchId ?? branches[0]?.id);
    if (!branch.ok) throw new Error("Choose a branch first");
    try {
      const state = await requestStatus(config, restaurant.id, branch.branchId);
      return { enabled: true as const, branches: branches.map(({ id, name }) => ({ id, name })), branchId: branch.branchId, state };
    } catch (error) {
      console.error("ai visibility status failed", (error as Error).message);
      // Dufoodie has not switched the bridge on yet.
      if (error instanceof BridgeError && (error.status === 404 || error.status === 503)) return { enabled: false as const };
      throw new Error("Could not load your AI Visibility check");
    }
  });

/** Sends this restaurant's details and live menu to Dufoodie and returns a one-time link to confirm. */
export const startAiVisibilityCheck = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((v) => input.parse(v))
  .handler(async ({ data, context }) => {
    const db = context.supabase;
    const rid = data.restaurantId;
    await requireManager(db, context.userId, rid);
    const { bridgeConfig, requestHandoff, BridgeError } = await import("./ai-visibility-bridge.server");
    const config = bridgeConfig();
    if (!config) return { ok: false as const, reason: "unavailable" as const };
    const { restaurant, roles, branches } = await loadAccess(db, context.userId, rid);
    if (restaurant.is_demo || !contactRole(roles)) throw new Error("Only this restaurant's owner or manager can request a check");

    const [categories, items, variants, profile] = await Promise.all([
      allRows((a, b) => db.from("menu_categories").select("id, name").eq("restaurant_id", rid).order("sort_order").order("id").range(a, b)),
      allRows((a, b) => db.from("menu_items").select("id, category_id, name, base_price, notes, ingredients, preparation, is_active, is_available").eq("restaurant_id", rid).eq("is_active", true).order("sort_order").order("id").range(a, b)),
      allRows((a, b) => db.from("menu_item_variants").select("menu_item_id, variant_name, price").eq("restaurant_id", rid).order("sort_order").order("id").range(a, b)),
      db.from("profiles").select("full_name").eq("id", context.userId).maybeSingle(),
    ]);
    const claims = context.claims as { email?: string; user_metadata?: { full_name?: unknown; name?: unknown } };
    const metaName = [claims.user_metadata?.full_name, claims.user_metadata?.name].find((n): n is string => typeof n === "string" && n.trim() !== "");
    const payload = buildHandoffRequest(
      { restaurant, branches, categories, items, variants, account: { roles, name: profile.data?.full_name?.trim() || metaName || null, email: claims.email ?? null } },
      data.branchId ?? null,
    );
    if (!hasAvailableDishes(payload.menu)) return { ok: false as const, reason: "menu" as const };
    try {
      return { ok: true as const, url: await requestHandoff(config, payload) };
    } catch (error) {
      console.error("ai visibility handoff failed", (error as Error).message);
      return { ok: false as const, reason: error instanceof BridgeError && error.status === 429 ? ("busy" as const) : ("unavailable" as const) };
    }
  });
