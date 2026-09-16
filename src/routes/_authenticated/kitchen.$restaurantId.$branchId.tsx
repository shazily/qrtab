import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useRef } from "react";
import { StaffShell, Card } from "@/components/StaffShell";
import { getFloor, advanceItem } from "@/lib/staff.functions";
import { buildFloor, minutesSince, type Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/kitchen/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Kitchen queue · TableQR" },
      { name: "description", content: "Live dish-by-dish queue for the kitchen, grouped by table." },
      { property: "og:title", content: "Kitchen queue · TableQR" },
      { property: "og:description", content: "Tap a dish to move it from queued to preparing to ready." },
    ],
  }),
  component: Kitchen,
});

const NEXT: Record<string, "preparing" | "ready"> = { queued: "preparing", preparing: "ready" };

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
    mutationFn: (v: { itemId: string; status: "preparing" | "ready" }) =>
      advance({ data: { restaurantId, ...v } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["floor", branchId] }),
  });

  const rows = buildFloor(
    (floor.data?.tables ?? []) as Any[],
    (floor.data?.sessions ?? []) as Any[],
    // Only orders a waiter/manager has accepted ever reach the kitchen.
    ((floor.data?.orders ?? []) as Any[]).filter((o) => o.approval_status === "accepted"),
  ).filter((r) => r.items.some((i) => i.status === "queued" || i.status === "preparing"));

  // Audible + visual alert on new tickets
  const pendingCount = rows.reduce((n, r) => n + r.items.filter((i) => i.status === "queued").length, 0);
  const previous = useRef(pendingCount);
  useEffect(() => {
    if (pendingCount > previous.current) {
      try {
        const AudioCtx =
          window.AudioContext ??
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          osc.frequency.value = 880;
          osc.connect(ctx.destination);
          osc.start();
          setTimeout(() => {
            osc.stop();
            void ctx.close();
          }, 220);
        }
      } catch {
        /* sound is best-effort */
      }
    }
    previous.current = pendingCount;
  }, [pendingCount]);

  return (
    <StaffShell title="Kitchen queue" subtitle={`${pendingCount} dish${pendingCount === 1 ? "" : "es"} waiting`}>
      {pendingCount > 0 && (
        <div className="mb-4 animate-pulse rounded-2xl bg-amber-100 px-4 py-3 text-sm font-medium text-amber-900">
          {pendingCount} new dish{pendingCount === 1 ? "" : "es"} to start
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <Card key={r.table.id}>
            <div className="flex items-baseline justify-between">
              <h2 className="text-2xl font-semibold">Table {r.table.table_number}</h2>
              <span className="text-sm text-slate-500">{minutesSince(r.firstAt)} min</span>
            </div>
            <div className="mt-4 space-y-3">
              {r.items
                .filter((i) => i.status === "queued" || i.status === "preparing")
                .map((i) => (
                  <button
                    key={i.id}
                    onClick={() => advanceMutation.mutate({ itemId: i.id, status: NEXT[i.status]! })}
                    className={`w-full rounded-2xl px-4 py-5 text-left text-lg font-medium ${
                      i.status === "queued" ? "bg-amber-100 text-amber-950" : "bg-sky-100 text-sky-950"
                    }`}
                  >
                    <span className="text-2xl font-semibold">{i.quantity}×</span> {i.item_name}
                    {i.variant_name ? ` · ${i.variant_name}` : ""}
                    <span className="mt-1 block text-sm opacity-70">
                      {i.status === "queued" ? "Tap to start" : "Tap when ready"}
                    </span>
                  </button>
                ))}
            </div>
          </Card>
        ))}
        {rows.length === 0 && !floor.isLoading && (
          <Card>
            <p className="text-sm text-slate-500">Nothing in the queue right now.</p>
          </Card>
        )}
      </div>
    </StaffShell>
  );
}
