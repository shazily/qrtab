import { createFileRoute } from "@tanstack/react-router";
import { StaffShell, Card } from "@/components/StaffShell";

export const Route = createFileRoute("/_authenticated/kitchen/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Kitchen queue · TableQR" },
      { name: "description", content: "Live dish-by-dish ticket queue for the kitchen." },
      { property: "og:title", content: "Kitchen queue · TableQR" },
      { property: "og:description", content: "Tap a ticket to move it from queued to preparing to ready." },
    ],
  }),
  component: Kitchen,
});

function Kitchen() {
  return (
    <StaffShell title="Kitchen queue" subtitle="Dish tickets for this branch">
      <Card>
        <p className="text-sm text-slate-600">The kitchen queue is coming next.</p>
      </Card>
    </StaffShell>
  );
}
