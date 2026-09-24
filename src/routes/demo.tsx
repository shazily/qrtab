import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { startDemoSession } from "@/lib/demo.functions";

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
  { role: "manager", title: "Restaurant manager", body: "Set up branding, menu, tables & QR codes, staff, offers and the live floor." },
  { role: "waiter", title: "Waiter", body: "Confirm guest orders, send them to the kitchen and serve ready dishes." },
  { role: "kitchen", title: "Kitchen", body: "Big order screen: start and finish each dish as tickets arrive." },
  { role: "cashier", title: "Front desk", body: "See every table, print tickets and close tables." },
] as const;

function DemoPage() {
  const navigate = useNavigate();
  const start = useServerFn(startDemoSession);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(role: (typeof OPTIONS)[number]["role"]) {
    setBusy(role);
    setError(null);
    try {
      await supabase.auth.signOut();
      const res = await start({ data: { role } });
      const { error } = await supabase.auth.verifyOtp({ token_hash: res.tokenHash, type: "magiclink" });
      if (error) throw error;
      const p = { restaurantId: res.restaurantId, branchId: res.branchId };
      if (role === "manager") navigate({ to: "/admin/$restaurantId", params: { restaurantId: res.restaurantId } });
      else if (role === "waiter") navigate({ to: "/waiter/$restaurantId/$branchId", params: p });
      else if (role === "kitchen") navigate({ to: "/kitchen/$restaurantId/$branchId", params: p });
      else navigate({ to: "/front-desk/$restaurantId/$branchId", params: p });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start the demo");
      setBusy(null);
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-900">
      <div className="mx-auto max-w-3xl">
        <Link to="/" className="text-sm font-semibold uppercase tracking-[0.24em] text-indigo-700">TableQR</Link>
        <h1 className="mt-4 text-3xl font-semibold tracking-tight">Try every staff screen</h1>
        <p className="mt-2 text-slate-600">
          Pick a role and you're in instantly — no sign-up. This is a shared demo restaurant, so others may be trying it too.
          Tip: open the guest table in another tab, place an order, and watch it arrive here.
        </p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {OPTIONS.map((o) => (
            <button
              key={o.role}
              onClick={() => go(o.role)}
              disabled={!!busy}
              className="rounded-2xl bg-white p-6 text-left shadow-[0_8px_30px_-16px_rgba(15,23,42,0.35)] transition hover:-translate-y-0.5 disabled:opacity-60"
            >
              <h2 className="text-base font-semibold">{o.title}</h2>
              <p className="mt-2 text-sm text-slate-600">{o.body}</p>
              <span className="mt-4 inline-flex text-sm font-medium text-indigo-700">
                {busy === o.role ? "Opening…" : "Enter as " + o.title.toLowerCase() + " →"}
              </span>
            </button>
          ))}
        </div>
        {error && <p className="mt-4 text-sm text-red-600">{error}</p>}
      </div>
    </main>
  );
}
