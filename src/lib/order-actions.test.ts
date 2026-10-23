import { test } from "node:test";
import assert from "node:assert/strict";
import { isKitchenCancellation, KITCHEN_CANCELLATION_FLASHES, orderActionSchema } from "./order-actions";

test("allows restoration as a separate decision", () => {
    assert.equal(orderActionSchema.parse({restaurantId:"812f93d4-6ab2-446c-adb7-51769abfa426",orderId:"812f93d4-6ab2-446c-adb7-51769abfa427",decision:"restored"}).decision, "restored");
  });
test("alerts the kitchen when an accepted order is cancelled", () => {
    assert.equal(isKitchenCancellation({status:"cancelled",previousStatus:"accepted"}), true);
  });
test("does not alert the kitchen for a rejected pending order", () => {
    assert.equal(isKitchenCancellation({status:"rejected",previousStatus:"pending"}), false);
  });
test("requires exactly three cancellation flashes", () => {
    assert.equal(KITCHEN_CANCELLATION_FLASHES, 3);
  });
