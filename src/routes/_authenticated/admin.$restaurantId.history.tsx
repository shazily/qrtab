import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { OrderHistoryView } from "@/routes/_authenticated/orders.$restaurantId.$branchId";
import { getBranches } from "@/lib/staff.functions";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/history")({
  head: () => ({
    meta: [
      { title: "Order history · TableQR manager" },
      { name: "description", content: "Review order status changes, responsible staff and printed tickets by branch." },
      { property: "og:title", content: "Order history · TableQR manager" },
      { property: "og:description", content: "Review the complete order audit trail for each restaurant branch." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ManagerOrderHistory,
});

function ManagerOrderHistory() {
  const { restaurantId } = Route.useParams();
  const loadBranches = useServerFn(getBranches);
  const [selectedBranch, setSelectedBranch] = useState("");
  const query = useQuery({
    queryKey: ["branches", restaurantId],
    queryFn: () => loadBranches({ data: { restaurantId } }),
  });
  const branches = query.data?.branches ?? [];
  const branchId = selectedBranch;
  const actions = branches.length > 1 ? (
    <select
      aria-label="Branch"
      value={branchId}
      onChange={(event) => setSelectedBranch(event.target.value)}
      className="h-11 rounded-md border border-input bg-background px-3 text-sm"
    >
      <option value="">All branches</option>
      {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
    </select>
  ) : undefined;

  if (query.isLoading) return <div className="p-6 text-sm text-muted-foreground">Loading order history…</div>;

  return (
    <OrderHistoryView
      restaurantId={restaurantId}
      branchId={branchId}
      managerRestaurantId={restaurantId}
      actions={actions}
    />
  );
}