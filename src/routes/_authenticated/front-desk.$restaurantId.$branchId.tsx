import { createFileRoute } from "@tanstack/react-router";
import { StaffShell, Card } from "@/components/StaffShell";

export const Route = createFileRoute("/_authenticated/front-desk/$restaurantId/$branchId")({
  head: () => ({
    meta: [
      { title: "Front desk · TableQR" },
      { name: "description", content: "Branch-wide table overview, itemized bills and ticket printing." },
      { property: "og:title", content: "Front desk · TableQR" },
      { property: "og:description", content: "Print tickets and close paid tables." },
    ],
  }),
  component: FrontDesk,
});

function FrontDesk() {
  return (
    <StaffShell title="Front desk" subtitle="Every table in this branch">
      <Card>
        <p className="text-sm text-slate-600">The front desk view is coming next.</p>
      </Card>
    </StaffShell>
  );
}
