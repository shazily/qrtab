import { createServerFn } from "@tanstack/react-start";
import { cartQuantity, validateOrderSelection } from "./order-validation";
import { requireReviewedCart } from "./order-checkout";
import { emptyGuestVisit, guestDemoVisit, requireActiveGuestSession, guestMemberForTable } from "./guest-session";
import { calculateBill, defaultBilling, offerIsLive, promoBlocker, DISCOUNT_DEALS, type Promo } from "./billing";
import { requireCompletedVisit } from "./visit-feedback";
import { effectiveOrdering, requireOrdering } from "./ordering-mode";

type Ctx = { slug: string; branchId: string; tableId: string; token: string; visitId?: string; sessionToken?: string; demoOrderingOn?: boolean };

const ctxValidator = (d: Ctx) => {
  if (!d?.slug || !d?.branchId || !d?.tableId || !d?.token) throw new Error("Missing table details");
  return d;
};

async function getAdmin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function hasFeatureFor(db: any, restaurantId: string) {
  return async (at?: string) => {
    const { data: allowed, error } = await db.rpc("has_feature", {
      _restaurant_id: restaurantId,
      _feature_key: "table_ordering",
      ...(at ? { _at: at } : {}),
    });
    if (error) throw error;
    return allowed === true;
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function resolveTable(db: any, d: Ctx) {
  const { data: restaurant } = await db.from("restaurants").select("*").eq("slug", d.slug).maybeSingle();
  if (!restaurant) throw new Error("Restaurant not found");

  const { data: table } = await db
    .from("restaurant_tables")
    .select("*")
    .eq("id", d.tableId)
    .eq("branch_id", d.branchId)
    .eq("restaurant_id", restaurant.id)
    .maybeSingle();
  if (!table || table.is_service_station) throw new Error("Table not found");
  if (table.qr_token !== d.token) throw new Error("This QR code is no longer valid. Please ask staff for help.");

  const { data: branch } = await db.from("branches").select("*").eq("id", d.branchId).maybeSingle();
  return { restaurant, branch, table };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ensureSession(db: any, restaurantId: string, branchId: string, tableId: string, demoVisitId: string | null) {
  let query = db
    .from("table_sessions")
    .select("*")
    .eq("table_id", tableId)
    .eq("status", "active");
  query = demoVisitId ? query.eq("demo_visit_id", demoVisitId) : query.is("demo_visit_id", null);
  const { data: existing, error: readError } = await query.maybeSingle();
  if (readError) throw readError;
  if (existing) return existing;
  const { data: created, error } = await db
    .from("table_sessions")
    .insert({
      restaurant_id: restaurantId,
      branch_id: branchId,
      table_id: tableId,
      demo_visit_id: demoVisitId,
      token: crypto.randomUUID().replace(/-/g, ""),
    })
    .select("*")
    .single();
  if (error) {
    const { data: winner } = await query.maybeSingle();
    if (winner) return winner;
    throw error;
  }
  return created;
}

// The QR identifies a table; this capability identifies one dining party.
async function boundSession(db: any, d: Ctx, restaurant: any, table: any, allowClosed = false) {
  if (!d.sessionToken) throw new Error("Please scan the table QR code again.");
  const { data: session, error } = await db.from("table_sessions").select("*")
    .eq("table_id", table.id).eq("restaurant_id", restaurant.id).eq("branch_id", d.branchId)
    .eq("token", d.sessionToken).maybeSingle();
  if (error) throw error;
  if (!allowClosed || !session) requireActiveGuestSession(session);
  return session;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ensureDraftOrder(db: any, session: any) {
  // Tolerate legacy duplicate drafts: take the newest, never error on multiples.
  const { data: drafts } = await db
    .from("orders")
    .select("*")
    .eq("table_session_id", session.id)
    .is("submitted_at", null)
    .order("created_at", { ascending: false })
    .limit(1);
  const draft = drafts?.[0];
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
  if (error) {
    // Concurrent insert lost the race against the unique one-draft-per-session
    // index — re-select the winner instead of failing.
    const { data: retry } = await db
      .from("orders")
      .select("*")
      .eq("table_session_id", session.id)
      .is("submitted_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    if (retry?.[0]) return retry[0];
    throw error;
  }
  return created;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function guestFor(db: any, session: any) {
  // A shared table capability does not verify an individual member's phone.
  // Keep personal membership data unavailable until member verification ships.
  return guestMemberForTable(session);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function sessionState(db: any, session: any, demoOrderingOn = false) {
  if (session.status !== "active") return emptyGuestVisit(session.id, session.token);
  const [{ data: drafts }, { data: submittedRaw }, { data: restaurant }, { data: billing }, guest, { data: promos }] = await Promise.all([
    db.from("orders").select("id,order_items(*)").eq("table_session_id", session.id).is("submitted_at", null).order("created_at", { ascending: false }).limit(1),
    db.from("orders").select("id, submitted_at, approval_status, status_note, bill_snapshot, order_items(id, menu_item_id, item_name, variant_name, quantity, unit_price, status, added_by, created_at)").eq("table_session_id", session.id).not("submitted_at", "is", null).order("submitted_at"),
    db.from("restaurants").select("default_prep_minutes, guest_status_message, ordering_enabled, is_demo").eq("id", session.restaurant_id).maybeSingle(),
    db.from("restaurant_billing").select("country,tax_label,tax_rate,service_rate,delivery_charge").eq("restaurant_id", session.restaurant_id).maybeSingle(),
    guestFor(db, session),
    db.from("restaurant_promos").select("id,code,kind,value,title,description,deal_type,audience,target_item_id,min_order,starts_at,expires_at,deal_price,points_required,active").eq("restaurant_id", session.restaurant_id).eq("active", true).in("audience", ["all", "loyalty"]).order("created_at", { ascending: false }),
  ]);
  const draft = drafts?.[0];
  const cart = draft?.order_items ?? [];
  const defaultPrep = Number(restaurant?.default_prep_minutes ?? 15);
  const orderingEnabled = await effectiveOrdering(
    restaurant ?? { ordering_enabled: false, is_demo: false },
    demoOrderingOn,
    hasFeatureFor(db, session.restaurant_id),
    session.created_at,
  );


  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const orders = (submittedRaw ?? []) as any[];
  const menuItemIds = [
    ...new Set(orders.flatMap((o) => (o.order_items ?? []).map((l: { menu_item_id: string | null }) => l.menu_item_id))),
  ].filter(Boolean);
  const prepById = new Map<string, number>();
  if (menuItemIds.length) {
    const { data: prep } = await db.from("menu_items").select("id, prep_minutes").in("id", menuItemIds);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (prep ?? []).forEach((p: any) => {
      if (p.prep_minutes) prepById.set(p.id, Number(p.prep_minutes));
    });
  }

  const submitted = orders.map((o) => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const lines = (o.order_items ?? []) as any[];
    const allDone = lines.length > 0 && lines.every((l) => l.status === "served");
    const allReady = lines.length > 0 && lines.every((l) => l.status === "ready" || l.status === "served");
    const prepMinutes = Math.max(defaultPrep, ...lines.map((l) => prepById.get(l.menu_item_id) ?? 0));
    const readyBy = new Date(new Date(o.submitted_at).getTime() + prepMinutes * 60000);
    const minutesLeft = Math.max(0, Math.round((readyBy.getTime() - Date.now()) / 60000));
    const waiting = o.approval_status === "pending" || o.approval_status === "unavailable";
    return {
      ...o,
      prepMinutes,
      readyBy: readyBy.toISOString(),
      minutesLeft: waiting || allReady || allDone ? null : minutesLeft,
      allReady,
      allDone,
    };
  });

  let waiterName: string | null = null;
  if (session.waiter_id) {
    const { data: waiter } = await db.from("staff_users").select("email").eq("id", session.waiter_id).maybeSingle();
    waiterName = waiter?.email ? (String(waiter.email).split("@")[0] ?? null) : null;
  }

  return {
    sessionId: session.id as string,
    sessionToken: session.token as string,
    sessionClosed: false,
    orderingEnabled,
    isDemo: restaurant?.is_demo === true,
    billing: billing ?? defaultBilling,
    draftOrderId: (draft?.id ?? null) as string | null,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    cart: (cart ?? []) as any[],
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    submitted: submitted as any[],
    restaurantNote: (restaurant?.guest_status_message ?? null) as string | null,
    waiterName,
    waiterCalledAt: (session.waiter_called_at ?? null) as string | null,
    guest,
    promos: (promos ?? []).filter((o: any) => offerIsLive(o)).map((o: any) => o.audience === "loyalty" ? { ...o, code: "" } : o),
    preferences: {
      partySize: (session.party_size ?? null) as number | null,
      appetite: (session.appetite ?? null) as string | null,
      allergies: (session.allergies ?? []) as string[],
      dietPreferences: (session.diet_preferences ?? []) as string[],
    },
  };
}



export const getOrderingContext = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const existingSession = data.sessionToken ? await boundSession(db, data, restaurant, table, true) : null;
    const canOrder = await effectiveOrdering(
      restaurant,
      data.demoOrderingOn,
      hasFeatureFor(db, restaurant.id),
      existingSession?.created_at ?? null,
    );
    const session = existingSession ?? (canOrder
      ? await ensureSession(db, restaurant.id, branch.id, table.id, guestDemoVisit(restaurant.is_demo, data.visitId))
      : null);

    const [
      { data: categories },
      { data: items },
      { data: variants },
      { data: specials },
      { data: pairings },
      { data: stats },
      { data: offers },
      { data: promos },
    ] = await Promise.all([
      db.from("menu_categories").select("*").eq("restaurant_id", restaurant.id).order("sort_order"),
      db.from("menu_items").select("*").eq("restaurant_id", restaurant.id).eq("is_active", true).order("sort_order"),
      db.from("menu_item_variants").select("*").eq("restaurant_id", restaurant.id).order("sort_order"),
      db.from("daily_specials").select("*").eq("restaurant_id", restaurant.id),
      db.from("pairing_rules").select("*").eq("restaurant_id", restaurant.id),
      db.from("pairing_stats").select("*").eq("restaurant_id", restaurant.id).order("co_orders", { ascending: false }),
      db
        .from("restaurant_offers")
        .select("*")
        .eq("restaurant_id", restaurant.id)
        .eq("is_active", true)
        .order("sort_order"),
      db.from("restaurant_promos").select("id,code,kind,value,title,description,deal_type,audience,target_item_id,min_order,starts_at,expires_at,deal_price,points_required,active").eq("restaurant_id", restaurant.id).eq("active", true).in("audience", ["all", "loyalty"]).order("created_at", { ascending: false }),
    ]);

    return {
      restaurant,
      orderingEnabled: canOrder,
      isDemo: restaurant.is_demo === true,
      effectiveOrdering: canOrder,
      branch,
      table,
      categories: categories ?? [],
      items: items ?? [],
      variants: variants ?? [],
      specials: specials ?? [],
      pairings: pairings ?? [],
      learnedPairings: stats ?? [],
      offers: offers ?? [],
      // Code-only offers are never listed to guests; expired/not-started ones are hidden.
      promos: (promos ?? []).filter((o: any) => offerIsLive(o)).map((o: any) => (o.audience === "loyalty" ? { ...o, code: "" } : o)),
      loyaltyRule: { earnPerAed: Number(restaurant.loyalty_points_per_currency ?? 1), redeemPoints: Number(restaurant.loyalty_redeem_points ?? 100), redeemValue: Number(restaurant.loyalty_redeem_value ?? 10) },
      state: session ? await sessionState(db, session, data.demoOrderingOn) : { ...emptyGuestVisit("", ""), sessionClosed: false },
    };
  });

export const getSessionState = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table, true);
    return sessionState(db, session, data.demoOrderingOn);
  });

export const savePreferences = createServerFn({ method: "POST" })
  .inputValidator(
    (d: Ctx & {
      partySize: number | null;
      appetite: string | null;
      allergies: string[];
      dietPreferences: string[];
    }) => d,
  )
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table);
    await db
      .from("table_sessions")
      .update({
        party_size: data.partySize,
        appetite: data.appetite,
        allergies: data.allergies ?? [],
        diet_preferences: data.dietPreferences ?? [],
      })
      .eq("id", session.id);
    const { data: fresh } = await db.from("table_sessions").select("*").eq("id", session.id).maybeSingle();
    return sessionState(db, fresh ?? session, data.demoOrderingOn);
  });

