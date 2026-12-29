import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { staffOrderSchema, validateOrderSelection } from "./order-validation";
import { orderActionSchema, orderStatusSchema } from "./order-actions";
import { assertNotDemo } from "./demo-guard";

export type Role = "owner" | "manager" | "waiter" | "kitchen" | "cashier";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function rolesFor(supabase: any, userId: string, restaurantId: string): Promise<Role[]> {
  const { data: platform } = await supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (platform) return ["manager", "waiter", "kitchen", "cashier"];
  const { data } = await supabase
    .from("staff_users")
    .select("role")
    .eq("user_id", userId)
    .eq("restaurant_id", restaurantId);
  const roles = (data ?? []).map((r: { role: Role }) => r.role);
  // Owners implicitly hold every restaurant role.
  return roles.includes("owner") ? ["owner", "manager", "waiter", "kitchen", "cashier"] : roles;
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
  .inputValidator((d: { restaurantId: string; branchId: string; includeClosed?: boolean }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const roles = await requireRole(supabase, userId, data.restaurantId, ["manager", "waiter", "kitchen", "cashier"]);

    const { data: tables } = await supabase
      .from("restaurant_tables")
      .select("*")
      .eq("branch_id", data.branchId)
      .eq("restaurant_id", data.restaurantId)
      .order("table_number");

    let sessionsQuery = supabase
      .from("table_sessions")
      .select("*")
      .eq("branch_id", data.branchId)
      .eq("restaurant_id", data.restaurantId)
      .order("created_at", { ascending: false })
      .limit(data.includeClosed ? 100 : 50);
    sessionsQuery = data.includeClosed
      ? sessionsQuery.in("status", ["active", "closed"])
      : sessionsQuery.eq("status", "active");
    const { data: sessions } = await sessionsQuery;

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
    const [{ data: restaurant }, { data: demoAccount }] = await Promise.all([
      supabase.from("restaurants").select("is_demo").eq("id", data.restaurantId).maybeSingle(),
      supabase.rpc("is_demo_account", { _uid: userId }),
    ]);
    const demoMode = restaurant?.is_demo === true && demoAccount === true;
    return { tables: tables ?? [], sessions: sessions ?? [], orders, roles, demoMode };
  });

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function actorLabel(supabase: any, userId: string) {
  const { data } = await supabase.from("profiles").select("full_name, email").eq("id", userId).maybeSingle();
  return (data?.full_name as string) || (data?.email as string) || "Staff";
}

async function logEvents(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  restaurantId: string,
  orderIds: string[],
  status: string,
  note: string | null,
  userId: string,
) {
  if (!orderIds.length) return;
  const label = await actorLabel(supabase, userId);
  const { error } = await supabase.from("order_events").insert(
    orderIds.map((orderId) => ({
      restaurant_id: restaurantId,
      order_id: orderId,
      status,
      note,
      actor_user_id: userId,
      actor_label: label,
    })),
  );
  if (error) throw error;
}

export const advanceItem = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; itemId: string; status: "queued" | "preparing" | "ready" | "served" }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const allowed: Role[] = data.status === "served" ? ["waiter", "cashier", "manager"] : ["manager"];
    await requireRole(supabase, userId, data.restaurantId, allowed);
    const { data: item } = await supabase
      .from("order_items")
      .select("order_id, item_name")
      .eq("id", data.itemId)
      .maybeSingle();
    const { error } = await supabase
      .from("order_items")
      .update({ status: data.status })
      .eq("id", data.itemId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    if (item?.order_id) {
      await logEvents(supabase, data.restaurantId, [item.order_id], data.status, `${item.item_name} marked ${data.status}`, userId);
    }
    return { ok: true };
  });

export const serveTableItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { data: orders, error: loadError } = await supabase.from("orders")
      .select("id, order_items(status)").eq("table_session_id", data.sessionId)
      .eq("restaurant_id", data.restaurantId).eq("approval_status", "accepted");
    if (loadError) throw loadError;
    for (const order of orders ?? []) {
      if (!order.order_items.some((item) => item.status === "ready")) continue;
      const { error } = await supabase.rpc("apply_order_action", { _restaurant_id: data.restaurantId, _order_id: order.id, _action: "served_ready", _note: "All ready dishes marked served" });
      if (error) throw error;
    }
    return { ok: true };
  });

