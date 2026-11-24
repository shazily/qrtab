import { test } from "node:test";
import assert from "node:assert/strict";
import { GOOGLE_SYNC_BATCH, googleSyncDue, googleSyncState, googleSyncKey } from "./google-sync";

test("Google syncing is opt-in, including malformed settings", () => {
  assert.equal(googleSyncState(null).enabled, false);
  assert.equal(googleSyncState({ enabled: "true" }).enabled, false);
  assert.equal(googleSyncState({ enabled: true }).enabled, true);
});
test("paid Google lookups wait 24 hours after the previous attempt", () => {
  const now = Date.parse("2026-11-24T16:54:00Z");
  assert.equal(googleSyncDue("2026-11-23T16:54:01Z", now), false);
  assert.equal(googleSyncDue("2026-11-23T16:54:00Z", now), true);
  assert.equal(googleSyncDue(null, now), true);
});
test("scheduled Google batches are bounded and preferences belong to a listing", () => {
  assert.equal(GOOGLE_SYNC_BATCH, 5);
  assert.notEqual(googleSyncKey("listing-a"), googleSyncKey("listing-b"));
});
