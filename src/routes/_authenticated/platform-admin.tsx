import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { listTenants, onboardRestaurant, updatePlanLimits } from "@/lib/platform.functions";
import { StaffShell, Card } from "@/components/StaffShell";
import { PlatformTenantDialog } from "@/components/PlatformTenantDialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { listOrderingAccess, listOrderingUpgradeRequests, revokeOrderingAccess, setPaidOrderingAccess, startOrderingTrial, updateOrderingUpgradeStatus } from "@/lib/platform-ordering.functions";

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
  is_demo: boolean;
};

function PlatformAdmin() {
  const fetchTenants = useServerFn(listTenants);
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<"tenants" | "ordering" | "onboard" | "limits">("tenants");
  const [search, setSearch] = useState("");

  const { data, isLoading, error } = useQuery({ queryKey: ["tenants"], queryFn: () => fetchTenants() });
  const restaurants = (data?.restaurants ?? []) as unknown as Restaurant[];
  const listAccess = useServerFn(listOrderingAccess);
  const access = useQuery({ queryKey: ["ordering-access"], queryFn: () => listAccess() });
  const statusOf = (id: string) =>
    access.data ? summarizeAccess(access.data as OrderingGrant[], id).status : "…";
  const [selected, setSelected] = useState<Restaurant | null>(null);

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
                        {statusOf(r.id)}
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
                  <Button variant="outline" size="sm" onClick={() => setSelected(r)}>
                    Details
                  </Button>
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

      {selected && (
        <PlatformTenantDialog tenant={selected} status={statusOf(selected.id)} onClose={() => setSelected(null)} />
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
    onSuccess: ({ existingAccount }) => {
      setDone(
        existingAccount
          ? "Restaurant created. The owner signs in with their existing password."
          : "Restaurant created. The owner can sign in with the email and password you set.",
      );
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
        <Field label="Owner password (new accounts only)">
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

type OrderingGrant = {
  id: string;
  restaurant_id: string;
  feature_key: string;
  source: string;
  starts_at: string;
  ends_at: string | null;
  revoked_at: string | null;
};

type AccessSummary = {
  status: "Trial" | "Paid" | "Comp" | "Off";
  endsAt: string | null;
  trialUsed: boolean;
  active: boolean;
};

const requestStatus: Record<string, string> = { new: "New", contacted: "Contacted", activated: "Activated", declined: "Declined" };
const dubaiDate = new Intl.DateTimeFormat("en", { timeZone: "Asia/Dubai", day: "numeric", month: "short", year: "numeric" });

function summarizeAccess(grants: OrderingGrant[], restaurantId: string): AccessSummary {
  const rows = grants.filter((grant) => grant.restaurant_id === restaurantId && grant.feature_key === "table_ordering");
  const now = Date.now();
  const active = rows.filter((grant) =>
    Date.parse(grant.starts_at) <= now
    && (grant.ends_at === null || Date.parse(grant.ends_at) > now)
    && (grant.revoked_at === null || Date.parse(grant.revoked_at) > now));
  const rank = (source: string) => source === "paid" ? 3 : source === "comp" ? 2 : source === "trial" ? 1 : 0;
  let current: OrderingGrant | undefined;
  for (const grant of active) {
    if (!current || rank(grant.source) > rank(current.source)
      || (rank(grant.source) === rank(current.source) && Date.parse(grant.starts_at) > Date.parse(current.starts_at))) {
      current = grant;
    }
  }
  const status = current?.source === "paid" ? "Paid" : current?.source === "comp" ? "Comp" : current?.source === "trial" ? "Trial" : "Off";
  return { status, endsAt: current?.ends_at ?? null, trialUsed: rows.some((grant) => grant.source === "trial"), active: current !== undefined };
}

function OrderingAccess({ restaurants }: { restaurants: Restaurant[] }) {
  const list = useServerFn(listOrderingUpgradeRequests);
  const listAccess = useServerFn(listOrderingAccess);
  const startTrial = useServerFn(startOrderingTrial);
  const setPaid = useServerFn(setPaidOrderingAccess);
  const turnOff = useServerFn(revokeOrderingAccess);
  const setStatus = useServerFn(updateOrderingUpgradeStatus);
  const queryClient = useQueryClient();
  const requests = useQuery({ queryKey: ["upgrade-requests"], queryFn: () => list() });
  const access = useQuery({ queryKey: ["ordering-access"], queryFn: () => listAccess() });
  const [target, setTarget] = useState<Restaurant | null>(null);
  const [paidDates, setPaidDates] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ["ordering-access"] });
    void queryClient.invalidateQueries({ queryKey: ["upgrade-requests"] });
  };
  const restaurantName = (id: string) => restaurants.find((restaurant) => restaurant.id === id)?.name ?? "Restaurant";
  const trial = useMutation({
    mutationFn: (restaurantId: string) => startTrial({ data: { restaurantId } }),
    onSuccess: (_, restaurantId) => {
      setNotice(`${restaurantName(restaurantId)}: 14-day trial started.`);
      refresh();
    },
  });
  const paid = useMutation({
    mutationFn: (value: { restaurantId: string; paidUntil: string }) => setPaid({ data: value }),
    onSuccess: (_, value) => {
      setNotice(`${restaurantName(value.restaurantId)}: paid access saved.`);
      refresh();
    },
  });
  const revoke = useMutation({
    mutationFn: (restaurantId: string) => turnOff({ data: { restaurantId } }),
    onSuccess: (_, restaurantId) => {
      setTarget(null);
      setNotice(`${restaurantName(restaurantId)}: table ordering turned off.`);
      refresh();
    },
  });
  const mark = useMutation({
    mutationFn: (v: { requestId: string; status: "contacted" | "declined" | "activated" }) => setStatus({ data: v }),
    onSuccess: refresh,
  });
  const failure = requests.error ?? access.error ?? trial.error ?? paid.error ?? revoke.error ?? mark.error;
  const open = (requests.data ?? []).filter((r) => r.status === "new" || r.status === "contacted");
  const closed = (requests.data ?? []).filter((r) => r.status !== "new" && r.status !== "contacted");
  const grants = (access.data ?? []) as OrderingGrant[];

  return (
    <div className="space-y-4">
      {notice && <Card className="text-sm text-emerald-700"><p role="status">{notice}</p></Card>}
      {failure && <Card className="text-sm text-red-600"><p role="alert">{(failure as Error).message}</p></Card>}
      <Card>
        <h2 className="text-base font-semibold">Upgrade requests</h2>
        <p className="mt-1 text-sm text-slate-500">Restaurants asking for full-service ordering. Contact them, then set their access below.</p>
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
                    <Button variant="outline" size="sm" disabled={mark.isPending} onClick={() => mark.mutate({ requestId: r.id, status: "activated" })}>
                      Mark activated
                    </Button>
                    <Button variant="outline" size="sm" disabled={mark.isPending} onClick={() => mark.mutate({ requestId: r.id, status: "declined" })}>
                      Decline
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
        <p className="mt-1 text-sm text-slate-500">Menu only is free. Table ordering access is controlled by trials, paid grants and complimentary grants.</p>
        <div className="mt-4 space-y-2">
          {access.isLoading && <p className="text-sm text-slate-500">Loading access…</p>}
          {restaurants.map((r) => {
            const summary = summarizeAccess(grants, r.id);
            const paidUntil = paidDates[r.id] ?? "";
            const endDate = summary.status === "Off" ? "—" : summary.endsAt ? dubaiDate.format(new Date(summary.endsAt)) : "No end date";
            return (
              <div key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-4 py-3">
                <div className="min-w-0 flex-1 basis-40">
                  <span className="font-medium">{r.name}</span>
                  <p className="text-xs text-slate-500">
                    {summary.status}{r.is_demo ? " · demo" : ""} · End date: {endDate}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={trial.isPending || summary.trialUsed}
                  title={summary.trialUsed ? "Trial already used" : "Start a 14-day trial"}
                  onClick={() => { setNotice(null); trial.mutate(r.id); }}
                >
                  Start 14-day trial
                </Button>
                <div className="flex flex-wrap items-center gap-2">
                  <Label className="text-xs text-slate-500" htmlFor={`paid-until-${r.id}`}>Paid until</Label>
                  <Input
                    id={`paid-until-${r.id}`}
                    type="date"
                    className="w-40"
                    value={paidUntil}
                    onChange={(event) => setPaidDates((current) => ({ ...current, [r.id]: event.target.value }))}
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={paid.isPending || !paidUntil}
                    onClick={() => { setNotice(null); paid.mutate({ restaurantId: r.id, paidUntil }); }}
                  >
                    Set paid access
                  </Button>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={revoke.isPending || !summary.active}
                  onClick={() => { setNotice(null); setTarget(r); }}
                >
                  Turn off
                </Button>
              </div>
            );
          })}
        </div>
      </Card>
      <Dialog open={!!target} onOpenChange={(next) => { if (!next && !revoke.isPending) { setTarget(null); revoke.reset(); } }}>
        <DialogContent className="max-w-[calc(100%-2rem)] rounded-lg sm:max-w-md">
          <DialogTitle className="pe-5">Turn off table ordering for {target?.name}?</DialogTitle>
          <DialogDescription>
            This revokes all current table-ordering grants. The public menu stays available.
          </DialogDescription>
          {revoke.error && <p role="alert" className="text-sm text-red-600">{(revoke.error as Error).message}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" disabled={revoke.isPending} onClick={() => { setTarget(null); revoke.reset(); }}>Cancel</Button>
            <Button className="bg-indigo-700 hover:bg-indigo-800" disabled={revoke.isPending} onClick={() => target && revoke.mutate(target.id)}>
              {revoke.isPending ? "Turning off…" : "Turn off"}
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
