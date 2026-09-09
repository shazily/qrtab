import { createFileRoute } from "@tanstack/react-router";
import { StaffShell, Card } from "@/components/StaffShell";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId")({
  head: () => ({
    meta: [
      { title: "Restaurant setup · TableQR" },
      { name: "description", content: "Branding, branches, tables, QR codes and menu setup for your restaurant." },
      { property: "og:title", content: "Restaurant setup · TableQR" },
      { property: "og:description", content: "Manage branches, tables and printable QR codes." },
    ],
  }),
  component: AdminSetup,
});

function AdminSetup() {
  const { restaurantId } = Route.useParams();
  return (
    <StaffShell title="Restaurant setup" subtitle="Branding, branches, tables and QR codes">
      <Card>
        <p className="text-sm text-slate-600">Setup screen for restaurant {restaurantId} is coming next.</p>
      </Card>
    </StaffShell>
  );
}
