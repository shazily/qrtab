import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMyWorkspace } from "@/lib/staff.functions";
import { StaffShell, Card } from "@/components/StaffShell";

export const Route = createFileRoute("/_authenticated/home")({
  head: () => ({
    meta: [
      { title: "Your screens · TableQR" },
      { name: "description", content: "Jump to the kitchen queue, waiter floor, front desk or restaurant setup." },
      { property: "og:title", content: "Your screens · TableQR" },
      { property: "og:description", content: "Every screen your role can open, in one place." },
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

  const staff = (data?.staff ?? []) as unknown as StaffRow[];

  return (
    <StaffShell title="Your screens" subtitle={data?.profile?.email ?? ""}>
      {isLoading && <p className="text-sm text-muted-foreground">Loading…</p>}

      {data?.isPlatformAdmin && (
        <Card className="mb-4">
          <h2 className="text-base font-semibold">Platform team</h2>
          <p className="mt-1 text-sm text-muted-foreground">Every restaurant on the platform, onboarding and plan limits.</p>
          <Link
            to="/platform-admin"
            className="mt-4 inline-flex rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            Open platform admin
          </Link>
        </Card>
      )}

      {staff.length === 0 && !data?.isPlatformAdmin && !isLoading && (
        <Card>
          <p className="text-sm text-muted-foreground">
            Your account isn't linked to a restaurant yet. Ask your manager or the platform team to invite you.
          </p>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {staff.map((s) => (
          <Card key={s.id}>
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{s.restaurants?.name ?? "Restaurant"}</h2>
               <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium capitalize text-muted-foreground">
                {s.role}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{s.branches?.name ?? "All branches"}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(s.role === "manager" || s.role === "kitchen") && s.branch_id && (
                <ScreenLink to="/kitchen/$restaurantId/$branchId" r={s.restaurant_id} b={s.branch_id} label="Kitchen" />
              )}
              {(s.role === "manager" || s.role === "waiter") && s.branch_id && (
                <ScreenLink to="/waiter/$restaurantId/$branchId" r={s.restaurant_id} b={s.branch_id} label="Waiter floor" />
              )}
              {(s.role === "manager" || s.role === "cashier") && s.branch_id && (
                <ScreenLink to="/front-desk/$restaurantId/$branchId" r={s.restaurant_id} b={s.branch_id} label="Front desk" />
              )}
              {s.branch_id && (
                <ScreenLink to="/orders/$restaurantId/$branchId" r={s.restaurant_id} b={s.branch_id} label="Order history" />
              )}
              {s.role === "manager" && (
                <Link
                  to="/admin/$restaurantId"
                  params={{ restaurantId: s.restaurant_id }}
                  className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
                >
                  Setup & QR codes
                </Link>
              )}
              {s.role === "manager" && (
                <Link
                  to="/analytics/$restaurantId"
                  params={{ restaurantId: s.restaurant_id }}
                  className="rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-accent"
                >
                  Sales & analytics
                </Link>
              )}
            </div>
          </Card>
        ))}
      </div>
    </StaffShell>
  );
}

function ScreenLink({
  to,
  r,
  b,
  label,
}: {
  to:
    | "/kitchen/$restaurantId/$branchId"
    | "/waiter/$restaurantId/$branchId"
    | "/front-desk/$restaurantId/$branchId"
    | "/orders/$restaurantId/$branchId";
  r: string;
  b: string;
  label: string;
}) {
  return (
    <Link
      to={to}
      params={{ restaurantId: r, branchId: b }}
      className="rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-accent"
    >
      {label}
    </Link>
  );
}
