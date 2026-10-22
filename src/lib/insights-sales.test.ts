import { expect, test } from "bun:test";
import { countableSalesLines } from "./insights-sales";

test("cancelled dishes do not inflate revenue in a partially fulfilled order", () => {
  const lines = countableSalesLines([
    { status: "served", quantity: 1, unit_price: 20 },
    { status: "cancelled", quantity: 1, unit_price: 40 },
    { status: "unavailable", quantity: 1, unit_price: 100 },
  ]);
  expect(lines.reduce((sum, line) => sum + line.quantity * line.unit_price, 0)).toBe(20);
  expect(lines.reduce((sum, line) => sum + line.quantity, 0)).toBe(1);
});