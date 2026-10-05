import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { ChefHat, CircleCheck, Flame, Play, Radio, Sparkles } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { StaffOrderCard, OrderLane, type StaffOrderState } from "@/components/StaffOrderCard";
import { Button } from "@/components/ui/button";
import { OrderStaffActions } from "@/components/OrderStaffActions";
import { getFloor, advanceItem } from "@/lib/staff.functions";
import { buildOrderRows, type Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/kitchen/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Kitchen order board · TableQR" },
      { name: "description", content: "Large live kitchen tickets grouped by queued, preparing and ready states." },
      { property: "og:title", content: "Kitchen order board · TableQR" },
      { property: "og:description", content: "See each order, table and dish, then advance preparation with large controls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Kitchen,
});

const NEXT: Record<string, "preparing" | "ready"> = { queued: "preparing", preparing: "ready" };

function kitchenState(items: Any[]): "queued" | "preparing" | "ready" | null {
  const active = items.filter((item) => item.status !== "served");
  if (!active.length) return null;
  if (active.some((item) => item.status === "preparing")) return "preparing";
  if (active.some((item) => item.status === "queued")) return "queued";
  return "ready";
}

function Kitchen() {
  const { restaurantId, branchId } = Route.useParams();
  const qc = useQueryClient();
  const load = useServerFn(getFloor);
  const advance = useServerFn(advanceItem);

  const floor = useQuery({
    queryKey: ["floor", branchId],
    queryFn: () => load({ data: { restaurantId, branchId } }),
    refetchInterval: 5000,
  });

  const advanceMutation = useMutation({
    mutationFn: (value: { itemId: string; status: "preparing" | "ready" }) =>
      advance({ data: { restaurantId, ...value } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["floor", branchId] }),
  });

  const [demoTickets, setDemoTickets] = useState<DemoTicket[]>(() => initialDemoTickets());
  useEffect(() => {
    if (!floor.data?.demoMode) return;
    const timer = window.setInterval(() => {
      setDemoTickets((current) => advanceDemoTickets(current));
    }, 7000);
    return () => window.clearInterval(timer);
  }, [floor.data?.demoMode]);

  const realRows = buildOrderRows(
    (floor.data?.tables ?? []) as Any[],
    (floor.data?.sessions ?? []) as Any[],
    ((floor.data?.orders ?? []) as Any[]).filter((order) => order.approval_status === "accepted"),
  )
    .map((row) => ({ ...row, kitchenState: kitchenState(row.items) }))
    .filter((row) => row.kitchenState !== null);
  const demoRows = floor.data?.demoMode
    ? demoTickets.map((ticket) => ({
        order: ticket.order,
        session: { id: `demo-session-${ticket.order.id}`, status: "active" },
        table: { id: `demo-table-${ticket.tableNumber}`, table_number: ticket.tableNumber },
        items: ticket.order.order_items,
        kitchenState: kitchenState(ticket.order.order_items),
        simulated: true,
      }))
    : [];
  const rows = [...realRows, ...demoRows].filter((row) => row.kitchenState !== null);
  const orderChanges = useOrderChanges((floor.data?.orders ?? []) as Any[]);

  const queued = rows.filter((row) => row.kitchenState === "queued");
  const preparing = rows.filter((row) => row.kitchenState === "preparing");
  const ready = rows.filter((row) => row.kitchenState === "ready");
  const queuedDishCount = rows.reduce(
    (total, row) => total + row.items.filter((item: Any) => item.status === "queued").length,
    0,
  );
  const previous = useRef(queuedDishCount);

  useEffect(() => {
    if (queuedDishCount > previous.current) {
      try {
        const AudioCtx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const context = new AudioCtx();
          const oscillator = context.createOscillator();
          oscillator.frequency.value = 880;
          oscillator.connect(context.destination);
          oscillator.start();
          setTimeout(() => {
            oscillator.stop();
            void context.close();
          }, 220);
        }
      } catch {
        // Sound is best-effort.
      }
    }
    previous.current = queuedDishCount;
  }, [queuedDishCount]);

  function itemAction(item: Any) {
    const next = NEXT[item.status];
    if (!next) return null;
    if (item.demo_simulated) {
      return (
        <Button
          size="lg"
          variant={item.status === "queued" ? "default" : "secondary"}
          className="h-14 min-w-14 shrink-0 touch-manipulation select-none px-4 text-base font-bold"
          onClick={() => setDemoTickets((current) => updateDemoItem(current, item.id, next))}
        >
          {item.status === "queued" ? <Play /> : <CircleCheck />}
          <span className="hidden sm:inline">{item.status === "queued" ? "Start" : "Ready"}</span>
        </Button>
      );
    }
    return (
      <Button
        size="lg"
        variant={item.status === "queued" ? "default" : "secondary"}
        className="h-14 min-w-14 shrink-0 touch-manipulation select-none px-4 text-base font-bold"
        disabled={advanceMutation.isPending}
        onClick={() => advanceMutation.mutate({ itemId: item.id, status: next })}
      >
        {item.status === "queued" ? <Play /> : <CircleCheck />}
        <span className="hidden sm:inline">{item.status === "queued" ? "Start" : "Ready"}</span>
      </Button>
    );
  }

  function tickets(list: typeof rows, state: StaffOrderState) {
    return list.map((row) => (
      <StaffOrderCard
        key={row.order.id}
        order={row.order}
        tableNumber={row.table.table_number}
        state={state}
        itemAction={itemAction}
        updateKey={orderChanges[row.order.id]?.key}
        newItemIds={orderChanges[row.order.id]?.newItemIds}
        removedItems={orderChanges[row.order.id]?.removedItems}
      >
        {"simulated" in row && row.simulated ? (
          <div className="flex items-center gap-2 text-sm font-bold text-muted-foreground">
            <Sparkles className="h-4 w-4" /> Demo ticket · use the dish controls above
          </div>
        ) : (
          <OrderStaffActions restaurantId={restaurantId} branchId={branchId} order={row.order} tableNumber={row.table.table_number} current={state} />
        )}
      </StaffOrderCard>
    ));
  }

  return (
    <StaffShell
      title="Kitchen order board"
      subtitle={`${rows.length} active ${rows.length === 1 ? "order" : "orders"} · updates every 5 seconds`}
      history={{ restaurantId, branchId }}
    >
      {floor.data?.demoMode && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
          <div className="flex items-center gap-3">
            <span className="relative grid h-9 w-9 place-items-center rounded-full bg-primary/10 text-primary">
              <span className="absolute h-9 w-9 rounded-full bg-primary/20 staff-status-pulse" />
              <Radio className="relative h-5 w-5" />
            </span>
            <div>
              <p className="font-bold">Live demo feed</p>
              <p className="text-sm text-muted-foreground">New tickets arrive and progress automatically. Your taps work instantly.</p>
            </div>
          </div>
          <span className="rounded-full bg-primary px-3 py-1 text-xs font-black text-primary-foreground">SIMULATED LIVE</span>
        </div>
      )}
      {queuedDishCount > 0 && (
        <div className="mb-5 flex items-center gap-3 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 font-bold text-amber-950">
          <Flame className="h-5 w-5" /> {queuedDishCount} new {queuedDishCount === 1 ? "dish" : "dishes"} to start
        </div>
      )}

      {floor.isLoading && <p className="text-sm text-muted-foreground">Loading kitchen orders…</p>}
      {floor.isError && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm font-medium text-destructive">
          Kitchen orders could not be loaded. The board will retry automatically.
        </div>
      )}

      {!floor.isLoading && !floor.isError && rows.length === 0 && (
        <div className="grid min-h-80 place-items-center rounded-lg border border-dashed border-border bg-card text-center">
          <div>
            <ChefHat className="mx-auto h-12 w-12 text-muted-foreground" />
            <p className="mt-3 text-xl font-black">Kitchen is clear</p>
            <p className="mt-1 text-sm text-muted-foreground">New accepted orders will appear here.</p>
          </div>
        </div>
      )}

      {rows.length > 0 && (
        <div className="grid items-start gap-6 md:grid-flow-col md:auto-cols-[minmax(22rem,46vw)] md:overflow-x-auto md:overscroll-x-contain md:pb-4 xl:grid-flow-row xl:grid-cols-3 xl:auto-cols-auto xl:overflow-visible">
          <OrderLane title="Queued" count={queued.length} state="queued">{tickets(queued, "queued")}</OrderLane>
          <OrderLane title="Preparing" count={preparing.length} state="preparing">{tickets(preparing, "preparing")}</OrderLane>
          <OrderLane title="Ready" count={ready.length} state="ready">{tickets(ready, "ready")}</OrderLane>
        </div>
      )}
    </StaffShell>
  );
}

