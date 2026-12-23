import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readReviewReward, usableChannels, rewardBlocker, issueBlocker, newRewardCode, codeStatus, uaeDayStart, menuEventInput, defaultReviewReward, channelUrl, guestCtxInput, issuedRewardInput, claimedRewardInput, rewardReceiptInput } from "./review-reward";

const item = "11111111-1111-4111-8111-111111111111";
const on = { ...defaultReviewReward, enabled: true, itemId: item, channels: ["google", "instagram"] as ("google" | "instagram")[] };

test("review rewards are off until a manager switches them on", () => {
  assert.equal(readReviewReward({}).enabled, false);
  assert.equal(readReviewReward({ enabled: true, codeMinutes: 999 }).enabled, false);
  assert.match(rewardBlocker(readReviewReward(null), ["google"], true) ?? "", /switched off/);
});
test("a channel only counts when the restaurant has that page", () => {
  assert.deepEqual(usableChannels(on, { google: false, instagram: true }), ["instagram"]);
  assert.match(rewardBlocker(on, [], true) ?? "", /Instagram/);
});
test("the reward needs an available dish", () => {
  assert.match(rewardBlocker({ ...on, itemId: null }, ["instagram"], false) ?? "", /Choose an available dish/);
  assert.match(rewardBlocker(on, ["instagram"], false) ?? "", /Choose an available dish/);
  assert.equal(rewardBlocker(on, ["instagram"], true), null);
});
test("staff cannot issue past the manager's daily limit or for another channel", () => {
  const base = { config: { ...on, maxPerDay: 2 }, usable: ["instagram" as const], itemActive: true };
  assert.equal(issueBlocker({ ...base, channel: "instagram", issuedToday: 1 }), null);
  assert.match(issueBlocker({ ...base, channel: "instagram", issuedToday: 2 }) ?? "", /limit of 2/);
  assert.match(issueBlocker({ ...base, channel: "google", issuedToday: 0 }) ?? "", /cannot unlock rewards/);
});
test("codes are always four digits", () => {
  assert.equal(newRewardCode(() => 7), "0007");
  assert.equal(newRewardCode(() => 9999), "9999");
});
test("a code is single-use and short-lived", () => {
  const now = new Date("2026-12-15T12:00:00Z");
  assert.equal(codeStatus({ redeemed_at: null, expires_at: "2026-12-15T12:10:00Z" }, now), "live");
  assert.equal(codeStatus({ redeemed_at: null, expires_at: "2026-12-15T11:59:59Z" }, now), "expired");
  assert.equal(codeStatus({ redeemed_at: "2026-12-15T11:50:00Z", expires_at: "2026-12-15T12:10:00Z" }, now), "claimed");
});
test("the daily limit follows the UAE calendar day", () => {
  assert.equal(uaeDayStart(new Date("2026-12-15T21:30:00Z")), "2026-12-15T20:00:00.000Z");
  assert.equal(uaeDayStart(new Date("2026-12-15T19:59:00Z")), "2026-12-14T20:00:00.000Z");
});
test("menu reach only accepts known events", () => {
  assert.equal(menuEventInput.safeParse({ kind: "dish_view", ref: "not-an-id" }).success, false);
  assert.equal(menuEventInput.safeParse({ kind: "link_click", ref: "https://evil.example" }).success, false);
  assert.equal(menuEventInput.safeParse({ kind: "qr_scan" }).success, true);
});

test("guests are only sent to pages the restaurant really linked", () => {
  assert.equal(channelUrl("google", " ", null), null);
  assert.match(channelUrl("google", "ChIJ123", null) ?? "", /writereview\?placeid=ChIJ123$/);
  assert.equal(channelUrl("instagram", null, "javascript:alert(1)"), null);
  assert.equal(channelUrl("instagram", null, "https://instagram.com/cafe"), "https://instagram.com/cafe");
});

test("a claim must name the table's QR details", () => {
  const ok = { slug: "cafe", branchId: "11111111-1111-4111-8111-111111111111", tableId: "11111111-1111-4111-8111-111111111112", token: "abc" };
  assert.equal(guestCtxInput.safeParse(ok).success, true);
  assert.equal(guestCtxInput.safeParse({ ...ok, token: "" }).success, false);
  assert.deepEqual(Object.keys(guestCtxInput.parse({ ...ok, visitId: "x" })).sort(), ["branchId", "slug", "tableId", "token"]);
});

test("issued codes accept database timestamps with timezone offsets", () => {
  assert.equal(issuedRewardInput.parse({ code: "0007", expiresAt: "2026-12-17T07:54:12.671038+00:00", table: "1", title: "Dessert" }).code, "0007");
});

test("a successful claim requires a persisted receipt rather than browser reward text", () => {
  assert.equal(claimedRewardInput.safeParse({ ok: true, title: "Dessert", redeemedAt: "2026-12-17T07:54:12+00:00" }).success, false);
  assert.equal(rewardReceiptInput.parse({ receiptId: item, title: "Dessert", redeemedAt: "2026-12-17T07:54:12+00:00" }).receiptId, item);
});

test("Google reviews stay independent of rewards even in old settings", () => {
  assert.deepEqual(readReviewReward(on).channels, ["instagram"]);
  assert.deepEqual(usableChannels(on, { google: true, instagram: true }), ["instagram"]);
  assert.match(issueBlocker({ config: on, usable: ["google"], itemActive: true, channel: "google", issuedToday: 0 }) ?? "", /cannot unlock rewards/);
});

test("Google channel supports URL-only listings safely", () => {
  assert.equal(channelUrl("google", null, null, "https://share.google/abc"), "https://share.google/abc");
  assert.equal(channelUrl("google", "https://g.page/cafe", null), null);
});
