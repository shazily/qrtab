/** Dufoodie directory origin for cross-platform links. */
export const DUFOODIE_ORIGIN = "https://www.dufoodie.ae";

/** QRtab → Dufoodie UTM parameters for review/discovery links. */
export const QRTAB_TO_DUFOODIE_UTM = {
  utm_source: "qrtab",
  utm_medium: "menu",
  utm_campaign: "dufoodie_reviews",
} as const;

/** Dufoodie → QRtab recognized UTM source values. */
export const DUFOODIE_UTM_SOURCES = ["dufoodie"] as const;

/** Builds the Dufoodie AI Visibility Report request link, tagged with where in QRtab it was opened. */
/** Builds the Dufoodie homepage link used by QRtab's powered-by branding. */
export function buildDufoodieHomeUrl(medium: "homepage_header" | "public_footer"): string {
  const url = new URL("/", DUFOODIE_ORIGIN);
  url.searchParams.set("utm_source", "qrtab");
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", "powered_by_dufoodie");
  return url.href;
}

export function buildAiVisibilityUrl(medium: "homepage" | "admin_discovery"): string {
  const url = new URL("/ai-visibility", DUFOODIE_ORIGIN);
  url.searchParams.set("utm_source", "qrtab");
  url.searchParams.set("utm_medium", medium);
  url.searchParams.set("utm_campaign", "ai_visibility_report");
  return url.href;
}

/** Builds a Dufoodie restaurant URL with QRtab attribution UTM parameters. */
export function buildDufoodieReviewUrl(dufoodieSlug: string): string {
  const url = new URL(`/r/${encodeURIComponent(dufoodieSlug)}`, DUFOODIE_ORIGIN);
  url.searchParams.set("utm_source", QRTAB_TO_DUFOODIE_UTM.utm_source);
  url.searchParams.set("utm_medium", QRTAB_TO_DUFOODIE_UTM.utm_medium);
  url.searchParams.set("utm_campaign", QRTAB_TO_DUFOODIE_UTM.utm_campaign);
  return url.href;
}

export type DufoodieReferral = {
  source: "dufoodie";
  medium: string | null;
  campaign: string | null;
  refSlug: string | null;
};

/**
 * Parses incoming Dufoodie referral UTM parameters.
 * Returns null if the traffic is not from Dufoodie.
 */
export function parseDufoodieReferral(params: URLSearchParams): DufoodieReferral | null {
  const source = params.get("utm_source");
  if (!source || !DUFOODIE_UTM_SOURCES.includes(source as typeof DUFOODIE_UTM_SOURCES[number])) {
    return null;
  }
  return {
    source: "dufoodie",
    medium: params.get("utm_medium"),
    campaign: params.get("utm_campaign"),
    refSlug: params.get("ref_slug"),
  };
}

/**
 * Checks if a restaurant has a verified Dufoodie link.
 * Only verified links should show the "Reviewed on Dufoodie" badge.
 */
export function hasVerifiedDufoodieLink(restaurant: {
  dufoodie_slug?: string | null;
  dufoodie_link_status?: string | null;
}): boolean {
  return Boolean(
    restaurant.dufoodie_slug &&
    restaurant.dufoodie_link_status === "verified"
  );
}

/**
 * Reads a restaurant's Dufoodie page name from whatever the owner pastes: a full
 * Dufoodie link (with or without https://) or the page name itself. Links to any
 * other site, and text that cannot be a page name, return null.
 */
export function parseDufoodieSlug(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  let candidate = text;
  if (/[/.]/.test(text)) {
    let url: URL;
    try {
      url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      return null;
    }
    if (!/^(www\.)?dufoodie\.ae$/i.test(url.hostname)) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1];
    if (!last || (parts.length === 1 && last === "r")) return null;
    try {
      candidate = decodeURIComponent(last);
    } catch {
      return null;
    }
  }
  const slug = candidate.toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,79}$/.test(slug) ? slug : null;
}