/** A guest at an open table asks for a waiter; repeat taps keep the first call time. */
export const callWaiter = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table);
    await requireOrdering(restaurant, data.demoOrderingOn, hasFeatureFor(db, restaurant.id), session.created_at);
    const { error } = await db.from("table_sessions").update({ waiter_called_at: new Date().toISOString() })
      .eq("id", session.id).eq("status", "active").is("waiter_called_at", null);
    if (error) throw error;
    const { data: fresh } = await db.from("table_sessions").select("waiter_called_at").eq("id", session.id).maybeSingle();
    return { waiterCalledAt: (fresh?.waiter_called_at ?? null) as string | null };
  });

async function cartState(db: any, draft: any) {
  const { data, error } = await db.from("order_items").select("*").eq("order_id", draft.id).order("created_at");
  if (error) throw error;
  return { cart: data ?? [], draftOrderId: draft.id as string };
}

export const addToCart = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { menuItemId: string; variantId?: string | null }) => d)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table);
    await requireOrdering(restaurant, data.demoOrderingOn, hasFeatureFor(db, restaurant.id), session.created_at);
    const draft = await ensureDraftOrder(db, session);

    const { data: item } = await db.from("menu_items").select("*").eq("id", data.menuItemId).maybeSingle();
    if (!item) throw new Error("Item not available");
    validateOrderSelection(restaurant.id, item);
    let variant = null;
    if (data.variantId) {
      const { data: v } = await db.from("menu_item_variants").select("*").eq("id", data.variantId).maybeSingle();
      validateOrderSelection(restaurant.id, item, data.variantId, v);
      variant = v;
    }
    const price = variant ? Number(variant.price) : Number(item.base_price);

    let existingQuery = db.from("order_items").select("*").eq("order_id", draft.id).eq("menu_item_id", item.id);
    existingQuery = variant?.variant_name
      ? existingQuery.eq("variant_name", variant.variant_name)
      : existingQuery.is("variant_name", null);
    const { data: existing } = await existingQuery.maybeSingle();

    if (existing) {
      const { error } = await db.from("order_items").update({ quantity: existing.quantity + 1 }).eq("id", existing.id);
      if (error) throw error;
    } else {
      const { error } = await db.from("order_items").insert({
        restaurant_id: restaurant.id,
        order_id: draft.id,
        menu_item_id: item.id,
        variant_id: variant?.id ?? null,
        item_name: item.name,
        variant_name: variant?.variant_name ?? null,
        unit_price: price,
        quantity: 1,
      });
      if (error) throw error;
    }
    return cartState(db, draft);
  });

