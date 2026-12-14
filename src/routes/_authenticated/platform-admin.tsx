import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { listTenants, onboardRestaurant, updatePlanLimits } from "@/lib/platform.functions";
import { StaffShell, Card } from "@/components/StaffShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { getOrderingAccess, listOrderingUpgradeRequests, setOrderingAccess, updateOrderingUpgradeStatus } from "@/lib/platform-ordering.functions";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export const Route = createFileRoute("/_authenticated/platform-admin")({
  head: () => ({
    meta: [
      { title: "Platform admin · TableQR" },
      { name: "description", content: "Every restaurant on the platform, onboarding and free-tier limits." },
      { property: "og:title", content: "Platform admin · TableQR" },
      { property: "og:description", content: "Tenants, onboarding and plan limits for the TableQR platform team." },
    ],
  }),
  component: PlatformAdmin,
});

type Restaurant = {
  id: string;
  name: string;
  slug: string;
  plan: string;
  max_branches: number;
  max_tables: number;
  created_at: string;
  ordering_enabled: boolean;
  is_demo: boolean;
};

function PlatformAdmin() {
  const fetchTenants = useServerFn(listTenants);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"tenants" | "ordering" | "onboard" | "limits">("tenants");
  const [search, setSearch] = useState("");

  const { data, isLoading, error } = useQuery({ queryKey: ["tenants"], queryFn: () => fetchTenants() });
  const restaurants = (data?.restaurants ?? []) as unknown as Restaurant[];

  const countBy = (rows: { restaurant_id: string }[] | undefined, id: string) =>
    (rows ?? []).filter((r) => r.restaurant_id === id).length;

  const filtered = restaurants.filter((r) => r.name.toLowerCase().includes(search.toLowerCase()));

  return (
    <StaffShell title="Platform admin" subtitle="Tenants, onboarding and plan limits">
      <div className="mb-5 flex flex-wrap gap-2">
        {(["tenants", "ordering", "onboard", "limits"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`rounded-xl px-3.5 py-2 text-sm font-medium capitalize ${
              tab === t ? "bg-indigo-700 text-white" : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            {t === "onboard" ? "Onboard restaurant" : t === "limits" ? "Plan limits" : t === "ordering" ? "Ordering access" : "Tenants"}
          </button>
        ))}
      </div>

      {error && <Card className="mb-4 text-sm text-red-600">{(error as Error).message}</Card>}

      {tab === "tenants" && (
        <>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <Stat label="Restaurants" value={restaurants.length} />
            <Stat label="Branches" value={(data?.branches ?? []).length} />
            <Stat label="Orders processed" value={(data?.orders ?? []).length} />
          </div>
          <Card>
            <Input
              placeholder="Search restaurants"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="mb-4 max-w-xs"
            />
            {isLoading && <p className="text-sm text-slate-500">Loading…</p>}
            <div className="space-y-2">
              {filtered.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{r.name}</span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700">
                        {r.plan.replace("_", " ")}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        {r.ordering_enabled ? "Full ordering" : "Menu only"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500">
                      /{r.slug} · joined {new Date(r.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="text-xs text-slate-500">
                    {plural(countBy(data?.branches, r.id), "branch", "branches")} · {plural(countBy(data?.tables, r.id), "table", "tables")} ·{" "}
                    {plural(countBy(data?.orders, r.id), "order", "orders")}
                  </div>
                  <Link
                    to="/admin/$restaurantId/live"
                    params={{ restaurantId: r.id }}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm hover:bg-slate-50"
                  >
                    Support view
                  </Link>
                </div>
              ))}
              {!isLoading && filtered.length === 0 && <p className="text-sm text-slate-500">No restaurants yet.</p>}
            </div>
          </Card>
        </>
      )}

      {tab === "onboard" && <OnboardForm onDone={() => queryClient.invalidateQueries({ queryKey: ["tenants"] })} />}

      {tab === "ordering" && <OrderingAccess restaurants={restaurants} />}

      {tab === "limits" && <PlanLimits restaurants={restaurants} />}
    </StaffShell>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <Card>
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-semibold">{value}</p>
    </Card>
  );
}

function OnboardForm({ onDone }: { onDone: () => void }) {
  const onboard = useServerFn(onboardRestaurant);
  const [form, setForm] = useState({
    name: "",
    slug: "",
    branchName: "Main branch",
    branchAddress: "",
    tableCount: 10,
    managerEmail: "",
    managerPassword: "",
    plan: "free_trial",
    maxBranches: 2,
    maxTables: 20,
  });
  const [done, setDone] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () => onboard({ data: form }),
    onSuccess: () => {
      setDone("Restaurant created. The manager can sign in with the email and password you set.");
      onDone();
    },
  });

  const set = (k: keyof typeof form, v: string | number) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Card className="max-w-2xl">
      <h2 className="text-base font-semibold">Onboard a new restaurant</h2>
      <p className="mt-1 text-sm text-slate-500">
        Creates the restaurant, its first branch and tables, plus the restaurant owner login (their super admin).
      </p>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <Field label="Restaurant name">
          <Input
            value={form.name}
            onChange={(e) => {
              set("name", e.target.value);
              set(
                "slug",
                e.target.value
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-|-$/g, ""),
              );
            }}
          />
        </Field>
        <Field label="Web address">
          <Input value={form.slug} onChange={(e) => set("slug", e.target.value)} />
        </Field>
        <Field label="First branch">
          <Input value={form.branchName} onChange={(e) => set("branchName", e.target.value)} />
        </Field>
        <Field label="Branch address">
          <Input value={form.branchAddress} onChange={(e) => set("branchAddress", e.target.value)} />
        </Field>
        <Field label="Number of tables">
          <Input
            type="number"
            value={form.tableCount}
            onChange={(e) => set("tableCount", Number(e.target.value))}
          />
        </Field>
        <Field label="Plan">
          <Input value={form.plan} onChange={(e) => set("plan", e.target.value)} />
        </Field>
        <Field label="Owner email">
          <Input type="email" value={form.managerEmail} onChange={(e) => set("managerEmail", e.target.value)} />
        </Field>
        <Field label="Owner password">
          <Input
            type="text"
            value={form.managerPassword}
            onChange={(e) => set("managerPassword", e.target.value)}
          />
        </Field>
        <Field label="Max branches">
          <Input type="number" value={form.maxBranches} onChange={(e) => set("maxBranches", Number(e.target.value))} />
        </Field>
        <Field label="Max tables">
          <Input type="number" value={form.maxTables} onChange={(e) => set("maxTables", Number(e.target.value))} />
        </Field>
      </div>
      {mutation.error && <p className="mt-4 text-sm text-red-600">{(mutation.error as Error).message}</p>}
      {done && <p className="mt-4 text-sm text-emerald-700">{done}</p>}
      <Button
        className="mt-5 bg-indigo-700 hover:bg-indigo-800"
        disabled={mutation.isPending}
        onClick={() => mutation.mutate()}
      >
        {mutation.isPending ? "Creating…" : "Create restaurant"}
      </Button>
    </Card>
  );
}

function PlanLimits({ restaurants }: { restaurants: Restaurant[] }) {
  const update = useServerFn(updatePlanLimits);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<Record<string, { plan: string; maxBranches: number; maxTables: number }>>({});

  const mutation = useMutation({
    mutationFn: (v: { restaurantId: string; plan: string; maxBranches: number; maxTables: number }) =>
      update({ data: v }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tenants"] }),
  });

  return (
    <Card>
      <h2 className="text-base font-semibold">Plan limits</h2>
      <p className="mt-1 text-sm text-slate-500">Free-tier caps per restaurant, ready to extend into paid plans.</p>
      <div className="mt-4 space-y-2">
        {restaurants.map((r) => {
          const d = draft[r.id] ?? { plan: r.plan, maxBranches: r.max_branches, maxTables: r.max_tables };
          const setD = (patch: Partial<typeof d>) => setDraft((s) => ({ ...s, [r.id]: { ...d, ...patch } }));
          return (
            <div key={r.id} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-100 px-4 py-3">
              <div className="min-w-40 flex-1 font-medium">{r.name}</div>
              <Field label="Plan">
                <Input className="w-36" value={d.plan} onChange={(e) => setD({ plan: e.target.value })} />
              </Field>
              <Field label="Branches">
                <Input
                  className="w-24"
                  type="number"
                  value={d.maxBranches}
                  onChange={(e) => setD({ maxBranches: Number(e.target.value) })}
                />
              </Field>
              <Field label="Tables">
                <Input
                  className="w-24"
                  type="number"
                  value={d.maxTables}
                  onChange={(e) => setD({ maxTables: Number(e.target.value) })}
                />
              </Field>
              <Button
                variant="outline"
                onClick={() => mutation.mutate({ restaurantId: r.id, ...d })}
                disabled={mutation.isPending}
              >
                Save
              </Button>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

type AccessChange = { id: string; name: string; ordering_enabled: boolean; openOrders: number; requestId?: string };
const requestStatus: Record<string, string> = { new: "New", contacted: "Contacted", activated: "Activated", declined: "Declined" };

function OrderingAccess({ restaurants }: { restaurants: Restaurant[] }) {
  const list = useServerFn(listOrderingUpgradeRequests);
  const check = useServerFn(getOrderingAccess);
  const setAccess = useServerFn(setOrderingAccess);
  const setStatus = useServerFn(updateOrderingUpgradeStatus);
  const queryClient = useQueryClient();
  const requests = useQuery({ queryKey: ["upgrade-requests"], queryFn: () => list() });
  const [target, setTarget] = useState<AccessChange | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["tenants"] });
    void queryClient.invalidateQueries({ queryKey: ["upgrade-requests"] });
  };
  const openRequestFor = (restaurantId: string) =>
    (requests.data ?? []).find((r) => r.restaurant_id === restaurantId && (r.status === "new" || r.status === "contacted"))?.id;
  const prepare = useMutation({
    mutationFn: (restaurantId: string) => check({ data: { restaurantId } }),
    onSuccess: (access) => {
      const requestId = openRequestFor(access.id);
      setNotice(null);
      setTarget({ ...access, ...(requestId ? { requestId } : {}) });
    },
  });
  const change = useMutation({
    mutationFn: async (t: AccessChange) => {
      const enabled = !t.ordering_enabled;
      await setAccess({ data: { restaurantId: t.id, enabled, expectedEnabled: t.ordering_enabled, expectedOpenOrders: t.openOrders } });
      if (enabled && t.requestId) await setStatus({ data: { requestId: t.requestId, status: "activated" } });
      return enabled;
    },
    onSuccess: (enabled, t) => {
      setTarget(null);
      setNotice(`${t.name}: full ordering ${enabled ? "enabled" : "disabled"}.`);
      refresh();
    },
  });
  const mark = useMutation({
    mutationFn: (v: { requestId: string; status: "contacted" | "declined" }) => setStatus({ data: v }),
    onSuccess: refresh,
  });
  const failure = requests.error ?? prepare.error ?? mark.error;
  const open = (requests.data ?? []).filter((r) => r.status === "new" || r.status === "contacted");
  const closed = (requests.data ?? []).filter((r) => r.status !== "new" && r.status !== "contacted");

  return (
    <div className="space-y-4">
      {notice && <Card className="text-sm text-emerald-700"><p role="status">{notice}</p></Card>}
      {failure && <Card className="text-sm text-red-600"><p role="alert">{(failure as Error).message}</p></Card>}
      <Card>
        <h2 className="text-base font-semibold">Upgrade requests</h2>
        <p className="mt-1 text-sm text-slate-500">Restaurants asking for full-service ordering. Contact them, then activate.</p>
        <div className="mt-4 space-y-2">
          {requests.isLoading && <p className="text-sm text-slate-500">Loading…</p>}
          {!requests.isLoading && open.length === 0 && <p className="text-sm text-slate-500">No open requests.</p>}
          {[...open, ...closed].map((r) => {
            const isOpen = r.status === "new" || r.status === "contacted";
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-4 py-3">
                <div className="min-w-0 flex-1 basis-56">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{r.restaurants?.name ?? "Restaurant"}</span>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${isOpen ? "bg-amber-50 text-amber-700" : "bg-slate-100 text-slate-600"}`}>
                      {requestStatus[r.status] ?? r.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-600">
                    {r.contact_name} · <a className="underline" href={`tel:${r.phone_e164}`}>{r.phone_e164}</a> · {plural(r.table_count, "table", "tables")}
                  </p>
                  {r.notes && <p className="mt-1 break-words text-sm text-slate-500">{r.notes}</p>}
                  <p className="mt-1 text-xs text-slate-400">Requested {new Date(r.created_at).toLocaleDateString()}</p>
                </div>
                {isOpen && (
                  <div className="flex flex-wrap gap-2">
                    {r.status === "new" && (
                      <Button variant="outline" size="sm" disabled={mark.isPending} onClick={() => mark.mutate({ requestId: r.id, status: "contacted" })}>
                        Mark contacted
                      </Button>
                    )}
                    <Button variant="outline" size="sm" disabled={mark.isPending} onClick={() => mark.mutate({ requestId: r.id, status: "declined" })}>
                      Decline
                    </Button>
                    <Button size="sm" className="bg-indigo-700 hover:bg-indigo-800" disabled={prepare.isPending} onClick={() => prepare.mutate(r.restaurant_id)}>
                      Activate ordering
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
      <Card>
        <h2 className="text-base font-semibold">Restaurants</h2>
        <p className="mt-1 text-sm text-slate-500">Menu only is free. Full ordering adds guest orders, waiter approval, kitchen and billing.</p>
        <div className="mt-4 space-y-2">
          {restaurants.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-4 py-3">
              <div className="min-w-0 flex-1 basis-40">
                <span className="font-medium">{r.name}</span>
                <p className="text-xs text-slate-500">{r.ordering_enabled ? "Full ordering" : "Menu only"}{r.is_demo ? " · demo" : ""}</p>
              </div>
              <Button variant="outline" size="sm" disabled={prepare.isPending} aria-label={`${r.ordering_enabled ? "Disable" : "Enable"} ordering for ${r.name}`} onClick={() => prepare.mutate(r.id)}>
                {r.ordering_enabled ? "Disable ordering" : "Enable ordering"}
              </Button>
            </div>
          ))}
        </div>
      </Card>
      <Dialog open={!!target} onOpenChange={(next) => { if (!next && !change.isPending) { setTarget(null); change.reset(); } }}>
        <DialogContent className="max-w-[calc(100%-2rem)] rounded-lg sm:max-w-md">
          <DialogTitle className="pe-5">
            {target?.ordering_enabled ? "Disable" : "Enable"} full ordering for {target?.name}?
          </DialogTitle>
          <DialogDescription>
            {target?.ordering_enabled
              ? `Guests will only be able to browse the menu. ${plural(target.openOrders, "open order", "open orders")} can still be completed and billed.`
              : "Guests will be able to order from their table, and the waiter, kitchen and billing screens become active."}
          </DialogDescription>
          {change.error && <p role="alert" className="text-sm text-red-600">{(change.error as Error).message}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={change.isPending} onClick={() => { setTarget(null); change.reset(); }}>Cancel</Button>
            <Button className="bg-indigo-700 hover:bg-indigo-800" disabled={change.isPending} onClick={() => target && change.mutate(target)}>
              {change.isPending ? "Saving…" : target?.ordering_enabled ? "Disable ordering" : "Enable ordering"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs uppercase tracking-wide text-slate-500">{label}</Label>
      {children}
    </div>
  );
}
