import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getMenuReach } from "@/lib/review-reward.functions";

const LINK_LABEL: Record<string, string> = { google_review: "Google review page", instagram: "Instagram page", facebook: "Facebook page", tiktok: "TikTok page", youtube: "YouTube page", website: "Restaurant website" };

/** Top-of-funnel numbers that work without ordering switched on. */
export function MenuReach({ restaurantId, days }: { restaurantId: string; days: number }) {
  const load = useServerFn(getMenuReach);
  const q = useQuery({ queryKey: ["menu-reach", restaurantId, days], queryFn: () => load({ data: { restaurantId, days } }) });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">Loading menu reach…</p>;
  if (q.error || !q.data) return <p role="alert" className="text-sm text-destructive">{(q.error as Error | null)?.message ?? "Could not load menu reach"}</p>;
  const d = q.data;
  const kpis: [string, string, string][] = [
    ["Menu opens", String(d.opens), "QR scans that opened your menu"],
    ["Dish views", String(d.dishViews), "Times a guest opened a dish"],
    ["Review & social taps", String(d.linkTaps), "Taps on your Google review and restaurant social links"],
    ["Reward codes claimed", `${d.codesClaimed} of ${d.codesIssued}`, "Claimed by guests / given by staff"],
  ];
  const peak = Math.max(1, ...d.daily.map((x) => x.count));
  const top = Math.max(1, ...d.topDishes.map((x) => x.count));
  const empty = !d.opens && !d.dishViews && !d.linkTaps && !d.codesIssued;
  return <div className="space-y-6">
    <section aria-label="Menu reach totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {kpis.map(([label, value, hint]) => <div key={label} className="rounded-lg border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p><p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p></div>)}
    </section>
    {empty ? <p className="text-sm text-muted-foreground">Nothing counted in the last {days} days yet. Numbers start when guests scan a table QR code.</p> : <div className="grid gap-6 lg:grid-cols-2">
      <section aria-label="Menu opens per day" className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-sm font-semibold">Menu opens per day</h3>
        {d.daily.length ? <ul className="mt-3 space-y-1.5">{d.daily.slice(-14).map((x) => <li key={x.day} className="grid grid-cols-[4.5rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-xs"><span className="text-muted-foreground">{new Date(`${x.day}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" })}</span><span className="h-2 rounded-full bg-muted"><span className="block h-2 rounded-full bg-primary" style={{ width: `${Math.max(4, (x.count / peak) * 100)}%` }} /></span><span className="text-end font-medium">{x.count}</span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No opens yet.</p>}
      </section>
      <section aria-label="Most viewed dishes" className="rounded-lg border border-border bg-card p-4">
        <h3 className="text-sm font-semibold">Most viewed dishes</h3>
        {d.topDishes.length ? <ul className="mt-3 space-y-2">{d.topDishes.map((x, i) => <li key={`${x.name}-${i}`} className="text-sm"><div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><span className="truncate">{x.name}</span><span className="font-medium">{x.count}</span></div><span className="mt-1 block h-1.5 rounded-full bg-muted"><span className="block h-1.5 rounded-full bg-primary" style={{ width: `${Math.max(4, (x.count / top) * 100)}%` }} /></span></li>)}</ul> : <p className="mt-2 text-sm text-muted-foreground">No dish views yet.</p>}
        {d.links.length > 0 && <dl className="mt-4 space-y-1 border-t border-border pt-3 text-sm">{d.links.map((l) => <div key={l.ref} className="flex justify-between gap-2"><dt className="text-muted-foreground">{LINK_LABEL[l.ref] ?? l.ref}</dt><dd className="font-medium">{l.count} taps</dd></div>)}</dl>}
      </section>
    </div>}
  </div>;
}
