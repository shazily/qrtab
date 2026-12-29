import { test } from "node:test";
import assert from "node:assert/strict";
import { analyticsPage, validMeasurementId } from "./google-analytics";

test("analytics counts public pages only, without table tokens or private routes", () => {
  assert.equal(analyticsPage("/"), "https://qrtab.dufoodie.ae/");
  assert.equal(analyticsPage("/r/daily-restaurant"), "https://qrtab.dufoodie.ae/r/daily-restaurant");
  for (const path of ["/order/cafe/branch/table", "/admin/restaurant/setup", "/auth", "/analytics/restaurant", "/setup", "/r/cafe?token=private", "/r/cafe#private"]) {
    assert.equal(analyticsPage(path), null);
  }
});

test("analytics accepts only a complete public measurement ID", () => {
  assert.equal(validMeasurementId("G-ABCDEFGHIJ"), "G-ABCDEFGHIJ");
  for (const value of [undefined, "G-JV1", "private-key", "G-ABCDEFGHIJ<script>"]) assert.equal(validMeasurementId(value), null);
});