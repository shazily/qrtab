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

export function diningTables<T extends { is_service_station?: boolean }>(tables: T[]): T[] {
  return tables.filter((table) => !table.is_service_station);
}