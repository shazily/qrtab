import { test } from "node:test";
import { strict as assert } from "node:assert";
import { googleDirectionsDestination } from "./google-listing";

test("directions use a valid saved place ID and safely encode the restaurant address", () => {
  const url = new URL(googleDirectionsDestination("ChIJTest123", "Cafe & Grill", "Dubai")!);
  assert.equal(url.searchParams.get("destination_place_id"), "ChIJTest123");
  assert.equal(url.searchParams.get("destination"), "Cafe & Grill, Dubai");
});
test("directions never treat a URL as a place ID and omit unknown destinations", () => {
  const url = new URL(googleDirectionsDestination("https://share.google/example", "Cafe", "Dubai")!);
  assert.equal(url.searchParams.has("destination_place_id"), false);
  assert.equal(googleDirectionsDestination(null, "Cafe", ""), null);
});