import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { withDemoFloor, isDemoId } from "@/components/demo-floor";
import { useDemoOrders, demoFloorExtras } from "@/components/demo-orders";
import { toast } from "sonner";
import { StaffShell, Card } from "@/components/StaffShell";
import { BillSummary } from "@/components/BillSummary";
import { getFloor, markPrinted, closeTable } from "@/lib/staff.functions";
import { buildFloor, minutesSince, money, stateLabel, stateStyles, type Any } from "@/components/floor";
import { Button } from "@/components/ui/button";
import { useOrderConfirmation } from "@/components/OrderConfirmation";
import { hasUnfinishedOrders, TABLE_CLOSE_BLOCKED } from "@/lib/table-session";

export const Route = createFileRoute("/_authenticated/front-desk/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Front desk · TableQR" },
      { name: "description", content: "Branch-wide table overview with printable tickets and table close-out." },
      { property: "og:title", content: "Front desk · TableQR" },
      { property: "og:description", content: "Print a ticket for your till and close paid tables." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FrontDesk,
});

function FrontDesk() {
  const { restaurantId, branchId } = Route.useParams();
  const qc = useQueryClient();
  const load = useServerFn(getFloor);
  const print = useServerFn(markPrinted);
  const close = useServerFn(closeTable);
  const [openTable, setOpenTable] = useState<string | null>(null);
  const { confirm, dialog } = useOrderConfirmation();

  const floor = useQuery({
    queryKey: ["floor", branchId],
    queryFn: () => load({ data: { restaurantId, branchId } }),
    refetchInterval: 5000,
  });

  const demoMode = (floor.data as Any)?.demoMode === true;
  const { tickets: demoTickets } = useDemoOrders(demoMode, restaurantId, branchId);
  const demoData = withDemoFloor(floor.data as Any, demoMode);
  const demoTables = (demoData?.tables ?? []) as Any[];
  const extras = demoMode ? demoFloorExtras(demoTickets, demoTables) : { sessions: [], orders: [] };
  const rows = buildFloor(
    demoTables,
    [...((demoData?.sessions ?? []) as Any[]), ...extras.sessions],
    [...((demoData?.orders ?? []) as Any[]), ...extras.orders],
  );
  const selected = rows.find((r) => r.table.id === openTable) ?? null;

  const printMutation = useMutation({
    mutationFn: async (sessionId: string) => isDemoId(sessionId) ? (toast.success("Demo table updated — simulated, nothing saved"), null) : print({ data: { restaurantId, sessionId } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["floor", branchId] }),
  });
  const closeMutation = useMutation({
    mutationFn: async (sessionId: string) => isDemoId(sessionId) ? (toast.success("Demo table updated — simulated, nothing saved"), null) : close({ data: { restaurantId, sessionId } }),
    onSuccess: () => {
      setOpenTable(null);
      void qc.invalidateQueries({ queryKey: ["floor", branchId] });
    },
  });

  return (
    <StaffShell
      title="Front desk"
      subtitle="Tickets, payments and closing tables for this branch"
      history={{ restaurantId, branchId }}
    >
      {dialog}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 print:hidden">
        {rows.map((r) => (
          <button
            key={r.table.id}
            onClick={() => setOpenTable(r.table.id)}
            className={`rounded-2xl border p-4 text-left ${stateStyles[r.state]}`}
          >
            <p className="text-xl font-semibold">Table {r.table.table_number}</p>
            <p className="mt-1 text-sm">{stateLabel[r.state]}</p>
            {r.items.length > 0 && (
              <p className="mt-1 text-xs opacity-70">
                {money(r.total)} · {minutesSince(r.firstAt)} min{r.printed ? " · printed" : ""}
              </p>
            )}
          </button>
        ))}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/40 sm:items-center sm:justify-center print:static print:bg-white">
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 sm:max-w-md sm:rounded-3xl print:max-h-none print:rounded-none">
            <div id="ticket">
              <h2 className="text-center text-lg font-semibold">Table {selected.table.table_number}</h2>
              <p className="text-center text-xs text-slate-500">
                {new Date().toLocaleString()} · ticket for till entry
              </p>
              <div className="mt-4 space-y-2 border-y border-dashed border-slate-300 py-3">
                {selected.items.map((i: Any) => (
                  <div key={i.id} className="flex justify-between text-sm">
                    <span>
                      {i.quantity} × {i.item_name}
                      {i.variant_name ? ` · ${i.variant_name}` : ""}
                    </span>
                    <span>{money(Number(i.unit_price) * i.quantity)}</span>
                  </div>
                ))}
                {selected.items.length === 0 && <p className="text-sm text-slate-500">No order at this table yet.</p>}
              </div>
              <div className="mt-3"><BillSummary bill={selected.bill} /></div>
            </div>

            <div className="mt-5 space-y-2 print:hidden">
              <button
                disabled={!selected.session || selected.items.length === 0}
                onClick={() => {
                  if (selected.session) printMutation.mutate(selected.session.id);
                  window.print();
                }}
                className="w-full rounded-xl bg-indigo-700 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                Print ticket for POS entry
              </button>
              {hasUnfinishedOrders(selected.orders) && <p className="text-sm text-destructive">{TABLE_CLOSE_BLOCKED}</p>}
              <Button
                variant="outline"
                disabled={!selected.session || closeMutation.isPending || hasUnfinishedOrders(selected.orders)}
                onClick={() => {
                  const sessionId = selected.session?.id;
                  if (!sessionId) return;
                  confirm({ title: `Close Table ${selected.table.table_number} as paid?`, description: `Confirm payment of ${money(selected.total)}. This ends the visit and clears unfinished cart items.`, run: () => closeMutation.mutateAsync(sessionId) });
                }}
                className="h-12 w-full"
              >
                Close table (paid)
              </Button>
              <button onClick={() => setOpenTable(null)} className="w-full py-2 text-sm text-slate-500">
                Back to tables
              </button>
            </div>
          </div>
        </div>
      )}

      {rows.length === 0 && !floor.isLoading && (
        <Card>
          <p className="text-sm text-slate-500">This branch has no tables yet.</p>
        </Card>
      )}
    </StaffShell>
  );
}