type DemoTicket = { tableNumber: string; order: Any; step: number };

const DEMO_DISHES = [
  ["Butter Chicken", "Butter Naan", "Fresh Mint Lemonade"],
  ["Mixed Grill Platter", "Fattoush Salad", "Arabic Bread Basket"],
  ["Chicken Biryani", "Cucumber Raita", "Sweet Lassi"],
  ["Lamb Rogan Josh", "Saffron Pulao", "Garlic Cheese Naan"],
  ["Charcoal Chicken Tikka", "Hummus & Pita", "Kunafa"],
] as const;

function makeDemoTicket(sequence: number, ageSeconds = 0): DemoTicket {
  const dishes = DEMO_DISHES[sequence % DEMO_DISHES.length] ?? DEMO_DISHES[0];
  const id = `demo-live-${sequence}-${Date.now()}`;
  return {
    tableNumber: String(((sequence * 3) % 12) + 1),
    step: 0,
    order: {
      id,
      submitted_at: new Date(Date.now() - ageSeconds * 1000).toISOString(),
      approval_status: "accepted",
      is_printed: sequence % 3 === 0,
      demo_simulated: true,
      order_items: dishes.map((name, index) => ({
        id: `${id}-dish-${index}`,
        item_name: name,
        quantity: index === 0 && sequence % 2 === 0 ? 2 : 1,
        status: "queued",
        demo_simulated: true,
      })),
    },
  };
}

