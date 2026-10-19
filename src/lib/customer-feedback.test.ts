import { describe, expect, test } from "bun:test";
import { curateFeedback, normalizeSocialLinks, type Feedback } from "./customer-feedback";
const review = (id: string, text: string, rating = 2): Feedback => ({ id, text, rating, source: "guest", date: "2026-10-18" });
describe("customer feedback evidence", () => {
  test("repeated dish concerns produce a dish improvement action", () => {
    const result = curateFeedback([review("1", "Biryani was too salty"), review("2", "Please improve Biryani seasoning")], ["Biryani"]);
    expect(result.dishes[0]?.concerns).toBe(2);
    expect(result.dishes[0]?.action).toContain("Biryani");
  });
  test("praise and single concerns do not become repeated improvement suggestions", () => {
    const result = curateFeedback([review("1", "Great service", 5), review("2", "Great service", 5), review("3", "Slow service")], []);
    expect(result.themes[0]?.concerns).toBe(1);
    expect(result.themes[0]?.action).toBeNull();
  });
  test("duplicate reviews count only once", () => {
    expect(curateFeedback([review("1", "Slow service"), review("1", "Slow service")], []).themes[0]?.mentions).toBe(1);
  });
  test("social links reject executable and insecure URLs", () => {
    expect(() => normalizeSocialLinks({ Instagram: "javascript:alert(1)" })).toThrow();
    expect(normalizeSocialLinks({ Instagram: "https://instagram.com/restaurant" }).Instagram).toBe("https://instagram.com/restaurant");
  });
});