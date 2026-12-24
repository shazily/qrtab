import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ChefHat, ConciergeBell, Radio } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { StockSheetButton } from "@/components/StockAvailability";
import { OrderingModeSettings } from "@/components/OrderingModeSettings";
import { Button } from "@/components/ui/button";
import { getBranches, getFloor } from "@/lib/staff.functions";
import type { Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/live")({
  head: () => ({
    meta: [
      { title: "Live orders · TableQR manager" },
      { name: "description", content: "Waiter and kitchen boards side by side, updating live." },
      { property: "og:title", content: "Live orders · TableQR manager" },
      { property: "og:description", content: "Watch waiter approvals and kitchen progress together." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: LiveOrders,
});

export function useBranchPicker(restaurantId: string) {
  const loadBranches = useServerFn(getBranches);
  const [branchId, setBranchId] = useState("");
  const q = useQuery({ queryKey: ["branches", restaurantId], queryFn: () => loadBranches({ data: { restaurantId } }) });
  const branches = (q.data?.branches ?? []) as Any[];
  const active = branchId || branches[0]?.id || "";
  const picker =
    branches.length > 1 ? (
      <select value={active} onChange={(e) => setBranchId(e.target.value)} className="h-11 rounded-md border border-input bg-background px-3 text-sm">
        {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
      </select>
    ) : branches[0] ? <span className="min-w-0 truncate text-sm text-muted-foreground">{branches[0].name}</span> : null;
  return { branchId: active, picker, restaurant: q.data?.restaurant as Any, isLoading: q.isLoading, isError: q.isError };
}

function LiveOrders() {
  const { restaurantId } = Route.useParams();
  const { branchId, picker, isLoading, isError } = useBranchPicker(restaurantId);
  const loadFloor = useServerFn(getFloor);
  const floor = useQuery({ queryKey: ["manager-live-floor", restaurantId, branchId], queryFn: () => loadFloor({ data: { restaurantId, branchId } }), enabled: Boolean(branchId) });
  const demoMode = floor.data?.demoMode === true;
  const [mobile, setMobile] = useState<"waiter" | "kitchen">("waiter");
  const src = (kind: string) => `/${kind}/${restaurantId}/${branchId}?embed=1`;

  return (
    <StaffShell title="Live orders" subtitle="Waiter and kitchen activity side by side" actions={<>{picker}<StockSheetButton restaurantId={restaurantId} /></>}>
      <OrderingModeSettings restaurantId={restaurantId} />
      {demoMode && (
        <div className="mb-4 flex items-center gap-3 border-b border-border pb-4" role="status">
          <span className="relative grid size-10 shrink-0 place-items-center text-status-ready-foreground">
            <span className="absolute size-9 rounded-full bg-status-ready-foreground/20 staff-status-pulse" />
            <Radio className="relative size-5" />
          </span>
          <div><p className="font-semibold">Live restaurant demo</p><p className="text-sm text-muted-foreground">Al Barsha · Simulated service</p></div>
        </div>
      )}
      {isLoading && <p className="py-6 text-sm text-muted-foreground" role="status">Opening live orders…</p>}
      {isError && <p className="py-6 text-sm text-destructive" role="alert">Live orders could not be loaded. Please try again.</p>}
      {!isLoading && !isError && !branchId && <p className="py-6 text-sm text-muted-foreground">No branches available.</p>}
      <div className="mb-3 grid grid-cols-2 gap-2 xl:hidden">
        {(["waiter", "kitchen"] as const).map((k) => (
          <Button key={k} variant="outline" aria-pressed={mobile === k} onClick={() => setMobile(k)} className={`h-12 text-sm font-semibold ${mobile === k ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
            {k === "waiter" ? <ConciergeBell /> : <ChefHat />}
            {k === "waiter" ? "Waiter board" : "Kitchen board"}
          </Button>
        ))}
      </div>
      {branchId && (
        <div className="grid gap-4 xl:grid-cols-2">
          {(["waiter", "kitchen"] as const).map((k) => (
            <section key={k} className={`${mobile === k ? "block" : "hidden"} overflow-hidden rounded-lg border border-border/70 bg-card xl:block`}>
              <header className="flex items-center gap-2 border-b border-border/70 px-4 py-3 font-semibold">
                {k === "waiter" ? <ConciergeBell className="size-5 text-primary" /> : <ChefHat className="size-5 text-primary" />}
                {k === "waiter" ? "Waiter board" : "Kitchen board"}
              </header>
              <iframe title={`${k} board`} src={src(k)} className="h-[calc(100vh-220px)] min-h-[600px] w-full border-0" />
            </section>
          ))}
        </div>
      )}
    </StaffShell>
  );
}
