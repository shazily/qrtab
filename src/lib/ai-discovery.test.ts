import test from "node:test";
import assert from "node:assert/strict";
import { classifyAiRequest, isPublicMenuPage, summarizeDiscovery } from "./ai-discovery";

const req = (headers: Record<string, string>, url = "https://qrtab.dufoodie.ae/r/cafe") => new Request(url, { headers });
const agent = (ua: string) => classifyAiRequest(req({ "user-agent": ua }));

test("assistants and search engines are recognised by their specific names first", () => {
  assert.deepEqual(agent("Mozilla/5.0 (compatible; OAI-SearchBot/1.0)"), { platform: "chatgpt", event_type: "search_index" });
  assert.deepEqual(agent("Mozilla/5.0 ChatGPT-User/1.0"), { platform: "chatgpt", event_type: "live_lookup" });
  assert.deepEqual(agent("GPTBot/1.2"), { platform: "chatgpt", event_type: "training_crawl" });
  assert.deepEqual(agent("Claude-SearchBot/1.0"), { platform: "claude", event_type: "search_index" });
  assert.deepEqual(agent("Claude-User/1.0"), { platform: "claude", event_type: "live_lookup" });
  assert.deepEqual(agent("ClaudeBot/1.0"), { platform: "claude", event_type: "training_crawl" });
  assert.deepEqual(agent("Perplexity-User/1.0"), { platform: "perplexity", event_type: "live_lookup" });
  assert.deepEqual(agent("PerplexityBot/1.0"), { platform: "perplexity", event_type: "search_index" });
  assert.deepEqual(agent("Mozilla/5.0 (compatible; Googlebot/2.1)"), { platform: "google", event_type: "search_index" });
});

test("diners arriving from an assistant count as clicks", () => {
  const click = (referer: string) => classifyAiRequest(req({ "user-agent": "Mozilla/5.0 Safari", referer }));
  assert.deepEqual(classifyAiRequest(req({}, "https://qrtab.dufoodie.ae/r/cafe?utm_source=chatgpt.com")), { platform: "chatgpt", event_type: "diner_click" });
  assert.deepEqual(click("https://chatgpt.com/c/1"), { platform: "chatgpt", event_type: "diner_click" });
  assert.deepEqual(click("https://chat.openai.com/"), { platform: "chatgpt", event_type: "diner_click" });
  assert.deepEqual(click("https://claude.ai/chat/1"), { platform: "claude", event_type: "diner_click" });
  assert.deepEqual(click("https://www.perplexity.ai/search"), { platform: "perplexity", event_type: "diner_click" });
  assert.deepEqual(click("https://gemini.google.com/app"), { platform: "gemini", event_type: "diner_click" });
  assert.deepEqual(click("https://copilot.microsoft.com/"), { platform: "copilot", event_type: "diner_click" });
  assert.deepEqual(click("https://www.bing.com/chat?q=x"), { platform: "copilot", event_type: "diner_click" });
});

test("ordinary visitors and malformed details are ignored without failing", () => {
  assert.equal(agent("Mozilla/5.0 (iPhone) Safari"), null);
  assert.equal(classifyAiRequest(req({ referer: "https://www.bing.com/search?q=x" })), null);
  assert.equal(classifyAiRequest(req({ referer: "https://www.google.com/" })), null);
  assert.equal(classifyAiRequest(req({ referer: "not a url ::" })), null);
  assert.equal(classifyAiRequest({ url: "::bad", headers: new Headers() } as Request), null);
  assert.equal(classifyAiRequest({} as Request), null);
});

test("only the public menu page itself is counted", () => {
  assert.equal(isPublicMenuPage(req({})), true);
  assert.equal(isPublicMenuPage(req({}, "https://x.test/_serverFn/abc")), false);
  assert.equal(isPublicMenuPage(req({}, "https://x.test/order/cafe/b/t?token=1")), false);
  assert.equal(isPublicMenuPage(req({}, "https://x.test/admin/1/setup")), false);
});

test("headline figures exclude training reads", () => {
  const summary = summarizeDiscovery([
    { platform: "google", event_type: "search_index", hit_count: 5 },
    { platform: "chatgpt", event_type: "live_lookup", hit_count: 3 },
    { platform: "chatgpt", event_type: "diner_click", hit_count: 2 },
    { platform: "chatgpt", event_type: "training_crawl", hit_count: 40 },
  ]);
  assert.equal(summary.reads, 8);
  assert.equal(summary.liveLookups, 3);
  assert.equal(summary.searchIndexing, 5);
  assert.equal(summary.clicks, 2);
  assert.equal(summary.trainingReads, 40);
  assert.equal(summary.empty, false);
  assert.deepEqual(summary.platforms.find((p) => p.platform === "chatgpt"), { platform: "chatgpt", label: "ChatGPT", reads: 3, clicks: 2 });
  assert.equal(summarizeDiscovery([{ platform: "claude", event_type: "training_crawl", hit_count: 9 }]).empty, true);
});
