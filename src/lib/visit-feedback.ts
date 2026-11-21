/** Feedback belongs to a completed visit, never an order awaiting approval. */
export function requireCompletedVisit(status: string) {
  if (status !== "closed") throw new Error("Please complete your visit before leaving feedback.");
}
export function googleReviewUrl(placeId: unknown) {
  return typeof placeId === "string" && placeId.trim()
    ? `https://search.google.com/local/writereview?placeid=${encodeURIComponent(placeId.trim())}`
    : null;
}