export const setCartQuantity = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { orderItemId: string; quantity: number }) => ({ ...ctxValidator(d), orderItemId: d.orderItemId, quantity: cartQuantity.parse(d.quantity) }))
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table);
    if (data.quantity > 0) await requireOrdering(restaurant, data.demoOrderingOn, hasFeatureFor(db, restaurant.id), session.created_at);
    const draft = await ensureDraftOrder(db, session);
    if (data.quantity <= 0) {
      const { error } = await db.from("order_items").delete().eq("id", data.orderItemId).eq("order_id", draft.id);
      if (error) throw error;
    } else {
      const { error } = await db
        .from("order_items")
        .update({ quantity: data.quantity })
        .eq("id", data.orderItemId)
        .eq("order_id", draft.id);
      if (error) throw error;
    }
    return cartState(db, draft);
  });

export const resetCart = createServerFn({ method: "POST" })
  .inputValidator(ctxValidator)
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table);
    const draft = await ensureDraftOrder(db, session);
    await db.from("order_items").delete().eq("order_id", draft.id);
    return cartState(db, draft);
  });

export const submitOrder = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { reviewedCart: string; promoCode?: string }) => {
    ctxValidator(d);
    if (typeof d.reviewedCart !== "string") throw new Error("Please review your order before confirming");
    return d;
  })
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table);
    await requireOrdering(restaurant, data.demoOrderingOn, hasFeatureFor(db, restaurant.id), session.created_at);
    const draft = await ensureDraftOrder(db, session);
    const { data: cart } = await db
      .from("order_items")
      .select("id, menu_item_id, quantity, unit_price")
      .eq("order_id", draft.id);
    requireReviewedCart(cart ?? [], data.reviewedCart);
    const { error: submissionError } = await db
      .from("orders")
      .update({
        submitted_at: new Date().toISOString(),
        approval_status: "pending",
        promo_code: data.promoCode?.trim().toUpperCase() || null,
      })
      .eq("id", draft.id);
    if (submissionError) throw submissionError;

    await db.from("order_events").insert({
      restaurant_id: restaurant.id,
      order_id: draft.id,
      status: "pending",
      note: "Customer confirmed items; waiting for staff approval",
    });

    const { error: pairingError } = await db.rpc("record_order_pairings", { p_order_id: draft.id });
    if (pairingError) console.error("Order pairing statistics unavailable", pairingError.code);

    // Pending orders are not settled spend. Earning awaits the verified,
    // idempotent settlement ledger described in rewards-journey.md.

    return sessionState(db, session, data.demoOrderingOn);
  });