export const serveOrderItems = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; orderId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { error } = await supabase.rpc("apply_order_action", { _restaurant_id: data.restaurantId, _order_id: data.orderId, _action: "served_ready", _note: "Ready dishes marked served" });
    if (error) throw error;
    return { ok: true };
  });

export const markPrinted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["cashier", "manager", "waiter", "kitchen"]);
    const { data: orders } = await supabase
      .from("orders")
      .update({ is_printed: true })
      .eq("table_session_id", data.sessionId)
      .eq("restaurant_id", data.restaurantId)
      .select("id");
    await logEvents(
      supabase,
      data.restaurantId,
      (orders ?? []).map((o: { id: string }) => o.id),
      "printed",
      "Ticket printed for the till",
      userId,
    );
    return { ok: true };
  });

export const closeTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["cashier", "manager"]);
    const { error } = await supabase.rpc("close_paid_table", { _restaurant_id: data.restaurantId, _session_id: data.sessionId });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const getOrderHistory = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; branchId?: string; limit?: number; orderId?: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["manager", "waiter", "cashier", "kitchen"]);

    let query = supabase
      .from("orders")
      .select(
        "id, created_at, submitted_at, approval_status, status_note, is_printed, source, branch_id, table_session_id, bill_snapshot, order_items(id, item_name, variant_name, quantity, unit_price, status)",
      )
      .eq("restaurant_id", data.restaurantId)
      .not("submitted_at", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(data.limit ?? 50);
    if (data.branchId) query = query.eq("branch_id", data.branchId);
    if (data.orderId) query = query.eq("id", data.orderId);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { data: orders } = (await query) as { data: any[] | null };
    const rows = orders ?? [];
    const orderIds = rows.map((o) => o.id as string);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let events: any[] = [];
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let sessions: any[] = [];
    if (orderIds.length) {
      const { data: e } = await supabase
        .from("order_events")
        .select("id, order_id, status, note, actor_label, created_at")
        .in("order_id", orderIds)
        .order("created_at");
      events = e ?? [];
      const sessionIds = [...new Set(rows.map((o) => o.table_session_id as string))];
      const { data: s } = await supabase
        .from("table_sessions")
        .select("id, table_id, status, restaurant_tables(table_number), staff_users(email, role)")
        .in("id", sessionIds);
      sessions = s ?? [];
    }

    return {
      orders: rows.map((o) => ({
        id: o.id as string,
        createdAt: o.created_at as string,
        submittedAt: (o.submitted_at ?? null) as string | null,
        approvalStatus: o.approval_status as string,
        statusNote: (o.status_note ?? null) as string | null,
        isPrinted: !!o.is_printed,
        source: o.source as string,
        branchId: o.branch_id as string,
        sessionId: o.table_session_id as string,
        bill: o.bill_snapshot,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        items: ((o.order_items ?? []) as any[]).map((i) => ({
          id: i.id as string,
          name: i.item_name as string,
          variant: (i.variant_name ?? null) as string | null,
          quantity: Number(i.quantity),
          unitPrice: Number(i.unit_price),
          status: i.status as string,
        })),
      })),
      events: events.map((e) => ({
        id: e.id as string,
        orderId: e.order_id as string,
        status: e.status as string,
        note: (e.note ?? null) as string | null,
        actor: (e.actor_label ?? null) as string | null,
        createdAt: e.created_at as string,
      })),
      sessions: sessions.map((s) => ({
        id: s.id as string,
        tableNumber: (s.restaurant_tables?.table_number ?? null) as string | null,
        status: s.status as string,
        waiter: (s.staff_users?.email ?? null) as string | null,
      })),
    };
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
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      restaurantId: string;
      branchId: string;
      tableId?: string;
      fulfillmentType?: "dine_in" | "takeaway" | "delivery";
      deliveryPlatform?: "talabat" | "deliveroo" | "careem" | "noon" | "keeta" | "direct";
      externalOrderNumber?: string;
      lines: { menuItemId: string; variantId: string | null; quantity: number }[];
    }) => staffOrderSchema.parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    if (!data.lines.length) throw new Error("Add at least one item");

    const { data: table } = await supabase.from("restaurant_tables").select("id, is_service_station").eq("id", data.tableId ?? "00000000-0000-0000-0000-000000000000").eq("branch_id", data.branchId).eq("restaurant_id", data.restaurantId).maybeSingle();
    if (data.fulfillmentType === "dine_in" && (!table || table.is_service_station)) throw new Error("Table not found in this restaurant branch");
    const ids = data.lines.map((l) => l.menuItemId);
    const { data: items, error: menuError } = await supabase.from("menu_items").select("*").eq("restaurant_id", data.restaurantId).in("id", ids);
    const { data: variants, error: variantError } = await supabase.from("menu_item_variants").select("*").eq("restaurant_id", data.restaurantId).in("menu_item_id", ids);
    if (menuError) throw menuError;
    if (variantError) throw variantError;
    for (const line of data.lines) {
      validateOrderSelection(data.restaurantId, (items ?? []).find((i: { id: string }) => i.id === line.menuItemId), line.variantId, (variants ?? []).find((v: { id: string }) => v.id === line.variantId));
    }

    let { data: session } = await supabase
      .from("table_sessions")
      .select("*")
      .eq("table_id", data.tableId ?? "00000000-0000-0000-0000-000000000000")
      .eq("status", "active")
      .maybeSingle();
    if (data.fulfillmentType !== "dine_in") {
      const { data: sessionId, error } = await supabase.rpc("create_offpremise_session", { _restaurant_id: data.restaurantId, _branch_id: data.branchId });
      if (error) throw error;
      const { data: dispatch, error: readError } = await supabase.from("table_sessions").select("*").eq("id", sessionId).single();
      if (readError) throw readError;
      session = dispatch;
    }
    if (!session) {
      const { data: created, error } = await supabase
        .from("table_sessions")
        .insert({
          restaurant_id: data.restaurantId,
          branch_id: data.branchId,
          table_id: data.tableId ?? "",
          token: crypto.randomUUID().replace(/-/g, ""),
        })
        .select("*")
        .single();
      if (error) throw error;
      session = created;
    }

    if (!session) throw new Error("Could not open an order session");
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .insert({
        restaurant_id: data.restaurantId,
        branch_id: data.branchId,
        table_session_id: session.id,
        source: "staff",
        fulfillment_type: data.fulfillmentType,
        delivery_platform: data.deliveryPlatform ?? null,
        external_order_number: data.externalOrderNumber ?? null,
        submitted_at: new Date().toISOString(),
        approval_status: "accepted",
      })
      .select("*")
      .single();
    if (orderError) throw orderError;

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
        added_by: "staff",
      };
    });
    const { error } = await supabase.from("order_items").insert(rows);
    if (error) throw error;
    const {error:billError}=await supabase.from("orders").update({promo_code:null}).eq("id",order.id);
    if(billError) throw billError;
    await logEvents(supabase, data.restaurantId, [order.id], "accepted", "Order taken by staff", userId);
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
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: { restaurantId: string; orderId: string; decision: "accepted" | "unavailable" | "delayed" | "restored"; note?: string }) => orderActionSchema.parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { error } = await supabase.rpc("apply_order_action", { _restaurant_id: data.restaurantId, _order_id: data.orderId, _action: data.decision, _note: data.note ?? "" });
    if (error) throw error;
    return { ok: true };
  });

