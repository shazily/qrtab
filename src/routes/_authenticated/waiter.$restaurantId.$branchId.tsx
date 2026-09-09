import { createFileRoute } from "@tanstack/react-router";
import { StaffShell, Card } from "@/components/StaffShell";

export const Route = createFileRoute("/_authenticated/waiter/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Waiter floor · TableQR" },
      { name: "description", content: "Table grid with new, preparing and ready-to-serve states." },
      { property: "og:title", content: "Waiter floor · TableQR" },
      { property: "og:description", content: "Serve ready dishes and take orders at the table." },
    ],
  }),
  component: Waiter,
});

function Waiter() {
  return (
    <StaffShell title="Waiter floor" subtitle="Tables in this branch">
      <Card>
        <p className="text-sm text-slate-600">The floor view is coming next.</p>
      </Card>
    </StaffShell>
  );
}
