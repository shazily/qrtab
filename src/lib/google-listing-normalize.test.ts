import { test } from "node:test";
import assert from "node:assert/strict";
import { normalizeGoogleListing, googleListingDestination, googleListingPatch } from "./google-listing";
const links = [
  "https://www.google.com/maps/place/Daily+Restaurant/", "http://maps.google.com/?cid=123",
  "https://google.com/maps?ftid=0x123:0x456", "https://maps.app.goo.gl/abc",
  "https://goo.gl/maps/abc", "https://g.page/cafe", "https://share.google/zdUlxujmghuca0bIF",
  "https://g.page/r/cafe/review", "https://google.com/search?q=Daily+Restaurant",
  "https://www.google.ae/maps/place/Cafe/",
];
for (const url of links) test(`saves Google link without lookup: ${url}`, () => {
  assert.deepEqual(normalizeGoogleListing(url), { placeId: null, url });
  assert.equal(googleListingDestination(null, url), url);
});
test("raw Place ID is trimmed", () => assert.deepEqual(normalizeGoogleListing(" ChIJ123 "), { placeId: "ChIJ123", url: null }));
for (const part of ["?placeid=ChIJ123", "?query_place_id=ChIJ123", "/data=!1sChIJ123", "?q=place_id%3AChIJ123"]) test(`extracts reliable ID: ${part}`, () => {
  assert.equal(normalizeGoogleListing(`https://google.com/maps${part}`)?.placeId, "ChIJ123");
});
test("write-review links retain URL and extract ID", () => {
  const url = "https://search.google.com/local/writereview?placeid=ChIJ123";
  assert.deepEqual(normalizeGoogleListing(url), { placeId: "ChIJ123", url });
});
test("extracts first Google URL from surrounding text and missing scheme", () => {
  assert.equal(normalizeGoogleListing(" Here is the link: share.google/abc. Thanks! ")?.url, "https://share.google/abc");
  assert.equal(normalizeGoogleListing("See https://example.com then https://g.page/cafe and https://share.google/other")?.url, "https://g.page/cafe");
});
for (const value of ["javascript:alert(1)", "javascript:https://google.com/maps", "ftp://google.com/maps", "https://google.com.evil.test/maps", "https://evilgoogle.com/maps", "https://user:pass@google.com/maps", "https://google.com:8080/maps", "random junk", "Hello", "https://example.com/maps"]) test(`unsafe or junk input leaves saved listing untouched: ${value}`, () => {
  assert.equal(normalizeGoogleListing(value), null);
  assert.deepEqual(googleListingPatch(value), {});
});
test("new URL clears old identity, while invalid edits preserve it", () => {
  assert.deepEqual(googleListingPatch("https://share.google/new"), { google_place_id: null, google_listing_url: "https://share.google/new" });
  assert.deepEqual(googleListingPatch(""), { google_place_id: null, google_listing_url: null });
});
test("destination prioritizes valid ID and never nests a URL in placeid", () => {
  assert.equal(googleListingDestination(" ChIJ123 ", "https://g.page/cafe"), "https://search.google.com/local/writereview?placeid=ChIJ123");
  assert.equal(googleListingDestination("https://share.google/abc", "https://g.page/cafe"), "https://g.page/cafe");
  assert.equal(googleListingDestination("javascript:alert(1)", "https://evil.test"), null);
  assert.equal(googleListingDestination(null, null), null);
});
