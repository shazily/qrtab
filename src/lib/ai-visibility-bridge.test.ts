import test from "node:test";
import assert from "node:assert/strict";
import { buildHandoffRequest, buildMenuSnapshot, canRequestAgain, contactRole, hasAvailableDishes, parseHandoffResponse, parseStatusResponse, progressFor, resolveBranchId, type BridgeSource } from "./ai-visibility-bridge";
import { BridgeError, bridgeConfig, requestHandoff, requestStatus } from "./ai-visibility-bridge.server";
import { verifyIntegrationSignature } from "./integration-signing";

const source: BridgeSource = {
  restaurant: {
    id: "r1", name: " Spice Route ", google_listing_url: "https://share.google/spice", google_place_id: "ChIJabc",
    social_links: { Instagram: "https://instagram.com/spice", Website: "https://spice.example", Facebook: "https://facebook.com/spice" },
    dufoodie_slug: "spice-route", dufoodie_link_status: "verified",
  },
  branches: [{ id: "b1", name: "Main", address: "Dubai Marina" }],
  categories: [{ id: "c1", name: "Mains" }, { id: "c2", name: "Empty" }],
  items: [
    { id: "1", category_id: "c1", name: "Biryani", base_price: "42.50", notes: "Slow cooked", is_active: true, is_available: true },
    { id: "2", category_id: "c1", name: "Korma", base_price: 0, is_active: true, is_available: false },
    { id: "3", category_id: "c1", name: "Archived", base_price: 10, is_active: false, is_available: true },
    { id: "4", category_id: null, name: "Water", base_price: 3, is_active: true, is_available: true },
  ],
  variants: [{ menu_item_id: "1", variant_name: "Half", price: 25.5 }],
  account: { roles: ["owner"], name: "Asha Rao", email: "asha@example.com" },
};

test("menu snapshot keeps active dishes, fractional prices, variants and sold-out state", () => {
  assert.deepEqual(buildMenuSnapshot(source), {
    categories: [
      { name: "Mains", items: [
        { name: "Biryani", description: "Slow cooked.", price: 42.5, currency: "AED", available: true, variants: [{ name: "Half", price: 25.5 }] },
        { name: "Korma", description: null, price: null, currency: "AED", available: false },
      ] },
      { name: "Other dishes", items: [{ name: "Water", description: null, price: 3, currency: "AED", available: true }] },
    ],
  });
  assert.equal(hasAvailableDishes(buildMenuSnapshot(source)), true);
  assert.equal(hasAvailableDishes(buildMenuSnapshot({ ...source, items: source.items.map((i) => ({ ...i, is_available: false })) })), false);
});

test("handoff collects restaurant, links and contact", () => {
  const req = buildHandoffRequest(source, null);
  assert.equal(req.tenant_id, "r1");
  assert.equal(req.branch_id, null);
  assert.deepEqual(req.restaurant, {
    name: "Spice Route", address: "Dubai Marina", website: "https://spice.example/", instagram: "https://instagram.com/spice",
    google_listing_url: "https://share.google/spice", google_place_id: "ChIJabc", dufoodie_slug: "spice-route",
  });
  assert.deepEqual(req.branches, [{ id: "b1", name: "Main", address: "Dubai Marina" }]);
  assert.deepEqual(req.contact, { name: "Asha Rao", email: "asha@example.com", role: "owner" });
});

test("unverified slugs, bad links and email-like names are left out", () => {
  const req = buildHandoffRequest({
    ...source,
    restaurant: { id: "r1", name: "X", dufoodie_slug: "x-y", dufoodie_link_status: "suggested", google_listing_url: "https://evil.example", social_links: { Website: "javascript:alert(1)" } },
    branches: [],
    account: { roles: ["manager"], name: "m@example.com", email: "m@example.com" },
  }, null);
  assert.deepEqual(req.restaurant, { name: "X" });
  assert.deepEqual(req.contact, { email: "m@example.com", role: "manager" });
});

test("only owners and managers, and a real branch when there are several", () => {
  assert.equal(contactRole(["waiter"]), null);
  assert.equal(contactRole([]), null);
  assert.throws(() => buildHandoffRequest({ ...source, account: { roles: ["kitchen"] } }, null));
  const branches = [{ id: "b1", name: "One" }, { id: "b2", name: "Two", address: "JLT" }];
  assert.deepEqual(resolveBranchId(branches, "other"), { ok: false });
  assert.deepEqual(resolveBranchId(source.branches, "b1"), { ok: true, branchId: null });
  assert.throws(() => buildHandoffRequest({ ...source, branches }, null));
  const req = buildHandoffRequest({ ...source, branches }, "b2");
  assert.equal(req.branch_id, "b2");
  assert.equal(req.restaurant.address, undefined);
});

