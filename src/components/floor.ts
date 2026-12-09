// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Any = any;
import { calculateBill, combinedBills } from "@/lib/billing";

export { money } from "@/lib/money";
import { durationLabel } from "@/lib/table-session";
export { durationLabel };

export { orderNumber } from "@/lib/guest-order";

export function minutesSince(iso: string | null) {
  if (!iso) return 0;
  return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
}

/** Time since a moment, in readable units. */
export function waitSince(iso: string | null) {
  return durationLabel(minutesSince(iso));
}

export function tableState(items: Any[]) {
  if (!items.length) return "idle" as const;
  if (items.some((i) => i.status === "queued")) return "new" as const;
  if (items.some((i) => i.status === "preparing")) return "preparing" as const;
  if (items.some((i) => i.status === "ready")) return "ready" as const;
  return "served" as const;
}

export const stateStyles: Record<string, string> = {
  idle: "border-slate-200 bg-white text-slate-400",
  new: "border-amber-300 bg-amber-50 text-amber-900",
  preparing: "border-sky-300 bg-sky-50 text-sky-900",
  ready: "border-emerald-300 bg-emerald-50 text-emerald-900",
  served: "border-slate-200 bg-slate-50 text-slate-600",
};

export const stateLabel: Record<string, string> = {
  idle: "No active session",
  new: "New order",
  preparing: "Preparing",
  ready: "Ready to serve",
  served: "Served",
};

/** Live progress of a table's dishes through queued → preparing → ready → served. */
export function itemProgress(items: Any[]) {
  const counts = { queued: 0, preparing: 0, ready: 0, served: 0 };
  items.forEach((i) => {
    const key = i.status as keyof typeof counts;
    if (key in counts) counts[key] += 1;
  });
  const total = items.length;
  const done = counts.ready + counts.served;
  return { counts, total, done, percent: total ? Math.round((done / total) * 100) : 0 };
}

export const statusDot: Record<string, string> = {
  queued: "bg-amber-500",
  preparing: "bg-sky-500",
  ready: "bg-emerald-500",
  served: "bg-slate-400",
};


/** Builds per-table view models from a getFloor() payload. */
export function buildFloor(tables: Any[], sessions: Any[], orders: Any[]) {
  return tables.filter((table) => !table.is_service_station).map((table) => {
    const session = sessions.find((s) => s.table_id === table.id) ?? null;
    const tableOrders = session ? orders.filter((o) => o.table_session_id === session.id) : [];
    const items = tableOrders.flatMap((o) => (o.order_items ?? []) as Any[]);
    const firstAt = tableOrders[0]?.submitted_at ?? null;
    const bill = combinedBills(tableOrders.filter(o=>!["cancelled","unavailable","rejected"].includes(o.approval_status)).map(o=>o.bill_snapshot ?? calculateBill((o.order_items??[]).reduce((sum:number,i:Any)=>sum+Number(i.unit_price)*i.quantity,0))));
    const total = bill.total;
    const printed = tableOrders.length > 0 && tableOrders.every((o) => o.is_printed);
    return { table, session, orders: tableOrders, items, firstAt, total, bill, printed, state: tableState(items) };
  });
}

/** Builds one view model per order while preserving table and session context. */
export function buildOrderRows(tables: Any[], sessions: Any[], orders: Any[]) {
  return orders
    .map((order) => {
      const session = sessions.find((s) => s.id === order.table_session_id) ?? null;
      const table = session ? tables.find((t) => t.id === session.table_id) ?? null : null;
      const items = (order.order_items ?? []) as Any[];
      return { order, session, table, items };
    })
    .filter((row) => row.session && row.table);
}

export function orderState(order: Any): "pending" | "queued" | "preparing" | "ready" | "served" | "delayed" | "cancelled" {
  if (order.approval_status === "pending") return "pending";
  if (order.approval_status === "delayed") return "delayed";
  if (order.approval_status === "unavailable" || order.approval_status === "cancelled") return "cancelled";
  const items = (order.order_items ?? []) as Any[];
  if (items.length > 0 && items.every((item) => item.status === "served")) return "served";
  if (items.some((item) => item.status === "ready")) return "ready";
  if (items.some((item) => item.status === "preparing")) return "preparing";
  return "queued";
}
