import { test } from "node:test";
import assert from "node:assert/strict";
import { channelSummary } from "./order-channels";
import { staffOrderSchema } from "./order-validation";

const base = { restaurantId: "812f93d4-6ab2-446c-adb7-51769abfa426", branchId: "0a1a3e1d-b690-43ee-9d47-72ed801a70d4", lines: [{ menuItemId: "0a1a3e1d-b690-43ee-9d47-72ed801a70d4", variantId: null, quantity: 1 }] };
test("delivery platform entry does not require a dine-in table", () => {
  for (const deliveryPlatform of ["talabat", "deliveroo", "careem", "noon", "keeta", "direct"]) assert.equal(staffOrderSchema.safeParse({ ...base, fulfillmentType: "delivery", deliveryPlatform }).success, true);
  assert.equal(staffOrderSchema.safeParse({ ...base, fulfillmentType: "delivery" }).success, false);
  assert.equal(staffOrderSchema.safeParse({ ...base, fulfillmentType: "dine_in" }).success, false);
  assert.equal(staffOrderSchema.safeParse({ ...base, fulfillmentType: "takeaway" }).success, true);
});
test("platform sales exclude cancelled, pending and unavailable dish values", () => {
  const line = { quantity: 2, unit_price: 12.5, status: "served" };
  const rows = channelSummary([
    { fulfillment_type: "delivery", delivery_platform: "talabat", approval_status: "accepted", order_items: [line, { ...line, status: "unavailable" }] },
    { fulfillment_type: "delivery", delivery_platform: "talabat", approval_status: "cancelled", order_items: [line] },
    { fulfillment_type: "delivery", delivery_platform: "talabat", approval_status: "pending", order_items: [line] },
  ]);
  const talabat = rows.find((r) => r.id === "talabat");
  assert.equal(talabat?.orders, 3);
  assert.equal(talabat?.revenue, 25);
  assert.equal(talabat?.aov, 25);
  assert.equal(talabat?.cancelled, 1);
});