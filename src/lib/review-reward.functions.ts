import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { reviewRewardInput, readReviewReward, usableChannels, rewardBlocker, issueBlocker, newRewardCode, uaeDayStart, REWARD_CHANNELS, menuEventInput, guestCtxInput, channelUrl, issuedRewardInput, claimedRewardInput, rewardReceiptInput } from "./review-reward";
import { assertNotDemo } from "./demo-guard";

const rid = z.object({ restaurantId: z.string().uuid() });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Db = any;

async function requireManager(db: Db, userId: string, restaurantId: string) {
  const { data, error } = await db.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: restaurantId, _role: "manager" });
  if (error || !data) throw new Error("Only restaurant managers can do this");
}
async function requireStaff(db: Db, userId: string, restaurantId: string) {
  const { data, error } = await db.rpc("is_restaurant_staff", { _uid: userId, _restaurant_id: restaurantId });
  if (error || !data) throw new Error("Only this restaurant's team can do this");
}

/** Everything the reward rules need, read as the signed-in staff member. */
async function loadReward(db: Db, restaurantId: string) {
  const { data: r, error } = await db.from("restaurants").select("review_reward, google_place_id, google_listing_url, social_links").eq("id", restaurantId).maybeSingle();
  if (error || !r) throw new Error("Could not load the review reward");
  const config = readReviewReward(r.review_reward);
  const urls = { google: channelUrl("google", r.google_place_id, null, r.google_listing_url), instagram: channelUrl("instagram", null, r.social_links?.["Instagram"]) };
  const links = { google: !!urls.google, instagram: !!urls.instagram };
  let item: { id: string; name: string } | null = null;
  if (config.itemId) {
    const { data } = await db.from("menu_items").select("id,name").eq("id", config.itemId).eq("restaurant_id", restaurantId).eq("is_active", true).maybeSingle();
    item = data ?? null;
  }
  const usable = usableChannels(config, links);
  return { config, links, urls, item, usable, blocker: rewardBlocker(config, usable, !!item) };
}

export const getReviewReward = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.parse(v)).handler(async ({ data, context }) => {
  await requireManager(context.supabase, context.userId, data.restaurantId);
  const [reward, items] = await Promise.all([
    loadReward(context.supabase, data.restaurantId),
    context.supabase.from("menu_items").select("id,name").eq("restaurant_id", data.restaurantId).eq("is_active", true).order("name").limit(1000),
  ]);
  if (items.error) throw new Error("Could not load dishes");
  return { config: reward.config, links: reward.links, blocker: reward.blocker, items: (items.data ?? []) as { id: string; name: string }[] };
});

export const saveReviewReward = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, assertNotDemo]).inputValidator((v) => rid.extend({ config: reviewRewardInput }).parse(v)).handler(async ({ data, context }) => {
  await requireManager(context.supabase, context.userId, data.restaurantId);
  if (data.config.channels.includes("google")) throw new Error("Google reviews must stay separate from rewards.");
  const config = { ...data.config, channels: [...new Set(data.config.channels)] };
  if (config.itemId) {
    const { data: item } = await context.supabase.from("menu_items").select("id").eq("id", config.itemId).eq("restaurant_id", data.restaurantId).eq("is_active", true).maybeSingle();
    if (!item) throw new Error("Choose an available dish from this restaurant");
  }
  if (config.enabled && !config.itemId) throw new Error("Choose the free dish before switching the reward on");
  if (config.enabled && !config.channels.length) throw new Error("Choose at least one place guests can post");
  const { error } = await context.supabase.from("restaurants").update({ review_reward: config }).eq("id", data.restaurantId);
  if (error) throw new Error("Could not save the review reward");
  return { ok: true };
});

