import { z } from "zod";

export const REWARD_CHANNELS = ["google", "instagram"] as const;
export type RewardChannel = (typeof REWARD_CHANNELS)[number];
export const CHANNEL_LABEL: Record<RewardChannel, string> = { google: "Google review", instagram: "Instagram post" };

export const reviewRewardInput = z.object({
  enabled: z.boolean(),
  channels: z.array(z.enum(REWARD_CHANNELS)).max(REWARD_CHANNELS.length),
  itemId: z.string().uuid().nullable(),
  codeMinutes: z.number().int().min(5).max(60),
  maxPerDay: z.number().int().min(1).max(200),
});
export type ReviewRewardConfig = z.infer<typeof reviewRewardInput>;
export const defaultReviewReward: ReviewRewardConfig = { enabled: false, channels: ["instagram"], itemId: null, codeMinutes: 15, maxPerDay: 20 };

/** Stored settings are never trusted blindly: anything malformed falls back to "off". */
export function readReviewReward(raw: unknown): ReviewRewardConfig {
  const parsed = reviewRewardInput.safeParse({ ...defaultReviewReward, ...(raw && typeof raw === "object" ? raw : {}) });
  return parsed.success ? { ...parsed.data, channels: [...new Set(parsed.data.channels)].filter((c) => c !== "google") } : defaultReviewReward;
}

/** A channel only counts when the restaurant has a page for guests to post on. */
export function usableChannels(config: ReviewRewardConfig, links: { google: boolean; instagram: boolean }): RewardChannel[] {
  return config.channels.filter((c) => c !== "google" && links[c]);
}

/** Why guests cannot be offered the reward right now, or null when it is live. */
export function rewardBlocker(config: ReviewRewardConfig, usable: RewardChannel[], itemActive: boolean): string | null {
  if (!config.enabled) return "Review rewards are switched off.";
  if (!config.itemId || !itemActive) return "Choose an available dish as the reward.";
  if (!usable.length) return "Add your Instagram link first.";
  return null;
}

export function issueBlocker(input: { config: ReviewRewardConfig; usable: RewardChannel[]; itemActive: boolean; channel: string; issuedToday: number }): string | null {
  if (input.channel === "google") return "Google reviews cannot unlock rewards. Ask for an honest review without an incentive.";
  const off = rewardBlocker(input.config, input.usable, input.itemActive);
  if (off) return off;
  if (!input.usable.includes(input.channel as RewardChannel)) return "That channel is not part of this reward.";
  if (input.issuedToday >= input.config.maxPerDay) return `Today's limit of ${input.config.maxPerDay} reward codes is reached.`;
  return null;
}

/** Always four digits, leading zeros kept. `random` returns an integer below its argument. */
export function newRewardCode(random: (below: number) => number): string {
  return String(random(10000)).padStart(4, "0");
}

export const rewardReceiptInput = z.object({ receiptId: z.string().uuid(), title: z.string(), redeemedAt: z.string().datetime({ offset: true }) });
export const issuedRewardInput = z.object({ code: z.string().regex(/^[0-9]{4}$/), expiresAt: z.string().datetime({ offset: true }), table: z.string(), title: z.string() });
export const claimedRewardInput = z.discriminatedUnion("ok", [
  rewardReceiptInput.extend({ ok: z.literal(true) }),
  z.object({ ok: z.literal(false), message: z.string() }),
]);

export type CodeRow = { redeemed_at: string | null; expires_at: string };
export function codeStatus(row: CodeRow, now: Date): "claimed" | "expired" | "live" {
  if (row.redeemed_at) return "claimed";
  return new Date(row.expires_at).getTime() > now.getTime() ? "live" : "expired";
}

/** Start of the current UAE calendar day (UTC+4, no daylight saving) as an ISO instant. */
export function uaeDayStart(now: Date): string {
  const shifted = new Date(now.getTime() + 4 * 3600_000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 4 * 3600_000).toISOString();
}

export const LINK_REFS = ["google_review", "instagram", "facebook", "tiktok", "youtube", "website"] as const;
export const menuEventInput = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("qr_scan") }),
  z.object({ kind: z.literal("dish_view"), ref: z.string().uuid() }),
  z.object({ kind: z.literal("link_click"), ref: z.enum(LINK_REFS) }),
]);
export type MenuEvent = z.infer<typeof menuEventInput>;

/** What a guest's phone sends to prove it scanned this table's QR code. Extra fields are dropped. */
export const guestCtxInput = z.object({ slug: z.string().min(1).max(160), branchId: z.string().uuid(), tableId: z.string().uuid(), token: z.string().min(1).max(200) });
export type GuestCtx = z.infer<typeof guestCtxInput>;

/** Where a guest posts for each channel; null when the restaurant has not linked that page. */
export function channelUrl(channel: RewardChannel, placeId: unknown, instagram: unknown): string | null {
  if (channel === "google") return typeof placeId === "string" && placeId.trim() ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId.trim())}` : null;
  return typeof instagram === "string" && /^https:\/\//i.test(instagram.trim()) ? instagram.trim() : null;
}
