import { test } from "node:test";
import { strict as assert } from "node:assert";
import { offerInput, loyaltyInput } from "./promotion-schema";
const offer = { title: "Weekend brunch", deal_type: "buffet", audience: "all", deal_price: 99 };
test("buffet deals can be public with a fixed advertised price", () => {
  assert.equal(offerInput.parse(offer).deal_price, 99);
});
test("loyalty promotion needs a manager-defined points threshold", () => {
  assert.equal(offerInput.safeParse({ ...offer, audience: "loyalty" }).success, false);
  assert.equal(offerInput.parse({ ...offer, audience: "loyalty", points_required: 120 }).points_required, 120);
});
test("dish discount cannot be saved without a target dish", () => {
  assert.equal(offerInput.safeParse({ ...offer, deal_type: "dish_discount", value: 10 }).success, false);
});
test("expiry must be after the promotion start", () => {
  assert.equal(offerInput.safeParse({ ...offer, starts_at: "2026-11-21T12:00:00Z", expires_at: "2026-11-20T12:00:00Z" }).success, false);
});
test("managers can set custom earning and redemption rates", () => {
  assert.deepEqual(loyaltyInput.parse({ earnPerAed: 2 / 10, redeemPoints: 120, redeemValue: 24 }), { earnPerAed: 0.2, redeemPoints: 120, redeemValue: 24 });
});
test("code audience requires a valid code", () => {
  assert.equal(offerInput.safeParse({ ...offer, audience: "code", code: "" }).success, false);
});