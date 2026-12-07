import { test } from "node:test";
import { strict as assert } from "node:assert";
import { guestOrderNumber, orderNumber } from "./guest-order";

test("guest order numbers show the restaurant's own order reference", () => {
  assert.equal(guestOrderNumber({ order_number: "2DCC10", id: "9f1cabcd-1234" }), "2DCC10");
});
test("guest and staff use the same last six non-hyphen id characters", () => {
  const id = "d31209ab-1234-4567-8910-abcdefe932dd";
  assert.equal(orderNumber(id), "E932DD");
  assert.equal(guestOrderNumber({ order_number: null, id }), "E932DD");
  assert.equal(guestOrderNumber({ id: "1234-56" }), "123456");
});
test("a missing order still renders a readable placeholder", () => {
  assert.equal(guestOrderNumber(null), "—");
  assert.equal(guestOrderNumber({ order_number: "  ", id: "" }), "—");
});
