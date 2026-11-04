export type GuestOrderRef = { order_number?: string | null; id?: string | null };

/** Restaurant-facing order reference; falls back to the ticket id prefix when none was printed. */
export function guestOrderNumber(order: GuestOrderRef | null | undefined): string {
  const explicit = order?.order_number?.trim();
  if (explicit) return explicit;
  const id = order?.id?.trim();
  return id ? id.slice(0, 6).toUpperCase() : "—";
}