export const answerWaiterCall = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; sessionId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { error } = await supabase.from("table_sessions").update({ waiter_called_at: null })
      .eq("id", data.sessionId).eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const assignWaiterToTable = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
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
    const { data: assignedOrders } = await supabase.from("orders").select("id").eq("table_session_id", data.sessionId).eq("restaurant_id", data.restaurantId);
    await logEvents(supabase, data.restaurantId, (assignedOrders ?? []).map((order) => order.id), "waiter_assigned", "Waiter assigned to table", userId);
    return { ok: true };
  });

export const setOrderStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: { restaurantId: string; orderId: string; status: "queued" | "preparing" | "ready" | "served" | "cancelled" }) => orderStatusSchema.parse(d),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "cashier", "manager"]);
    const { error } = await supabase.rpc("apply_order_action", { _restaurant_id: data.restaurantId, _order_id: data.orderId, _action: data.status, _note: `Order set to ${data.status}` });
    if (error) throw error;
    return { ok: true };
  });

export const markOrderPrinted = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; orderId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["waiter", "kitchen", "cashier", "manager"]);
    const { error } = await supabase
      .from("orders")
      .update({ is_printed: true })
      .eq("id", data.orderId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    await logEvents(supabase, data.restaurantId, [data.orderId], "printed", "Order ticket printed", userId);
    return { ok: true };
  });

