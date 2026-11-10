import { describe, expect, it } from "vitest";
import { loadingProgress } from "./loading-progress";

describe("loading progress follows completed steps", () => {
  it("stays at zero until a step finishes", () => {
    expect(loadingProgress(0, 2)).toBe(0);
  });
  it("reports half of the two guest setup steps after visit creation", () => {
    expect(loadingProgress(1, 2)).toBe(50);
  });
  it("only reaches 100 when all steps finish", () => {
    expect(loadingProgress(2, 2)).toBe(100);
    expect(loadingProgress(1, 2)).toBeLessThan(100);
  });
});