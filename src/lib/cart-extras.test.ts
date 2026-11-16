import { test } from "node:test";
import assert from "node:assert";
import { rankCartExtras } from "./order-checkout";
const drinks = [{ id: "cola", name: "Cola", price: 6 }, { id: "lassi", name: "Sweet Lassi", price: 12 }, { id: "tea", name: "Tea", price: 5 }];
test("spicy cart puts a cooling drink first", () => {
  assert.equal(rankCartExtras(drinks, [{ id: "k", name: "Chicken Karahi", price: 40 }])[0]?.id, "lassi");
});
test("co-ordered dish outranks spice rule", () => {
  const r = rankCartExtras(drinks, [{ id: "k", name: "Chicken Karahi", price: 40 }], [{ item_a: "k", item_b: "tea", co_orders: 3 }]);
  assert.equal(r[0]?.id, "tea");
});
test("never suggests items already in cart and respects limit", () => {
  const r = rankCartExtras(drinks, [{ id: "cola", name: "Cola" }], [], 2);
  assert.equal(r.length, 2); assert.ok(!r.some((i) => i.id === "cola"));
});
