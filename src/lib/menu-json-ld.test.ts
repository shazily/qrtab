import test from "node:test";
import assert from "node:assert/strict";
import { buildMenuJsonLd, menuJsonLdScript } from "./menu-json-ld";

const base = {
  restaurant: { slug: "ravi", name: "Ravi", description: " Pakistani classics ", logo_url: "https://cdn.example/logo.png", google_listing_url: "https://share.google/abc", social_links: { Instagram: "https://instagram.com/ravi", Facebook: "javascript:alert(1)", TikTok: "" } },
  branches: [{ address: "Satwa, Dubai" }, { address: null }],
  categories: [{ id: "c1", name: "Grills" }, { id: "empty", name: "Empty" }],
  items: [
    { id: "i1", category_id: "c1", name: "Lamb chops", base_price: 45.5, notes: "Charcoal grilled", ingredients: "Lamb, spices", preparation: null, image_url: null, is_veg: false, is_available: false },
    { id: "i2", category_id: "c1", name: "Paneer tikka", base_price: 0, notes: null, is_veg: true, is_available: true },
  ],
  variants: [{ menu_item_id: "i2", variant_name: "Half", price: 18 }, { menu_item_id: "i2", variant_name: "Full", price: 30 }],
};

test("menu structured data uses only saved fields", () => {
  const ld = buildMenuJsonLd(base) as any;
  assert.equal(ld["@type"], "Restaurant");
  assert.equal(ld.url, "https://qrtab.dufoodie.ae/r/ravi");
  assert.equal(ld.description, "Pakistani classics");
  assert.equal(ld.hasMap, "https://share.google/abc");
  assert.deepEqual(ld.sameAs, ["https://instagram.com/ravi"]);
  assert.deepEqual(ld.address, { "@type": "PostalAddress", streetAddress: "Satwa, Dubai" });
  for (const invented of ["servesCuisine", "telephone", "openingHours", "openingHoursSpecification", "priceRange"]) assert.equal(invented in ld, false);
  const sections = ld.hasMenu.hasMenuSection;
  assert.deepEqual(sections.map((s: any) => s.name), ["Grills"]);
  const [lamb, paneer] = sections[0].hasMenuItem;
  assert.equal(lamb.description, "Charcoal grilled. Ingredients: Lamb, spices.");
  assert.deepEqual(lamb.offers, { "@type": "Offer", price: 45.5, priceCurrency: "AED", availability: "https://schema.org/OutOfStock" });
  assert.equal("suitableForDiet" in lamb, false);
  assert.equal(paneer.suitableForDiet, "https://schema.org/VegetarianDiet");
  assert.deepEqual(paneer.offers.map((o: any) => [o.name, o.price, o.availability]), [["Half", 18, "https://schema.org/InStock"], ["Full", 30, "https://schema.org/InStock"]]);
});

test("menu structured data omits empty fields and private data", () => {
  const ld = buildMenuJsonLd({ restaurant: { slug: "x", name: "X", google_listing_url: "javascript:alert(1)" }, branches: [], categories: [], items: [], variants: [] }) as any;
  assert.deepEqual(Object.keys(ld), ["@context", "@type", "name", "url"]);
  const leaky = { ...base, restaurant: { ...base.restaurant, wifi_ssid: "CafeNet", wifi_password: "secret-pass", name: "A </script><b>" } };
  const script = menuJsonLdScript(leaky);
  assert.equal(/CafeNet|secret-pass|qr_token/.test(script), false);
  assert.equal(script.includes("<"), false);
});

test("menu structured data includes Dufoodie sameAs when verified", () => {
  const verified = { ...base, restaurant: { ...base.restaurant, dufoodie_slug: "ravi-restaurant", dufoodie_link_status: "verified" } };
  const ld = buildMenuJsonLd(verified) as any;
  assert.ok(Array.isArray(ld.sameAs));
  assert.ok(ld.sameAs.includes("https://www.dufoodie.ae/r/ravi-restaurant"));
  assert.ok(ld.sameAs.includes("https://instagram.com/ravi"));
});

test("menu structured data omits Dufoodie sameAs when not verified", () => {
  const suggested = { ...base, restaurant: { ...base.restaurant, dufoodie_slug: "ravi-restaurant", dufoodie_link_status: "suggested" } };
  const ld = buildMenuJsonLd(suggested) as any;
  assert.ok(!ld.sameAs.some((url: string) => url.includes("dufoodie.ae")));
});

test("menu structured data omits Dufoodie sameAs when removed", () => {
  const removed = { ...base, restaurant: { ...base.restaurant, dufoodie_slug: "ravi-restaurant", dufoodie_link_status: "removed" } };
  const ld = buildMenuJsonLd(removed) as any;
  assert.ok(!ld.sameAs.some((url: string) => url.includes("dufoodie.ae")));
});

test("menu structured data omits Dufoodie sameAs when slug is missing", () => {
  const noSlug = { ...base, restaurant: { ...base.restaurant, dufoodie_slug: null, dufoodie_link_status: "verified" } };
  const ld = buildMenuJsonLd(noSlug) as any;
  assert.ok(!ld.sameAs.some((url: string) => url.includes("dufoodie.ae")));
});