export const previewGuestPromo = createServerFn({method:"POST"}).inputValidator((d:Ctx & {code:string})=>({...ctxValidator(d),code:String(d.code??"").trim().toUpperCase()})).handler(async ({data})=>{
  const db=await getAdmin(); const {restaurant,table}=await resolveTable(db,data); const session=await boundSession(db,data,restaurant,table);
  const {data:row,error}=await db.from("restaurant_promos").select("code,kind,value,deal_type,target_item_id,min_order,audience,active,starts_at,expires_at").eq("restaurant_id",restaurant.id).eq("code",data.code).maybeSingle();
  if(error || !row || !offerIsLive(row as any) || row.audience==="loyalty" || !DISCOUNT_DEALS.includes(row.deal_type)) throw new Error("Promo code is not valid");
  const promo:Promo={code:row.code,kind:row.kind as Promo["kind"],value:Number(row.value),deal_type:row.deal_type,target_item_id:row.target_item_id,min_order:Number(row.min_order)};
  const state=await sessionState(db,session,data.demoOrderingOn);
  const blocker=promoBlocker(promo,state.cart); if(blocker) throw new Error(blocker);
  return {promo,bill:calculateBill(state.cart.reduce((s:number,l:any)=>s+Number(l.unit_price)*l.quantity,0),"billing" in state ? state.billing : defaultBilling,promo,"dine_in",state.cart)};
});

