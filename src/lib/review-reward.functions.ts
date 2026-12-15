import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { reviewRewardInput, readReviewReward, usableChannels, rewardBlocker, issueBlocker, newRewardCode, uaeDayStart, REWARD_CHANNELS } from "./review-reward";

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
  const { data: r, error } = await db.from("restaurants").select("review_reward, google_place_id, social_links").eq("id", restaurantId).maybeSingle();
  if (error || !r) throw new Error("Could not load the review reward");
  const config = readReviewReward(r.review_reward);
  const links = { google: !!String(r.google_place_id ?? "").trim(), instagram: !!String(r.social_links?.["Instagram"] ?? "").trim() };
  let item: { id: string; name: string } | null = null;
  if (config.itemId) {
    const { data } = await db.from("menu_items").select("id,name").eq("id", config.itemId).eq("restaurant_id", restaurantId).eq("is_active", true).maybeSingle();
    item = data ?? null;
  }
  const usable = usableChannels(config, links);
  return { config, links, item, usable, blocker: rewardBlocker(config, usable, !!item) };
}

export const getReviewReward = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.parse(v)).handler(async ({ data, context }) => {
  await requireManager(context.supabase, context.userId, data.restaurantId);
  const [reward, items] = await Promise.all([
    loadReward(context.supabase, data.restaurantId),
    context.supabase.from("menu_items").select("id,name").eq("restaurant_id", data.restaurantId).eq("is_active", true).order("name"),
  ]);
  if (items.error) throw new Error("Could not load dishes");
  return { config: reward.config, links: reward.links, blocker: reward.blocker, items: (items.data ?? []) as { id: string; name: string }[] };
});

export const saveReviewReward = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ config: reviewRewardInput }).parse(v)).handler(async ({ data, context }) => {
  await requireManager(context.supabase, context.userId, data.restaurantId);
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
  let tablesQuery = db.from("restaurant_tables").select("id, table_number, branch_id").eq("restaurant_id", data.restaurantId).eq("is_service_station", false);
  if (data.branchId) tablesQuery = tablesQuery.eq("branch_id", data.branchId);
  const [reward, tables, codes] = await Promise.all([
    loadReward(db, data.restaurantId),
    tablesQuery,
    db.from("reward_codes").select("id, code, channel, reward_title, issued_label, created_at, expires_at, redeemed_at, restaurant_tables(table_number)").eq("restaurant_id", data.restaurantId).gte("created_at", uaeDayStart(new Date())).order("created_at", { ascending: false }).limit(30),
  ]);
  if (tables.error || codes.error) throw new Error("Could not load reward codes");
  const sorted = ((tables.data ?? []) as { id: string; table_number: string; branch_id: string }[]).sort((a, b) => a.table_number.localeCompare(b.table_number, undefined, { numeric: true }));
  return {
    blocker: reward.blocker, title: reward.item?.name ?? null, channels: reward.usable, codeMinutes: reward.config.codeMinutes, maxPerDay: reward.config.maxPerDay,
    tables: sorted.map((t) => ({ id: t.id, number: t.table_number })),
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    codes: ((codes.data ?? []) as any[]).map((c) => ({ id: c.id as string, code: c.code as string, channel: c.channel as string, title: c.reward_title as string, by: c.issued_label as string, createdAt: c.created_at as string, expiresAt: c.expires_at as string, redeemedAt: (c.redeemed_at ?? null) as string | null, table: (c.restaurant_tables?.table_number ?? "—") as string })),
  };
});

export const issueRewardCode = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ tableId: z.string().uuid(), channel: z.enum(REWARD_CHANNELS) }).parse(v)).handler(async ({ data, context }) => {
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
  const now = new Date();
  // One live code per table, so an older unclaimed code stops working as soon as a new one is issued.
  await supabaseAdmin.from("reward_codes").update({ expires_at: now.toISOString() }).eq("table_id", data.tableId).is("redeemed_at", null).gt("expires_at", now.toISOString());
  const code = newRewardCode((below) => crypto.getRandomValues(new Uint32Array(1))[0]! % below);
  const expiresAt = new Date(now.getTime() + reward.config.codeMinutes * 60_000).toISOString();
  const { error } = await supabaseAdmin.from("reward_codes").insert({
    restaurant_id: data.restaurantId, table_id: data.tableId, code, channel: data.channel, menu_item_id: reward.item!.id, reward_title: reward.item!.name,
    issued_by: context.userId, issued_label: (context.claims as { email?: string }).email ?? "Staff", expires_at: expiresAt,
  });
  if (error) throw new Error("Could not create the reward code");
  return { code, expiresAt, table: table.data.table_number as string, title: reward.item!.name };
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
