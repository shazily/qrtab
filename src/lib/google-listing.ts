/** Pure parsing: saving a Google link never needs a network request. */
export function validGooglePlaceId(value: unknown): boolean {
  return typeof value === "string" && /^(?:ChIJ[A-Za-z0-9_-]+|[A-Za-z0-9_-]{20,255})$/.test(value.trim());
}
export function cleanGoogleUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    const host = url.hostname.toLowerCase();
    const google = /(^|\.)google\.(com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port ||
      !(google || ["maps.app.goo.gl", "goo.gl", "g.page", "share.google"].includes(host))) return null;
    return url.href;
  } catch { return null; }
}
export type GoogleListing = { placeId: string | null; url: string | null };
export function normalizeGoogleListing(value: unknown): GoogleListing | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (!text) return { placeId: null, url: null };
  // Schemes other than HTTP(S) are never interpreted as a pasted link.
  if (/^[a-z][a-z0-9+.-]*:/i.test(text) && !/^https?:\/\//i.test(text)) return null;
  if (validGooglePlaceId(text)) return { placeId: text, url: null };
  const candidates = text.match(/(?:https?:\/\/|(?:[\w-]+\.)*(?:google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})|maps\.app\.goo\.gl|goo\.gl|g\.page|share\.google)\/)[^\s<>"']+/gi) ?? [];
  for (const candidate of candidates) {
    const url = cleanGoogleUrl((/^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`).replace(/[.,;!?)}\]]+$/, ""));
    if (!url) continue;
    const parsed = new URL(url);
    const explicit = parsed.searchParams.get("placeid") ?? parsed.searchParams.get("place_id") ?? parsed.searchParams.get("query_place_id");
    let decoded = url;
    try { decoded = decodeURIComponent(url); } catch { /* retain a valid URL with malformed escapes */ }
    const embedded = decoded.match(/(?:!1s|place_id:)(ChIJ[A-Za-z0-9_-]+)/)?.[1];
    return { placeId: explicit && validGooglePlaceId(explicit) ? explicit.trim() : embedded ?? null, url };
  }
  return null;
}
/** Existing IDs win; URLs are never placed inside a placeid parameter. */
export function googleListingDestination(placeId: unknown, listingUrl?: unknown): string | null {
  if (typeof placeId === "string" && validGooglePlaceId(placeId)) return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId.trim())}`;
  return cleanGoogleUrl(listingUrl);
}
/** Directions use saved restaurant identity, never a review URL as a place ID. */
export function googleDirectionsDestination(placeId: unknown, name: string, address?: string | null): string | null {
  const validId = typeof placeId === "string" && validGooglePlaceId(placeId);
  if (!validId && !address?.trim()) return null;
  const url = new URL("https://www.google.com/maps/dir/");
  url.searchParams.set("api", "1");
  url.searchParams.set("destination", [name, address?.trim()].filter(Boolean).join(", "));
  if (validId) url.searchParams.set("destination_place_id", placeId.trim());
  return url.href;
}
/** Invalid input leaves a saved listing untouched. A new URL without an ID clears stale identity. */
export function googleListingPatch(input: unknown) {
  const listing = normalizeGoogleListing(input);
  return listing ? { google_place_id: listing.placeId, google_listing_url: listing.url } : {};
}
