import { createFileRoute } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Loader2, Sparkles, TrendingUp, UsersRound, UtensilsCrossed, Upload } from "lucide-react";
import { StaffShell, Card } from "@/components/StaffShell";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useMyAccess } from "@/components/useMyAccess";
import { generateInsights, type Insights } from "@/lib/insights.functions";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/insights")({
  head: () => ({
    meta: [
      { title: "AI insights · TableQR manager" },
      { name: "description", content: "AI-powered menu trends and staffing recommendations from your sales data." },
      { property: "og:title", content: "AI insights · TableQR manager" },
      { property: "og:description", content: "Turn sales and order data into practical menu and staffing actions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: InsightsPage,
});

const impactCls = { high: "bg-primary text-primary-foreground", medium: "bg-secondary text-secondary-foreground", low: "bg-muted text-muted-foreground" };

function Actions({ title, icon: Icon, rows }: { title: string; icon: typeof Sparkles; rows: Insights["menuActions"] }) {
  return (
    <Card>
      <h2 className="flex items-center gap-2 text-lg font-semibold"><Icon className="size-5 text-primary" /> {title}</h2>
      <ul className="mt-3 space-y-3">
        {rows.map((r, i) => (
          <li key={i} className="rounded-md border border-border p-3">
            <div className="flex items-start justify-between gap-2"><p className="font-semibold">{r.action}</p><span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${impactCls[r.impact]}`}>{r.impact}</span></div>
            <p className="mt-1 text-sm text-muted-foreground">{r.why}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function InsightsPage() {
  const { restaurantId } = Route.useParams();
  const run = useServerFn(generateInsights);
  const [days, setDays] = useState(30);
  const access = useMyAccess(restaurantId);
  const [notes, setNotes] = useState("");
  const m = useMutation({ mutationFn: () => run({ data: { restaurantId, days, ...(notes.trim() ? { notes: notes.trim() } : {}) } }) });

  async function onFile(f?: File) {
    if (!f) return;
    const text = (await f.text()).slice(0, 18000);
    setNotes((n) => `${n ? n + "\n\n" : ""}${text}`.slice(0, 20000));
  }

  return (
    <StaffShell title="AI insights" subtitle="Menu trends and staffing advice from your sales data" managerRestaurantId={restaurantId}>
      <Card>
        <p className="text-sm text-muted-foreground">We analyse your TableQR orders automatically. You can also add sales from your till, delivery apps or notes — paste them or upload a CSV/text file.</p>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium">Period:</span>
          {[7, 30, 90].map((d) => (
            <Button key={d} variant={days === d ? "default" : "outline"} className="h-11" onClick={() => setDays(d)}>Last {d} days</Button>
          ))}
        </div>
        <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={20000} rows={6} className="mt-4" placeholder={"Optional: paste extra sales data or context, e.g.\nDelivery app sales last month: Biryani 340, Mixed grill 120…\nWe're short one chef on Fridays. Ramadan starts next week."} />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-md border border-input px-4 text-sm font-medium">
            <Upload className="size-4" /> Upload CSV / text
            <input type="file" accept=".csv,.txt,.tsv,text/*" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
          </label>
          <Button className="h-11 max-w-full" disabled={m.isPending || !access.isManager} onClick={() => m.mutate()}>
            {m.isPending ? <Loader2 className="animate-spin" /> : <Sparkles />} {m.isPending ? "Analysing…" : "Generate insights"}
          </Button>
        </div>
        {access.loaded && !access.isManager && <p className="mt-3 text-sm text-muted-foreground">Only managers and owners can run AI insights.</p>}
        {m.isError && <p role="alert" className="mt-3 text-sm text-destructive">{(m.error as Error).message}</p>}
      </Card>

      {m.data && (
        <div className="mt-4 space-y-4">
          <Card>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{m.data.stats.orders} orders · AED {m.data.stats.revenue.toLocaleString()} analysed</p>
            <p className="mt-1 text-xs text-muted-foreground">{m.data.cached ? "Saved analysis · " : "Generated · "}{new Date(m.data.generatedAt).toLocaleString()}</p>
            <p className="mt-2 text-base leading-relaxed">{m.data.insights.summary}</p>
          </Card>
          <Card>
            <h2 className="flex items-center gap-2 text-lg font-semibold"><TrendingUp className="size-5 text-primary" /> Menu trends</h2>
            <ul className="mt-3 grid gap-3 md:grid-cols-2">
              {m.data.insights.trends.map((t, i) => (
                <li key={i} className="rounded-md border border-border p-3"><p className="font-semibold">{t.title}</p><p className="mt-1 text-sm text-muted-foreground">{t.detail}</p></li>
              ))}
            </ul>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Actions title="Menu actions" icon={UtensilsCrossed} rows={m.data.insights.menuActions} />
            <Actions title="Staffing actions" icon={UsersRound} rows={m.data.insights.staffingActions} />
          </div>
          <p className="text-xs text-muted-foreground">AI suggestions — check them against what you know about your restaurant.</p>
        </div>
      )}
    </StaffShell>
  );
}
