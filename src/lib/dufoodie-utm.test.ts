import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildDufoodieHomeUrl,
  buildDufoodieReviewUrl,
  parseDufoodieReferral,
  hasVerifiedDufoodieLink,
  parseDufoodieSlug,
  DUFOODIE_ORIGIN,
  QRTAB_TO_DUFOODIE_UTM,
} from "./dufoodie-utm";

test("buildDufoodieHomeUrl tracks the header and footer placements", () => {
  assert.equal(
    buildDufoodieHomeUrl("homepage_header"),
    `${DUFOODIE_ORIGIN}/?utm_source=qrtab&utm_medium=homepage_header&utm_campaign=powered_by_dufoodie`,
  );
  assert.equal(
    buildDufoodieHomeUrl("public_footer"),
    `${DUFOODIE_ORIGIN}/?utm_source=qrtab&utm_medium=public_footer&utm_campaign=powered_by_dufoodie`,
  );
});

test("buildDufoodieReviewUrl generates correct URL with UTM params", () => {
  const url = buildDufoodieReviewUrl("ravi-restaurant");
  assert.equal(url, `${DUFOODIE_ORIGIN}/r/ravi-restaurant?utm_source=qrtab&utm_medium=menu&utm_campaign=dufoodie_reviews`);
});

test("buildDufoodieReviewUrl encodes special characters in slug", () => {
  const url = buildDufoodieReviewUrl("café & grill");
  assert.ok(url.includes("caf%C3%A9%20%26%20grill"));
  assert.ok(url.includes("utm_source=qrtab"));
});

test("QRTAB_TO_DUFOODIE_UTM has expected values", () => {
  assert.equal(QRTAB_TO_DUFOODIE_UTM.utm_source, "qrtab");
  assert.equal(QRTAB_TO_DUFOODIE_UTM.utm_medium, "menu");
  assert.equal(QRTAB_TO_DUFOODIE_UTM.utm_campaign, "dufoodie_reviews");
});

test("parseDufoodieReferral returns null for non-Dufoodie traffic", () => {
  const params = new URLSearchParams("utm_source=google&utm_medium=cpc");
  const result = parseDufoodieReferral(params);
  assert.equal(result, null);
});

test("parseDufoodieReferral parses Dufoodie referral params", () => {
  const params = new URLSearchParams("utm_source=dufoodie&utm_medium=discovery&utm_campaign=featured&ref_slug=ravi");
  const result = parseDufoodieReferral(params);
  assert.deepEqual(result, {
    source: "dufoodie",
    medium: "discovery",
    campaign: "featured",
    refSlug: "ravi",
  });
});

test("parseDufoodieReferral handles missing optional params", () => {
  const params = new URLSearchParams("utm_source=dufoodie");
  const result = parseDufoodieReferral(params);
  assert.deepEqual(result, {
    source: "dufoodie",
    medium: null,
    campaign: null,
    refSlug: null,
  });
});

test("hasVerifiedDufoodieLink returns true only for verified status with slug", () => {
  assert.equal(hasVerifiedDufoodieLink({ dufoodie_slug: "ravi", dufoodie_link_status: "verified" }), true);
  assert.equal(hasVerifiedDufoodieLink({ dufoodie_slug: "ravi", dufoodie_link_status: "suggested" }), false);
  assert.equal(hasVerifiedDufoodieLink({ dufoodie_slug: "ravi", dufoodie_link_status: "removed" }), false);
  assert.equal(hasVerifiedDufoodieLink({ dufoodie_slug: null, dufoodie_link_status: "verified" }), false);
  assert.equal(hasVerifiedDufoodieLink({ dufoodie_slug: "", dufoodie_link_status: "verified" }), false);
  assert.equal(hasVerifiedDufoodieLink({}), false);
});

test("parseDufoodieSlug reads the page name from Dufoodie links and plain names", () => {
  assert.equal(parseDufoodieSlug("https://www.dufoodie.ae/r/ravi-restaurant"), "ravi-restaurant");
  assert.equal(parseDufoodieSlug("  dufoodie.ae/r/Ravi-Restaurant/?utm_source=x "), "ravi-restaurant");
  assert.equal(parseDufoodieSlug("ravi-restaurant"), "ravi-restaurant");
});

test("parseDufoodieSlug refuses other sites and text that is not a page name", () => {
  assert.equal(parseDufoodieSlug("https://evil.example/r/ravi"), null);
  assert.equal(parseDufoodieSlug("https://dufoodie.ae.evil.example/r/ravi"), null);
  assert.equal(parseDufoodieSlug("javascript:alert(1)"), null);
  assert.equal(parseDufoodieSlug("https://www.dufoodie.ae/"), null);
  assert.equal(parseDufoodieSlug("https://www.dufoodie.ae/r"), null);
  assert.equal(parseDufoodieSlug("my restaurant!"), null);
  assert.equal(parseDufoodieSlug(""), null);
});
