import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ManagerNavContext } from "@/components/ManagerNav";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId")({
  component: ManagerLayout,
});

function ManagerLayout() {
  const { restaurantId } = Route.useParams();
  return (
    <ManagerNavContext.Provider value={restaurantId}>
      <Outlet />
    </ManagerNavContext.Provider>
  );
}
