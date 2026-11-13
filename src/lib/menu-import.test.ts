import { describe, expect, it } from "vitest";
import { normalizeMenu, parsePrice } from "./menu-import";

describe("parsePrice", () => {
  it("reads common menu notations", () => {
    expect(parsePrice("AED 25")).toBe(25);
    expect(parsePrice("25/-")).toBe(25);
    expect(parsePrice("12.50 Dhs")).toBe(12.5);
    expect(parsePrice("1,250")).toBe(1250);
  });
  it("returns null for market price or blanks", () => {
    expect(parsePrice("M.P.")).toBeNull();
    expect(parsePrice("")).toBeNull();
  });
});

describe("normalizeMenu", () => {
  const m = normalizeMenu({ categories: [
    { name: "Curries", items: [{ name: "Nihari", price_text: null }] },
    { name: "curries ", items: [{ name: "Karahi", variants: [{ name: "Half", price_text: "18" }, { name: "Full", price_text: "32" }] }, { name: "Nihari", price_text: null }] },
    { name: "Empty", items: [] },
  ] });
  it("merges categories split across pages and drops empty ones", () => {
    expect(m.categories.map((c) => c.name)).toEqual(["Curries"]);
    expect(m.categories[0].items.map((i) => i.name)).toEqual(["Nihari", "Karahi"]);
  });
  it("uses the cheapest variant as base price and flags missing prices", () => {
    expect(m.categories[0].items[1].price).toBe(18);
    expect(m.categories[0].items[0].needs_review).toBe(true);
  });
  it("defaults currency to AED", () => expect(m.currency).toBe("AED"));
});
