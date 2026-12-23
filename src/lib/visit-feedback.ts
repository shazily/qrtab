import { googleListingDestination } from "./google-listing";
/** Feedback belongs to a completed visit, never an order awaiting approval. */
export function requireCompletedVisit(status: string) {
  if (status !== "closed") throw new Error("Please complete your visit before leaving feedback.");
}
export function googleReviewUrl(placeId: unknown, listingUrl?: unknown) {
  return googleListingDestination(placeId, listingUrl);
}
