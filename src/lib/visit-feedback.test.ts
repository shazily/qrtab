import { test } from "node:test";
import { strict as assert } from "node:assert";
import { requireCompletedVisit, googleReviewUrl, visitFeedbackMessage } from "./visit-feedback";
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
test("1–3 stars get a private service-recovery prompt and acknowledgement", () => {
  for (const rating of [1, 2, 3]) {
    assert.equal(visitFeedbackMessage(rating, false), "Sorry we fell short. What could we improve?");
    assert.equal(visitFeedbackMessage(rating, true), "Thank you. Your feedback has been shared with the restaurant team.");
  }
});
test("4–5 stars get a warm thank-you", () => {
  for (const rating of [4, 5]) {
    assert.equal(visitFeedbackMessage(rating, false), "We're glad you enjoyed your visit!");
    assert.equal(visitFeedbackMessage(rating, true), "We're glad you enjoyed your visit. Thank you!");
  }
});
test("feedback prompts support Arabic and do not praise an unselected rating", () => {
  assert.equal(visitFeedbackMessage(0, false), "Choose a rating");
  assert.equal(visitFeedbackMessage(3, false, "ar"), "نأسف لأن زيارتك لم تكن كما توقعت. ما الذي يمكننا تحسينه؟");
  assert.equal(visitFeedbackMessage(5, true, "ar"), "يسعدنا أنك استمتعت بزيارتك. شكراً لك!");
});
