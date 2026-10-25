import { test } from "node:test";
import { strict as assert } from "node:assert";
import { populatedCategories, matchesMenuPeriod, matchesMenuSearch } from "./menu-browsing";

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