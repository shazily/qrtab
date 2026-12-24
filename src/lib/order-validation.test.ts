import { test } from "node:test";
import assert from "node:assert/strict";
import { cartQuantity, staffOrderSchema, validateOrderSelection } from "./order-validation";

const restaurantId = "812f93d4-6ab2-446c-adb7-51769abfa426";
const item = { id: "0a1a3e1d-b690-43ee-9d47-72ed801a70d4", restaurant_id: restaurantId, is_active: true };
test("unavailable dishes cannot be ordered", () => {
  assert.throws(() => validateOrderSelection(restaurantId, { ...item, is_active: false }), /Item not available/);
  assert.doesNotThrow(() => validateOrderSelection(restaurantId, item));
  assert.throws(() => validateOrderSelection(restaurantId, { ...item, is_available: false }), /currently unavailable/);
  assert.doesNotThrow(() => validateOrderSelection(restaurantId, { ...item, is_available: true }));
});
test("dish and variant must belong to the same restaurant and dish", () => {
  assert.throws(() => validateOrderSelection("other", item), /Item not available/);
  assert.throws(() => validateOrderSelection(restaurantId, item, "variant", { id: "variant", restaurant_id: restaurantId, menu_item_id: "other-dish" }), /option/);
  assert.throws(() => validateOrderSelection(restaurantId, item, "missing"), /option/);
});
test("cart quantities are whole nonnegative numbers", () => {
  for (const value of [-1, 0.5, NaN, Infinity]) assert.equal(cartQuantity.safeParse(value).success, false);
  assert.equal(cartQuantity.parse(0), 0);
  assert.equal(cartQuantity.parse(2), 2);
});
test("staff orders reject empty and nonpositive quantities before creation", () => {
  const input = { restaurantId, branchId: item.id, tableId: item.id, lines: [{ menuItemId: item.id, variantId: null, quantity: 1 }] };
  assert.equal(staffOrderSchema.safeParse(input).success, true);
  assert.equal(staffOrderSchema.safeParse({ ...input, lines: [] }).success, false);
  for (const quantity of [0, -1, 1.5]) assert.equal(staffOrderSchema.safeParse({ ...input, lines: [{ ...input.lines[0], quantity }] }).success, false);
});