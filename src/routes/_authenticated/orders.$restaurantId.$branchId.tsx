import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type ReactNode } from "react";
import { StaffShell, Card } from "@/components/StaffShell";
import { getOrderHistory } from "@/lib/staff.functions";
import { money, orderNumber } from "@/components/floor";
import { Button } from "@/components/ui/button";
import { StaffActionLog } from "@/components/StaffActionLog";
import { OrderStaffActions } from "@/components/OrderStaffActions";
import { BillSummary } from "@/components/BillSummary";
import { calculateBill, type Bill } from "@/lib/billing";

export const Route = createFileRoute("/_authenticated/orders/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Order history · TableQR" },
      {
        name: "description",
        content: "Every order with its status changes, timestamps, the staff member responsible and whether the ticket was printed.",
      },
      { property: "og:title", content: "Order history · TableQR" },
      { property: "og:description", content: "A full audit trail of every table order in this branch." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: OrderHistory,
});

const STATUS_STYLES: Record<string, string> = {
  pending: "bg-amber-100 text-amber-800",
  accepted: "bg-emerald-100 text-emerald-800",
  delayed: "bg-orange-100 text-orange-800",
  unavailable: "bg-rose-100 text-rose-800",
  printed: "bg-indigo-100 text-indigo-800",
  closed: "bg-slate-200 text-slate-700",
  queued: "bg-amber-100 text-amber-800",
  preparing: "bg-sky-100 text-sky-800",
  ready: "bg-emerald-100 text-emerald-800",
  served: "bg-slate-100 text-slate-600",
};

