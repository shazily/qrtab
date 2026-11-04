import { test } from "node:test";
import { strict as assert } from "node:assert";
import { guestOrderNumber } from "./guest-order";

test("guest order numbers show the restaurant's own order reference", () => {
  assert.equal(guestOrderNumber({ order_number: "2DCC10", id: "9f1cabcd-1234" }), "2DCC10");
});
test("orders without a printed reference fall back to the first six id characters", () => {
  assert.equal(guestOrderNumber({ order_number: null, id: "9f1cabcd-1234" }), "9F1CAB");
});
test("a missing order still renders a readable placeholder", () => {
  assert.equal(guestOrderNumber(null), "—");
  assert.equal(guestOrderNumber({ order_number: "  ", id: "" }), "—");
});
