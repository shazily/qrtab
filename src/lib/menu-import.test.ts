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
  it("preserves nine printed rows even when placeholder names and prices repeat", () => {
    const menu = normalizeMenu({ categories: ["Burger", "Pizza", "Pasta"].map((name) => ({
      name, items: Array.from({ length: 3 }, () => ({ name: "FOOD NAME", price_text: "7.49" })),
    })) });
    assert.equal(menu.categories.reduce((n, c) => n + c.items.length, 0), 9);
    assert.deepEqual(menu.categories.map((c) => c.items.length), [3, 3, 3]);
  });
});
