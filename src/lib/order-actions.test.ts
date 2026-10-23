import { describe, it, expect } from "vitest";
import { isKitchenCancellation, KITCHEN_CANCELLATION_FLASHES, orderActionSchema } from "./order-actions";

describe("order corrections", () => {
  it("allows restoration as a separate decision", () => {
    expect(orderActionSchema.parse({restaurantId:"812f93d4-6ab2-446c-adb7-51769abfa426",orderId:"812f93d4-6ab2-446c-adb7-51769abfa427",decision:"restored"}).decision).toBe("restored");
  });
  it("alerts the kitchen when an accepted order is cancelled", () => {
    expect(isKitchenCancellation({status:"cancelled",previousStatus:"accepted"})).toBe(true);
  });
  it("does not alert the kitchen for a rejected pending order", () => {
    expect(isKitchenCancellation({status:"rejected",previousStatus:"pending"})).toBe(false);
  });
  it("requires exactly three cancellation flashes", () => {
    expect(KITCHEN_CANCELLATION_FLASHES).toBe(3);
  });
});