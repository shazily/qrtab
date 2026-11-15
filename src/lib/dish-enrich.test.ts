import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { mergeEnrichment } from "./dish-enrich";

describe("mergeEnrichment", () => {
  it("never overwrites manager text", () => {
    const r = mergeEnrichment({ description: "Mine", ingredients: "", preparation: " " }, { description: "AI", ingredients: "Rice", preparation: "Grilled" });
    assert.deepEqual(r, { description: "Mine", ingredients: "Rice", preparation: "Grilled" });
  });
  it("tolerates missing AI fields", () => {
    assert.equal(mergeEnrichment({ description: "", ingredients: "", preparation: "" }, {}).description, "");
  });
});