function initialDemoTickets(): DemoTicket[] {
  const first = makeDemoTicket(1, 8 * 60);
  first.step = 1;
  first.order.order_items = first.order.order_items.map((item: Any) => ({ ...item, status: "preparing" }));
  const second = makeDemoTicket(2, 3 * 60);
  return [first, second];
}

function updateDemoItem(tickets: DemoTicket[], itemId: string, status: "preparing" | "ready") {
  return tickets.map((ticket) => ({
    ...ticket,
    order: {
      ...ticket.order,
      order_items: ticket.order.order_items.map((item: Any) => item.id === itemId ? { ...item, status } : item),
    },
  }));
}

function advanceDemoTickets(tickets: DemoTicket[]) {
  const advanced = tickets
    .map((ticket) => {
      const step = ticket.step + 1;
      const status = step >= 3 ? "ready" : step >= 1 ? "preparing" : "queued";
      return {
        ...ticket,
        step,
        order: { ...ticket.order, order_items: ticket.order.order_items.map((item: Any) => ({ ...item, status })) },
      };
    })
    .filter((ticket) => ticket.step < 5);
  const sequence = Math.floor(Date.now() / 7000);
  return [makeDemoTicket(sequence), ...advanced].slice(0, 7);
}

type OrderChange = { key: string; newItemIds: string[]; removedItems: Any[] };

function useOrderChanges(orders: Any[]) {
  const previous = useRef<Map<string, Any[]>>(new Map());
  const [changes, setChanges] = useState<Record<string, OrderChange>>({});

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
  }, [orders]);

  return changes;
}