export const getOrderActivity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; orderId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["manager", "waiter", "cashier", "kitchen"]);
    const { data: e } = await supabase
      .from("order_events")
      .select("id, status, note, actor_label, created_at")
      .eq("restaurant_id", data.restaurantId)
      .eq("order_id", data.orderId)
      .order("created_at", { ascending: false });
    return (e ?? []).map((x) => ({
      id: x.id as string,
      status: x.status as string,
      note: (x.note ?? null) as string | null,
      actor: (x.actor_label ?? null) as string | null,
      createdAt: x.created_at as string,
    }));
  });

export const getStaffActionLog = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; branchId?: string; since?: string; cancellationsOnly?: boolean }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, data.cancellationsOnly ? ["kitchen", "manager"] : ["manager"]);
    let query = supabase.from("order_events")
      .select("id, order_id, status, previous_status, note, actor_user_id, actor_label, created_at, orders!inner(branch_id, table_session_id, table_sessions(restaurant_tables(table_number)))")
      .eq("restaurant_id", data.restaurantId)
      .order("created_at", { ascending: false }).limit(1000);
    if (data.branchId) query = query.eq("orders.branch_id", data.branchId);
    if (data.since) query = query.gte("created_at", data.since);
    if (data.cancellationsOnly) query = query.eq("status", "cancelled").eq("previous_status", "accepted");
    const { data: events, error } = await query;
    if (error) throw error;
    return (events ?? []).map((event) => ({ id: event.id, orderId: event.order_id, status: event.status,
      previousStatus: event.previous_status, note: event.note, actorId: event.actor_user_id, actor: event.actor_label,
      createdAt: event.created_at, tableNumber: event.orders?.table_sessions?.restaurant_tables?.table_number ?? "—" }));
  });

export const getManagerAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; days: number; branchId?: string }) => ({
    ...d,
    days: Math.min(365, Math.max(1, Math.round(Number(d.days) || 30))),
  }))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireRole(supabase, userId, data.restaurantId, ["manager"]);
    const since = new Date(Date.now() - data.days * 86400000).toISOString();
    let oq = supabase
      .from("orders")
      .select(
        "id, branch_id, submitted_at, approval_status, source, fulfillment_type, delivery_platform, external_order_number, table_session_id, order_items(item_name, quantity, unit_price, status, menu_item_id)",
      )
      .eq("restaurant_id", data.restaurantId)
      .not("submitted_at", "is", null)
      .gte("submitted_at", since)
      .limit(5000);
    if (data.branchId) oq = oq.eq("branch_id", data.branchId);
    const { data: orders } = await oq;
    const ids = (orders ?? []).map((o) => o.id);
    const sessionIds = Array.from(new Set((orders ?? []).map((o) => o.table_session_id)));
    const [events, sessions, ratings, branches] = await Promise.all([
      ids.length
        ? supabase.from("order_events").select("order_id, status, created_at").in("order_id", ids.slice(0, 1000))
        : Promise.resolve({ data: [] }),
      sessionIds.length
        ? supabase
            .from("table_sessions")
            .select("id, created_at, closed_at, party_size, guest_profile_id, table_id, restaurant_tables(table_number)")
            .in("id", sessionIds.slice(0, 1000))
        : Promise.resolve({ data: [] }),
      supabase
        .from("order_ratings")
        .select("rating, comment, created_at, branch_id")
        .eq("restaurant_id", data.restaurantId)
        .gte("created_at", since)
        .order("created_at", { ascending: false }),
      supabase.from("branches").select("id, name").eq("restaurant_id", data.restaurantId),
    ]);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const out: { orders: any[]; events: any[]; sessions: any[]; ratings: any[]; branches: any[] } = {
      orders: orders ?? [],
      events: events.data ?? [],
      sessions: sessions.data ?? [],
      ratings: (ratings.data ?? []).filter((r) => !data.branchId || r.branch_id === data.branchId),
      branches: branches.data ?? [],
    };
    return out;
  });
