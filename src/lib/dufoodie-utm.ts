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
