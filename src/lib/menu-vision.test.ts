import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { callMenuVision } from "./menu-vision.server";
import { normalizeMenu } from "./menu-import";

const files = [{ name: "menu.jpg", type: "image/jpeg", data: "cGhvdG8=" }, { name: "menu.pdf", type: "application/pdf", data: "cGRm" }];

describe("free-tier menu scanning", () => {
  it("sends photos and PDFs only to direct Gemini, preserving fractional prices", async () => {
    let calls = 0;
    const request: typeof fetch = async (url, init) => {
      calls++;
      assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent");
      assert.equal(new Headers(init?.headers).get("x-goog-api-key"), "test-key");
      assert.equal(new Headers(init?.headers).get("Authorization"), null);
      const body = JSON.parse(String(init?.body));
      assert.deepEqual(body.contents[0].parts.slice(1), files.map((f) => ({ inline_data: { mime_type: f.type, data: f.data } })));
      assert.equal(body.generationConfig.responseMimeType, "application/json");
      assert.ok(init?.signal);
      return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: JSON.stringify({ categories: [{ name: "Drinks", items: [{ name: "Tea", price_text: "12.50" }] }] }) }] } }] });
    };
    const result = normalizeMenu(await callMenuVision(files, "test-key", request) as Parameters<typeof normalizeMenu>[0]);
    assert.equal(result.categories[0]?.items[0]?.price, 12.5);
    assert.equal(calls, 1);
  });

  it("makes no request when the free-tier key is missing", async () => {
    let calls = 0;
    const request: typeof fetch = async () => { calls++; return new Response(); };
    await assert.rejects(callMenuVision(files, undefined, request), /not set up/);
    assert.equal(calls, 0);
  });

  it("never retries or falls back to paid AI when free quota is exhausted", async () => {
    let calls = 0;
    const request: typeof fetch = async () => { calls++; return new Response(null, { status: 429 }); };
    await assert.rejects(callMenuVision(files, "test-key", request), /no paid scan was attempted/);
    assert.equal(calls, 1);
  });

  it("rejects truncated output instead of accepting an incomplete menu", async () => {
    const request: typeof fetch = async () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"categories":[]}' }] } }] });
    await assert.rejects(callMenuVision(files, "test-key", request), /fewer pages/);
  });

  it("handles blocked, malformed and unavailable responses without a fallback", async () => {
    for (const response of [Response.json({ promptFeedback: { blockReason: "SAFETY" } }), new Response("not JSON"), new Response(null, { status: 503 })]) {
      let calls = 0;
      const request: typeof fetch = async () => { calls++; return response; };
      await assert.rejects(callMenuVision(files, "test-key", request));
      assert.equal(calls, 1);
    }
  });
});