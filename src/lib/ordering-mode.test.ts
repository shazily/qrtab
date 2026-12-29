import { test } from "node:test";
import { strict as assert } from "node:assert";
import { effectiveOrdering, requireOrdering, showOrderingRequest } from "./ordering-mode";

const granted = async () => true;
const none = async () => false;
const real = { ordering_enabled: false, is_demo: false };
const demo = { ordering_enabled: false, is_demo: true };

test("restaurants without a grant cannot enable ordering through the demo choice", async () => {
  assert.equal(await effectiveOrdering(real, true, none), false);
  await assert.rejects(requireOrdering(real, true, none), /ORDERING_DISABLED/);
});
test("a grant alone enables ordering for real restaurants", async () => {
  assert.equal(await effectiveOrdering(real, false, granted), true);
});
test("demo starts view-only and requires explicit full-service entry", async () => {
  assert.equal(await effectiveOrdering(demo, false, granted), false);
  assert.equal(await effectiveOrdering(demo, true, granted), true);
});
test("an open table keeps ordering for four hours after a grant ends", async () => {
  const hour = 60 * 60 * 1000;
  const endedAgo = (hours: number) => {
    const end = Date.now() - hours * hour;
    return async (at?: string) => (at ? Date.parse(at) : Date.now()) < end;
  };
  const started = new Date(Date.now() - 6 * hour).toISOString();
  assert.equal(await effectiveOrdering(real, false, endedAgo(1), started), true);
  assert.equal(await effectiveOrdering(real, false, endedAgo(5), started), false);
  assert.equal(await effectiveOrdering(real, false, endedAgo(1)), false);
});
test("the request card shows only for real restaurants on the Digital Menu", () => {
  assert.equal(showOrderingRequest({ ordering_enabled: false, is_demo: false }), true);
  assert.equal(showOrderingRequest({ ordering_enabled: true, is_demo: false }), false);
  assert.equal(showOrderingRequest({ ordering_enabled: false, is_demo: true }), false);
  assert.equal(showOrderingRequest({ ordering_enabled: true, is_demo: true }), false);
});
