import { createServerFn } from "@tanstack/react-start";

type Ctx = { slug: string; branchId: string; tableId: string; token: string };

const ctxValidator = (d: Ctx) => {
  if (!d?.slug || !d?.branchId || !d?.tableId || !d?.token) throw new Error("Missing table details");
  return d;
};

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveTable(db: any, d: Ctx) {
  const { data: restaurant } = await db
    .from("restaurants")
    .select("*")
    .eq("slug", d.slug)
    .maybeSingle();
  if (!restaurant) throw new Error("Restaurant not found");

  const { data: table } = await db
    .from("restaurant_tables")
    .select("*")
    .eq("id", d.tableId)
    .eq("branch_id", d.branchId)
    .eq("restaurant_id", restaurant.id)
    .maybeSingle();
  if (!table) throw new Error("Table not found");
  if (table.qr_token !== d.token) throw new Error("This QR code is no longer valid. Please ask staff for help.");

  const { data: branch } = await db.from("branches").select("*").eq("id", d.branchId).maybeSingle();
  return { restaurant, branch, table };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ensureSession(db: any, restaurantId: string, branchId: string, tableId: string) {
  const { data: existing } = await db
    .from("table_sessions")
    .select("*")
    .eq("table_id", tableId)
    .eq("status", "active")
    .maybeSingle();
  if (existing) return existing;
  const { data: created, error } = await db
    .from("table_sessions")
    .insert({
      restaurant_id: restaurantId,
      branch_id: branchId,
      table_id: tableId,
      token: crypto.randomUUID().replace(/-/g, ""),
    })
    .select("*")
    .single();
  if (error) throw error;
  return created;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ensureDraftOrder(db: any, session: any) {
  const { data: draft } = await db
    .from("orders")
    .select("*")
    .eq("table_session_id", session.id)
    .is("submitted_at", null)
    .maybeSingle();
  if (draft) return draft;
  const { data: created, error } = await db
    .from("orders")
    .insert({
      restaurant_id: session.restaurant_id,
      branch_id: session.branch_id,
      table_session_id: session.id,
    })
    .select("*")
    .single();
  if (error) throw error;
  return created;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function sessionState(db: any, session: any) {
  const draft = await ensureDraftOrder(db, session);
  const { data: cart } = await db
    .from("order_items")
    .select("*")
    .eq("order_id", draft.id)
    .order("created_at");
  const { data: submitted } = await db
    .from("orders")
    .select("id, submitted_at, order_items(id, item_name, variant_name, quantity, unit_price, status)")
    .eq("table_session_id", session.id)
    .not("submitted_at", "is", null)
    .order("submitted_at");
  return { sessionId: session.id, draftOrderId: draft.id, cart: cart ?? [], submitted: submitted ?? [] };
}

export const getOrderingContext = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await ensureSession(db, restaurant.id, branch.id, table.id);

    const [{ data: categories }, { data: items }, { data: variants }, { data: specials }, { data: pairings }] =
      await Promise.all([
        db.from("menu_categories").select("*").eq("restaurant_id", restaurant.id).order("sort_order"),
        db.from("menu_items").select("*").eq("restaurant_id", restaurant.id).eq("is_active", true).order("sort_order"),
        db.from("menu_item_variants").select("*").eq("restaurant_id", restaurant.id).order("sort_order"),
        db.from("daily_specials").select("*").eq("restaurant_id", restaurant.id),
        db.from("pairing_rules").select("*").eq("restaurant_id", restaurant.id),
      ]);

    return {
      restaurant,
      branch,
      table,
      categories: categories ?? [],
      items: items ?? [],
      variants: variants ?? [],
      specials: specials ?? [],
      pairings: pairings ?? [],
      state: await sessionState(db, session),
    };
  });

export const getSessionState = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await ensureSession(db, restaurant.id, branch.id, table.id);
    return sessionState(db, session);
  });

export const addToCart = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { menuItemId: string; variantId?: string | null }) => d)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await ensureSession(db, restaurant.id, branch.id, table.id);
    const draft = await ensureDraftOrder(db, session);

    const { data: item } = await db.from("menu_items").select("*").eq("id", data.menuItemId).maybeSingle();
    if (!item || item.restaurant_id !== restaurant.id) throw new Error("Item not available");
    let variant = null;
    if (data.variantId) {
      const { data: v } = await db.from("menu_item_variants").select("*").eq("id", data.variantId).maybeSingle();
      if (v && v.menu_item_id === item.id) variant = v;
    }
    const price = variant ? Number(variant.price) : Number(item.base_price);

    let existingQuery = db
      .from("order_items")
      .select("*")
      .eq("order_id", draft.id)
      .eq("menu_item_id", item.id);
    existingQuery = variant?.variant_name
      ? existingQuery.eq("variant_name", variant.variant_name)
      : existingQuery.is("variant_name", null);
    const { data: existing } = await existingQuery.maybeSingle();

    if (existing) {
      await db.from("order_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
    } else {
      await db.from("order_items").insert({
        restaurant_id: restaurant.id,
        order_id: draft.id,
        menu_item_id: item.id,
        variant_id: variant?.id ?? null,
        item_name: item.name,
        variant_name: variant?.variant_name ?? null,
        unit_price: price,
        quantity: 1,
      });
    }
    return sessionState(db, session);
  });

export const setCartQuantity = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { orderItemId: string; quantity: number }) => d)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await ensureSession(db, restaurant.id, branch.id, table.id);
    const draft = await ensureDraftOrder(db, session);
    if (data.quantity <= 0) {
      await db.from("order_items").delete().eq("id", data.orderItemId).eq("order_id", draft.id);
    } else {
      await db
        .from("order_items")
        .update({ quantity: data.quantity })
        .eq("id", data.orderItemId)
        .eq("order_id", draft.id);
    }
    return sessionState(db, session);
  });

export const resetCart = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await ensureSession(db, restaurant.id, branch.id, table.id);
    const draft = await ensureDraftOrder(db, session);
    await db.from("order_items").delete().eq("order_id", draft.id);
    return sessionState(db, session);
  });

export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await ensureSession(db, restaurant.id, branch.id, table.id);
    const draft = await ensureDraftOrder(db, session);
    const { data: cart } = await db.from("order_items").select("id").eq("order_id", draft.id);
    if (!cart || cart.length === 0) throw new Error("Your order is empty");
    await db.from("orders").update({ submitted_at: new Date().toISOString() }).eq("id", draft.id);
    return sessionState(db, session);
  });

export const getDemoTable = createServerFn({ method: "GET" }).handler(async () => {
  const db = await getAdmin();
  const { data: restaurant } = await db
    .from("restaurants")
    .select("id, slug, name")
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!restaurant) return null;
  const { data: table } = await db
    .from("restaurant_tables")
    .select("id, branch_id, table_number, qr_token")
    .eq("restaurant_id", restaurant.id)
    .order("table_number")
    .limit(1)
    .maybeSingle();
  if (!table) return null;
  const { data: branch } = await db.from("branches").select("name").eq("id", table.branch_id).maybeSingle();
  return {
    slug: restaurant.slug as string,
    restaurantName: restaurant.name as string,
    branchId: table.branch_id as string,
    branchName: (branch?.name ?? "") as string,
    tableId: table.id as string,
    tableNumber: table.table_number as string,
    token: table.qr_token as string,
  };
});
