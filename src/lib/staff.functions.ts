import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Role = "manager" | "waiter" | "kitchen" | "cashier";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function rolesFor(supabase: any, userId: string, restaurantId: string): Promise<Role[]> {
  const { data: platform } = await supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (platform) return ["manager", "waiter", "kitchen", "cashier"];
  const { data } = await supabase
    .from("staff_users")
    .select("role")
    .eq("user_id", userId)
    .eq("restaurant_id", restaurantId);
  return (data ?? []).map((r: { role: Role }) => r.role);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requireRole(supabase: any, userId: string, restaurantId: string, allowed: Role[]) {
  const roles = await rolesFor(supabase, userId, restaurantId);
  const ok = roles.some((r) => allowed.includes(r)) || roles.includes("manager");
  if (!ok) throw new Error("You don't have access to this screen");
  return roles;
}

export const getMyWorkspace = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabase, userId } = context;
    const { data: platform } = await supabase
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();
    const { data: staff } = await supabase
      .from("staff_users")
      .select("id, role, restaurant_id, branch_id, restaurants(id, name, slug), branches(id, name)")
      .eq("user_id", userId);
    const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
    return { isPlatformAdmin: !!platform, staff: staff ?? [], profile };
  });

export const getBranches = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const roles = await requireRole(supabase, userId, data.restaurantId, ["manager", "waiter", "kitchen", "cashier"]);
    const { data: branches } = await supabase
      .from("branches")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .order("name");
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("*")
      .eq("id", data.restaurantId)
      .maybeSingle();
    return { branches: branches ?? [], restaurant, roles };
  });

export const getFloor = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; branchId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const roles = await requireRole(supabase, userId, data.restaurantId, ["manager", "waiter", "kitchen", "cashier"]);

    const { data: tables } = await supabase
      .from("restaurant_tables")
      .select("*")
      .eq("branch_id", data.branchId)
      .order("table_number");

    const { data: sessions } = await supabase
      .from("table_sessions")
      .select("*")
      .eq("branch_id", data.branchId)
      .eq("status", "active");

    const sessionIds = (sessions ?? []).map((s: { id: string }) => s.id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let orders: any[] = [];
    if (sessionIds.length) {
      const { data: o } = await supabase
        .from("orders")
        .select("*, order_items(*)")
        .in("table_session_id", sessionIds)
        .not("submitted_at", "is", null)
        .order("submitted_at");
      orders = o ?? [];
    }
    return { tables: tables ?? [], sessions: sessions ?? [], orders, roles };
  });

export const advanceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; itemId: string; status: "queued" | "preparing" | "ready" | "served" }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const allowed: Role[] = data.status === "served" ? ["waiter", "cashier", "manager"] : ["kitchen", "manager"];
    await requireRole(supabase, userId, data.restaurantId, allowed);
    const { error } = await supabase
      .from("order_items")
      .update({ status: data.status })
      .eq("id", data.itemId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const serveTableItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { data: orders } = await supabase
      .from("orders")
      .select("id")
      .eq("table_session_id", data.sessionId);
    const ids = (orders ?? []).map((o: { id: string }) => o.id);
    if (ids.length) {
      await supabase.from("order_items").update({ status: "served" }).in("order_id", ids).eq("status", "ready");
    }
    return { ok: true };
  });

export const markPrinted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["cashier", "manager"]);
    await supabase
      .from("orders")
      .update({ is_printed: true })
      .eq("table_session_id", data.sessionId)
      .eq("restaurant_id", data.restaurantId);
    return { ok: true };
  });

export const closeTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["cashier", "manager"]);
    const { error } = await supabase
      .from("table_sessions")
      .update({ status: "closed", closed_at: new Date().toISOString() })
      .eq("id", data.sessionId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const getMenuForStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["manager", "waiter", "cashier", "kitchen"]);
    const [{ data: categories }, { data: items }, { data: variants }] = await Promise.all([
      supabase.from("menu_categories").select("*").eq("restaurant_id", data.restaurantId).order("sort_order"),
      supabase.from("menu_items").select("*").eq("restaurant_id", data.restaurantId).order("sort_order"),
      supabase.from("menu_item_variants").select("*").eq("restaurant_id", data.restaurantId).order("sort_order"),
    ]);
    return { categories: categories ?? [], items: items ?? [], variants: variants ?? [] };
  });

