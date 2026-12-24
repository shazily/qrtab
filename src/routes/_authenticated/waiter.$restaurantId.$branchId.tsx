import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { Ban, BellRing, Check, CirclePlus, Clock3, Plus, Radio, Utensils } from "lucide-react";
import { DELIVERY_PLATFORMS, FULFILLMENT, type Fulfillment, type DeliveryPlatform } from "@/lib/order-channels";
import { StaffShell } from "@/components/StaffShell";
import { RewardDesk } from "@/components/RewardDesk";
import { StaffOrderCard, OrderLane, type StaffOrderState } from "@/components/StaffOrderCard";
import { Button } from "@/components/ui/button";
import { useOrderConfirmation } from "@/components/OrderConfirmation";
import { OrderStaffActions } from "@/components/OrderStaffActions";
import { useDemoOrders, demoFloorExtras, demoTicketIds } from "@/components/demo-orders";
import {
  answerWaiterCall,
  getFloor,
  serveOrderItems,
  getMenuForStaff,
  takeStaffOrder,
  decideOrder,
} from "@/lib/staff.functions";
import { buildFloor, buildOrderRows, money, orderNumber, orderState, stateLabel, stateStyles, waitSince, type Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/waiter/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Waiter order board · TableQR" },
      { name: "description", content: "A large live order board for approvals, preparation and table service." },
      { property: "og:title", content: "Waiter order board · TableQR" },
      { property: "og:description", content: "Confirm, monitor and serve every table order from one clear board." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Waiter,
});