const code = "qhc_" + "a".repeat(43);
const handoff = { code, url: `https://www.dufoodie.ae/ai-visibility#handoff=${code}`, expires_at: "2026-12-29T12:00:00Z" };

test("handoff links must be Dufoodie's and keep the code in the fragment", () => {
  const url = new URL(parseHandoffResponse(handoff)!);
  assert.equal(url.hash, `#handoff=${code}`);
  assert.equal(url.searchParams.get("utm_source"), "qrtab");
  assert.ok(!url.search.includes(code));
  assert.equal(parseHandoffResponse({ ...handoff, url: `https://evil.example/ai-visibility#handoff=${code}` }), null);
  assert.equal(parseHandoffResponse({ ...handoff, url: `https://www.dufoodie.ae/ai-visibility?handoff=${code}` }), null);
  assert.equal(new URL(parseHandoffResponse(handoff, "http://127.0.0.1:3002")!).origin, "http://127.0.0.1:3002");
});

test("status parsing validates links and tolerates a missing summary", () => {
  assert.equal(parseStatusResponse({ status: "weird" }), null);
  assert.deepEqual(parseStatusResponse({ status: "none" }), { status: "none", submittedAt: null, report: null, consultUrl: null });
  const report = "https://www.dufoodie.ae/ai-visibility/report/rpt_1";
  const state = parseStatusResponse({ status: "sent", submitted_at: "2026-11-01T00:00:00Z", report: { url: report, score: null, dufoodie_fixes: ["Fix", 3], restaurant_fixes: null }, consult_url: "https://www.dufoodie.ae/ai-visibility?intent=consult" })!;
  assert.deepEqual(state.report, { url: report, score: null, dufoodieFixes: ["Fix"], restaurantFixes: [] });
  assert.equal(new URL(state.consultUrl!).searchParams.get("intent"), "consult");
  assert.equal(parseStatusResponse({ status: "sent", report: { url: "javascript:alert(1)" } })!.report, null);
  assert.equal(canRequestAgain(state, Date.parse("2026-11-20T00:00:00Z")), false);
  assert.equal(canRequestAgain(state, Date.parse("2026-12-01T00:00:00Z")), true);
  assert.equal(canRequestAgain({ ...state, status: "generating", report: null }, Date.parse("2027-06-01T00:00:00Z")), false);
  assert.equal(progressFor("generating")?.step, 1);
  assert.equal(progressFor("none"), null);
});

test("bridge is off without a secret or with an unsafe origin", () => {
  assert.equal(bridgeConfig({}), null);
  assert.deepEqual(bridgeConfig({ INTEGRATION_WEBHOOK_SECRET: "s" }), { secret: "s", origin: "https://www.dufoodie.ae" });
  assert.equal(bridgeConfig({ INTEGRATION_WEBHOOK_SECRET: "s", DUFOODIE_INTEGRATION_ORIGIN: "http://example.com" }), null);
});

test("requests are signed with the integration scheme", async () => {
  const config = { secret: "test-secret", origin: "https://www.dufoodie.ae" };
  const seen: string[] = [];
  const fetcher = async (url: string, init: RequestInit) => {
    seen.push(url);
    const h = new Headers(init.headers);
    assert.deepEqual(verifyIntegrationSignature(config.secret, h.get("X-Integration-Timestamp"), h.get("X-Integration-Signature"), String(init.body)), { valid: true });
    assert.equal(init.redirect, "manual");
    return Response.json(url.endsWith("/handoff") ? handoff : { status: "pending_report" });
  };
  assert.ok((await requestHandoff(config, buildHandoffRequest(source, null), fetcher)).endsWith(`#handoff=${code}`));
  assert.equal((await requestStatus(config, "r1", null, fetcher)).status, "pending_report");
  assert.deepEqual(seen, ["https://www.dufoodie.ae/api/integration/v1/ai-visibility/handoff", "https://www.dufoodie.ae/api/integration/v1/ai-visibility/status"]);
  await assert.rejects(requestStatus(config, "r1", null, async () => new Response("", { status: 503 })), (e) => e instanceof BridgeError && e.status === 503);
});
