import { test } from "node:test";
import assert from "node:assert/strict";
import { diningTables, durationLabel, hasUnfinishedOrders } from "./table-session";

const submitted = { submitted_at: "2026-12-02T20:11:00Z", approval_status: "accepted" };
test("paid closure is blocked until approved dishes are served or cancelled", () => {
  for (const status of ["queued", "preparing", "ready"]) {
    assert.equal(hasUnfinishedOrders([{ ...submitted, order_items: [{ status }] }]), true);
  }
  assert.equal(hasUnfinishedOrders([{ ...submitted, order_items: [{ status: "served" }, { status: "unavailable" }] }]), false);
});
test("pending and delayed submitted orders block paid closure", () => {
  for (const approval_status of ["pending", "delayed"]) {
    assert.equal(hasUnfinishedOrders([{ ...submitted, approval_status }]), true);
  }
});
test("cancelled orders and unfinished guest drafts do not block closure", () => {
  for (const approval_status of ["cancelled", "unavailable", "rejected"]) {
    assert.equal(hasUnfinishedOrders([{ ...submitted, approval_status, order_items: [{ status: "queued" }] }]), false);
  }
  assert.equal(hasUnfinishedOrders([{ submitted_at: null, approval_status: "pending", order_items: [{ status: "queued" }] }]), false);
  assert.equal(hasUnfinishedOrders([]), false);
});
test("internal dispatch stations never count as dining tables", () => {
  assert.deepEqual(diningTables([{ id: "1", is_service_station: false }, { id: "dispatch", is_service_station: true }, { id: "2" }]).map((t) => t.id), ["1", "2"]);
});
test("waiting times use the largest sensible unit", () => {
  assert.equal(durationLabel(12), "12 min");
  assert.equal(durationLabel(60), "1 h");
  assert.equal(durationLabel(125), "2 h 5 min");
  assert.equal(durationLabel(1440), "1 day");
  assert.equal(durationLabel(19689), "13 days");
});
