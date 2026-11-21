import { z } from "zod";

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
  starts_at: z.string().datetime({ offset: true }).nullable().optional(),
  expires_at: z.string().datetime({ offset: true }).nullable().optional(),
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
export const loyaltyInput = z.object({ earnPerAed: z.number().min(0).max(100), redeemPoints: z.number().int().min(1).max(1000000), redeemValue: z.number().min(0).max(100000) });

