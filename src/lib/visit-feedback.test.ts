import { test } from "node:test";
import { strict as assert } from "node:assert";
import { requireCompletedVisit, googleReviewUrl } from "./visit-feedback";
test("an active dining visit cannot submit post-visit feedback", () => {
  assert.throws(() => requireCompletedVisit("active"), /complete your visit/);
});
test("a closed visit can submit feedback", () => {
  assert.doesNotThrow(() => requireCompletedVisit("closed"));
});
test("Google review link depends only on restaurant listing, not rating", () => {
  assert.equal(googleReviewUrl("ChIJ123"), "https://search.google.com/local/writereview?placeid=ChIJ123");
  assert.equal(googleReviewUrl(null), null);
});
test("URL-only Google listings open directly, without a broken placeid query", () => {
  assert.equal(googleReviewUrl(null, "https://share.google/abc"), "https://share.google/abc");
  assert.equal(googleReviewUrl("https://g.page/cafe", "https://share.google/abc"), "https://share.google/abc");
  assert.equal(googleReviewUrl(null, "javascript:alert(1)"), null);
});
