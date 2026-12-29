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

import { lineEnergy, quietestCut } from "./menu-import";
describe("dense page regions", () => {
  it("cuts at the blank gap nearest the middle, not through a printed row", () => {
    const energy = Array.from({ length: 100 }, (_, i) => (i >= 56 && i <= 60 ? 0 : 50));
    const cut = quietestCut(energy);
    assert.ok(cut >= 57 && cut <= 59, `cut ${cut}`);
    assert.equal(quietestCut(Array.from({ length: 100 }, () => 5)), 50);
    // A gap far from the middle is ignored so regions stay similar in size.
    assert.equal(quietestCut(Array.from({ length: 100 }, (_, i) => (i < 10 ? 0 : 5))), 50);
  });
  it("measures print per row and per column", () => {
    // 4x2 image: top row alternates black/white, bottom row is blank white.
    const px = (v: number) => [v, v, v, 255];
    const rgba = [...px(0), ...px(255), ...px(0), ...px(255), ...px(255), ...px(255), ...px(255), ...px(255)];
    const rows = lineEnergy(rgba, 4, 2, true);
    assert.ok((rows[0] ?? 0) > 500);
    assert.equal(rows[1], 0);
    assert.equal(lineEnergy(rgba, 4, 2, false).length, 4);
  });
  it("heading-less rows from a region join the category before them and are never dropped", () => {
    const item = (name: string) => ({ name, description: null, price: 10, variants: [], is_veg: false, is_spicy: false, needs_review: false, review_reason: null });
    const menu = (cats: [string, string[]][]) => ({ restaurant_name: null, cuisine: [], currency: "AED", warnings: [], categories: cats.map(([name, items]) => ({ name, items: items.map(item) })) });
    const merged = mergeMenus([menu([["Starters", ["Soup"]], ["Grills", ["Kebab"]]]), menu([["Continued", ["Tikka"]], ["Desserts", ["Kulfi"]]])]);
    assert.deepEqual(merged.categories.map((c) => [c.name, c.items.map((i) => i.name)]), [["Starters", ["Soup"]], ["Grills", ["Kebab", "Tikka"]], ["Desserts", ["Kulfi"]]]);
    const alone = mergeMenus([menu([["Continued", ["Tikka"]]])]);
    assert.deepEqual(alone.categories.map((c) => [c.name, c.items.length]), [["More dishes", 1]]);
  });
  it("a dense page is split, not retried as-is", () => {
    assert.equal(canRetryScan("dense"), false);
    assert.equal(stopsScanQueue("dense"), false);
  });
});
