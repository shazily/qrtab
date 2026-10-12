import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BarChart3, ChefHat, ClipboardList, ConciergeBell, History, MonitorCog } from "lucide-react";
import { getMyWorkspace } from "@/lib/staff.functions";
import { StaffShell, Card } from "@/components/StaffShell";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Your restaurant workspaces · TableQR" },
      { name: "description", content: "Open the manager, kitchen, waiter, front desk or order history workspace." },
      { property: "og:title", content: "Your restaurant workspaces · TableQR" },
      { property: "og:description", content: "Open the right workspace for every restaurant role." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Home,
});

type StaffRow = {
  id: string;
  role: string;
  restaurant_id: string;
  branch_id: string | null;
  restaurants: { id: string; name: string; slug: string } | null;
  branches: { id: string; name: string } | null;
};

function Home() {
  const fetchWorkspace = useServerFn(getMyWorkspace);
  const { data, isLoading } = useQuery({ queryKey: ["workspace"], queryFn: () => fetchWorkspace() });
  const rawStaff = (data?.staff ?? []) as unknown as StaffRow[];
  // One workspace per restaurant + branch, combining every role the person holds there.
  const staff = Object.values(rawStaff.reduce<Record<string, StaffRow & { roles: string[] }>>((acc, row) => {
    const k = `${row.restaurant_id}:${row.branch_id ?? ""}`;
    (acc[k] ??= { ...row, roles: [] }).roles.push(row.role);
    return acc;
  }, {}));

  return (
    <StaffShell title="Your workspaces" subtitle={data?.profile?.email ?? ""}>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {data?.isPlatformAdmin && (
        <Card className="mb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-semibold">TableQR platform</h2>
              <p className="mt-1 text-sm text-muted-foreground">Restaurants, onboarding, plans and limits.</p>
            </div>
            <Button asChild><Link to="/platform-admin"><BarChart3 /> Open platform admin</Link></Button>
          </div>
        </Card>
      )}

      {staff.length === 0 && !data?.isPlatformAdmin && !isLoading && (
        <Card><p className="text-sm text-muted-foreground">Your account isn't linked to a restaurant yet. Ask your manager to invite you.</p></Card>
      )}

      <div className="space-y-8">
        {staff.map((membership) => <RestaurantWorkspace key={membership.id} membership={membership} />)}
      </div>
    </StaffShell>
  );
}

function RestaurantWorkspace({ membership }: { membership: StaffRow & { roles: string[] } }) {
  const has = (r: string) => membership.roles.includes(r);
  const isManager = has("manager") || has("owner");
  const branchId = membership.branch_id;
  const params = branchId ? { restaurantId: membership.restaurant_id, branchId } : null;

  return (
    <section aria-labelledby={`restaurant-${membership.id}`}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-border pb-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-primary">{membership.branches?.name ?? "All branches"}</p>
          <h2 id={`restaurant-${membership.id}`} className="mt-1 text-2xl font-semibold">{membership.restaurants?.name ?? "Restaurant"}</h2>
        </div>
        <div className="flex flex-wrap gap-1">{membership.roles.map((r) => <span key={r} className="rounded-full bg-muted px-3 py-1 text-xs font-semibold capitalize text-muted-foreground">{r === "cashier" ? "Front desk" : r}</span>)}</div>
      </div>

      {isManager && (
        <Button asChild className="mb-4 h-auto min-h-36 w-full justify-start whitespace-normal p-6 text-left sm:p-7">
          <Link to="/admin/$restaurantId/live" params={{ restaurantId: membership.restaurant_id }}>
            <span className="grid size-12 shrink-0 place-items-center rounded-md bg-primary-foreground/15"><MonitorCog className="size-6" /></span>
            <span className="min-w-0">
              <span className="block text-lg font-semibold">Restaurant manager</span>
              <span className="mt-1 block max-w-3xl text-sm font-normal opacity-90">Live waiter and kitchen activity, tables, bookings, catering, reports and restaurant setup.</span>
              <span className="mt-4 block text-sm font-semibold">Open Live orders →</span>
            </span>
          </Link>
        </Button>
      )}

      {params && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(isManager || has("kitchen")) && (
            <WorkspaceTile icon={ChefHat} title="Kitchen" body="Prepare incoming tickets and mark dishes ready." to="/kitchen/$restaurantId/$branchId" params={params} />
          )}
          {(isManager || has("waiter")) && (
            <WorkspaceTile icon={ConciergeBell} title="Waiter" body="Approve orders, track service and deliver dishes." to="/waiter/$restaurantId/$branchId" params={params} />
          )}
          {(isManager || has("cashier")) && (
            <WorkspaceTile icon={ClipboardList} title="Front desk" body="Manage this branch’s tables, tickets, payments and close-out." to="/front-desk/$restaurantId/$branchId" params={params} />
          )}
          <WorkspaceTile icon={History} title="Order history" body="Review every status change, staff action and printed ticket." to="/orders/$restaurantId/$branchId" params={params} />
        </div>
      )}

      {isManager && !branchId && (
        <p className="text-sm text-muted-foreground">Open Restaurant manager to choose a branch for operational screens.</p>
      )}
    </section>
  );
}

function WorkspaceTile({ icon: Icon, title, body, to, params }: {
  icon: typeof ChefHat;
  title: string;
  body: string;
  to: "/kitchen/$restaurantId/$branchId" | "/waiter/$restaurantId/$branchId" | "/front-desk/$restaurantId/$branchId" | "/orders/$restaurantId/$branchId";
  params: { restaurantId: string; branchId: string };
}) {
  return (
    <Button asChild variant="outline" className="h-auto min-h-44 justify-start whitespace-normal border-border bg-card p-5 text-left shadow-sm hover:border-primary/35 hover:bg-accent/40">
      <Link to={to} params={params}>
        <span>
          <span className="mb-5 grid size-11 place-items-center rounded-md bg-primary/10 text-primary"><Icon className="size-5" /></span>
          <span className="block text-base font-semibold text-foreground">{title}</span>
          <span className="mt-2 block text-sm font-normal leading-6 text-muted-foreground">{body}</span>
          <span className="mt-4 block text-sm font-semibold text-primary">Open workspace →</span>
        </span>
      </Link>
    </Button>
  );
}