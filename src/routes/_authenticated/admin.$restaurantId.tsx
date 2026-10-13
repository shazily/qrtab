import { createFileRoute, Link, Outlet, useLocation } from "@tanstack/react-router";
import { Loader2, ShieldAlert } from "lucide-react";
import { ManagerNavContext } from "@/components/ManagerNav";
import { useMyAccess } from "@/components/useMyAccess";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId")({
  component: ManagerLayout,
});

// Pages other staff of this restaurant may open in view-only form.
const STAFF_VIEWABLE = ["/bookings", "/history"];

function ManagerLayout() {
  const { restaurantId } = Route.useParams();
  const { pathname } = useLocation();
  const access = useMyAccess(restaurantId);
  const isStaff = (access.roles?.length ?? 0) > 0;
  const staffPage = STAFF_VIEWABLE.some((p) => pathname.endsWith(p));
  const embedded = typeof window !== "undefined" && window.location.search.includes("embed=1");

  if (!access.loaded && !access.isError) {
    return <div className="grid min-h-screen place-items-center"><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  }
  const allowed = access.isManager || (staffPage && isStaff);
  if (!allowed && !embedded) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6">
        <div className="max-w-md rounded-xl border border-border bg-card p-8 text-center">
          <ShieldAlert className="mx-auto size-10 text-primary" />
          <h1 className="mt-4 text-xl font-semibold">Managers only</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {isStaff ? "Your role at this restaurant doesn't include the manager screens. Ask the owner or manager if you need access." : "You don't have access to this restaurant."}
          </p>
          <Button asChild className="mt-6 h-12"><Link to="/home">Back to my screens</Link></Button>
        </div>
      </div>
    );
  }
  return (
    <ManagerNavContext.Provider value={restaurantId}>
      <Outlet />
    </ManagerNavContext.Provider>
  );
}
