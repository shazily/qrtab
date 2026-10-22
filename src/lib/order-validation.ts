import { z } from "zod";

export const cartQuantity = z.number().int().min(0).max(500);
export const staffOrderSchema = z.object({
  restaurantId: z.string().uuid(), branchId: z.string().uuid(), tableId: z.string().uuid(),
  lines: z.array(z.object({ menuItemId: z.string().uuid(), variantId: z.string().uuid().nullable(), quantity: z.number().int().min(1).max(500) })).min(1).max(100),
});

export function validateOrderSelection(
  restaurantId: string,
  item: { id: string; restaurant_id: string; is_active: boolean } | null | undefined,
  variantId?: string | null,
  variant?: { id: string; restaurant_id: string; menu_item_id: string } | null,
) {
  if (!item || item.restaurant_id !== restaurantId || !item.is_active) throw new Error("Item not available");
  if (variantId && (!variant || variant.id !== variantId || variant.menu_item_id !== item.id || variant.restaurant_id !== restaurantId)) {
    throw new Error("This option is not available for this dish");
  }
}