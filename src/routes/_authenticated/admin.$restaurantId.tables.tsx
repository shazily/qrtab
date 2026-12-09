import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Clock3, Receipt, ShoppingBasket, Users, UtensilsCrossed, DoorOpen, Armchair } from "lucide-react";
import { StaffShell, Card } from "@/components/StaffShell";
import { getFloor } from "@/lib/staff.functions";
import { getBookings } from "@/lib/manager.functions";
import { durationLabel, minutesSince, money, type Any } from "@/components/floor";
import { withDemoFloor } from "@/components/demo-floor";
import { useDemoOrders, demoFloorExtras } from "@/components/demo-orders";
import { useBranchPicker } from "./admin.$restaurantId.live";
import { diningTables } from "@/lib/table-session";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/tables")({
  head: () => ({
    meta: [
      { title: "Tables · TableQR manager" },
      { name: "description", content: "See which tables are ordering, being served, billed or ready to leave." },
      { property: "og:title", content: "Tables · TableQR manager" },
      { property: "og:description", content: "Live table status for your whole dining room." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: TablesView,
});

type TState = "free" | "ordering" | "serving" | "billed" | "leaving";
const META: Record<TState, { label: string; cls: string; icon: typeof Users }> = {
  ordering: { label: "Ordering now", cls: "border-amber-300 bg-amber-50 text-amber-950", icon: ShoppingBasket },
  serving: { label: "Being served", cls: "border-sky-300 bg-sky-50 text-sky-950", icon: UtensilsCrossed },
  billed: { label: "Billed", cls: "border-violet-300 bg-violet-50 text-violet-950", icon: Receipt },
  leaving: { label: "Ready to leave", cls: "border-emerald-300 bg-emerald-50 text-emerald-950", icon: DoorOpen },
  free: { label: "Free", cls: "border-border bg-card text-muted-foreground", icon: Armchair },
};

function TablesView() {
  const { restaurantId } = Route.useParams();
  const { branchId, picker } = useBranchPicker(restaurantId);
  const load = useServerFn(getFloor);
  const loadBookings = useServerFn(getBookings);
  const [filter, setFilter] = useState<TState | "all">("all");
  const floor = useQuery({
    queryKey: ["floor-tables", branchId],
    queryFn: () => load({ data: { restaurantId, branchId, includeClosed: true } }),
    enabled: !!branchId,
    refetchInterval: 5000,
  });
  const bookings = useQuery({ queryKey: ["bookings", restaurantId], queryFn: () => loadBookings({ data: { restaurantId } }) });

  const demoMode = floor.data?.demoMode === true;
  const { tickets: demoTickets } = useDemoOrders(demoMode, restaurantId, branchId);
  const data = withDemoFloor(floor.data as Any, demoMode);
  const tables = diningTables((data?.tables ?? []) as Any[]);
  const extras = demoMode ? demoFloorExtras(demoTickets, tables) : { sessions: [], orders: [] };
  const sessions = [...((data?.sessions ?? []) as Any[]), ...extras.sessions];
  const orders = [...((data?.orders ?? []) as Any[]), ...extras.orders];

  const rows = tables.map((table) => {
    const active = sessions.find((s) => s.table_id === table.id && s.status === "active");
    const recentClosed = sessions.find(
      (s) => s.table_id === table.id && s.status === "closed" && s.closed_at && Date.now() - new Date(s.closed_at).getTime() < 30 * 60000,
    );
    const session = active ?? recentClosed ?? null;
    const own = session ? orders.filter((o) => o.table_session_id === session.id) : [];
    const items = own.flatMap((o) => (o.order_items ?? []) as Any[]);
    const total = own.filter(o=>!["cancelled","unavailable","rejected"].includes(o.approval_status)).reduce((s,o)=>s+Number(o.bill_snapshot?.total ?? (o.order_items??[]).reduce((n:number,i:Any)=>n+Number(i.unit_price)*i.quantity,0)*1.05),0);
    let state: TState = "free";
    if (!active && recentClosed) state = "leaving";
    else if (active && active.demo_simulated && own.every((o) => o.is_printed)) state = "billed";
    else if (active) {
      const allServed = items.length > 0 && items.every((i) => i.status === "served");
      if (own.length === 0 || own.some((o) => o.approval_status === "pending")) state = "ordering";
      else if (allServed && own.every((o) => o.is_printed)) state = "billed";
      else state = "serving";
    }
    return { table, session, state, total, minutes: minutesSince(session?.created_at ?? null), party: session?.party_size as number | null };
  });

  const counts = (Object.keys(META) as TState[]).reduce((acc, k) => ({ ...acc, [k]: rows.filter((r) => r.state === k).length }), {} as Record<TState, number>);
  const todays = ((bookings.data ?? []) as Any[]).filter((b) => new Date(b.booking_at).toDateString() === new Date().toDateString() && !["cancelled", "no_show"].includes(b.status));
  const shown = filter === "all" ? rows : rows.filter((r) => r.state === filter);

  return (
    <StaffShell title="Tables" subtitle="Live status of every table" actions={picker}>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {(Object.keys(META) as TState[]).map((k) => {
          const M = META[k];
          return (
            <button key={k} onClick={() => setFilter(filter === k ? "all" : k)} className={`min-h-20 rounded-lg border p-4 text-left transition ${M.cls} ${filter === k ? "ring-2 ring-primary" : ""}`}>
              <div className="flex items-center gap-2 text-sm font-medium"><M.icon className="size-4" /> {M.label}</div>
              <div className="mt-1 text-3xl font-bold">{counts[k]}</div>
            </button>
          );
        })}
      </div>

      {todays.length > 0 && (
        <Card className="mt-4">
          <h2 className="flex items-center gap-2 font-semibold"><Users className="size-5 text-primary" /> Arriving today</h2>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {todays.map((b) => (
              <li key={b.id} className={`rounded-md border p-3 text-sm ${b.party_size >= 8 ? "border-primary bg-primary/5" : "border-border"}`}>
                <div className="font-semibold">{b.guest_name} · {b.party_size} guests</div>
                <div className="text-muted-foreground">{new Date(b.booking_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {b.tables_note ?? "Table TBC"} · {b.status}</div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {shown.map((r) => {
          const M = META[r.state];
          return (
            <div key={r.table.id} className={`rounded-lg border p-4 ${M.cls}`}>
              <div className="flex items-start justify-between">
                <div className="text-2xl font-bold">T{r.table.table_number}</div>
                {r.party && r.party >= 8 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">Large party</span>}
              </div>
              <div className="mt-1 flex items-center gap-1 text-sm font-semibold"><M.icon className="size-4" /> {M.label}</div>
              {r.session && (
                <div className="mt-2 space-y-0.5 text-xs">
                  <div className="flex items-center gap-1"><Clock3 className="size-3" /> Seated {durationLabel(r.minutes)}</div>
                  {r.party && <div className="flex items-center gap-1"><Users className="size-3" /> {r.party} guests</div>}
                  {r.total > 0 && <div className="font-semibold">{money(r.total)}</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </StaffShell>
  );
}