export const getRewardDesk = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ branchId: z.string().uuid().optional() }).parse(v)).handler(async ({ data, context }) => {
  const db = context.supabase;
  await requireStaff(db, context.userId, data.restaurantId);
  let tablesQuery = db.from("restaurant_tables").select("id, table_number, branch_id").eq("restaurant_id", data.restaurantId).eq("is_service_station", false).order("table_number").limit(1000);
  if (data.branchId) tablesQuery = tablesQuery.eq("branch_id", data.branchId);
  const [reward, tables, today, codes] = await Promise.all([
    loadReward(db, data.restaurantId),
    tablesQuery,
    db.from("reward_codes").select("id", { count: "exact", head: true }).eq("restaurant_id", data.restaurantId).gte("created_at", uaeDayStart(new Date())),
    db.from("reward_codes").select("id, code, channel, reward_title, issued_label, created_at, expires_at, redeemed_at, restaurant_tables(table_number)").eq("restaurant_id", data.restaurantId).gte("created_at", uaeDayStart(new Date())).order("created_at", { ascending: false }).limit(30),
  ]);
  if (tables.error || codes.error || today.error) throw new Error("Could not load reward codes");
  const sorted = ((tables.data ?? []) as { id: string; table_number: string; branch_id: string }[]).sort((a, b) => a.table_number.localeCompare(b.table_number, undefined, { numeric: true }));
  return {
    blocker: reward.blocker, title: reward.item?.name ?? null, issuedToday: (today.count ?? 0) as number, channels: reward.usable, codeMinutes: reward.config.codeMinutes, maxPerDay: reward.config.maxPerDay,
    tables: sorted.map((t) => ({ id: t.id, number: t.table_number })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    codes: ((codes.data ?? []) as any[]).map((c) => ({ id: c.id as string, code: c.code as string, channel: c.channel as string, title: c.reward_title as string, by: c.issued_label as string, createdAt: c.created_at as string, expiresAt: c.expires_at as string, redeemedAt: (c.redeemed_at ?? null) as string | null, table: (c.restaurant_tables?.table_number ?? "—") as string })),
  };
});

export const issueRewardCode = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth, assertNotDemo]).inputValidator((v) => rid.extend({ tableId: z.string().uuid(), channel: z.enum(REWARD_CHANNELS) }).parse(v)).handler(async ({ data, context }) => {
  const db = context.supabase;
  await requireStaff(db, context.userId, data.restaurantId);
  const [reward, table, today] = await Promise.all([
    loadReward(db, data.restaurantId),
    db.from("restaurant_tables").select("id, table_number").eq("id", data.tableId).eq("restaurant_id", data.restaurantId).eq("is_service_station", false).maybeSingle(),
    db.from("reward_codes").select("id", { count: "exact", head: true }).eq("restaurant_id", data.restaurantId).gte("created_at", uaeDayStart(new Date())),
  ]);
  if (!table.data) throw new Error("Choose a table from this restaurant");
  if (today.error) throw new Error("Could not check today's reward codes");
  const blocker = issueBlocker({ config: reward.config, usable: reward.usable, itemActive: !!reward.item, channel: data.channel, issuedToday: today.count ?? 0 });
  if (blocker) throw new Error(blocker);

  // Writes are server-only: no staff account can insert or alter a code directly.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  // The database rechecks the limit under a restaurant lock and replaces the previous live code atomically.
  for (let attempt = 0; attempt < 8; attempt++) {
    const code = newRewardCode((below) => {
      const values = new Uint32Array(1);
      const ceiling = Math.floor(0x100000000 / below) * below;
      do { crypto.getRandomValues(values); } while ((values[0] ?? ceiling) >= ceiling);
      return (values[0] ?? 0) % below;
    });
    const { data: issued, error } = await supabaseAdmin.rpc("issue_review_reward", {
      _restaurant_id: data.restaurantId, _table_id: data.tableId, _user_id: context.userId,
      _label: (context.claims as { email?: string }).email ?? "Staff", _channel: data.channel, _code: code,
    });
    if (error) throw new Error(error.message.includes("limit") ? "Today's reward code limit is reached." : "Could not create the reward code. Please reload and try again.");
    const result = issuedRewardInput.safeParse(issued);
    if (result.success) return result.data;
    if (!issued || typeof issued !== "object" || !("collision" in issued)) break;
  }
  throw new Error("Could not create a fresh reward code. Please try again.");
});

