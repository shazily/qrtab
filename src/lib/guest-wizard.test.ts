import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeWizard } from "./guest-wizard";

test("disabled wizard stays off", () => assert.equal(normalizeWizard({ enabled: false }).enabled, false));
test("unknown steps dropped, no steps means off", () => {
  assert.deepEqual(normalizeWizard({ steps: ["diet", "hack"] }).steps, ["diet"]);
  assert.equal(normalizeWizard({ steps: [] }).enabled, false);
});
test("blank title falls back to default", () => assert.equal(normalizeWizard({ title: " " }).title, "Let us help you choose"));