const STATUS_LABEL: Record<string, string> = {
  pending: "Waiting for confirmation",
  accepted: "Sent to kitchen",
  delayed: "Delayed",
  unavailable: "Not available",
  printed: "Ticket printed",
  closed: "Table closed",
  queued: "Queued",
  preparing: "Preparing",
  ready: "Ready",
  served: "Served",
  restored: "Restored for approval",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString(undefined, {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

function Badge({ status }: { status: string }) {
  return (
    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${STATUS_STYLES[status] ?? "bg-slate-100 text-slate-600"}`}>
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

function OrderHistory() {
  const { restaurantId, branchId } = Route.useParams();
  return <OrderHistoryView restaurantId={restaurantId} branchId={branchId} />;
}

export function OrderHistoryView({
  restaurantId,
  branchId,
  managerRestaurantId,
  actions,
}: {
  restaurantId: string;
  branchId: string;
  managerRestaurantId?: string;
  actions?: ReactNode;
}) {
  const load = useServerFn(getOrderHistory);
  const [open, setOpen] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "printed" | "unprinted">("all");
  const [view, setView] = useState<"orders" | "activity">("orders");

  const history = useQuery({
    queryKey: ["order-history", restaurantId, branchId],
    queryFn: () => load({ data: { restaurantId, ...(branchId ? { branchId } : {}) } }),
    refetchInterval: 15000,
  });

  const selectedHistory = useQuery({
    queryKey: ["order-history", restaurantId, branchId, open],
    queryFn: () => load({ data: { restaurantId, orderId: open ?? "", ...(branchId ? { branchId } : {}) } }),
    enabled: !!open,
  });
  const allHistory = useMemo(() => ({
    orders: [...(history.data?.orders ?? []), ...(selectedHistory.data?.orders ?? []).filter((order) => !history.data?.orders.some((existing) => existing.id === order.id))],
    sessions: [...(history.data?.sessions ?? []), ...(selectedHistory.data?.sessions ?? [])],
    events: [...(history.data?.events ?? []), ...(selectedHistory.data?.events ?? []).filter((event) => !history.data?.events.some((existing) => existing.id === event.id))],
  }), [history.data, selectedHistory.data]);
  const sessions = useMemo(
    () => new Map(allHistory.sessions.map((s) => [s.id, s])),
    [allHistory.sessions],
  );
  const eventsByOrder = useMemo(() => {
    const map = new Map<string, NonNullable<typeof history.data>["events"]>();
    allHistory.events.forEach((e) => {
      const list = map.get(e.orderId) ?? [];
      list.push(e);
      map.set(e.orderId, list);
    });
    return map;
  }, [allHistory.events]);

  const orders = allHistory.orders.filter((o) =>
    filter === "all" ? true : filter === "printed" ? o.isPrinted : !o.isPrinted,
  );

  return (
    <StaffShell
      title="Order history"
      subtitle="Status changes, times, staff activity and printed tickets"
      {...(managerRestaurantId ? { managerRestaurantId } : {})}
      {...(actions ? { actions } : {})}
    >
      {managerRestaurantId && <div className="mb-5 flex gap-2">
        <Button variant={view === "orders" ? "default" : "outline"} onClick={() => setView("orders")}>Orders</Button>
        <Button variant={view === "activity" ? "default" : "outline"} onClick={() => setView("activity")}>Staff action log</Button>
      </div>}
      {view === "activity" ? <StaffActionLog restaurantId={restaurantId} branchId={branchId} onOrder={(id) => { setFilter("all"); setOpen(id); setView("orders"); }} /> : <>
      <div className="mb-4 flex flex-wrap gap-2">
        {(["all", "unprinted", "printed"] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-xl px-3 py-2 text-sm font-medium ${
              filter === f ? "bg-indigo-700 text-white" : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {f === "all" ? "All orders" : f === "printed" ? "Ticket printed" : "Not printed"}
          </button>
        ))}
      </div>

      {history.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
      {!history.isLoading && orders.length === 0 && (
        <Card>
          <p className="text-sm text-slate-600">No orders yet for this branch.</p>
        </Card>
      )}

      <div className="space-y-3">
        {orders.map((o) => {
          const session = sessions.get(o.sessionId);
          const total = o.items.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);
          const bill:Bill = o.bill ?? calculateBill(total);
          const events = eventsByOrder.get(o.id) ?? [];
          const isOpen = open === o.id;
          return (
            <Card key={o.id}>
              <button onClick={() => setOpen(isOpen ? null : o.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 text-left sm:flex sm:flex-wrap">
                <div className="col-span-2 min-w-0 sm:flex-1">
                  <p className="font-semibold">
                    Order #{orderNumber(o.id)} · Table {session?.tableNumber ?? "—"} · {o.items.length} {o.items.length === 1 ? "dish" : "dishes"}
                  </p>
                  <p className="text-sm text-slate-500">
                    {when(o.submittedAt ?? o.createdAt)} · {o.source === "staff" ? "Taken by staff" : "Ordered by guest"}
                    {session?.waiter ? ` · Waiter ${session.waiter}` : ""}
                  </p>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2"><Badge status={o.approvalStatus} />
                <span
                  className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                    o.isPrinted ? "bg-indigo-100 text-indigo-800" : "bg-slate-100 text-slate-500"
                  }`}
                >
                  {o.isPrinted ? "Ticket printed" : "Not printed"}
                </span>
                </div>
                <span className="shrink-0 text-sm font-semibold">{money(bill.total)}</span>
              </button>

              {isOpen && (
                <div className="mt-4 grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Dishes</h3>
                    <ul className="mt-2 space-y-2">
                      {o.items.map((i) => (
                        <li key={i.id} className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate">
                            {i.quantity} × {i.name}
                            {i.variant ? ` (${i.variant})` : ""}
                          </span>
                          <Badge status={i.status} />
                        </li>
                      ))}
                    </ul>
                    <div className="mt-4"><BillSummary bill={bill} /></div>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Timeline</h3>
                    <ol className="mt-2 space-y-3">
                      {events.length === 0 && <li className="text-sm text-slate-500">No status changes recorded yet.</li>}
                      {events.map((e) => (
                        <li key={e.id} className="flex gap-3">
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-indigo-500" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium">{STATUS_LABEL[e.status] ?? e.status}</p>
                            <p className="text-xs text-slate-500">
                              {when(e.createdAt)} · {e.actor ?? "Guest"}
                            </p>
                            {e.note && <p className="text-xs text-slate-500">{e.note}</p>}
                          </div>
                        </li>
                      ))}
                    </ol>
                    {o.statusNote && <p className="mt-3 text-xs text-slate-500">Latest note: {o.statusNote}</p>}
                    {session?.status === "active" && <OrderStaffActions restaurantId={restaurantId} branchId={o.branchId} tableNumber={session.tableNumber ?? "—"} order={{ id: o.id, order_items: o.items.map((item) => ({ ...item, item_name: item.name, variant_name: item.variant, unit_price: item.unitPrice })) }} current={o.approvalStatus === "unavailable" || o.approvalStatus === "cancelled" ? "cancelled" : o.approvalStatus === "pending" ? undefined : "queued"} />}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>
      </>}
    </StaffShell>
  );
}
