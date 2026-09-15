import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef, useState } from "react";
import { StaffShell, Card } from "@/components/StaffShell";
import {
  getFloor,
  serveTableItems,
  getMenuForStaff,
  takeStaffOrder,
  getPendingOrders,
  decideOrder,
} from "@/lib/staff.functions";
import { buildFloor, minutesSince, money, stateLabel, stateStyles, type Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/waiter/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Waiter floor · TableQR" },
      { name: "description", content: "Table grid with new, preparing and ready-to-serve states." },
      { property: "og:title", content: "Waiter floor · TableQR" },
      { property: "og:description", content: "Serve ready dishes and take orders at the table." },
    ],
  }),
  component: Waiter,
});

function Waiter() {
  const { restaurantId, branchId } = Route.useParams();
  const qc = useQueryClient();
  const load = useServerFn(getFloor);
  const serve = useServerFn(serveTableItems);
  const loadMenu = useServerFn(getMenuForStaff);
  const takeOrder = useServerFn(takeStaffOrder);
  const loadPending = useServerFn(getPendingOrders);
  const decide = useServerFn(decideOrder);

  const [openTable, setOpenTable] = useState<string | null>(null);
  const [taking, setTaking] = useState(false);
  const [lines, setLines] = useState<Record<string, number>>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const floor = useQuery({
    queryKey: ["floor", branchId],
    queryFn: () => load({ data: { restaurantId, branchId } }),
    refetchInterval: 5000,
  });
  const menu = useQuery({
    queryKey: ["staff-menu", restaurantId],
    queryFn: () => loadMenu({ data: { restaurantId } }),
    enabled: taking,
  });
  const pending = useQuery({
    queryKey: ["pending-orders", branchId],
    queryFn: () => loadPending({ data: { restaurantId, branchId } }),
    refetchInterval: 5000,
  });
  const pendingOrders = (pending.data?.orders ?? []) as Any[];
  const decideMutation = useMutation({
    mutationFn: (v: { orderId: string; decision: "accepted" | "unavailable" | "delayed"; note?: string }) =>
      decide({ data: { restaurantId, ...v } }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["pending-orders", branchId] });
      void qc.invalidateQueries({ queryKey: ["floor", branchId] });
    },
    onError: (e: Error) => setError(e.message),
  });


  const rows = buildFloor(
    (floor.data?.tables ?? []) as Any[],
    (floor.data?.sessions ?? []) as Any[],
    (floor.data?.orders ?? []) as Any[],
  );

  const newCount = rows.filter((r) => r.state === "new").length;
  const prevNew = useRef(newCount);
  useEffect(() => {
    if (newCount > prevNew.current) setBanner("A new order just came in");
    prevNew.current = newCount;
  }, [newCount]);

  const serveMutation = useMutation({
    mutationFn: (sessionId: string) => serve({ data: { restaurantId, sessionId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["floor", branchId] }),
  });

  const orderMutation = useMutation({
    mutationFn: (v: { tableId: string }) =>
      takeOrder({
        data: {
          restaurantId,
          branchId,
          tableId: v.tableId,
          lines: Object.entries(lines)
            .filter(([, q]) => q > 0)
            .map(([menuItemId, quantity]) => ({ menuItemId, variantId: null, quantity })),
        },
      }),
    onSuccess: () => {
      setLines({});
      setTaking(false);
      setOpenTable(null);
      void qc.invalidateQueries({ queryKey: ["floor", branchId] });
    },
    onError: (e: Error) => setError(e.message),
  });

  const selected = rows.find((r) => r.table.id === openTable) ?? null;
  const items = (menu.data?.items ?? []) as Any[];

  return (
    <StaffShell
      title="Waiter floor"
      subtitle="Tap a ready table to mark its dishes served"
      actions={
        <button
          onClick={() => {
            setTaking(true);
            setOpenTable(null);
          }}
          className="rounded-xl bg-indigo-700 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-800"
        >
          + Take order
        </button>
      }
    >
      {banner && (
        <button
          onClick={() => setBanner(null)}
          className="mb-4 w-full rounded-2xl bg-amber-100 px-4 py-3 text-left text-sm font-medium text-amber-900"
        >
          {banner} · tap to dismiss
        </button>
      )}
      {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {pendingOrders.length > 0 && (
        <Card className="mb-4 border border-amber-200 bg-amber-50">
          <h2 className="text-base font-semibold text-amber-900">Waiting for your confirmation</h2>
          <div className="mt-3 space-y-3">
            {pendingOrders.map((o) => (
              <div key={o.id} className="rounded-xl bg-white p-3">
                <div className="space-y-1">
                  {(o.order_items as Any[]).map((l) => (
                    <div key={l.id} className="flex justify-between text-sm">
                      <span>
                        {l.quantity} × {l.item_name}
                        {l.variant_name ? ` · ${l.variant_name}` : ""}
                      </span>
                      <span className="text-slate-400">{money(Number(l.unit_price) * l.quantity)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={() => decideMutation.mutate({ orderId: o.id, decision: "accepted" })}
                    className="rounded-xl bg-emerald-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Send to kitchen
                  </button>
                  <button
                    onClick={() =>
                      decideMutation.mutate({
                        orderId: o.id,
                        decision: "delayed",
                        note: "The kitchen is busy — this will take a little longer",
                      })
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  >
                    Tell them it's delayed
                  </button>
                  <button
                    onClick={() =>
                      decideMutation.mutate({
                        orderId: o.id,
                        decision: "unavailable",
                        note: "Sorry, one of these isn't available right now",
                      })
                    }
                    className="rounded-xl border border-slate-200 px-3 py-2 text-sm text-red-700"
                  >
                    Not available
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}


      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {rows.map((r) => (
          <button
            key={r.table.id}
            onClick={() => setOpenTable(r.table.id)}
            className={`rounded-2xl border p-4 text-left ${stateStyles[r.state]} ${
              r.state === "new" || r.state === "ready" ? "ring-2 ring-current animate-pulse" : ""
            }`}
          >
            <p className="text-xl font-semibold">Table {r.table.table_number}</p>
            <p className="mt-1 text-sm">{stateLabel[r.state]}</p>
            {r.firstAt && <p className="mt-1 text-xs opacity-70">{minutesSince(r.firstAt)} min ago</p>}
          </button>
        ))}
      </div>

      {selected && !taking && (
        <Sheet title={`Table ${selected.table.table_number}`} onClose={() => setOpenTable(null)}>
          {selected.items.length === 0 && <p className="text-sm text-slate-500">No active order at this table.</p>}
          <div className="space-y-2">
            {selected.items.map((i) => (
              <div key={i.id} className="flex items-center justify-between text-sm">
                <span>
                  {i.quantity} × {i.item_name}
                  {i.variant_name ? ` · ${i.variant_name}` : ""}
                </span>
                <span className="capitalize text-slate-500">{i.status}</span>
              </div>
            ))}
          </div>
          {selected.session && selected.items.some((i) => i.status === "ready") && (
            <button
              onClick={() => serveMutation.mutate(selected.session.id)}
              className="mt-4 w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white"
            >
              Mark ready dishes as served
            </button>
          )}
          <button
            onClick={() => setTaking(true)}
            className="mt-2 w-full rounded-xl border border-slate-200 py-3 text-sm font-medium"
          >
            Add items to this table
          </button>
        </Sheet>
      )}

      {taking && (
        <Sheet title="Take an order" onClose={() => setTaking(false)}>
          <label className="block text-sm">
            <span className="mb-1 block text-xs font-medium text-slate-500">Table</span>
            <select
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              value={openTable ?? ""}
              onChange={(e) => setOpenTable(e.target.value)}
            >
              <option value="">Choose a table</option>
              {rows.map((r) => (
                <option key={r.table.id} value={r.table.id}>
                  Table {r.table.table_number}
                </option>
              ))}
            </select>
          </label>

          <div className="mt-4 max-h-72 space-y-2 overflow-y-auto">
            {items
              .filter((i) => i.is_active)
              .map((i) => (
                <div key={i.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">{i.name}</p>
                    <p className="text-xs text-slate-500">{money(Number(i.base_price))}</p>
                  </div>
                  <button
                    className="h-8 w-8 rounded-full border border-slate-200"
                    onClick={() => setLines({ ...lines, [i.id]: Math.max(0, (lines[i.id] ?? 0) - 1) })}
                  >
                    –
                  </button>
                  <span className="w-5 text-center text-sm">{lines[i.id] ?? 0}</span>
                  <button
                    className="h-8 w-8 rounded-full bg-indigo-700 text-white"
                    onClick={() => setLines({ ...lines, [i.id]: (lines[i.id] ?? 0) + 1 })}
                  >
                    +
                  </button>
                </div>
              ))}
          </div>

          <button
            disabled={!openTable || orderMutation.isPending}
            onClick={() => openTable && orderMutation.mutate({ tableId: openTable })}
            className="mt-4 w-full rounded-xl bg-indigo-700 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            {orderMutation.isPending ? "Sending…" : "Send to kitchen"}
          </button>
        </Sheet>
      )}
    </StaffShell>
  );
}

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/40 sm:items-center sm:justify-center" onClick={onClose}>
      <div
        className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 sm:max-w-lg sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
