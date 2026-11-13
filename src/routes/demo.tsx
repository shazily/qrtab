import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { startDemoSession } from "@/lib/demo.functions";
import { ChefHat, CircleDollarSign, History, Monitor, MonitorCog, Utensils } from "lucide-react";
import { PublicShell } from "@/components/PublicChrome";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/demo")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Try every staff screen · TableQR demo" },
      { name: "description", content: "One tap to explore restaurant setup, waiter, kitchen and front desk screens — no sign-up." },
      { property: "og:title", content: "Try every staff screen · TableQR demo" },
      { property: "og:description", content: "Explore the full restaurant experience instantly, no account needed." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DemoPage,
});

const OPTIONS = [
  { id: "manager", role: "manager", title: "Restaurant manager", icon: MonitorCog, body: "Oversee live waiter and kitchen activity, tables, bookings, catering, reports and setup." },
  { id: "waiter", role: "waiter", title: "Waiter", icon: Utensils, body: "Confirm guest orders, send them to the kitchen and serve ready dishes." },
  { id: "kitchen", role: "kitchen", title: "Kitchen", icon: ChefHat, body: "Big order screen: start and finish each dish as tickets arrive." },
  { id: "cashier", role: "cashier", title: "Front desk", icon: CircleDollarSign, body: "See every table, print tickets and close tables." },
  { id: "history", role: "manager", title: "Order history", icon: History, body: "Review order status changes, staff actions and printed-ticket records." },
] as const;

function DemoPage() {
  const navigate = useNavigate();
  const start = useServerFn(startDemoSession);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(option: (typeof OPTIONS)[number]) {
    setBusy(option.id);
    setError(null);
    try {
      await supabase.auth.signOut();
      const res = await start({ data: { role: option.role } });
      const { error } = await supabase.auth.verifyOtp({ token_hash: res.tokenHash, type: "magiclink" });
      if (error) throw error;
      const p = { restaurantId: res.restaurantId, branchId: res.branchId };
      if (option.id === "history") navigate({ to: "/orders/$restaurantId/$branchId", params: p });
      else if (option.role === "manager") navigate({ to: "/admin/$restaurantId/live", params: { restaurantId: res.restaurantId } });
      else if (option.role === "waiter") navigate({ to: "/waiter/$restaurantId/$branchId", params: p });
      else if (option.role === "kitchen") navigate({ to: "/kitchen/$restaurantId/$branchId", params: p });
      else navigate({ to: "/front-desk/$restaurantId/$branchId", params: p });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the demo");
      setBusy(null);
    }
  }

  return (
    <PublicShell current="demo">
    <main className="flex-1 px-4 py-12 sm:py-16">
      <div className="mx-auto max-w-4xl">
        <div className="max-w-2xl">
<p className="mb-4 flex w-fit max-w-full items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-brand" role="note"><Monitor className="size-4 shrink-0" aria-hidden="true" />Staff screens are best viewed on a desktop or tablet.</p>
        <p className="text-xs font-bold uppercase text-primary">Interactive restaurant demo</p>
        <h1 className="mt-3 text-4xl font-bold">Try every staff screen</h1>
        <p className="mt-3 text-muted-foreground">
          Pick a role and you're in instantly — no sign-up. This is a shared demo restaurant, so others may be trying it too.
          Tip: open the guest table in another tab, place an order, and watch it arrive here.
        </p>
        </div>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {OPTIONS.map((o) => (
            <Button
              key={o.id}
              variant="outline"
              onClick={() => go(o)}
              disabled={!!busy}
               className={`group h-auto min-h-48 justify-start rounded-lg border-border bg-card p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-primary/35 hover:bg-card hover:shadow-md disabled:opacity-60 ${o.id === "manager" ? "sm:col-span-2" : ""}`}
            >
              <div className="whitespace-normal">
              <span className="mb-5 grid h-10 w-10 place-items-center rounded-md bg-primary/10 text-primary"><o.icon /></span>
              <h2 className="text-lg font-bold">{o.title}</h2>
              <p className="mt-2 text-sm font-normal leading-6 text-muted-foreground">{o.body}</p>
              <span className="mt-5 inline-flex text-sm font-semibold text-primary">
                 {busy === o.id ? "Opening…" : "Open " + o.title.toLowerCase() + " →"}
              </span>
              </div>
            </Button>
          ))}
        </div>
        <p className="mt-5 text-sm text-muted-foreground">
          Restaurant manager covers oversight, planning, reports and setup. Front desk is the branch host and cashier view for tables, tickets, payment and close-out.
        </p>
        {error && <p className="mt-4 text-sm text-destructive">{error}</p>}
      </div>
    </main>
    </PublicShell>
  );
}
