export type GuestOrderRef = { order_number?: string | null; id?: string | null };

/** Canonical ticket reference shared by guests, staff, printouts and alerts. */
export const orderNumber = (id: string) => id.replace(/-/g, "").slice(-6).toUpperCase();

/** Restaurant-facing order reference; falls back to the shared ticket reference. */
export function guestOrderNumber(order: GuestOrderRef | null | undefined): string {
  const explicit = order?.order_number?.trim();
  if (explicit) return explicit;
  const id = order?.id?.trim();
  return id ? orderNumber(id) : "—";
}
