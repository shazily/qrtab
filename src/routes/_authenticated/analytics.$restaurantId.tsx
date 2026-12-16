import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { Download, Star } from "lucide-react";
import { StaffShell, Card } from "@/components/StaffShell";
import { getManagerAnalytics } from "@/lib/staff.functions";
import { money, type Any } from "@/components/floor";
import { CustomerVoice } from "@/components/CustomerVoice";
import { MenuReach } from "@/components/MenuReach";
import { channelSummary } from "@/lib/order-channels";
import { PlatformAvatar } from "@/components/OrderChannel";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/analytics/$restaurantId")({
  head: () => ({
    meta: [
      { title: "Sales & analytics · TableQR" },
      { name: "description", content: "Daily sales, best sellers, busy hours, kitchen times, cancellations and guest ratings." },
      { property: "og:title", content: "Sales & analytics · TableQR" },
      { property: "og:description", content: "Restaurant performance reports for managers." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AnalyticsPage,
});

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const RANGES = [7, 30, 90];
const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
const mins = (n: number | null) => (n == null ? "—" : `${Math.round(n)} min`);
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const isCancelled = (o: Any) => o.approval_status === "cancelled" || o.approval_status === "unavailable";

function AnalyticsPage() {
  const { restaurantId } = Route.useParams();
  const load = useServerFn(getManagerAnalytics);
  const [days, setDays] = useState(30);
  const [branchId, setBranchId] = useState("");
  const [focusItem, setFocusItem] = useState("");
  const [tab, setTab] = useState<"sales" | "voice" | "channels" | "reach">("sales");

  const q = useQuery({
    queryKey: ["manager-analytics", restaurantId, days, branchId],
    queryFn: () => load({ data: { restaurantId, days, ...(branchId ? { branchId } : {}) } }),
  });

  const s = useMemo(() => {
    const orders = (q.data?.orders ?? []) as Any[];
    const events = (q.data?.events ?? []) as Any[];
    const sessions = (q.data?.sessions ?? []) as Any[];
    const ratings = (q.data?.ratings ?? []) as Any[];
    const live = orders.filter((o) => !isCancelled(o));
    const cancelled = orders.filter(isCancelled);
    const total = (o: Any) =>
      ((o.order_items ?? []) as Any[]).reduce((t, i) => t + Number(i.unit_price) * i.quantity, 0);

    const daily: Record<string, { orders: number; revenue: number; items: number; cancelled: number }> = {};
    for (let i = days - 1; i >= 0; i--) daily[dayKey(new Date(Date.now() - i * 86400000))] = { orders: 0, revenue: 0, items: 0, cancelled: 0 };
    const heat: number[][] = DAYS.map(() => Array(24).fill(0));
    const hourly = Array(24).fill(0) as number[];
    const items: Record<string, { qty: number; revenue: number; orders: number; hours: number[]; dates: Record<string, number> }> = {};
    let revenue = 0;
    let itemCount = 0;

    orders.forEach((o) => {
      const d = new Date(o.submitted_at);
      const k = dayKey(d);
      daily[k] ??= { orders: 0, revenue: 0, items: 0, cancelled: 0 };
      if (isCancelled(o)) {
        daily[k].cancelled += 1;
        return;
      }
      const t = total(o);
      revenue += t;
      daily[k]!.orders += 1;
      daily[k]!.revenue += t;
      heat[d.getDay()]![d.getHours()]! += 1;
      hourly[d.getHours()]! += t;
      ((o.order_items ?? []) as Any[]).forEach((i) => {
        itemCount += i.quantity;
        daily[k]!.items += i.quantity;
        const it = (items[i.item_name] ??= { qty: 0, revenue: 0, orders: 0, hours: Array(24).fill(0), dates: {} });
        it.qty += i.quantity;
        it.revenue += Number(i.unit_price) * i.quantity;
        it.orders += 1;
        it.hours[d.getHours()]! += i.quantity;
        it.dates[k] = (it.dates[k] ?? 0) + i.quantity;
      });
    });

    // Kitchen timings from the status history.
    const byOrder: Record<string, Any[]> = {};
    events.forEach((e) => (byOrder[e.order_id] ??= []).push(e));
    const toKitchen: number[] = [];
    const toReady: number[] = [];
    const toServed: number[] = [];
    live.forEach((o) => {
      const ev = byOrder[o.id] ?? [];
      const at = (st: string) => {
        const hit = ev.filter((e) => e.status === st).map((e) => new Date(e.created_at).getTime());
        return hit.length ? Math.min(...hit) : null;
      };
      const start = new Date(o.submitted_at).getTime();
      const acc = at("accepted");
      const rdy = at("ready");
      const srv = at("served");
      if (acc && acc >= start) toKitchen.push((acc - start) / 60000);
      if (rdy && rdy >= start) toReady.push((rdy - start) / 60000);
      if (srv && srv >= start) toServed.push((srv - start) / 60000);
    });

    const turns = sessions
      .filter((x) => x.closed_at)
      .map((x) => (new Date(x.closed_at).getTime() - new Date(x.created_at).getTime()) / 60000)
      .filter((m) => m > 0 && m < 600);
    const guests = sessions.reduce((t, x) => t + (x.party_size || 0), 0);
    const members = sessions.filter((x) => x.guest_profile_id).length;

    const tables: Record<string, number> = {};
    live.filter((o) => (o.fulfillment_type ?? "dine_in") === "dine_in").forEach((o) => {
      const sess = sessions.find((x) => x.id === o.table_session_id);
      const n = sess?.restaurant_tables?.table_number ?? "?";
      tables[n] = (tables[n] ?? 0) + total(o);
    });

    const ratingDist = [5, 4, 3, 2, 1].map((r) => [r, ratings.filter((x) => x.rating === r).length] as const);
    const itemList = Object.entries(items).sort((a, b) => b[1].qty - a[1].qty);
    const dailyList = Object.entries(daily).sort((a, b) => b[0].localeCompare(a[0]));
    const bestDay = [...dailyList].sort((a, b) => b[1].revenue - a[1].revenue)[0];
    const peakHour = hourly.indexOf(Math.max(...hourly));

    return {
      revenue,
      orders: live.length,
      aov: live.length ? revenue / live.length : 0,
      itemsPerOrder: live.length ? itemCount / live.length : 0,
      cancelled: cancelled.length,
      cancelRate: orders.length ? (cancelled.length / orders.length) * 100 : 0,
      unavailable: cancelled.filter((o) => o.approval_status === "unavailable").length,
      delayed: orders.filter((o) => o.approval_status === "delayed").length,
      toKitchen: avg(toKitchen),
      toReady: avg(toReady),
      toServed: avg(toServed),
      turn: avg(turns),
      perGuest: guests ? revenue / guests : null,
      memberShare: sessions.length ? (members / sessions.length) * 100 : 0,
      staffOrders: live.filter((o) => o.source && o.source !== "customer" && o.source !== "guest").length,
      rating: avg(ratings.map((r) => r.rating)),
      ratings,
      ratingDist,
      heat,
      hourly,
      itemList,
      dailyList,
      bestDay,
      peakHour: revenue ? peakHour : null,
      tables: Object.entries(tables).sort((a, b) => b[1] - a[1]).slice(0, 6),
    };
  }, [q.data, days]);

  const channels = channelSummary(q.data?.orders ?? []);
  const heatMax = Math.max(1, ...s.heat.flat());
  const hourMax = Math.max(1, ...s.hourly);
  const dayMax = Math.max(1, ...s.dailyList.map(([, d]) => d.revenue));
  const topMax = Math.max(1, ...s.itemList.map(([, v]) => v.qty));
  const focus = s.itemList.find(([n]) => n === focusItem)?.[1] ?? null;
  const focusName = focus ? focusItem : "";

  const exportCsv = () => {
    const rows = [["Date", "Orders", "Items", "Revenue (AED)", "Avg order (AED)", "Cancelled"]];
    s.dailyList.forEach(([d, v]) =>
      rows.push([d, String(v.orders), String(v.items), v.revenue.toFixed(2), (v.orders ? v.revenue / v.orders : 0).toFixed(2), String(v.cancelled)]),
    );
    const blob = new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `daily-sales-${days}d.csv`;
    a.click();
  };

  const btn = (on: boolean) =>
    `min-h-11 rounded-md px-3 text-sm font-medium ${on ? "bg-primary text-primary-foreground" : "border border-border text-foreground hover:bg-accent"}`;

  return (
    <StaffShell managerRestaurantId={restaurantId}
      title="Sales & analytics"
      subtitle="How your restaurant is performing"
      actions={
        <Link to="/admin/$restaurantId/floor" params={{ restaurantId }} className={btn(false) + " hidden items-center sm:inline-flex"}>
          Manager floor
        </Link>
      }
    >
      <div role="tablist" aria-label="Analytics views" className="mb-4 flex flex-wrap gap-2">
        <Button role="tab" aria-selected={tab === "sales"} variant={tab === "sales" ? "default" : "outline"} onClick={() => setTab("sales")}>Sales performance</Button>
        <Button role="tab" aria-selected={tab === "channels"} variant={tab === "channels" ? "default" : "outline"} onClick={() => setTab("channels")}>Delivery & channels</Button>
        <Button role="tab" aria-selected={tab === "voice"} variant={tab === "voice" ? "default" : "outline"} onClick={() => setTab("voice")}>Voice of customer</Button>
        <Button role="tab" aria-selected={tab === "reach"} variant={tab === "reach" ? "default" : "outline"} onClick={() => setTab("reach")}>Menu reach</Button>
      </div>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {RANGES.map((r) => (
          <button key={r} className={btn(days === r)} onClick={() => setDays(r)}>
            Last {r} days
          </button>
        ))}
        <select
          value={branchId}
          onChange={(e) => setBranchId(e.target.value)}
          className="min-h-11 rounded-md border border-border bg-card px-3 text-sm"
          aria-label="Branch"
        >
          <option value="">All branches</option>
          {((q.data?.branches ?? []) as Any[]).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <button className={btn(false) + " ml-auto inline-flex items-center gap-2"} onClick={exportCsv}>
          <Download className="h-4 w-4" /> Export daily report
        </button>
      </div>

      {q.isLoading && <p className="text-sm text-muted-foreground">Loading reports…</p>}
      {q.error && <p className="text-sm text-destructive">{(q.error as Error).message}</p>}

      {tab === "reach" ? <MenuReach restaurantId={restaurantId} days={days} /> : tab === "voice" ? <CustomerVoice restaurantId={restaurantId} days={days} branchId={branchId} /> : tab === "channels" ? <>
        <section aria-label="Fulfillment analytics" className="grid gap-3 sm:grid-cols-3">
          {channels.filter((c) => c.kind === "fulfillment").map((c) => <Card key={c.id}><p className="text-sm font-bold">{c.name}</p><p className="mt-2 text-3xl font-black">{c.orders} <span className="text-sm font-medium text-muted-foreground">orders</span></p><p className="mt-1 font-bold">{money(c.revenue)}</p></Card>)}
        </section>
        <section className="mt-6" aria-label="Delivery platform analytics">
          <h2 className="mb-3 text-xl font-black">Delivery platforms</h2>
          <div className="overflow-x-auto"><table className="w-full min-w-[650px] text-sm"><thead className="border-b border-border text-left text-muted-foreground"><tr><th className="py-3">Platform</th><th>Orders</th><th>Accepted</th><th>Sales</th><th>Avg order</th><th>Cancelled</th><th>Cancel rate</th></tr></thead><tbody>{channels.filter((c) => c.kind === "platform").map((c) => <tr key={c.id} className="border-b border-border"><td className="flex items-center gap-3 py-4 font-bold"><PlatformAvatar platform={c.id} />{c.name}</td><td className="text-lg font-black">{c.orders}</td><td>{c.accepted}</td><td className="font-bold">{money(c.revenue)}</td><td>{money(c.aov)}</td><td>{c.cancelled}</td><td>{c.cancelRate.toFixed(1)}%</td></tr>)}</tbody></table></div>
          <p className="mt-3 text-xs text-muted-foreground">Sales reflect accepted dish values before platform fees; pending, cancelled and unavailable orders are excluded.</p>
        </section>
        <section className="mt-6 border-t border-border pt-5"><h2 className="text-lg font-bold">Automatic imports</h2><p className="mt-2 text-sm text-muted-foreground">Not connected. Platform partner approval and restaurant account authorization are required.</p></section>
      </> : <>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi label="Revenue" value={money(s.revenue)} />
        <Kpi label="Orders" value={String(s.orders)} />
        <Kpi label="Average order value" value={money(s.aov)} />
        <Kpi label="Guest rating" value={s.rating ? `${s.rating.toFixed(1)} ★` : "—"} hint={`${s.ratings.length} ratings`} />
        <Kpi label="Order to ready" value={mins(s.toReady)} hint="Kitchen speed" />
        <Kpi label="Order to served" value={mins(s.toServed)} hint={`Waiter confirms in ${mins(s.toKitchen)}`} />
        <Kpi label="Cancellations" value={`${s.cancelled}`} hint={`${s.cancelRate.toFixed(1)}% · ${s.unavailable} not available`} />
        <Kpi label="Items per order" value={s.itemsPerOrder.toFixed(1)} />
        <Kpi label="Table turn time" value={mins(s.turn)} hint="Seated to closed" />
        <Kpi label="Spend per guest" value={s.perGuest == null ? "—" : money(s.perGuest)} hint="Where party size given" />
        <Kpi label="Rewards members" value={`${s.memberShare.toFixed(0)}%`} hint="Of tables served" />
        <Kpi
          label="Best day"
          value={s.bestDay && s.bestDay[1].revenue ? money(s.bestDay[1].revenue) : "—"}
          hint={s.bestDay && s.bestDay[1].revenue ? s.bestDay[0] : undefined}
        />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-base font-semibold">Daily sales</h2>
          <div className="mt-4 flex h-40 items-end gap-0.5">
            {[...s.dailyList].reverse().map(([d, v]) => (
              <div key={d} className="flex h-full flex-1 items-end" title={`${d}: ${money(v.revenue)} · ${v.orders} orders`}>
                <div className="w-full rounded-t bg-primary" style={{ height: `${v.revenue ? Math.max(4, (v.revenue / dayMax) * 100) : 0}%` }} />
              </div>
            ))}
          </div>
          <div className="mt-4 max-h-72 overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
                <tr>
                  <th className="py-2">Date</th>
                  <th>Orders</th>
                  <th>Items</th>
                  <th>Avg order</th>
                  <th>Cancelled</th>
                  <th className="text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {s.dailyList.map(([d, v]) => (
                  <tr key={d} className="border-t border-border/60">
                    <td className="py-2">
                      {DAYS[new Date(d + "T12:00").getDay()]} {d.slice(5)}
                    </td>
                    <td>{v.orders}</td>
                    <td>{v.items}</td>
                    <td>{v.orders ? money(v.revenue / v.orders) : "—"}</td>
                    <td>{v.cancelled || ""}</td>
                    <td className="text-right font-medium">{money(v.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card>
          <h2 className="text-base font-semibold">Most ordered dishes</h2>
          <p className="text-xs text-muted-foreground">Tap a dish to see when it sells.</p>
          <div className="mt-3 space-y-1">
            {s.itemList.slice(0, 10).map(([name, v]) => (
              <button
                key={name}
                onClick={() => setFocusItem(name === focusItem ? "" : name)}
                className={`block min-h-11 w-full rounded-md px-2 py-1.5 text-left text-sm ${name === focusName ? "bg-accent" : "hover:bg-accent/60"}`}
              >
                <span className="flex justify-between gap-2">
                  <span className="truncate">{name}</span>
                  <span className="shrink-0 font-medium">
                    {v.qty} · {money(v.revenue)}
                  </span>
                </span>
                <span className="mt-1 block h-1.5 rounded-full bg-muted">
                  <span className="block h-full rounded-full bg-primary" style={{ width: `${(v.qty / topMax) * 100}%` }} />
                </span>
              </button>
            ))}
            {s.itemList.length === 0 && <p className="text-sm text-muted-foreground">No sales in this period.</p>}
          </div>
          {s.itemList.length > 10 && (
            <div className="mt-4 border-t border-border/60 pt-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Slowest sellers</p>
              {s.itemList.slice(-3).map(([name, v]) => (
                <p key={name} className="mt-1 flex justify-between text-sm">
                  <span className="truncate">{name}</span>
                  <span>{v.qty}</span>
                </p>
              ))}
            </div>
          )}
        </Card>
      </div>

      {focus && (
        <Card className="mt-4">
          <h2 className="text-base font-semibold">{focusName} — when it's ordered</h2>
          <div className="mt-4 grid gap-6 md:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">By hour</p>
              <Bars values={focus.hours} />
            </div>
            <div>
              <p className="text-xs text-muted-foreground">By date</p>
              <div className="mt-2 flex max-h-40 flex-wrap gap-1.5 overflow-auto">
                {Object.entries(focus.dates)
                  .sort((a, b) => b[0].localeCompare(a[0]))
                  .map(([d, n]) => (
                    <span key={d} className="rounded-md bg-muted px-2 py-1 text-xs">
                      {d.slice(5)} · <b>{n}</b>
                    </span>
                  ))}
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <h2 className="text-base font-semibold">Busiest times</h2>
          <p className="text-xs text-muted-foreground">
            Orders by day and hour{s.peakHour != null ? ` · peak sales around ${hourLabel(s.peakHour)}` : ""}
          </p>
          <div className="mt-3 overflow-x-auto">
            <div className="min-w-[640px]">
              <div className="ml-10 grid grid-cols-24 text-[10px] text-muted-foreground" style={{ gridTemplateColumns: "repeat(24,1fr)" }}>
                {Array.from({ length: 24 }, (_, h) => (
                  <span key={h}>{h % 3 === 0 ? hourLabel(h) : ""}</span>
                ))}
              </div>
              {s.heat.map((row, d) => (
                <div key={d} className="mt-1 flex items-center">
                  <span className="w-10 text-xs text-muted-foreground">{DAYS[d]}</span>
                  <div className="grid flex-1 gap-0.5" style={{ gridTemplateColumns: "repeat(24,1fr)" }}>
                    {row.map((n, h) => (
                      <div
                        key={h}
                        title={`${DAYS[d]} ${hourLabel(h)}: ${n} orders`}
                        className="h-6 rounded-sm bg-primary"
                        style={{ opacity: n ? 0.15 + (n / heatMax) * 0.85 : 0.05 }}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Sales by hour</p>
          <Bars values={s.hourly} max={hourMax} format={money} />
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="text-base font-semibold">Guest ratings</h2>
            <div className="mt-3 space-y-1.5">
              {s.ratingDist.map(([r, n]) => (
                <div key={r} className="flex items-center gap-2 text-sm">
                  <span className="flex w-8 items-center gap-0.5">
                    {r} <Star className="h-3 w-3 fill-current" />
                  </span>
                  <span className="h-2 flex-1 rounded-full bg-muted">
                    <span className="block h-full rounded-full bg-primary" style={{ width: `${s.ratings.length ? (n / s.ratings.length) * 100 : 0}%` }} />
                  </span>
                  <span className="w-6 text-right text-xs">{n}</span>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-2 border-t border-border/60 pt-3">
              {s.ratings
                .filter((r: Any) => r.comment)
                .slice(0, 4)
                .map((r: Any, i: number) => (
                  <p key={i} className="text-sm">
                    <span className="font-medium">{r.rating}★</span> “{r.comment}”
                  </p>
                ))}
              {s.ratings.length === 0 && <p className="text-sm text-muted-foreground">Guests can rate their visit after ordering.</p>}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Top tables by sales</h2>
            <div className="mt-3 space-y-1.5 text-sm">
              {s.tables.map(([t, v]) => (
                <p key={t} className="flex justify-between">
                  <span>Table {t}</span>
                  <span className="font-medium">{money(v)}</span>
                </p>
              ))}
              {s.tables.length === 0 && <p className="text-muted-foreground">No sales yet.</p>}
            </div>
          </Card>

          <Card>
            <h2 className="text-base font-semibold">Service issues</h2>
            <dl className="mt-3 space-y-1.5 text-sm">
              <Row k="Cancelled orders" v={String(s.cancelled - s.unavailable)} />
              <Row k="Dish not available" v={String(s.unavailable)} />
              <Row k="Currently delayed" v={String(s.delayed)} />
              <Row k="Cancellation rate" v={`${s.cancelRate.toFixed(1)}%`} />
            </dl>
          </Card>
        </div>
      </div>
      </>}
    </StaffShell>
  );
}

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string | undefined }) {
  return (
    <Card className="p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-semibold">{value}</p>
      {hint && <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{hint}</p>}
    </Card>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="font-medium">{v}</dd>
    </div>
  );
}

function Bars({ values, max, format }: { values: number[]; max?: number; format?: (n: number) => string }) {
  const m = max ?? Math.max(1, ...values);
  return (
    <div>
      <div className="mt-2 flex h-24 items-end gap-0.5">
        {values.map((n, h) => (
          <div key={h} className="flex h-full flex-1 items-end" title={`${hourLabel(h)}: ${format ? format(n) : n}`}>
            <div className="w-full rounded-t bg-primary/80" style={{ height: `${n ? Math.max(4, (n / m) * 100) : 0}%` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
        <span>12am</span>
        <span>6am</span>
        <span>12pm</span>
        <span>6pm</span>
        <span>11pm</span>
      </div>
    </div>
  );
}
