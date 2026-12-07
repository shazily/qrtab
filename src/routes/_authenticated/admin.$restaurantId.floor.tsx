import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { withDemoFloor, isDemoId } from "@/components/demo-floor";
import { toast } from "sonner";
import { useOrderConfirmation } from "@/components/OrderConfirmation";
import { StaffShell, Card } from "@/components/StaffShell";
import { Button } from "@/components/ui/button";
import { hasUnfinishedOrders, TABLE_CLOSE_BLOCKED } from "@/lib/table-session";
import {
  getBranches,
  getFloor,
  advanceItem,
  serveTableItems,
  markPrinted,
  closeTable,
  getRestaurantAnalytics,
} from "@/lib/staff.functions";
import {
  getLoyaltyMembers,
  startLoyaltySignup,
  confirmLoyaltySignup,
  saveLoyaltyRate,
} from "@/lib/admin.functions";
import { buildFloor, itemProgress, minutesSince, money, stateLabel, stateStyles, statusDot, type Any } from "@/components/floor";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/floor")({
  head: () => ({
    meta: [
      { title: "Manager floor · TableQR" },
      { name: "description", content: "Every table, every dish and daily sales for your restaurant." },
      { property: "og:title", content: "Manager floor · TableQR" },
      { property: "og:description", content: "Kitchen detail, printing, close-out and sales at a glance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ManagerFloor,
});

function ManagerFloor() {
  const { restaurantId } = Route.useParams();
  const { confirm, dialog } = useOrderConfirmation();
  const qc = useQueryClient();
  const loadBranches = useServerFn(getBranches);
  const loadFloor = useServerFn(getFloor);
  const advance = useServerFn(advanceItem);
  const serve = useServerFn(serveTableItems);
  const print = useServerFn(markPrinted);
  const close = useServerFn(closeTable);
  const loadAnalytics = useServerFn(getRestaurantAnalytics);

  const [branchId, setBranchId] = useState<string>("");

  const branchesQuery = useQuery({
    queryKey: ["branches", restaurantId],
    queryFn: () => loadBranches({ data: { restaurantId } }),
  });
  const branches = (branchesQuery.data?.branches ?? []) as Any[];
  const activeBranch = branchId || branches[0]?.id || "";

  const floor = useQuery({
    queryKey: ["floor", activeBranch],
    queryFn: () => loadFloor({ data: { restaurantId, branchId: activeBranch } }),
    enabled: !!activeBranch,
    refetchInterval: 5000,
  });
  const analytics = useQuery({
    queryKey: ["analytics", restaurantId],
    queryFn: () => loadAnalytics({ data: { restaurantId } }),
  });

  const invalidate = () => qc.invalidateQueries({ queryKey: ["floor", activeBranch] });
  const advanceMutation = useMutation({
    mutationFn: async (v: { itemId: string; status: "preparing" | "ready" | "served" }) =>
      isDemoId(v.itemId) ? (toast.success("Demo dish updated — simulated"), null) : advance({ data: { restaurantId, ...v } }),
    onSuccess: invalidate,
  });
  const serveMutation = useMutation({
    mutationFn: async (sessionId: string) => isDemoId(sessionId) ? (toast.success("Demo table updated — simulated, nothing saved"), null) : serve({ data: { restaurantId, sessionId } }),
    onSuccess: invalidate,
  });
  const printMutation = useMutation({
    mutationFn: async (sessionId: string) => isDemoId(sessionId) ? (toast.success("Demo table updated — simulated, nothing saved"), null) : print({ data: { restaurantId, sessionId } }),
    onSuccess: invalidate,
  });
  const closeMutation = useMutation({
    mutationFn: async (sessionId: string) => isDemoId(sessionId) ? (toast.success("Demo table updated — simulated, nothing saved"), null) : close({ data: { restaurantId, sessionId } }),
    onSuccess: invalidate,
  });

  const demoData = withDemoFloor(floor.data as Any, (floor.data as Any)?.demoMode === true);
  const rows = buildFloor(
    (demoData?.tables ?? []) as Any[],
    (demoData?.sessions ?? []) as Any[],
    (demoData?.orders ?? []) as Any[],
  );

  const stats = useMemo(() => {
    const orders = (analytics.data?.orders ?? []) as Any[];
    const byDay: Record<string, number> = {};
    const byItem: Record<string, number> = {};
    let revenue = 0;
    orders.forEach((o) => {
      const day = String(o.submitted_at).slice(0, 10);
      byDay[day] = (byDay[day] ?? 0) + 1;
      (o.order_items ?? []).forEach((i: Any) => {
        revenue += Number(i.unit_price) * i.quantity;
        byItem[i.item_name] = (byItem[i.item_name] ?? 0) + i.quantity;
      });
    });
    const top = Object.entries(byItem)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);
    return {
      orders: orders.length,
      revenue,
      average: orders.length ? revenue / orders.length : 0,
      days: Object.entries(byDay).sort(),
      top,
    };
  }, [analytics.data]);

  return (
    <StaffShell
      title="Manager floor"
      subtitle="Every station in one view"
      actions={
        <div className="flex gap-2">
        <Link
          to="/analytics/$restaurantId"
          params={{ restaurantId }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Analytics
        </Link>
        <Link
          to="/admin/$restaurantId/setup"
          params={{ restaurantId }}
          className="rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Setup
        </Link>
        </div>
      }
    >
      {dialog}
      <div className="mb-4 flex flex-wrap gap-2">
        {branches.map((b) => (
          <button
            key={b.id}
            onClick={() => setBranchId(b.id)}
            className={`rounded-xl px-3 py-2 text-sm ${
              b.id === activeBranch ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-700"
            }`}
          >
            {b.name}
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <div className="grid gap-3 sm:grid-cols-2">
            {rows.map((r) => {
              const progress = itemProgress(r.items);
              return (
              <Card key={r.table.id} className={`border ${stateStyles[r.state]}`}>
                <div className="flex items-baseline justify-between">
                  <h2 className="text-lg font-semibold">Table {r.table.table_number}</h2>
                  <span className="flex items-center gap-1.5 text-xs">
                    <span
                      className={`inline-block h-2 w-2 rounded-full ${statusDot[r.state === "new" ? "queued" : r.state] ?? "bg-slate-300"} ${
                        r.state === "new" || r.state === "ready" ? "animate-pulse" : ""
                      }`}
                    />
                    {stateLabel[r.state]}
                  </span>
                </div>
                {r.firstAt && <p className="text-xs opacity-70">{minutesSince(r.firstAt)} min ago</p>}
                {progress.total > 0 && (
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[11px] font-medium opacity-80">
                      <span>
                        {progress.counts.queued > 0 && <>{progress.counts.queued} waiting · </>}
                        {progress.counts.preparing > 0 && <>{progress.counts.preparing} cooking · </>}
                        {progress.counts.ready > 0 && <>{progress.counts.ready} ready · </>}
                        {progress.counts.served} served
                      </span>
                      <span>
                        {progress.done}/{progress.total}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
                      <div
                        className="h-full rounded-full bg-current opacity-60 transition-all duration-500"
                        style={{ width: `${progress.percent}%` }}
                      />
                    </div>
                  </div>
                )}
                <div className="mt-3 space-y-2">

                  {r.items.map((i: Any) => (
                    <div key={i.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${statusDot[i.status] ?? "bg-slate-300"}`} />
                        <span className="min-w-0 truncate">
                          {i.quantity} × {i.item_name}
                          {i.variant_name ? ` · ${i.variant_name}` : ""}
                        </span>
                      </span>

                      {i.status !== "served" && (
                        <button
                          className="shrink-0 rounded-lg bg-white/70 px-2 py-1 text-xs font-medium"
                          onClick={() => {
                            const status = i.status === "queued" ? "preparing" : i.status === "preparing" ? "ready" : "served";
                            if (status === "served") confirm({ title: "Confirm dish served?", description: `${i.item_name} delivered to table ${r.table.table_number}.`, run: () => advanceMutation.mutateAsync({ itemId: i.id, status }) });
                            else advanceMutation.mutate({ itemId: i.id, status });
                          }}
                        >
                          {i.status === "queued" ? "Start" : i.status === "preparing" ? "Ready" : "Served"}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {r.session && r.items.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2 text-xs">
                    <span className="mr-auto font-semibold">{money(r.total)}</span>
                    <button className="rounded-lg bg-white px-2 py-1" onClick={() => confirm({ title: "Mark ready dishes served?", description: `Confirm delivery to table ${r.table.table_number}.`, run: () => serveMutation.mutateAsync(r.session.id) })}>
                      Serve ready
                    </button>
                    <button
                      className="rounded-lg bg-white px-2 py-1"
                      onClick={() => {
                        printMutation.mutate(r.session.id);
                        window.print();
                      }}
                    >
                      Print
                    </button>
                    <Button variant="outline" size="sm" disabled={closeMutation.isPending || hasUnfinishedOrders(r.orders)} onClick={() => confirm({ title: `Close Table ${r.table.table_number} as paid?`, description: `Confirm payment of ${money(r.total)}. This ends the visit and clears unfinished cart items.`, run: () => closeMutation.mutateAsync(r.session.id) })}>
                      Close
                    </Button>
                    {hasUnfinishedOrders(r.orders) && <p className="w-full text-destructive">{TABLE_CLOSE_BLOCKED}</p>}
                  </div>
                )}
              </Card>
              );
            })}

          </div>
        </div>

        <div className="space-y-4">
          <Card>
            <h2 className="text-base font-semibold">Last 14 days</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">Orders</dt>
                <dd className="font-medium">{stats.orders}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Revenue</dt>
                <dd className="font-medium">{money(stats.revenue)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">Average order</dt>
                <dd className="font-medium">{money(stats.average)}</dd>
              </div>
            </dl>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Orders per day</h2>
            <div className="mt-3 flex h-28 items-end gap-1">
              {stats.days.map(([day, n]) => (
                <div key={day} className="flex-1" title={`${day}: ${n}`}>
                  <div
                    className="w-full rounded-t bg-indigo-600"
                    style={{ height: `${Math.max(6, (n / Math.max(...stats.days.map((d) => d[1]), 1)) * 100)}%` }}
                  />
                </div>
              ))}
              {stats.days.length === 0 && <p className="text-sm text-slate-500">No orders yet.</p>}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Top sellers</h2>
            <div className="mt-3 space-y-2 text-sm">
              {stats.top.map(([name, qty]) => (
                <div key={name} className="flex justify-between">
                  <span className="truncate text-slate-600">{name}</span>
                  <span className="font-medium">{qty}</span>
                </div>
              ))}
              {stats.top.length === 0 && <p className="text-slate-500">No sales yet.</p>}
            </div>
          </Card>

          <LoyaltyCard restaurantId={restaurantId} />
        </div>

      </div>
    </StaffShell>
  );
}

/** Phone + one-time-code loyalty signup and member list, for the manager on the floor. */
function LoyaltyCard({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const loadMembers = useServerFn(getLoyaltyMembers);
  const startSignup = useServerFn(startLoyaltySignup);
  const confirmSignup = useServerFn(confirmLoyaltySignup);
  const saveRate = useServerFn(saveLoyaltyRate);

  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [issuedCode, setIssuedCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rate, setRate] = useState<string>("");

  const membersQuery = useQuery({
    queryKey: ["loyalty", restaurantId],
    queryFn: () => loadMembers({ data: { restaurantId } }),
  });
  const members = (membersQuery.data?.members ?? []) as Any[];
  const pointsPerCurrency = membersQuery.data?.pointsPerCurrency ?? 1;

  const startMutation = useMutation({
    mutationFn: () => startSignup({ data: { restaurantId, phone } }),
    onSuccess: (r) => {
      setIssuedCode(r.code);
      setError(null);
      setMessage(null);
    },
    onError: (e: Error) => setError(e.message),
  });
  const confirmMutation = useMutation({
    mutationFn: () => confirmSignup({ data: { restaurantId, phone, code, ...(fullName ? { fullName } : {}) } }),
    onSuccess: (r) => {
      setMessage(r.alreadyMember ? "That number is already a member." : "Joined — points start on the next order.");
      setError(null);
      setPhone("");
      setFullName("");
      setCode("");
      setIssuedCode(null);
      void qc.invalidateQueries({ queryKey: ["loyalty", restaurantId] });
    },
    onError: (e: Error) => setError(e.message),
  });
  const rateMutation = useMutation({
    mutationFn: () => saveRate({ data: { restaurantId, pointsPerCurrency: Number(rate) } }),
    onSuccess: () => {
      setMessage("Earn rate saved.");
      void qc.invalidateQueries({ queryKey: ["loyalty", restaurantId] });
    },
    onError: (e: Error) => setError(e.message),
  });

  const input = "w-full rounded-xl border border-slate-200 px-3 py-2 text-sm";

  return (
    <Card>
      <h2 className="text-base font-semibold">Loyalty</h2>
      <p className="mt-1 text-xs text-slate-500">
        Sign a guest up at the table with their phone number and a one-time code.
      </p>

      <div className="mt-3 space-y-2">
        <input className={input} placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <input
          className={input}
          placeholder="Name (optional)"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
        />
        {!issuedCode ? (
          <button
            disabled={!phone || startMutation.isPending}
            onClick={() => startMutation.mutate()}
            className="w-full rounded-xl bg-indigo-700 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {startMutation.isPending ? "Sending…" : "Send one-time code"}
          </button>
        ) : (
          <>
            <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900">
              No text messaging is connected yet — read this code to the guest: <b>{issuedCode}</b>
            </p>
            <input className={input} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value)} />
            <button
              disabled={code.length < 6 || confirmMutation.isPending}
              onClick={() => confirmMutation.mutate()}
              className="w-full rounded-xl bg-emerald-600 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {confirmMutation.isPending ? "Joining…" : "Confirm and join"}
            </button>
          </>
        )}
        {message && <p className="text-xs text-emerald-700">{message}</p>}
        {error && <p className="text-xs text-red-700">{error}</p>}
      </div>

      <div className="mt-4 border-t border-slate-100 pt-3">
        <label className="block text-xs font-medium text-slate-500">Points earned per AED spent</label>
        <div className="mt-1 flex gap-2">
          <input
            className={input}
            type="number"
            step="0.1"
            min="0"
            value={rate === "" ? String(pointsPerCurrency) : rate}
            onChange={(e) => setRate(e.target.value)}
          />
          <button
            onClick={() => rateMutation.mutate()}
            className="shrink-0 rounded-xl border border-slate-200 px-3 text-sm font-medium"
          >
            Save
          </button>
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 text-sm">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-400">Members</p>
        {members.map((m) => (
          <div key={m.id} className="flex items-center justify-between gap-2">
            <span className="min-w-0 truncate text-slate-600">{m.full_name || m.phone}</span>
            <span className="shrink-0 font-medium">
              {Math.round(Number(m.points))} pts · {m.visits} visits
            </span>
          </div>
        ))}
        {members.length === 0 && <p className="text-slate-500">No members yet.</p>}
      </div>
    </Card>
  );
}
