export const SOCIAL_PLATFORMS = ["Instagram", "Facebook", "TikTok", "YouTube", "Website"] as const;

export function normalizeSocialLinks(links: Record<string, string>) {
  const result: Record<string, string> = {};
  for (const platform of SOCIAL_PLATFORMS) {
    const value = links[platform]?.trim();
    if (!value) continue;
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error(`${platform} must be a secure https:// link`);
    result[platform] = url.href;
  }
  return result;
}

export type Feedback = { id: string; source: "guest" | "google"; rating: number; text: string; date: string; author?: string; authorUrl?: string };
const RULES = [
  { title: "Service & waiting", pattern: /\b(wait\w*|slow|delay\w*|service|staff|waiter\w*)\b/i, action: "Review peak-hour coverage and ticket handoffs; track order-to-served time next week." },
  { title: "Food temperature", pattern: /\b(cold|lukewarm|temperature|hot food)\b/i, action: "Check the pass-to-table handoff and temperature before dishes leave the kitchen." },
  { title: "Taste & seasoning", pattern: /\b(salt\w*|spic\w*|bland|season\w*|taste|flavou?r\w*)\b/i, action: "Taste-test mentioned dishes and standardise seasoning; offer spice preferences." },
  { title: "Portions & value", pattern: /\b(portion\w*|expensive|price\w*|value|small|overpriced)\b/i, action: "Audit portion consistency and price expectations for the dishes mentioned." },
  { title: "Menu availability", pattern: /\b(unavailable|sold out|out of stock|more options|vegetarian|vegan)\b/i, action: "Review stock-outs and requested menu choices before the next service." },
  { title: "Atmosphere & cleanliness", pattern: /\b(clean\w*|dirty|noise|noisy|music|ambien\w*|atmosphere)\b/i, action: "Check dining-room cleanliness and sound levels during busy service." },
];

/** Each review counts once per theme. Suggestions require repeated improvement evidence, not praise alone. */
export function curateFeedback(reviews: Feedback[], dishNames: string[]) {
  const negative = (r: Feedback) => r.rating <= 3 || /\b(but|however|improve\w*|too|wish|please|should|need\w*|could|not|disappoint\w*)\b/i.test(r.text);
  const unique = [...new Map(reviews.map((r) => [r.id, r])).values()];
  const themes = RULES.map((rule) => {
    const matches = unique.filter((r) => rule.pattern.test(r.text));
    const concerns = matches.filter(negative);
    return { title: rule.title, mentions: matches.length, concerns: concerns.length, guest: matches.filter((r) => r.source === "guest").length, google: matches.filter((r) => r.source === "google").length, action: concerns.length >= 2 ? rule.action : null, evidence: concerns.length ? concerns.slice(0, 3) : matches.slice(0, 2) };
  }).filter((t) => t.mentions > 0).sort((a, b) => b.concerns - a.concerns || b.mentions - a.mentions);
  const dishes = [...new Set(dishNames)].map((name) => {
    const matches = unique.filter((r) => r.text.toLowerCase().includes(name.toLowerCase()));
    const concerns = matches.filter(negative);
    return { name, mentions: matches.length, concerns: concerns.length, action: concerns.length >= 2 ? `Taste-test ${name}, review its preparation and re-check guest feedback next week.` : null, evidence: concerns.length ? concerns.slice(0, 3) : matches.slice(0, 2) };
  }).filter((d) => d.mentions > 0).sort((a, b) => b.concerns - a.concerns || b.mentions - a.mentions);
  return { themes, dishes };
}