import { test } from "node:test";
import assert from "node:assert/strict";
import { googleRequest } from "./google-reviews.server";

test("Places calls address the gateway once, without a duplicated path segment", async () => {
  const saved = { key: process.env["LOVABLE_API_KEY"], connection: process.env["GOOGLE_MAPS_API_KEY"] };
  process.env["LOVABLE_API_KEY"] = "test-lovable-key";
  process.env["GOOGLE_MAPS_API_KEY"] = "test-connection-key";
  const urls: string[] = [];
  const request: typeof fetch = async (input) => {
    urls.push(String(input));
    return new Response(JSON.stringify({ places: [], id: "ChIJ123" }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    await googleRequest("/places/v1/places:searchText", "places.id", { textQuery: "Daily Restaurant Dubai" }, request);
    await googleRequest("/places/v1/places/ChIJ123", "id", undefined, request);
  } finally {
    if (saved.key === undefined) delete process.env["LOVABLE_API_KEY"];
    else process.env["LOVABLE_API_KEY"] = saved.key;
    if (saved.connection === undefined) delete process.env["GOOGLE_MAPS_API_KEY"];
    else process.env["GOOGLE_MAPS_API_KEY"] = saved.connection;
  }
  assert.deepEqual(urls, [
    "https://connector-gateway.lovable.dev/google_maps/places/v1/places:searchText",
    "https://connector-gateway.lovable.dev/google_maps/places/v1/places/ChIJ123",
  ]);
});
