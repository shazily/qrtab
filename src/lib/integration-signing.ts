import { createHmac, timingSafeEqual } from "node:crypto";

/** Maximum clock skew allowed for replay window (±300 seconds). */
const MAX_TIMESTAMP_DRIFT_SECONDS = 300;

/** HMAC-SHA256 hex signature for integration webhooks. */
export function signIntegrationPayload(secret: string, timestamp: number, body: string): string {
  const data = `${timestamp}.${body}`;
  return createHmac("sha256", secret).update(data, "utf8").digest("hex");
}

export type SignatureVerificationResult =
  | { valid: true }
  | { valid: false; reason: "missing_secret" | "missing_headers" | "invalid_timestamp" | "timestamp_expired" | "signature_mismatch" };

/**
 * Verifies HMAC-SHA256 signature and timestamp replay window for integration webhooks.
 * Headers: X-Integration-Timestamp (Unix seconds), X-Integration-Signature (hex HMAC-SHA256).
 * Returns { valid: true } or { valid: false, reason } for failed verification.
 */
export function verifyIntegrationSignature(
  secret: string | undefined,
  timestamp: string | null,
  signature: string | null,
  body: string
): SignatureVerificationResult {
  if (!secret) return { valid: false, reason: "missing_secret" };
  if (!timestamp || !signature) return { valid: false, reason: "missing_headers" };

  const ts = parseInt(timestamp, 10);
  if (Number.isNaN(ts) || ts <= 0) return { valid: false, reason: "invalid_timestamp" };

  const now = Math.floor(Date.now() / 1000);
  const drift = Math.abs(now - ts);
  if (drift > MAX_TIMESTAMP_DRIFT_SECONDS) return { valid: false, reason: "timestamp_expired" };

  const expected = signIntegrationPayload(secret, ts, body);
  const providedBuffer = Buffer.from(signature, "hex");
  const expectedBuffer = Buffer.from(expected, "hex");

  if (providedBuffer.length !== expectedBuffer.length) return { valid: false, reason: "signature_mismatch" };
  if (!timingSafeEqual(providedBuffer, expectedBuffer)) return { valid: false, reason: "signature_mismatch" };

  return { valid: true };
}

/**
 * Middleware helper: extracts signature headers and body, verifies, and returns a 503 Response on failure.
 * Returns null if verification succeeds, allowing the handler to proceed.
 */
export async function verifyIntegrationRequest(request: Request): Promise<Response | null> {
  const secret = process.env["INTEGRATION_WEBHOOK_SECRET"];
  if (!secret) {
    return new Response(JSON.stringify({ error: "Service unavailable", code: "SECRET_NOT_CONFIGURED" }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const timestamp = request.headers.get("X-Integration-Timestamp");
  const signature = request.headers.get("X-Integration-Signature");
  const body = await request.text();

  const result = verifyIntegrationSignature(secret, timestamp, signature, body);
  if (!result.valid) {
    const status = result.reason === "missing_secret" ? 503 : 401;
    return new Response(JSON.stringify({ error: "Unauthorized", code: result.reason.toUpperCase() }), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  }

  return null;
}

/** Parses JSON body after signature verification (body already consumed). */
export function parseVerifiedBody<T>(body: string): T | null {
  try {
    return JSON.parse(body) as T;
  } catch {
    return null;
  }
}
