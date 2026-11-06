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
test("fixed discounts never produce a negative bill", () => { assert.equal(calculateBill(40, defaultBilling, {code:"FREE",kind:"fixed",value:100}).total, 0); });