export const requestGuestOtp = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { phone: string }) => {
    if (!d.phone || d.phone.replace(/\D/g, "").length < 7) throw new Error("Enter a valid phone number");
    return d;
  })
  .handler(async ({ data }) => {
    throw new Error("Phone verification is not available yet. Please ask your waiter about membership.");
  });

export const verifyGuestOtp = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { phone: string; code: string; fullName?: string }) => d)
  .handler(async ({ data }) => {
    throw new Error("Phone verification is not available yet. Please ask your waiter about membership.");
  });

export const getDemoTable = createServerFn({ method: "GET" }).handler(async () => {
  const db = await getAdmin();
  const { data: restaurant } = await db
    .from("restaurants")
    .select("id, slug, name")
    .eq("is_demo", true)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  if (!restaurant) return null;
  const { data: table } = await db
    .from("restaurant_tables")
    .select("id, branch_id, table_number, qr_token")
    .eq("restaurant_id", restaurant.id)
    .eq("is_service_station", false)
    .order("table_number")
    .limit(1)
    .maybeSingle();
  if (!table) return null;
  const { data: branch } = await db.from("branches").select("name").eq("id", table.branch_id).maybeSingle();
  const { data: allTables } = await db
    .from("restaurant_tables")
    .select("id, table_number, qr_token")
    .eq("branch_id", table.branch_id).eq("is_service_station", false);
  const tables = (allTables ?? [])
    .map((t) => ({ id: t.id as string, number: t.table_number as string, token: t.qr_token as string }))
    .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
  return {
    tables,
    slug: restaurant.slug as string,
    restaurantName: restaurant.name as string,
    branchId: table.branch_id as string,
    branchName: (branch?.name ?? "") as string,
    tableId: table.id as string,
    tableNumber: table.table_number as string,
    token: table.qr_token as string,
  };
});

export const rateVisit = createServerFn({ method: "POST" })
  .inputValidator((d: Ctx & { rating: number; comment?: string }) => {
    ctxValidator(d);
    const rating = Math.round(Number(d.rating));
    if (!(rating >= 1 && rating <= 5)) throw new Error("Rating must be 1 to 5");
    return { ...d, rating, comment: d.comment?.slice(0, 500) };
  })
  .handler(async ({ data }) => {
    const db = await getAdmin();
    const { restaurant, branch, table } = await resolveTable(db, data);
    const session = await boundSession(db, data, restaurant, table, true);
    requireCompletedVisit(session.status);
    const { error } = await db.from("order_ratings").upsert(
      {
        restaurant_id: restaurant.id,
        branch_id: branch.id,
        table_session_id: session.id,
        rating: data.rating,
        comment: data.comment || null,
      },
      { onConflict: "table_session_id" },
    );
    if (error) throw new Error(error.message);
    return { ok: true };
  });
