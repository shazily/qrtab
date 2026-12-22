import { test } from "node:test";
import { strict as assert } from "node:assert";
import { effectiveOrdering, requireOrdering, showOrderingRequest } from "./ordering-mode";

test("free restaurants cannot enable ordering through the demo choice", () => {
  assert.equal(effectiveOrdering({ ordering_enabled: false, is_demo: false }, true), false);
  assert.throws(() => requireOrdering({ ordering_enabled: false, is_demo: false }, true), /ORDERING_DISABLED/);
});
test("premium real restaurants order without a demo toggle", () => {
  assert.equal(effectiveOrdering({ ordering_enabled: true, is_demo: false }), true);
});
test("demo starts view-only and requires explicit full-service entry", () => {
  const restaurant = { ordering_enabled: true, is_demo: true };
  assert.equal(effectiveOrdering(restaurant), false);
  assert.equal(effectiveOrdering(restaurant, true), true);
});
test("turning off the tenant capability blocks new ordering even in full demo mode", () => {
  assert.equal(effectiveOrdering({ ordering_enabled: false, is_demo: true }, true), false);
});
test("the request card shows only for real restaurants on the Digital Menu", () => {
  assert.equal(showOrderingRequest({ ordering_enabled: false, is_demo: false }), true);
  assert.equal(showOrderingRequest({ ordering_enabled: true, is_demo: false }), false);
  assert.equal(showOrderingRequest({ ordering_enabled: false, is_demo: true }), false);
  assert.equal(showOrderingRequest({ ordering_enabled: true, is_demo: true }), false);
});
