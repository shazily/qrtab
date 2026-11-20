import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const rid = z.object({ restaurantId: z.string().uuid() });
async function manager(db: any, userId: string, restaurantId: string) {
  const { data, error } = await db.rpc("has_restaurant_role", { _uid: userId, _restaurant_id: restaurantId, _role: "manager" });
  if (error || !data) throw new Error("Only restaurant managers can manage promotions");
}
const DEALS = ["bill_discount", "dish_discount", "buffet", "new_dish", "event"] as const;
export const offerInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional().default(""),
  deal_type: z.enum(DEALS),
  audience: z.enum(["all", "code", "loyalty"]),
  code: z.string().trim().max(30).optional().default(""),
  kind: z.enum(["percent", "fixed"]).default("percent"),
  value: z.number().min(0).max(10000).default(0),
  target_item_id: z.string().uuid().nullable().optional(),
  min_order: z.number().min(0).max(100000).default(0),
  starts_at: z.string().nullable().optional(),
  expires_at: z.string().nullable().optional(),
  deal_price: z.number().min(0).max(100000).nullable().optional(),
  points_required: z.number().int().min(1).max(1000000).nullable().optional(),
  active: z.boolean().default(true),
}).superRefine((v, ctx) => {
  const discount = v.deal_type === "bill_discount" || v.deal_type === "dish_discount";
  if (discount && v.value <= 0) ctx.addIssue({ code: "custom", message: "Enter a discount amount" });
  if (discount && v.kind === "percent" && v.value > 100) ctx.addIssue({ code: "custom", message: "Discount cannot exceed 100%" });
  if (v.deal_type === "dish_discount" && !v.target_item_id) ctx.addIssue({ code: "custom", message: "Choose the dish this discount applies to" });
  if (v.audience === "code" && !/^[a-zA-Z0-9_-]{2,30}$/.test(v.code)) ctx.addIssue({ code: "custom", message: "Code-only offers need a code (letters, numbers, - or _)" });
  if (v.audience === "loyalty" && !v.points_required) ctx.addIssue({ code: "custom", message: "Set the points members need" });
  if (v.starts_at && v.expires_at && new Date(v.expires_at) <= new Date(v.starts_at)) ctx.addIssue({ code: "custom", message: "Expiry must be after the start date" });
});
const loyaltyInput = z.object({ earnPerAed: z.number().min(0).max(100), redeemPoints: z.number().int().min(1).max(1000000), redeemValue: z.number().min(0).max(100000) });

export const getPromotions = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.parse(v)).handler(async ({ data, context }) => {
  await manager(context.supabase, context.userId, data.restaurantId);
  const db = context.supabase;
  const [offers, items, r] = await Promise.all([
    db.from("restaurant_promos").select("*").eq("restaurant_id", data.restaurantId).order("created_at", { ascending: false }),
    db.from("menu_items").select("id,name").eq("restaurant_id", data.restaurantId).eq("is_active", true).order("name"),
    db.from("restaurants").select("loyalty_points_per_currency,loyalty_redeem_points,loyalty_redeem_value").eq("id", data.restaurantId).maybeSingle(),
  ]);
  if (offers.error || items.error || r.error) throw new Error("Could not load promotions");
  return {
    offers: offers.data ?? [], items: items.data ?? [],
    loyalty: { earnPerAed: Number(r.data?.loyalty_points_per_currency ?? 1), redeemPoints: Number(r.data?.loyalty_redeem_points ?? 100), redeemValue: Number(r.data?.loyalty_redeem_value ?? 10) },
  };
});

export const saveOfferFn = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ offer: offerInput }).parse(v)).handler(async ({ data, context }) => {
  await manager(context.supabase, context.userId, data.restaurantId);
  const o = data.offer;
  const discount = o.deal_type === "bill_discount" || o.deal_type === "dish_discount";
  // Every row needs a unique code; public and showcase offers get a stable generated one.
  const code = (o.audience === "code" && o.code ? o.code : o.code || `${o.title.replace(/[^a-z0-9]/gi, "").slice(0, 16) || "OFFER"}-${Math.random().toString(36).slice(2, 6)}`).toUpperCase();
  const row = {
    restaurant_id: data.restaurantId, title: o.title, description: o.description || null, deal_type: o.deal_type, audience: o.audience, code,
    kind: o.kind, value: discount ? o.value : 0, target_item_id: o.target_item_id || null, min_order: discount ? o.min_order : 0,
    starts_at: o.starts_at || null, expires_at: o.expires_at || null, deal_price: o.deal_price ?? null,
    points_required: o.audience === "loyalty" ? o.points_required ?? null : null, active: o.active,
  };
  const q = o.id ? context.supabase.from("restaurant_promos").update(row).eq("id", o.id).eq("restaurant_id", data.restaurantId) : context.supabase.from("restaurant_promos").insert(row);
  const { error } = await q;
  if (error) throw new Error(error.code === "23505" ? "That code is already used by another offer" : error.message);
  return { ok: true };
});

export const toggleOfferFn = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ id: z.string().uuid(), active: z.boolean() }).parse(v)).handler(async ({ data, context }) => {
  await manager(context.supabase, context.userId, data.restaurantId);
  const { error } = await context.supabase.from("restaurant_promos").update({ active: data.active }).eq("id", data.id).eq("restaurant_id", data.restaurantId);
  if (error) throw new Error(error.message);
  return { ok: true };
});

export const deleteOfferFn = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ id: z.string().uuid() }).parse(v)).handler(async ({ data, context }) => {
  await manager(context.supabase, context.userId, data.restaurantId);
  const { error } = await context.supabase.from("restaurant_promos").delete().eq("id", data.id).eq("restaurant_id", data.restaurantId);
  if (error) throw new Error(error.message);
  return { ok: true };
});

export const saveLoyaltyRules = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((v) => rid.extend({ loyalty: loyaltyInput }).parse(v)).handler(async ({ data, context }) => {
  await manager(context.supabase, context.userId, data.restaurantId);
  const { error } = await context.supabase.from("restaurants").update({ loyalty_points_per_currency: data.loyalty.earnPerAed, loyalty_redeem_points: data.loyalty.redeemPoints, loyalty_redeem_value: data.loyalty.redeemValue }).eq("id", data.restaurantId);
  if (error) throw new Error(error.message);
  return { ok: true };
});