export const takeStaffOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: {
      restaurantId: string;
      branchId: string;
      tableId: string;
      lines: { menuItemId: string; variantId: string | null; quantity: number }[];
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    if (!data.lines.length) throw new Error("Add at least one item");

    let { data: session } = await supabase
      .from("table_sessions")
      .select("*")
      .eq("table_id", data.tableId)
      .eq("status", "active")
      .maybeSingle();
    if (!session) {
      const { data: created, error } = await supabase
        .from("table_sessions")
        .insert({
          restaurant_id: data.restaurantId,
          branch_id: data.branchId,
          table_id: data.tableId,
          token: crypto.randomUUID().replace(/-/g, ""),
        })
        .select("*")
        .single();
      if (error) throw error;
      session = created;
    }

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        restaurant_id: data.restaurantId,
        branch_id: data.branchId,
        table_session_id: session.id,
        source: "staff",
        submitted_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (orderError) throw orderError;

    const ids = data.lines.map((l) => l.menuItemId);
    const { data: items } = await supabase.from("menu_items").select("*").in("id", ids);
    const { data: variants } = await supabase.from("menu_item_variants").select("*").in("menu_item_id", ids);

    const rows = data.lines.map((line) => {
      const item = (items ?? []).find((i: { id: string }) => i.id === line.menuItemId);
      const variant = (variants ?? []).find((v: { id: string }) => v.id === line.variantId);
      return {
        restaurant_id: data.restaurantId,
        order_id: order.id,
        menu_item_id: line.menuItemId,
        variant_id: variant?.id ?? null,
        item_name: item?.name ?? "Item",
        variant_name: variant?.variant_name ?? null,
        unit_price: variant ? Number(variant.price) : Number(item?.base_price ?? 0),
        quantity: line.quantity,
      };
    });
    const { error } = await supabase.from("order_items").insert(rows);
    if (error) throw error;
    return { ok: true };
  });

export const getRestaurantAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["manager"]);
    const since = new Date(Date.now() - 1000 * 60 * 60 * 24 * 14).toISOString();
    const { data: orders } = await supabase
      .from("orders")
      .select("id, submitted_at, order_items(item_name, quantity, unit_price)")
      .eq("restaurant_id", data.restaurantId)
      .not("submitted_at", "is", null)
      .gte("submitted_at", since);
    return { orders: orders ?? [] };
  });

export const getPendingOrders = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; branchId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { data: orders } = await supabase
      .from("orders")
      .select("id, submitted_at, approval_status, status_note, table_session_id, order_items(*)")
      .eq("restaurant_id", data.restaurantId)
      .eq("branch_id", data.branchId)
      .eq("approval_status", "pending")
      .not("submitted_at", "is", null)
      .order("submitted_at");
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rows: any[] = orders ?? [];
    return { orders: rows };
  });

export const decideOrder = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    (d: { restaurantId: string; orderId: string; decision: "accepted" | "unavailable" | "delayed"; note?: string }) => d,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { error } = await supabase
      .from("orders")
      .update({ approval_status: data.decision, status_note: data.note ?? null })
      .eq("id", data.orderId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    await supabase.from("order_events").insert({
      restaurant_id: data.restaurantId,
      order_id: data.orderId,
      status: data.decision,
      note: data.note ?? null,
    });
    return { ok: true };
  });

export const assignWaiterToTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { data: staff } = await supabase
      .from("staff_users")
      .select("id")
      .eq("user_id", userId)
      .eq("restaurant_id", data.restaurantId)
      .limit(1)
      .maybeSingle();
    if (!staff) throw new Error("You are not on this restaurant's staff list");
    const { error } = await supabase
      .from("table_sessions")
      .update({ waiter_id: staff.id })
      .eq("id", data.sessionId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });
