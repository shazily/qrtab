import { test } from "node:test";
import assert from "node:assert/strict";
import { signIntegrationPayload, verifyIntegrationSignature } from "./integration-signing";

const TEST_SECRET = "test-webhook-secret-12345";

test("signIntegrationPayload produces consistent hex HMAC-SHA256", () => {
  const signature = signIntegrationPayload(TEST_SECRET, 1700000000, '{"action":"confirm"}');
  assert.equal(typeof signature, "string");
  assert.equal(signature.length, 64);
  assert.match(signature, /^[a-f0-9]{64}$/);
  const signature2 = signIntegrationPayload(TEST_SECRET, 1700000000, '{"action":"confirm"}');
  assert.equal(signature, signature2);
});

test("verifyIntegrationSignature accepts valid signature within replay window", () => {
  const now = Math.floor(Date.now() / 1000);
  const body = '{"action":"confirm","qrtabSlug":"ravi"}';
  const signature = signIntegrationPayload(TEST_SECRET, now, body);
  const result = verifyIntegrationSignature(TEST_SECRET, String(now), signature, body);
  assert.deepEqual(result, { valid: true });
});

test("verifyIntegrationSignature rejects missing secret", () => {
  const result = verifyIntegrationSignature(undefined, "1700000000", "abc", "{}");
  assert.deepEqual(result, { valid: false, reason: "missing_secret" });
});

test("verifyIntegrationSignature rejects missing headers", () => {
  const result1 = verifyIntegrationSignature(TEST_SECRET, null, "abc", "{}");
  assert.deepEqual(result1, { valid: false, reason: "missing_headers" });
  const result2 = verifyIntegrationSignature(TEST_SECRET, "123", null, "{}");
  assert.deepEqual(result2, { valid: false, reason: "missing_headers" });
});

test("verifyIntegrationSignature rejects invalid timestamp", () => {
  const result = verifyIntegrationSignature(TEST_SECRET, "not-a-number", "abc", "{}");
  assert.deepEqual(result, { valid: false, reason: "invalid_timestamp" });
});

test("verifyIntegrationSignature rejects expired timestamp outside ±300s window", () => {
  const oldTimestamp = Math.floor(Date.now() / 1000) - 400;
  const body = '{}';
  const signature = signIntegrationPayload(TEST_SECRET, oldTimestamp, body);
  const result = verifyIntegrationSignature(TEST_SECRET, String(oldTimestamp), signature, body);
  assert.deepEqual(result, { valid: false, reason: "timestamp_expired" });
});

test("verifyIntegrationSignature rejects signature mismatch", () => {
  const now = Math.floor(Date.now() / 1000);
  const result = verifyIntegrationSignature(TEST_SECRET, String(now), "0".repeat(64), "{}");
  assert.deepEqual(result, { valid: false, reason: "signature_mismatch" });
});

test("verifyIntegrationSignature rejects tampered body", () => {
  const now = Math.floor(Date.now() / 1000);
  const originalBody = '{"action":"confirm"}';
  const signature = signIntegrationPayload(TEST_SECRET, now, originalBody);
  const tamperedBody = '{"action":"remove"}';
  const result = verifyIntegrationSignature(TEST_SECRET, String(now), signature, tamperedBody);
  assert.deepEqual(result, { valid: false, reason: "signature_mismatch" });
});
