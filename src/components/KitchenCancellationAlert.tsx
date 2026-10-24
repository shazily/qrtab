import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Ban } from "lucide-react";
import { getStaffActionLog } from "@/lib/staff.functions";
import { KITCHEN_CANCELLATION_FLASHES } from "@/lib/order-actions";
import { orderNumber } from "@/components/floor";

export function KitchenCancellationAlert({ restaurantId, branchId }: { restaurantId: string; branchId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(getStaffActionLog);
  const [since, setSince] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<{ id: string; orderId: string }[]>([]);
  const seen = useRef(new Set<string>());
  const key = `tableqr-kitchen-cancellations:${restaurantId}:${branchId}`;
  useEffect(() => {
    seen.current.clear();
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null") as { since: string; seen: string[] } | null;
      setSince(saved?.since ?? new Date().toISOString());
      seen.current = new Set(saved?.seen ?? []);
    } catch { setSince(new Date().toISOString()); }
  }, [key]);
  const events = useQuery({
    queryKey: ["kitchen-cancellations", restaurantId, branchId, since],
    queryFn: () => load({ data: { restaurantId, branchId, since: since ?? new Date().toISOString(), cancellationsOnly: true } }),
    enabled: !!since, refetchInterval: 2000,
  });
  useEffect(() => {
    if (!events.data || !since) return;
    const fresh = [...events.data].reverse().filter((event) => !seen.current.has(event.id));
    if (!fresh.length) return;
    fresh.forEach((event) => seen.current.add(event.id));
    void qc.invalidateQueries({ queryKey: ["floor", branchId] });
    setAlerts((current) => [...current, ...fresh]);
    try { localStorage.setItem(key, JSON.stringify({ since, seen: [...seen.current] })); } catch { /* Alert still displays without storage. */ }
  }, [events.data, key, since]);
  useEffect(() => {
    if (!alerts.length) return;
    const timer = window.setTimeout(() => setAlerts((current) => current.slice(1)), 6500);
    return () => window.clearTimeout(timer);
  }, [alerts]);
  const alert = alerts[0];
  return <>
    {events.isError && <p role="alert" className="mb-4 text-sm font-bold text-destructive">Cancellation alerts unavailable. Check connection.</p>}
    {alert && <div key={alert.id} role="alert" aria-live="assertive" className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-destructive/15 p-6">
      <div className="kitchen-cancellation-flash absolute inset-0 bg-destructive/70" style={{ animationIterationCount: KITCHEN_CANCELLATION_FLASHES }} />
      <div className="relative max-w-xl border-4 border-destructive bg-background p-8 text-center text-foreground">
        <Ban className="mx-auto mb-4 size-14 text-destructive" />
        <p className="text-3xl font-black">Order #{orderNumber(alert.orderId)} cancelled</p>
        <p className="mt-3 text-lg font-bold">Stop preparing this order</p>
      </div>
    </div>}
  </>;
}