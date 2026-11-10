import { test } from "node:test";
import { strict as assert } from "node:assert";
import { loadingProgress } from "./loading-progress";

test("progress stays at zero until a step finishes", () => {
  assert.equal(loadingProgress(0, 2), 0);
});
test("progress reports half of the two guest setup steps after visit creation", () => {
  assert.equal(loadingProgress(1, 2), 50);
});
test("progress only reaches 100 when all steps finish", () => {
  assert.equal(loadingProgress(2, 2), 100);
  assert.ok(loadingProgress(1, 2) < 100);
});