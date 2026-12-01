import { describe, it } from "node:test";
import { strict as assert } from "node:assert";
import { callMenuVision, MenuScanError, retryDelaySeconds } from "./menu-vision.server";
import { canRetryScan, normalizeMenu, type MenuScanFailureKind } from "./menu-import";

const failsWith = (kind: MenuScanFailureKind) => (e: unknown) => e instanceof MenuScanError && e.kind === kind;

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
    await assert.rejects(callMenuVision(files, undefined, request), failsWith("unavailable"));
    assert.equal(calls, 0);
  });

  it("never retries or falls back to paid AI when free quota is exhausted", async () => {
    let calls = 0;
    const request: typeof fetch = async () => { calls++; return new Response(null, { status: 429 }); };
    await assert.rejects(callMenuVision(files, "test-key", request), (e: unknown) => failsWith("busy")(e) && /No paid scan was used/.test((e as Error).message));
    assert.equal(calls, 1);
  });

  it("rejects truncated output instead of accepting an incomplete menu", async () => {
    const request: typeof fetch = async () => Response.json({ candidates: [{ finishReason: "MAX_TOKENS", content: { parts: [{ text: '{"categories":[]}' }] } }] });
    await assert.rejects(callMenuVision(files, "test-key", request), (e: unknown) => failsWith("files")(e) && /fewer pages/.test((e as Error).message));
  });

  it("handles blocked, malformed and unavailable responses without a fallback", async () => {
    for (const response of [Response.json({ promptFeedback: { blockReason: "SAFETY" } }), new Response("not JSON"), new Response(null, { status: 503 })]) {
      let calls = 0;
      const request: typeof fetch = async () => { calls++; return response; };
      await assert.rejects(callMenuVision(files, "test-key", request));
      assert.equal(calls, 1);
    }
  });

  it("tells the owner how long to wait when Google's free scanner is busy", async () => {
    const body = JSON.stringify({ error: { code: 429, details: [{ "@type": "type.googleapis.com/google.rpc.RetryInfo", retryDelay: "37.2s" }] } });
    const request: typeof fetch = async () => new Response(body, { status: 429 });
    await assert.rejects(callMenuVision(files, "test-key", request), (e: unknown) => e instanceof MenuScanError && e.kind === "busy" && e.retryAfterSeconds === 38);
    assert.equal(retryDelaySeconds("12", ""), 12);
    assert.equal(retryDelaySeconds(null, "{}"), 30);
    assert.equal(retryDelaySeconds(null, '"retryDelay": "7200s"'), 600);
  });

  it("does not suggest a short wait once the daily free quota is used up", async () => {
    const body = JSON.stringify({ error: { details: [{ violations: [{ quotaId: "GenerateRequestsPerDayPerProjectPerModel-FreeTier" }] }, { retryDelay: "20s" }] } });
    const request: typeof fetch = async () => new Response(body, { status: 429 });
    await assert.rejects(callMenuVision(files, "test-key", request), (e: unknown) => e instanceof MenuScanError && e.kind === "busy" && e.retryAfterSeconds === null && /tomorrow/.test(e.message));
  });

  it("classifies failures so only useful retries are offered", async () => {
    const cases: [Response, MenuScanFailureKind][] = [
      [new Response(null, { status: 403 }), "unavailable"], [new Response(null, { status: 404 }), "unavailable"],
      [new Response(null, { status: 400 }), "files"], [new Response(null, { status: 503 }), "temporary"],
      [new Response("not JSON"), "temporary"], [Response.json({ promptFeedback: { blockReason: "SAFETY" } }), "files"],
    ];
    for (const [response, kind] of cases) await assert.rejects(callMenuVision(files, "test-key", async () => response), failsWith(kind));
    await assert.rejects(callMenuVision(files, "test-key", async () => { throw new Error("network"); }), failsWith("temporary"));
    assert.deepEqual((["busy", "temporary", "files", "unavailable", "limit"] as const).filter(canRetryScan), ["busy", "temporary"]);
  });
});
