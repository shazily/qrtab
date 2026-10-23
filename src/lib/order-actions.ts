import { z } from "zod";

export const orderActionSchema = z.object({
  restaurantId: z.string().uuid(), orderId: z.string().uuid(),
  decision: z.enum(["accepted", "unavailable", "delayed", "restored"]),
  note: z.string().trim().max(1000).optional(),
});
export const orderStatusSchema = z.object({
  restaurantId: z.string().uuid(), orderId: z.string().uuid(),
  status: z.enum(["queued", "preparing", "ready", "served", "cancelled"]),
});
export const KITCHEN_CANCELLATION_FLASHES = 3;
export function isKitchenCancellation(event: { status: string; previousStatus?: string | null }) {
  return event.status === "cancelled" && event.previousStatus === "accepted";
}