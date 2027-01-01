import test from "node:test";
import assert from "node:assert/strict";
import { buildAiMenuMarkdown, displayedAllergens, normalizeAiProfile, normalizeAllergenSettings } from "./menu-ai-profile";
import { buildMenuJsonLd } from "./menu-json-ld";
const menu = { restaurant: { name: "Cafe", slug: "cafe" }, branches: [{ address: "Dubai" }], categories: [{ id: "c", name: "Mains" }], items: [{ id: "i", category_id: "c", name: "Soup", base_price: 12.5, allergens: ["milk"], is_available: false }], variants: [] };
test("selected card allergens do not suppress full dish declarations", () => {
  const settings = { show_icons: false, prominent: ["gluten"] };
  assert.deepEqual(displayedAllergens(["milk", "gluten"], settings).map((a) => a.id), ["gluten"]);
  assert.deepEqual(displayedAllergens(["milk", "gluten"], settings, true).map((a) => a.id), ["gluten", "milk"]);
  assert.equal(normalizeAllergenSettings(settings).show_icons, false);
});
test("an empty selection hides card allergens only", () => {
  assert.equal(displayedAllergens(["milk"], { show_icons: true, prominent: [] }).length, 0);
  assert.equal(displayedAllergens(["milk"], { show_icons: true, prominent: [] }, true).length, 1);
});
test("only explicitly published facts and answers enter the public export", () => {
  const profile = { published: false, facts: "PRIVATE draft", qa: [{ question: "Parking?", answer: "Valet" }] };
  const draft = buildAiMenuMarkdown(menu, profile);
  assert.equal(draft.includes("PRIVATE"), false); assert.equal(draft.includes("Valet"), false);
  const published = buildAiMenuMarkdown(menu, { ...profile, published: true });
  assert.ok(published.includes("Restaurant facts")); assert.ok(published.includes("Valet"));
  assert.equal(normalizeAiProfile(null).published, false);
});
test("menu export preserves live price, variants, availability and declared allergens, not private fields", () => {
  const input = { ...menu, restaurant: { ...menu.restaurant, wifi_password: "SECRET" }, variants: [{ menu_item_id: "i", variant_name: "Large", price: 21.75 }] };
  const output = buildAiMenuMarkdown(input, null);
  assert.ok(output.includes("Large: AED 21.75")); assert.ok(output.includes("Sold out")); assert.ok(output.includes("Declared allergens: Milk/Dairy"));
  assert.equal(output.includes("SECRET"), false); assert.equal(output.includes("GlutenFreeDiet"), false);
});
test("allergen schema uses factual descriptions without inventing free-from claims", () => {
  const output = JSON.stringify(buildMenuJsonLd(menu));
  assert.ok(output.includes("Contains: Milk/Dairy."));
  assert.equal(output.includes("GlutenFreeDiet"), false); assert.equal(output.includes("HalalDiet"), false);
});