export const getMenuReach = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ days: z.number().int().min(1).max(365) }).parse(v)).handler(async ({ data, context }) => {
  const db = context.supabase;
  await requireManager(db, context.userId, data.restaurantId);
  const since = new Date(Date.now() - data.days * 86400_000);
  const [stats, codes] = await Promise.all([
    db.from("menu_daily_stats").select("day, kind, ref, count").eq("restaurant_id", data.restaurantId).gte("day", since.toISOString().slice(0, 10)).order("day", { ascending: true }).limit(5000),
    db.from("reward_codes").select("redeemed_at").eq("restaurant_id", data.restaurantId).gte("created_at", since.toISOString()).limit(5000),
  ]);
  if (stats.error || codes.error) throw new Error("Could not load menu reach");
  const rows = (stats.data ?? []) as { day: string; kind: string; ref: string; count: number }[];
  const sum = (kind: string) => rows.filter((r) => r.kind === kind).reduce((t, r) => t + r.count, 0);
  const byRef = (kind: string) => {
    const m = new Map<string, number>();
    for (const r of rows) if (r.kind === kind) m.set(r.ref, (m.get(r.ref) ?? 0) + r.count);
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const topIds = byRef("dish_view").slice(0, 8);
  const names = new Map<string, string>();
  if (topIds.length) {
    const { data: items } = await db.from("menu_items").select("id,name").eq("restaurant_id", data.restaurantId).in("id", topIds.map(([id]) => id));
    for (const i of (items ?? []) as { id: string; name: string }[]) names.set(i.id, i.name);
  }
  const issued = (codes.data ?? []) as { redeemed_at: string | null }[];
  return {
    opens: sum("qr_scan"), dishViews: sum("dish_view"), linkTaps: sum("link_click"),
    daily: rows.filter((r) => r.kind === "qr_scan").map((r) => ({ day: r.day, count: r.count })),
    topDishes: topIds.map(([id, count]) => ({ name: names.get(id) ?? "Removed dish", count })),
    links: byRef("link_click").map(([ref, count]) => ({ ref, count })),
    codesIssued: issued.length, codesClaimed: issued.filter((c) => c.redeemed_at).length,
  };
});

/* ---------- Guest side: no account, the table's QR token is the proof of being at the table ---------- */

async function guestTable(d: z.infer<typeof guestCtxInput>) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const db: Db = supabaseAdmin;
  const { data: r } = await db.from("restaurants").select("id").eq("slug", d.slug).maybeSingle();
  if (!r) throw new Error("Restaurant not found");
  const { data: t } = await db.from("restaurant_tables").select("id, qr_token, is_service_station").eq("id", d.tableId).eq("branch_id", d.branchId).eq("restaurant_id", r.id).maybeSingle();
  if (!t || t.is_service_station || t.qr_token !== d.token) throw new Error("This QR code is no longer valid. Please ask staff for help.");
  return { db, restaurantId: r.id as string };
}

/** What a guest is offered, or null when the reward is off or not fully set up. */
export const getGuestReward = createServerFn({ method: "POST" }).inputValidator((v) => guestCtxInput.parse(v)).handler(async ({ data }) => {
  const { db, restaurantId } = await guestTable(data);
  const reward = await loadReward(db, restaurantId);
  if (reward.blocker || !reward.item) return null;
  return { title: reward.item.name, channels: reward.usable.flatMap((channel) => {
    const url = reward.urls[channel];
    return url ? [{ channel, url }] : [];
  }) };
});

/** Anonymous daily counters only: no guest, device or visit is stored. */
export const recordMenuEvent = createServerFn({ method: "POST" }).inputValidator((v) => guestCtxInput.extend({ event: menuEventInput }).parse(v)).handler(async ({ data }) => {
  const { db, restaurantId } = await guestTable(data);
  const ref = data.event.kind === "qr_scan" ? "" : data.event.ref;
  if (data.event.kind === "dish_view") {
    const { data: item } = await db.from("menu_items").select("id").eq("id", ref).eq("restaurant_id", restaurantId).maybeSingle();
    if (!item) return { ok: false };
  }
  const { error } = await db.rpc("bump_menu_stat", { _restaurant_id: restaurantId, _kind: data.event.kind, _ref: ref });
  if (error) console.error("menu reach counter failed", error.message);
  return { ok: !error };
});

/** One conditional update, so a code can only ever be claimed once, at its own table, before it expires. */
export const redeemRewardCode = createServerFn({ method: "POST" }).inputValidator((v) => guestCtxInput.extend({ code: z.string().regex(/^[0-9]{4}$/) }).parse(v)).handler(async ({ data }) => {
  const { db, restaurantId } = await guestTable(data);
  const { data: receipt, error } = await db.rpc("claim_review_reward", { _restaurant_id: restaurantId, _table_id: data.tableId, _code: data.code });
  if (error) return { ok: false as const, message: "We could not check that code. Please try again." };
  return claimedRewardInput.parse(receipt);
});

// A claimed voucher stays on the guest's phone for one sitting, not for later visits to the same table.
const VOUCHER_SHOWN_MS = 4 * 60 * 60 * 1000;

/** Browser storage holds only the receipt identifier, never trusted reward text. */
export const getClaimedReward = createServerFn({ method: "POST" }).inputValidator((v) => guestCtxInput.extend({ receiptId: z.string().uuid() }).parse(v)).handler(async ({ data }) => {
  const { db, restaurantId } = await guestTable(data);
  const { data: row, error } = await db.from("reward_codes").select("id,reward_title,redeemed_at")
    .eq("id", data.receiptId).eq("restaurant_id", restaurantId).eq("table_id", data.tableId).gte("redeemed_at", new Date(Date.now() - VOUCHER_SHOWN_MS).toISOString()).maybeSingle();
  if (error) throw new Error("Could not verify this voucher. Please try again.");
  if (!row) return null;
  return rewardReceiptInput.parse({ receiptId: row.id, title: row.reward_title, redeemedAt: row.redeemed_at });
});
