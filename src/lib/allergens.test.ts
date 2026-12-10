import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { allergenLabels, cleanAllergens, dishMatchesAllergy } from "./allergens";

describe("dish allergens", () => {
  it("keeps only the standard allergens, once each, in the standard order", () => {
    assert.deepEqual(cleanAllergens(["peanuts", "MILK", "unicorn", "milk", 7]), ["milk", "peanuts"]);
    assert.deepEqual(cleanAllergens(null), []);
  });

  it("labels declared allergens for guests", () => {
    assert.deepEqual(allergenLabels(["milk", "crustaceans"]), ["Milk/Dairy", "Shellfish"]);
  });

  it("holds back a dish that declares the guest's allergy even when its text does not mention it", () => {
    const salad = { name: "Green Salad", notes: "Leaves and herbs", allergens: ["milk", "tree_nuts"] };
    assert.equal(dishMatchesAllergy(salad, ["dairy"]), true);
    assert.equal(dishMatchesAllergy(salad, ["nuts"]), true);
    assert.equal(dishMatchesAllergy(salad, ["Almonds"]), true);
    assert.equal(dishMatchesAllergy(salad, ["fish"]), false);
  });

  it("still matches allergies mentioned in the dish text or ingredients", () => {
    assert.equal(dishMatchesAllergy({ name: "Pad Thai", ingredients: "Rice noodles, peanut, lime" }, ["peanuts"]), true);
    assert.equal(dishMatchesAllergy({ name: "Karak tea" }, ["peanuts", " "]), false);
  });
});
