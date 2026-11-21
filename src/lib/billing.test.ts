import { test } from "node:test";
import { strict as assert } from "node:assert";
import { calculateBill, defaultBilling, billingSchema } from "./billing";
test("UAE bill adds 5% VAT once to subtotal without changing individual prices", () => {
  const b = calculateBill(100); assert.equal(b.subtotal, 100); assert.equal(b.tax, 5); assert.equal(b.total, 105);
});
test("promo discount precedes bill-level VAT and final amount", () => {
  const b = calculateBill(100, defaultBilling, { code: "SAVE10", kind: "percent", value: 10 });
  assert.equal(b.discount, 10); assert.equal(b.tax, 4.5); assert.equal(b.total, 94.5);
});
test("delivery charges only apply to delivery orders and service is configurable", () => {
  const settings = { ...defaultBilling, service_rate: 10, delivery_charge: 10 };
  assert.equal(calculateBill(100, settings).delivery, 0);
  const b = calculateBill(100, settings, null, "delivery"); assert.equal(b.service, 10); assert.equal(b.tax, 6); assert.equal(b.total, 126);
});
test("UAE VAT cannot be disabled through accounting settings", () => {
  assert.equal(billingSchema.safeParse({ ...defaultBilling, tax_rate: 0 }).success, false);
});
test("fixed discounts never produce a negative bill", () => { assert.equal(calculateBill(40, defaultBilling, {code:"FREE",kind:"fixed",value:100}).total, 0); });test("minimum order blocks a promo until the subtotal reaches it", () => {
  const p = { code: "BIG", kind: "percent" as const, value: 10, min_order: 100 };
  assert.equal(calculateBill(80, defaultBilling, p, "dine_in", [{ unit_price: 80, quantity: 1 }]).discount, 0);
  assert.equal(calculateBill(120, defaultBilling, p, "dine_in", [{ unit_price: 120, quantity: 1 }]).discount, 12);
});
test("dish discount only reduces the promoted dish lines", () => {
  const p = { code: "NIHARI", kind: "fixed" as const, value: 5, deal_type: "dish_discount", target_item_id: "d1" };
  const lines = [{ menu_item_id: "d1", unit_price: 30, quantity: 2 }, { menu_item_id: "d2", unit_price: 50, quantity: 1 }];
  const b = calculateBill(110, defaultBilling, p, "dine_in", lines); assert.equal(b.discount, 10); assert.equal(b.tax, 5); assert.equal(b.total, 105);
  const unrelated = lines[1];
  assert.ok(unrelated);
  assert.equal(calculateBill(50, defaultBilling, p, "dine_in", [unrelated]).discount, 0);
});
test("expired or not-yet-started offers are not live", async () => {
  const { offerIsLive } = await import("./billing");
  const now = new Date("2026-11-19T12:00:00Z");
  assert.equal(offerIsLive({ active: true, starts_at: null, expires_at: "2026-11-18T00:00:00Z" }, now), false);
  assert.equal(offerIsLive({ active: true, starts_at: "2026-11-20T00:00:00Z", expires_at: null }, now), false);
  assert.equal(offerIsLive({ active: true, starts_at: null, expires_at: null }, now), true);
});
