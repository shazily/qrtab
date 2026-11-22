export function requireActiveGuestSession(session: { status: string } | null) {
  if (!session || session.status !== "active") throw new Error("This table visit has ended. Please scan the table QR code again.");
}

/** Table access is shared; it is not proof of an individual member's identity. */
export function guestMemberForTable(_session: { guest_profile_id?: string | null }) {
  return null;
}

export function guestDemoVisit(isDemo: boolean, visitId?: string) {
  if (!isDemo) return null;
  if (!visitId || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(visitId)) {
    throw new Error("Please reopen the menu demo to start a fresh visit.");
  }
  return visitId;
}

export function emptyGuestVisit(sessionId: string, sessionToken: string) {
  return { sessionId, sessionToken, sessionClosed: true, draftOrderId: "", cart: [], submitted: [], restaurantNote: null, waiterName: null, guest: null, preferences: { partySize: null, appetite: null, allergies: [], dietPreferences: [] } };
}