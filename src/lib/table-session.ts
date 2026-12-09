type SubmittedOrder = {
  submitted_at?: string | null;
  approval_status?: string;
  order_items?: { status: string }[];
};

export const TABLE_CLOSE_BLOCKED = "This table still has unfinished orders. Serve or cancel them before closing.";

/** Mirrors the database paid-close guard; drafts and cancelled lines do not block. */
export function hasUnfinishedOrders(orders: SubmittedOrder[]): boolean {
  return orders.some((order) => !!order.submitted_at && (
    order.approval_status === "pending" || order.approval_status === "delayed" ||
    (order.approval_status === "accepted" && (order.order_items ?? []).some(
      (item) => !["served", "unavailable", "cancelled"].includes(item.status),
    ))
  ));
}

/** Elapsed time in the largest sensible unit, so a stale table reads "13 days" rather than "19689 min". */
export function durationLabel(minutes: number): string {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  if (m < 1440) {
    const rest = m % 60;
    return rest ? `${Math.floor(m / 60)} h ${rest} min` : `${Math.floor(m / 60)} h`;
  }
  const days = Math.floor(m / 1440);
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export function diningTables<T extends { is_service_station?: boolean }>(tables: T[]): T[] {
  return tables.filter((table) => !table.is_service_station);
}