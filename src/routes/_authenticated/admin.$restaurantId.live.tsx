import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { ChefHat, ConciergeBell } from "lucide-react";
import { StaffShell } from "@/components/StaffShell";
import { getBranches } from "@/lib/staff.functions";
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
    ) : branches[0] ? <span className="text-sm text-muted-foreground">{branches[0].name}</span> : null;
  return { branchId: active, picker, restaurant: q.data?.restaurant as Any };
}

function LiveOrders() {
  const { restaurantId } = Route.useParams();
  const { branchId, picker } = useBranchPicker(restaurantId);
  const [mobile, setMobile] = useState<"waiter" | "kitchen">("waiter");
  const src = (kind: string) => `/${kind}/${restaurantId}/${branchId}?embed=1`;

  return (
    <StaffShell title="Live orders" subtitle="Waiter and kitchen activity side by side" actions={picker}>
      <div className="mb-3 grid grid-cols-2 gap-2 xl:hidden">
        {(["waiter", "kitchen"] as const).map((k) => (
          <button key={k} onClick={() => setMobile(k)} className={`h-12 rounded-md border text-sm font-semibold ${mobile === k ? "border-primary bg-primary/10" : "border-border bg-card"}`}>
            {k === "waiter" ? "Waiter board" : "Kitchen board"}
          </button>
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
