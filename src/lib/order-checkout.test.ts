import { test } from "node:test";
import { strict as assert } from "node:assert";
import { optionalCourse, requireReviewedCart, reviewedCartKey } from "./order-checkout";
const lines = [{ id: "line-1", menu_item_id: "dish-1", quantity: 2, unit_price: 2.5 }];
test("customer must review the exact current cart before submitting", () => {
  assert.doesNotThrow(() => requireReviewedCart(lines, reviewedCartKey(lines)));
  assert.throws(() => requireReviewedCart([{ id: "line-1", menu_item_id: "dish-1", quantity: 3, unit_price: 2.5 }], reviewedCartKey(lines)), /order changed/);
  assert.throws(() => requireReviewedCart(lines, ""), /order changed/);
});
test("missing drinks, desserts and coffee can be identified without classifying main dishes", () => {
  assert.equal(optionalCourse({ name: "Fresh Lassi" }), "drink");
  assert.equal(optionalCourse({ name: "Rabri" }), "dessert");
  assert.equal(optionalCourse({ name: "Cappuccino" }), "coffee");
  assert.equal(optionalCourse({ name: "Chicken Boti" }), null);
});