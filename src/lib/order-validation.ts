import { z } from "zod";

export const cartQuantity = z.number().int().min(0).max(500);
export const staffOrderSchema = z.object({
  restaurantId: z.string().uuid(), branchId: z.string().uuid(), tableId: z.string().uuid().optional(),
  fulfillmentType: z.enum(["dine_in", "takeaway", "delivery"]).default("dine_in"),
  deliveryPlatform: z.enum(["talabat", "deliveroo", "careem", "noon", "keeta", "direct"]).optional(),
  externalOrderNumber: z.string().trim().min(1).max(80).optional(),
  lines: z.array(z.object({ menuItemId: z.string().uuid(), variantId: z.string().uuid().nullable(), quantity: z.number().int().min(1).max(500) })).min(1).max(100),
}).superRefine((d, ctx) => {
  if (d.fulfillmentType === "dine_in" && !d.tableId) ctx.addIssue({ code: "custom", message: "Choose a table", path: ["tableId"] });
  if (d.fulfillmentType !== "delivery" && d.deliveryPlatform) ctx.addIssue({ code: "custom", message: "Platform requires delivery", path: ["deliveryPlatform"] });
  if (d.fulfillmentType === "delivery" && !d.deliveryPlatform) ctx.addIssue({ code: "custom", message: "Choose a delivery platform", path: ["deliveryPlatform"] });
});

export function validateOrderSelection(
  restaurantId: string,
  item: { id: string; restaurant_id: string; is_active: boolean; is_available?: boolean | null } | null | undefined,
  variantId?: string | null,
  variant?: { id: string; restaurant_id: string; menu_item_id: string } | null,
) {
  if (!item || item.restaurant_id !== restaurantId || !item.is_active) throw new Error("Item not available");
  if (item.is_available === false) throw new Error("This dish is currently unavailable");
  if (variantId && (!variant || variant.id !== variantId || variant.menu_item_id !== item.id || variant.restaurant_id !== restaurantId)) {
    throw new Error("This option is not available for this dish");
  }
}