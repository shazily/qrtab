import { test } from "node:test";
import assert from "node:assert/strict";
import { countableSalesLines } from "./insights-sales";

test("cancelled dishes do not inflate revenue in a partially fulfilled order", () => {
  const lines = countableSalesLines([
    { status: "served", quantity: 1, unit_price: 20 },
    { status: "cancelled", quantity: 1, unit_price: 40 },
    { status: "unavailable", quantity: 1, unit_price: 100 },
  ]);
  assert.equal(lines.reduce((sum, line) => sum + line.quantity * line.unit_price, 0), 20);
  assert.equal(lines.reduce((sum, line) => sum + line.quantity, 0), 1);
});