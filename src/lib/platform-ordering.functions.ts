import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { hasUnfinishedOrders } from "./table-session";

async function requirePlatform(db: SupabaseClient<Database>, userId: string) {
  const { data, error } = await db.rpc("is_platform_admin", { _uid: userId });
  if (error || !data) throw new Error("Platform team access only");
}
async function orderingAccess(db: SupabaseClient<Database>, restaurantId: string) {
  const [restaurant, orders] = await Promise.all([
    db.from("restaurants").select("id,name,ordering_enabled").eq("id", restaurantId).single(),
    db.from("orders").select("submitted_at,approval_status,order_items(status),table_sessions!inner(status)").eq("restaurant_id", restaurantId).eq("table_sessions.status", "active").not("submitted_at", "is", null).order("created_at", { ascending: false }).limit(1001),
  ]);
  if (restaurant.error || orders.error) throw new Error("Unable to check ordering access");
  if ((orders.data ?? []).length > 1000) throw new Error("Too many open orders to change access safely");
  return { ...restaurant.data, openOrders: (orders.data ?? []).filter(order => hasUnfinishedOrders([order])).length };
}
export const getOrderingAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { restaurantId: string }) => z.object({ restaurantId: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => { await requirePlatform(context.supabase, context.userId); return orderingAccess(context.supabase, data.restaurantId); });

export const setOrderingAccess = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { restaurantId: string; enabled: boolean; expectedEnabled: boolean; expectedOpenOrders: number }) => z.object({ restaurantId: z.string().uuid(), enabled: z.boolean(), expectedEnabled: z.boolean(), expectedOpenOrders: z.number().int().nonnegative() }).parse(data))
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    const current = await orderingAccess(context.supabase, data.restaurantId);
    if (current.ordering_enabled !== data.expectedEnabled || current.openOrders !== data.expectedOpenOrders) throw new Error("Ordering access or open orders changed. Reopen confirmation.");
    const { data: changed, error } = await context.supabase.from("restaurants").update({ ordering_enabled: data.enabled }).eq("id", data.restaurantId).eq("ordering_enabled", data.expectedEnabled).select("id").maybeSingle();
    if (error || !changed) throw new Error("Ordering access changed. Please refresh.");
    return { ok: true };
  });
export const listOrderingUpgradeRequests = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await requirePlatform(context.supabase, context.userId);
    const { data, error } = await context.supabase.from("upgrade_requests").select("id,restaurant_id,contact_name,phone_e164,table_count,notes,status,created_at,restaurants(name,ordering_enabled)").order("created_at", { ascending: false }).limit(200);
    if (error) throw error;
    return data;
  });
export const updateOrderingUpgradeStatus = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((data: { requestId: string; status: "contacted" | "declined" | "activated" }) => z.object({ requestId: z.string().uuid(), status: z.enum(["contacted", "declined", "activated"]) }).parse(data))
  .handler(async ({ data, context }) => {
    await requirePlatform(context.supabase, context.userId);
    if (data.status === "activated") {
      const { data: request, error } = await context.supabase.from("upgrade_requests").select("restaurants(ordering_enabled)").eq("id", data.requestId).single();
      if (error || request.restaurants?.ordering_enabled !== true) throw new Error("Enable ordering before marking the request activated");
    }
    const { error } = await context.supabase.from("upgrade_requests").update({ status: data.status }).eq("id", data.requestId);
    if (error) throw error;
    return { ok: true };
  });