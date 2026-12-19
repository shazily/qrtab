export const SOCIAL_REFS = { Instagram: "instagram", Facebook: "facebook", TikTok: "tiktok", YouTube: "youtube", Website: "website" } as const;
export type SocialPlatform = keyof typeof SOCIAL_REFS;
/** Only manager-saved HTTPS links count; counters never accept a guest-supplied URL. */
export function hasSocialLink(links: unknown, platform: SocialPlatform): boolean {
  if (!links || typeof links !== "object") return false;
  const value = (links as Record<string, unknown>)[platform];
  if (typeof value !== "string") return false;
  try { const u = new URL(value); return u.protocol === "https:" && !u.username && !u.password; } catch { return false; }
}