function Waiter() {
  const { restaurantId, branchId } = Route.useParams();
  const qc = useQueryClient();
  const load = useServerFn(getFloor);
  const serve = useServerFn(serveOrderItems);
  const loadMenu = useServerFn(getMenuForStaff);
  const takeOrder = useServerFn(takeStaffOrder);
  const decide = useServerFn(decideOrder);
  const answerCall = useServerFn(answerWaiterCall);
  const { confirm, dialog } = useOrderConfirmation();

  const [openTable, setOpenTable] = useState<string | null>(null);
  const [fulfillment, setFulfillment] = useState<Fulfillment>("dine_in");
  const [platform, setPlatform] = useState<DeliveryPlatform>("talabat");
  const [externalNumber, setExternalNumber] = useState("");
  const [taking, setTaking] = useState(false);
  const [lines, setLines] = useState<Record<string, number>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const floor = useQuery({
    queryKey: ["floor", branchId, "with-closed"],
    queryFn: () => load({ data: { restaurantId, branchId, includeClosed: true } }),
    refetchInterval: 5000,
  });
  const menu = useQuery({
    queryKey: ["staff-menu", restaurantId],
    queryFn: () => loadMenu({ data: { restaurantId } }),
    enabled: taking,
  });

  const demoMode = floor.data?.demoMode === true;
  const { tickets: demoTickets, change: changeDemo } = useDemoOrders(demoMode, restaurantId, branchId);
  const tables = (floor.data?.tables ?? []) as Any[];
  const extras = demoMode ? demoFloorExtras(demoTickets, tables) : { sessions: [], orders: [] };
  const allSessions = [...((floor.data?.sessions ?? []) as Any[]), ...extras.sessions];
  const allOrders = [...((floor.data?.orders ?? []) as Any[]), ...extras.orders];
  const activeSessions = allSessions.filter((session) => session.status === "active");
  const rows = buildFloor(tables, activeSessions, allOrders);
  const realOrderRows = buildOrderRows(tables, allSessions, allOrders)
    .filter((row) => !row.order.demo_simulated)
    .filter((row) => row.session.status === "active" || (row.session.closed_at && Date.now() - new Date(row.session.closed_at).getTime() < 12 * 60 * 60 * 1000))
    .map((row) => ({ ...row, state: (row.session.status === "closed" ? "paid" : orderState(row.order)) as StaffOrderState }));
  const orderRows = [...realOrderRows, ...demoTickets.map((ticket) => ({
    order: ticket.order, session: { id: `demo-live-session-${ticket.order.id}`, status: "active" },
    table: { id: `demo-table-${ticket.tableNumber}`, table_number: ticket.tableNumber },
    items: ticket.order.order_items, state: orderState(ticket.order) as StaffOrderState,
  }))];

  const orderChanges = useOrderChanges(allOrders, demoTicketIds(demoTickets));

  const urgentCount = orderRows.filter((row) => row.state === "pending" || row.state === "ready").length;
  const previousUrgent = useRef(urgentCount);
  useEffect(() => {
    if (urgentCount > previousUrgent.current) setBanner("A new order needs attention");
    previousUrgent.current = urgentCount;
  }, [urgentCount]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["floor", branchId] });
  const waiterCalls = ((floor.data?.sessions ?? []) as Any[])
    .filter((session) => session.status === "active" && session.waiter_called_at)
    .flatMap((session) => { const table = tables.find((t) => t.id === session.table_id); return table ? [{ session, table }] : []; })
    .sort((a, b) => String(a.session.waiter_called_at).localeCompare(String(b.session.waiter_called_at)));
  const answerMutation = useMutation({
    mutationFn: (sessionId: string) => answerCall({ data: { restaurantId, sessionId } }),
    onSuccess: refresh,
    onError: (cause: Error) => setError(cause.message),
  });
  const decideMutation = useMutation({
    mutationFn: (value: { orderId: string; decision: "accepted" | "unavailable" | "delayed"; note?: string }) =>
      decide({ data: { restaurantId, ...value } }),
    onSuccess: refresh,
    onError: (cause: Error) => setError(cause.message),
  });
  const serveMutation = useMutation({
    mutationFn: (orderId: string) => serve({ data: { restaurantId, orderId } }),
    onSuccess: refresh,
    onError: (cause: Error) => setError(cause.message),
  });
  const orderMutation = useMutation({
    mutationFn: (value: { tableId?: string | undefined }) =>
      takeOrder({
        data: {
          restaurantId,
          branchId,
          ...(fulfillment === "dine_in" && value.tableId ? { tableId: value.tableId } : {}),
          fulfillmentType: fulfillment,
          ...(fulfillment === "delivery" ? { deliveryPlatform: platform } : {}),
          ...(externalNumber.trim() ? { externalOrderNumber: externalNumber.trim() } : {}),
          lines: Object.entries(lines)
            .filter(([, quantity]) => quantity > 0)
            .map(([menuItemId, quantity]) => ({ menuItemId, variantId: null, quantity })),
        },
      }),
    onSuccess: () => {
      setLines({});
      setTaking(false);
      setOpenTable(null);
      setExternalNumber("");
      void refresh();
    },
    onError: (cause: Error) => setError(cause.message),
  });

  const states: StaffOrderState[] = ["pending", "ready", "preparing", "queued", "delayed", "served", "paid", "cancelled"];
  const activeStates = states.filter((state) => orderRows.some((row) => row.state === state));
  const laneLabel: Record<StaffOrderState, string> = {
    pending: "Needs approval",
    queued: "Sent to kitchen",
    preparing: "Preparing",
    ready: "Ready to serve",
    served: "Delivered",
    paid: "Paid",
    delayed: "Delayed",
    cancelled: "Cancelled",
  };

  function controls(row: (typeof orderRows)[number]) {
    if (row.order.demo_simulated) {
      const next = row.state === "pending" ? "queued" : row.state === "queued" ? "preparing" : row.state === "preparing" ? "ready" : row.state === "ready" ? "served" : null;
      return <div className="space-y-2">
        {next && <Button className="h-12 w-full" onClick={() => confirm({ title: `Confirm order #${orderNumber(row.order.id)}?`, description: `Set simulated order to ${next}.`, run: () => changeDemo(row.order.id, next) })}><Check />{row.state === "pending" ? "Send to kitchen" : row.state === "queued" ? "Start preparing" : row.state === "preparing" ? "Mark ready" : "Mark served"}</Button>}
        <p className="text-xs font-medium text-muted-foreground">Simulated order</p>
      </div>;
    }
    if (row.state === "pending" || row.state === "delayed") {
      return (
        <div className={`grid gap-2 ${row.state === "pending" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <Button className="h-12 touch-manipulation select-none text-sm font-bold" onClick={() => confirm({ title: `Approve order #${orderNumber(row.order.id)}?`, description: "Send this order to the kitchen. Your approval will be logged.", run: () => decideMutation.mutateAsync({ orderId: row.order.id, decision: "accepted" }) })}>
            <Check /> Send to kitchen
          </Button>
          {row.state === "pending" && (
            <Button
              variant="outline"
              className="h-12 touch-manipulation select-none text-sm font-bold"
              onClick={() => decideMutation.mutate({ orderId: row.order.id, decision: "delayed", note: "The kitchen is busy — this will take a little longer" })}
            >
              <Clock3 /> Delayed
            </Button>
          )}
          <Button
            variant="destructive"
            className="h-12 touch-manipulation select-none text-sm font-bold"
            onClick={() => confirm({ title: `Reject order #${orderNumber(row.order.id)}?`, description: "This order will not go to the kitchen. You can bring it back later.", destructive: true, run: () => decideMutation.mutateAsync({ orderId: row.order.id, decision: "unavailable", note: "Rejected by waiter" }) })}
          >
            <Ban /> Cancel order
          </Button>
        </div>
      );
    }
    if (row.state === "ready") {
      return (
        <Button
          className="h-12 w-full touch-manipulation select-none bg-status-ready-foreground text-sm font-bold text-status-ready hover:bg-status-ready-foreground/90"
          disabled={serveMutation.isPending}
          onClick={() => confirm({ title: `Serve order #${orderNumber(row.order.id)}?`, description: "Confirm that the ready dishes have been delivered to the table.", run: () => serveMutation.mutateAsync(row.order.id) })}
        >
          <Utensils /> Mark ready dishes served
        </Button>
      );
    }
    return null;
  }

  const items = (menu.data?.items ?? []) as Any[];

  return (
    <StaffShell
      title="Waiter order board"
      subtitle={`${orderRows.length} live ${orderRows.length === 1 ? "order" : "orders"} · ${urgentCount} need attention`}
      history={{ restaurantId, branchId }}
      actions={
        <div className="flex flex-wrap justify-end gap-2">
          {!demoMode && <RewardDesk restaurantId={restaurantId} branchId={branchId} />}
          <Button className="h-12 touch-manipulation select-none px-5 text-base font-bold" onClick={() => { setTaking(true); setOpenTable(null); setFulfillment("dine_in"); }}>
            <CirclePlus /> Take order
          </Button>
        </div>
      }
    >
      {dialog}
      {floor.data?.demoMode && <div className="mb-4 flex items-center gap-2 border-b border-border pb-3 text-sm font-semibold"><Radio className="size-5 text-status-ready-foreground staff-status-pulse" /> Live demo feed · Simulated service</div>}
      {banner && (
        <Button variant="outline" onClick={() => setBanner(null)} className="mb-5 h-auto w-full justify-start border-amber-300 bg-amber-50 px-4 py-3 text-amber-950">
          <BellRing /> {banner} · tap to dismiss
        </Button>
      )}
      {waiterCalls.length > 0 && (
        <ul className="mb-5 space-y-2" aria-label="Tables calling a waiter">
          {waiterCalls.map(({ session, table }) => (
            <li key={session.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-status-pending-foreground/30 bg-status-pending px-4 py-3 text-status-pending-foreground">
              <div className="min-w-0">
                <p className="flex items-start gap-2 text-base font-bold"><BellRing className="mt-0.5 size-5 shrink-0 staff-status-pulse" /><span className="min-w-0 break-words">Table {table.table_number} needs a waiter</span></p>
                <p className="mt-1 pl-7 text-sm font-medium opacity-80">{waitSince(session.waiter_called_at)}</p>
              </div>
              <Button className="h-11 touch-manipulation font-bold" disabled={answerMutation.isPending} onClick={() => answerMutation.mutate(session.id)}><Check /> On my way</Button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mb-5 rounded-lg bg-destructive/10 p-3 text-sm font-medium text-destructive">{error}</p>}
      {floor.isLoading && <p className="text-sm text-muted-foreground">Loading live orders…</p>}

      {!floor.isLoading && orderRows.length === 0 && (
        <div className="grid min-h-64 place-items-center rounded-lg border border-dashed border-border bg-card text-center">
          <div>
            <Utensils className="mx-auto h-10 w-10 text-muted-foreground" />
            <p className="mt-3 text-xl font-black">No live orders</p>
            <p className="mt-1 text-sm text-muted-foreground">New table orders will appear here.</p>
          </div>
        </div>
      )}

      <div className="grid items-start gap-6 md:grid-flow-col md:auto-cols-[minmax(22rem,46vw)] md:overflow-x-auto md:overscroll-x-contain md:pb-4 xl:grid-flow-row xl:grid-cols-2 xl:auto-cols-auto xl:overflow-visible">
        {activeStates.map((state) => {
          const list = orderRows.filter((row) => row.state === state);
          return (
            <OrderLane key={state} title={laneLabel[state]} count={list.length} state={state}>
              {list.map((row) => (
                <StaffOrderCard
                  key={row.order.id}
                  order={row.order}
                  tableNumber={row.table.table_number}
                  state={row.state}
                  updateKey={orderChanges[row.order.id]?.key}
                  newItemIds={orderChanges[row.order.id]?.newItemIds}
                  removedItems={orderChanges[row.order.id]?.removedItems}
                >
                  {controls(row)}
                  {row.state !== "paid" && !row.order.demo_simulated && (
                    <OrderStaffActions restaurantId={restaurantId} branchId={branchId} order={row.order} tableNumber={row.table.table_number} current={row.state === "pending" || row.state === "delayed" ? undefined : row.state} />
                  )}
                </StaffOrderCard>
              ))}
            </OrderLane>
          );
        })}
      </div>

      <section className="mt-10 border-t border-border pt-6">
        <div className="mb-4">
          <h2 className="text-xl font-black">Table overview</h2>
          <p className="text-sm text-muted-foreground">Open a table or add another order.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {rows.map((row) => (
            <Button
              key={row.table.id}
              variant="outline"
              onClick={() => { setOpenTable(row.table.id); setFulfillment("dine_in"); setTaking(true); }}
              className={`h-24 flex-col items-start rounded-lg p-4 text-left ${stateStyles[row.state]}`}
            >
              <span className="text-xl font-black">Table {row.table.table_number}</span>
              <span className="text-xs">{stateLabel[row.state]}</span>
            </Button>
          ))}
        </div>
      </section>

      {taking && (
        <Sheet title="Take an order" onClose={() => setTaking(false)}>
          <div className="mb-4 grid grid-cols-3 gap-2" role="group" aria-label="Order type">
            {Object.entries(FULFILLMENT).map(([id, label]) => <Button key={id} variant={fulfillment === id ? "default" : "outline"} className="h-12 px-2 font-bold" onClick={() => setFulfillment(id as Fulfillment)}>{label}</Button>)}
          </div>
          {fulfillment === "delivery" && <label className="mb-3 block text-sm font-bold">Delivery platform<select aria-label="Delivery platform" value={platform} onChange={(e) => setPlatform(e.target.value as DeliveryPlatform)} className="mt-1 min-h-12 w-full rounded-md border border-input bg-background px-3">{DELIVERY_PLATFORMS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
          {fulfillment !== "dine_in" && <label className="mb-3 block text-sm font-bold">External order number (optional)<input aria-label="External order number" maxLength={80} value={externalNumber} onChange={(e) => setExternalNumber(e.target.value)} className="mt-1 min-h-12 w-full rounded-md border border-input bg-background px-3" /></label>}
          {fulfillment === "dine_in" && <label className="block text-sm">
            <span className="mb-1 block text-xs font-bold text-muted-foreground">Table</span>
            <select
              className="w-full rounded-md border border-input bg-background px-3 py-3 text-sm"
              value={openTable ?? ""}
              onChange={(event) => setOpenTable(event.target.value)}
            >
              <option value="">Choose a table</option>
              {rows.map((row) => <option key={row.table.id} value={row.table.id}>Table {row.table.table_number}</option>)}
            </select>
          </label>}
          <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
            {items.filter((item) => item.is_active).map((item) => (
              <div key={item.id} className="flex items-center gap-3 rounded-lg border border-border px-3 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{item.name}</p>
                  <p className="text-xs text-muted-foreground">{money(Number(item.base_price))}{item.is_available === false ? " · Sold out" : ""}</p>
                </div>
                <Button size="icon" variant="outline" className="h-12 w-12 touch-manipulation select-none text-xl" aria-label={`Remove ${item.name}`} onClick={() => setLines({ ...lines, [item.id]: Math.max(0, (lines[item.id] ?? 0) - 1) })}>−</Button>
                <span className="w-8 text-center text-base font-bold">{lines[item.id] ?? 0}</span>
                <Button size="icon" className="h-12 w-12 touch-manipulation select-none" aria-label={`Add ${item.name}`} disabled={item.is_available === false} onClick={() => setLines({ ...lines, [item.id]: (lines[item.id] ?? 0) + 1 })}><Plus /></Button>
              </div>
            ))}
          </div>
          <Button
            disabled={(fulfillment === "dine_in" && !openTable) || !Object.values(lines).some((q) => q > 0) || orderMutation.isPending}
            onClick={() => { confirm({ title: "Send new order to kitchen?", description: `Confirm this ${FULFILLMENT[fulfillment].toLowerCase()} order and its selected dishes.`, run: () => orderMutation.mutateAsync({ tableId: openTable ?? undefined }) }); }}
            className="mt-4 h-12 w-full text-sm font-bold"
          >
            {orderMutation.isPending ? "Sending…" : "Send to kitchen"}
          </Button>
        </Sheet>
      )}
    </StaffShell>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-foreground/40 p-4" onClick={onClose}>
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-popover p-5 text-popover-foreground shadow-xl" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-black">{title}</h2>
          <Button size="icon" variant="ghost" className="h-12 w-12 touch-manipulation select-none text-xl" aria-label="Close" onClick={onClose}>×</Button>
        </div>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

type OrderChange = { key: string; newItemIds: string[]; removedItems: Any[] };

function useOrderChanges(orders: Any[], extraIds: string[] = []) {
  const previous = useRef<Map<string, Any[]>>(new Map());
  const [changes, setChanges] = useState<Record<string, OrderChange>>({});
  const extraKey = extraIds.join(",");

  useEffect(() => {
    const next = new Map<string, Any[]>();
    const detected: Record<string, OrderChange> = {};
    orders.forEach((order) => {
      const items = (order.order_items ?? []) as Any[];
      next.set(order.id, items);
      const before = previous.current.get(order.id);
      if (!before) return;
      const beforeIds = new Set(before.map((item) => item.id));
      const nextIds = new Set(items.map((item) => item.id));
      const newItemIds = items.filter((item) => !beforeIds.has(item.id)).map((item) => item.id);
      const removedItems = before.filter((item) => !nextIds.has(item.id));
      if (newItemIds.length || removedItems.length) {
        detected[order.id] = { key: `${Date.now()}-${newItemIds.join("-")}-${removedItems.map((item) => item.id).join("-")}`, newItemIds, removedItems };
      }
    });
    previous.current = next;
    if (!Object.keys(detected).length) return;
    setChanges(detected);
    const timer = window.setTimeout(() => setChanges({}), 1400);
    return () => window.clearTimeout(timer);
    // extraKey re-runs the diff when demo tickets change between polls.
  }, [orders, extraKey]);

  return changes;
}
