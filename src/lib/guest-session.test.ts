import { test } from "node:test";
import { strict as assert } from "node:assert";
import { emptyGuestVisit, guestDemoVisit, requireActiveGuestSession, guestMemberForTable } from "./guest-session";

test("paid and closed visits expose no previous orders, cart or guest identity", () => {
  const state = emptyGuestVisit("paid-visit", "old-capability");
  assert.deepEqual(state.submitted, []);
  assert.deepEqual(state.cart, []);
  assert.equal(state.guest, null);
  assert.equal(state.sessionClosed, true);
});
test("a shared table does not expose its linked member's points or phone", () => {
  assert.equal(guestMemberForTable({ guest_profile_id: "existing-member" }), null);
});
test("closed visits cannot modify the next customer's order", () => {
  assert.throws(() => requireActiveGuestSession({ status: "closed" }), /visit has ended/);
  assert.doesNotThrow(() => requireActiveGuestSession({ status: "active" }));
});
test("new demo visits have distinct identities and real tables never use demo isolation", () => {
  const first = "b2b4be9e-4626-4ae1-a001-3734426a4111";
  const next = "b2b4be9e-4626-4ae1-a001-3734426a4222";
  assert.notEqual(guestDemoVisit(true, first), guestDemoVisit(true, next));
  assert.equal(guestDemoVisit(false, first), null);
  assert.throws(() => guestDemoVisit(true), /fresh visit/);
});