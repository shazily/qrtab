import { test } from "node:test";
import assert from "node:assert/strict";
import { mapsUrl, resolveListingQuery } from "./google-listing.server";
test("restaurant names remain searchable", async () => {
  assert.deepEqual(await resolveListingQuery("Daily Restaurant Dubai"), { text: "Daily Restaurant Dubai" });
});
test("Maps links resolve identifiers without storing a URL as an identifier", async () => {
  assert.deepEqual(await resolveListingQuery("https://www.google.com/maps/search/?query_place_id=ChIJ123"), { id: "ChIJ123" });
  assert.deepEqual(await resolveListingQuery("https://www.google.com/maps/place/Daily+Restaurant+Dubai/"), { text: "Daily Restaurant Dubai" });
});
test("short Maps share links follow only safe redirects", async () => {
  const request: typeof fetch = async () => new Response(null, { status: 302, headers: { location: "https://www.google.com/maps/place/Daily+Restaurant/" } });
  assert.deepEqual(await resolveListingQuery("https://maps.app.goo.gl/abc", request), { text: "Daily Restaurant" });
});
test("unsafe URLs and redirect destinations are rejected", async () => {
  for (const url of ["https://google.com.evil.test/maps", "https://127.0.0.1/maps", "http://maps.google.com/maps", "https://google.com:8080/maps", "https://user@google.com/maps"]) assert.throws(() => mapsUrl(url));
  const request: typeof fetch = async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/" } });
  await assert.rejects(resolveListingQuery("https://maps.app.goo.gl/abc", request));
  await assert.rejects(resolveListingQuery("javascript:alert(1)"));
});
test("unresolvable links offer restaurant-name search, not a guessed listing", async () => {
  await assert.rejects(resolveListingQuery("https://www.google.com/maps?cid=123"), /restaurant name and city/);
});
