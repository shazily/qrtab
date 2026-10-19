import { describe, it as test } from "node:test";
import assert from "node:assert/strict";
import { curateFeedback, normalizeSocialLinks, type Feedback } from "./customer-feedback";
const review = (id: string, text: string, rating = 2): Feedback => ({ id, text, rating, source: "guest", date: "2026-10-18" });
describe("customer feedback evidence", () => {
  test("repeated dish concerns produce a dish improvement action", () => {
    const result = curateFeedback([review("1", "Biryani was too salty"), review("2", "Please improve Biryani seasoning")], ["Biryani"]);
    assert.equal(result.dishes[0]?.concerns, 2);
    assert.ok(result.dishes[0]?.action?.includes("Biryani"));
  });
  test("praise and single concerns do not become repeated improvement suggestions", () => {
    const result = curateFeedback([review("1", "Great service", 5), review("2", "Great service", 5), review("3", "Slow service")], []);
    assert.equal(result.themes[0]?.concerns, 1);
    assert.equal(result.themes[0]?.action, null);
  });
  test("duplicate reviews count only once", () => {
    assert.equal(curateFeedback([review("1", "Slow service"), review("1", "Slow service")], []).themes[0]?.mentions, 1);
  });
  test("social links reject executable and insecure URLs", () => {
    assert.throws(() => normalizeSocialLinks({ Instagram: "javascript:alert(1)" }));
    assert.equal(normalizeSocialLinks({ Instagram: "https://instagram.com/restaurant" })["Instagram"], "https://instagram.com/restaurant");
  });
});