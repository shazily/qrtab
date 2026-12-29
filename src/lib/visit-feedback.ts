import { googleListingDestination } from "./google-listing";
/** Feedback belongs to a completed visit, never an order awaiting approval. */
export function requireCompletedVisit(status: string) {
  if (status !== "closed") throw new Error("Please complete your visit before leaving feedback.");
}
export function googleReviewUrl(placeId: unknown, listingUrl?: unknown) {
  return googleListingDestination(placeId, listingUrl);
}

/** Tailor service recovery, never eligibility for a public Google review. */
export function visitFeedbackMessage(rating: number, sent: boolean, language: "en" | "ar" = "en") {
  const needsCare = rating >= 1 && rating <= 3;
  if (language === "ar") {
    if (sent) return needsCare ? "شكراً لك. تمت مشاركة ملاحظاتك مع فريق المطعم." : "يسعدنا أنك استمتعت بزيارتك. شكراً لك!";
    if (needsCare) return "نأسف لأن زيارتك لم تكن كما توقعت. ما الذي يمكننا تحسينه؟";
    return rating >= 4 ? "يسعدنا أنك استمتعت بزيارتك!" : "اختر تقييماً";
  }
  if (sent) return needsCare ? "Thank you. Your feedback has been shared with the restaurant team." : "We're glad you enjoyed your visit. Thank you!";
  if (needsCare) return "Sorry we fell short. What could we improve?";
  return rating >= 4 ? "We're glad you enjoyed your visit!" : "Choose a rating";
}
