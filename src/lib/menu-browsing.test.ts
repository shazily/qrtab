import { test } from "node:test";
import { strict as assert } from "node:assert";
import { demoCategoryPhotos, populatedCategories, matchesMenuPeriod, matchesMenuSearch } from "./menu-browsing";

test("missing demo breakfast and daily-special category photos reuse representative assets", () => {
  const categories = ["Breakfast — Omelettes", "Breakfast — Gravies", "Breakfast — Parathas", "Special of the Day"].map((name) => ({ id: name, name, image_urls: [] as string[] }));
  assert.ok(demoCategoryPhotos(categories, { is_demo: true, slug: "daily-restaurant" }).every((c) => c.image_urls[0]?.startsWith("/__l5e/assets-v1/")));
});
test("demo photo fallback never changes real restaurants or replaces saved category photographs", () => {
  const categories = [{ id: "breakfast", name: "Breakfast — Omelettes", image_urls: ["/owner-photo.jpg"] }];
  assert.equal(demoCategoryPhotos(categories, { is_demo: false, slug: "daily-restaurant" }), categories);
  assert.equal(demoCategoryPhotos(categories, { is_demo: true, slug: "another-restaurant" }), categories);
  assert.equal(demoCategoryPhotos(categories, { is_demo: true, slug: "daily-restaurant" })[0], categories[0]);
});

test("menu navigation excludes categories without dishes", () => {
  assert.deepEqual(populatedCategories([{ id: "breads", name: "Breads" }, { id: "old", name: "Old" }], [{ id: "roti", category_id: "breads", name: "Tandoori Roti" }]).map((c) => c.id), ["breads"]);
});
test("full menu includes breakfast and lunch dishes regardless of current time", () => {
  assert.equal(matchesMenuPeriod({ id: "halwa", category_id: "breakfast", name: "Halwa Puri", meal_periods: ["breakfast"] }, "all"), true);
  assert.equal(matchesMenuPeriod({ id: "lunch", category_id: "lunch", name: "Lunch", meal_periods: ["lunch", "dinner"] }, "all"), true);
  assert.equal(matchesMenuPeriod({ id: "halwa", category_id: "breakfast", name: "Halwa Puri", meal_periods: ["breakfast"] }, "dinner"), false);
});
test("search finds dishes across categories with multiple words", () => {
  const item = { id: "roti", category_id: "breads", name: "Tandoori Roti" };
  assert.equal(matchesMenuSearch(item, " roti tandoori "), true);
  assert.equal(matchesMenuSearch(item, "chicken"), false);
});