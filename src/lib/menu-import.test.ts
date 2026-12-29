import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { normalizeMenu, parsePrice } from "./menu-import";

describe("parsePrice", () => {
  it("reads common menu notations", () => {
    assert.equal(parsePrice("AED 25"), 25);
    assert.equal(parsePrice("25/-"), 25);
    assert.equal(parsePrice("12.50 Dhs"), 12.5);
    assert.equal(parsePrice("1,250"), 1250);
  });
  it("returns null for market price or blanks", () => {
    assert.equal(parsePrice("M.P."), null);
    assert.equal(parsePrice(""), null);
  });
  it("does not silently treat printed 8/10/12 options as a single AED 8 price", () => {
    assert.equal(parsePrice("8/10/12"), null);
    assert.equal(parsePrice("2/5"), null);
  });
});

describe("normalizeMenu", () => {
  const m = normalizeMenu({ categories: [
    { name: "Curries", items: [{ name: "Nihari", price_text: null }] },
    { name: "curries ", items: [{ name: "Karahi", variants: [{ name: "Half", price_text: "18" }, { name: "Full", price_text: "32" }] }] },
    { name: "Empty", items: [] },
  ] });
  it("merges categories split across pages and drops empty ones", () => {
    assert.deepEqual(m.categories.map((c) => c.name), ["Curries"]);
    assert.deepEqual(m.categories[0]?.items.map((i) => i.name), ["Nihari", "Karahi"]);
  });
  it("uses the cheapest variant as base price and flags missing prices", () => {
    assert.equal(m.categories[0]?.items[1]?.price, 18);
    assert.equal(m.categories[0]?.items[0]?.needs_review, true);
  });
  it("defaults currency to AED", () => assert.equal(m.currency, "AED"));
  it("preserves all three dessert prices when explicit options are extracted", () => {
    const menu = normalizeMenu({ categories: [{ name: "Dessert", items: [{ name: "ICE CREAM / KULFI", price_text: "8/10/12", uncertain: true,
      variants: [{ name: "Option 1", price_text: "8" }, { name: "Option 2", price_text: "10" }, { name: "Option 3", price_text: "12" }] }] }] });
    const dish = menu.categories[0]?.items[0];
    assert.equal(dish?.price, 8);
    assert.deepEqual(dish?.variants.map((v) => v.price), [8, 10, 12]);
    assert.equal(dish?.needs_review, true);
  });
  it("flags unlabelled price lists for review rather than discarding prices", () => {
    const menu = normalizeMenu({ categories: [{ name: "Dessert", items: [{ name: "ICE CREAM / KULFI", price_text: "8/10/12" }] }] });
    const dish = menu.categories[0]?.items[0];
    assert.equal(dish?.price, null);
    assert.equal(dish?.needs_review, true);
    assert.ok(dish?.review_reason?.includes("8/10/12"));
  });
  it("preserves nine printed rows even when placeholder names and prices repeat", () => {
    const menu = normalizeMenu({ categories: ["Burger", "Pizza", "Pasta"].map((name) => ({
      name, items: Array.from({ length: 3 }, () => ({ name: "FOOD NAME", price_text: "7.49" })),
    })) });
    assert.equal(menu.categories.reduce((n, c) => n + c.items.length, 0), 9);
    assert.deepEqual(menu.categories.map((c) => c.items.length), [3, 3, 3]);
  });
});

import { canRetryScan, mergeMenus, planPdfBatches, stopsScanQueue } from "./menu-import";

describe("smaller-batch scanning", () => {
  it("cuts a long PDF into two-page parts covering every page once", () => {
    assert.deepEqual(planPdfBatches(5, 20), [[1, 2], [3, 4], [5, 5]]);
    assert.deepEqual(planPdfBatches(1, 20), [[1, 1]]);
    assert.deepEqual(planPdfBatches(0, 20), []);
  });
  it("grows parts instead of dropping pages when a PDF exceeds the part budget", () => {
    const parts = planPdfBatches(50, 10);
    assert.equal(parts.length, 10);
    assert.deepEqual(parts[0], [1, 5]);
    assert.deepEqual(parts.at(-1), [46, 50]);
  });
  it("keeps every read part and joins a category continued on a later part", () => {
    const a = normalizeMenu({ restaurant_name: null, currency: "AED", categories: [{ name: "Grills", items: [{ name: "Kebab", price_text: "30" }] }] });
    const b = normalizeMenu({ restaurant_name: "Zaatar House", categories: [{ name: "GRILLS", items: [{ name: "Kebab", price_text: "30" }] }, { name: "Drinks", items: [{ name: "Tea", price_text: "5" }] }] });
    const merged = mergeMenus([a, b]);
    assert.deepEqual(merged.categories.map((c) => c.name), ["Grills", "Drinks"]);
    assert.deepEqual(merged.categories[0]?.items.map((i) => i.name), ["Kebab", "Kebab"]);
    assert.equal(merged.restaurant_name, "Zaatar House");
    assert.equal(a.categories[0]?.items.length, 1);
  });
  it("pauses remaining parts only when they would fail the same way, and retries only what can succeed", () => {
    assert.equal(stopsScanQueue("busy"), true);
    assert.equal(stopsScanQueue("limit"), true);
    assert.equal(stopsScanQueue("temporary"), false);
    assert.equal(stopsScanQueue("files"), false);
    assert.equal(canRetryScan("temporary"), true);
    assert.equal(canRetryScan("empty"), false);
  });
});
