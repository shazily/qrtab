import { test } from "node:test";
import assert from "node:assert/strict";
import { dishArticleMatches, photoSearchOffset, PHOTO_PAGE_SIZE } from "./dish-photo-search";

test("fresh photo pages do not skip unused results", () => {
  assert.equal(PHOTO_PAGE_SIZE, 12);
  assert.equal(photoSearchOffset(1), 12);
  assert.equal(photoSearchOffset(2), 24);
});

test("dish article photos must match the requested dish, not just chicken", () => {
  assert.equal(dishArticleMatches("Chicken tikka", "Chicken tikka"), true);
  assert.equal(dishArticleMatches("Chicken riggies", "Chicken tikka"), false);
  assert.equal(dishArticleMatches("Butter chicken", "Chicken tikka"), false);
});