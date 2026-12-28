export const AI_PLATFORMS = ["google", "chatgpt", "claude", "perplexity", "gemini", "copilot"] as const;
export type AiPlatform = (typeof AI_PLATFORMS)[number];
export type AiEventType = "search_index" | "live_lookup" | "diner_click" | "training_crawl";
export type AiDiscoveryEvent = { platform: AiPlatform; event_type: AiEventType };

export const AI_PLATFORM_LABEL: Record<AiPlatform, string> = {
  google: "Google", chatgpt: "ChatGPT", claude: "Claude", perplexity: "Perplexity", gemini: "Gemini", copilot: "Copilot",
};

// Order matters: the specific names come before the general ones they could be confused with.
const AGENTS: [string, AiPlatform, AiEventType][] = [
  ["oai-searchbot", "chatgpt", "search_index"],
  ["chatgpt-user", "chatgpt", "live_lookup"],
  ["gptbot", "chatgpt", "training_crawl"],
  ["claude-searchbot", "claude", "search_index"],
  ["claude-user", "claude", "live_lookup"],
  ["claudebot", "claude", "training_crawl"],
  ["perplexity-user", "perplexity", "live_lookup"],
  ["perplexitybot", "perplexity", "search_index"],
  ["googlebot", "google", "search_index"],
];

const REFERRERS: Record<string, AiPlatform> = {
  "chatgpt.com": "chatgpt", "chat.openai.com": "chatgpt", "claude.ai": "claude",
  "perplexity.ai": "perplexity", "gemini.google.com": "gemini", "copilot.microsoft.com": "copilot",
};

function parseUrl(value: string | null | undefined) {
  if (!value) return null;
  try { return new URL(value); } catch { return null; }
}
const host = (url: URL) => url.hostname.toLowerCase().replace(/^www\./, "");

/** Recognises search engines, AI assistants and diners arriving from them. Reads nothing that identifies a person. */
export function classifyAiRequest(request: Request): AiDiscoveryEvent | null {
  try {
    const agent = (request.headers.get("user-agent") ?? "").toLowerCase();
    for (const [token, platform, event_type] of AGENTS) if (agent.includes(token)) return { platform, event_type };

    const source = parseUrl(request.url)?.searchParams.get("utm_source")?.trim().toLowerCase();
    if (source === "chatgpt.com") return { platform: "chatgpt", event_type: "diner_click" };

    const referrer = parseUrl(request.headers.get("referer"));
    if (!referrer) return null;
    const from = host(referrer);
    const platform = REFERRERS[from];
    if (platform) return { platform, event_type: "diner_click" };
    if (from === "bing.com" && referrer.pathname.toLowerCase().startsWith("/chat")) return { platform: "copilot", event_type: "diner_click" };
    return null;
  } catch {
    return null;
  }
}

/** Only the public menu page itself counts; its background refreshes and other pages never do. */
export function isPublicMenuPage(request: Request) {
  const url = parseUrl(request.url);
  return Boolean(url && /^\/r\/[^/]+\/?$/.test(url.pathname));
}

export type DiscoveryRow = { platform: string; event_type: string; hit_count: number };

/** Headline figures leave training reads out; they are reported separately. */
export function summarizeDiscovery(rows: DiscoveryRow[]) {
  const total = (type: AiEventType, platform?: AiPlatform) =>
    rows.filter((row) => row.event_type === type && (!platform || row.platform === platform)).reduce((sum, row) => sum + Math.max(0, Number(row.hit_count) || 0), 0);
  const liveLookups = total("live_lookup");
  const searchIndexing = total("search_index");
  const clicks = total("diner_click");
  return {
    reads: liveLookups + searchIndexing,
    liveLookups,
    searchIndexing,
    clicks,
    trainingReads: total("training_crawl"),
    empty: liveLookups + searchIndexing + clicks === 0,
    platforms: AI_PLATFORMS.map((platform) => ({
      platform,
      label: AI_PLATFORM_LABEL[platform],
      reads: total("live_lookup", platform) + total("search_index", platform),
      clicks: total("diner_click", platform),
    })),
  };
}
