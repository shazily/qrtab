import { parseHandoffResponse, parseStatusResponse, type AiVisibilityState, type HandoffRequest } from "./ai-visibility-bridge";
import { DUFOODIE_ORIGIN } from "./dufoodie-utm";
import { signIntegrationPayload } from "./integration-signing";

export type BridgeConfig = { secret: string; origin: string };
type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

/** Null until the shared secret is configured; the dashboard then keeps the plain link. */
export function bridgeConfig(env: Record<string, string | undefined> = process.env): BridgeConfig | null {
  const secret = env["INTEGRATION_WEBHOOK_SECRET"];
  if (!secret) return null;
  const override = env["DUFOODIE_INTEGRATION_ORIGIN"]?.trim();
  if (!override) return { secret, origin: DUFOODIE_ORIGIN };
  try {
    const url = new URL(override);
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    return url.protocol === "https:" || local ? { secret, origin: url.origin } : null;
  } catch {
    return null;
  }
}

export class BridgeError extends Error {
  constructor(readonly status: number) {
    super(`Dufoodie bridge responded ${status}`);
  }
}

async function post(config: BridgeConfig, action: "handoff" | "status", payload: unknown, timeoutMs: number, fetcher: Fetcher): Promise<unknown> {
  const body = JSON.stringify(payload);
  const timestamp = Math.floor(Date.now() / 1000);
  const response = await fetcher(`${config.origin}/api/integration/v1/ai-visibility/${action}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      "X-Integration-Timestamp": String(timestamp),
      "X-Integration-Signature": signIntegrationPayload(config.secret, timestamp, body),
    },
    body,
    // A redirect would carry the signed payload somewhere else.
    redirect: "manual",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new BridgeError(response.status);
  return response.json();
}

export async function requestHandoff(config: BridgeConfig, payload: HandoffRequest, fetcher: Fetcher = fetch): Promise<string> {
  const url = parseHandoffResponse(await post(config, "handoff", payload, 10_000, fetcher), config.origin);
  if (!url) throw new BridgeError(502);
  return url;
}

export async function requestStatus(config: BridgeConfig, tenantId: string, branchId: string | null, fetcher: Fetcher = fetch): Promise<AiVisibilityState> {
  const state = parseStatusResponse(await post(config, "status", { tenant_id: tenantId, branch_id: branchId }, 6_000, fetcher), config.origin);
  if (!state) throw new BridgeError(502);
  return state;
}
