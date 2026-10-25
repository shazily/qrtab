import { test } from "node:test";
import { strict as assert } from "node:assert";
import { money } from "./money";

test("Tandoori Roti retains the supplied AED 2.5 price", () => {
  assert.equal(money(2.5), "AED 2.5");
});
test("Rabri retains the supplied AED 12.5 price", () => {
  assert.equal(money(12.5), "AED 12.5");
});