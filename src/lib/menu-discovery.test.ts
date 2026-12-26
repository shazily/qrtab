import test from "node:test";
import assert from "node:assert/strict";
import { menuDiscoverySummary, type MenuDiscoveryInput } from "./menu-discovery";

const input: MenuDiscoveryInput = {
  restaurant: { slug: "cafe", name: "Cafe", description: "Lunch", google_listing_url: "https://share.google/cafe" },
  branches: [{ address: "Dubai" }], categories: [{ id: "c", name: "Lunch" }], variants: [],
  items: [
    { id: "1", name: "Soup", category_id: "c", base_price: 20, is_active: true, is_available: true, notes: "Fresh", image_url: "https://example.com/soup.jpg" },
    { id: "2", name: "Rice", category_id: "c", base_price: 15, is_active: true, is_available: false, ingredients: "Rice", image_url: "https://example.com/rice.jpg" },
    { id: "3", name: "Archived", category_id: "c", base_price: 15, is_active: false, is_available: false },
  ],
};

test("visibility counts active dishes only, retaining sold-out dishes", () => {
  const result = menuDiscoverySummary(input);
  assert.equal(result.ready, true);
  assert.equal(result.available, 1);
  assert.equal(result.soldOut, 1);
  assert.deepEqual(result.items.map((item) => item.id), ["1", "2"]);
  assert.deepEqual(result.tips, []);
});

test("no active dishes means Needs dishes, even with archived dishes", () => {
  const result = menuDiscoverySummary({ ...input, items: input.items.map((item) => ({ ...item, is_active: false })) });
  assert.equal(result.ready, false);
  assert.equal(result.available, 0);
  assert.equal(result.soldOut, 0);
});

test("missing-detail tips use saved fields and ignore whitespace and archived dishes", () => {
  const result = menuDiscoverySummary({ ...input, restaurant: { slug: "cafe", name: "Cafe", description: " " }, branches: [{ address: " " }], items: input.items.map((item) => ({ ...item, notes: " ", ingredients: null, image_url: " " })) });
  assert.equal(result.tips.length, 5);
  assert.ok(result.tips.some((tip) => tip.startsWith("2 dishes are missing")));
  assert.ok(result.tips.some((tip) => tip.startsWith("2 dishes don't")));
});

test("either a saved Place ID or Google URL satisfies the listing tip", () => {
  const result = menuDiscoverySummary({ ...input, restaurant: { ...input.restaurant, google_listing_url: null, google_place_id: "ChIJ123" } });
  assert.deepEqual(result.tips, []);
});