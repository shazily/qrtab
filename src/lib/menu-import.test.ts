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
    { name: "curries ", items: [{ name: "Karahi", variants: [{ name: "Half", price_text: "18" }, { name: "Full", price_text: "32" }] }, { name: "Nihari", price_text: null }] },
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
});
