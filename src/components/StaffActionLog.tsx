import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { getStaffActionLog } from "@/lib/staff.functions";
import { orderNumber } from "@/components/floor";
import { Button } from "@/components/ui/button";

export function StaffActionLog({ restaurantId, branchId, onOrder }: { restaurantId: string; branchId: string; onOrder: (id: string) => void }) {
  const load = useServerFn(getStaffActionLog);
  const [actor, setActor] = useState("");
  const [action, setAction] = useState("");
  const query = useQuery({ queryKey: ["staff-action-log", restaurantId, branchId], queryFn: () => load({ data: { restaurantId, ...(branchId ? { branchId } : {}) } }), refetchInterval: 5000 });
  const events = query.data ?? [];
  const actors = [...new Map(events.filter((event) => event.actorId).map((event) => [event.actorId, event.actor ?? "Staff"])).entries()];
  const actions = [...new Set(events.map((event) => event.status))];
  return <section>
    <div className="mb-5 flex flex-wrap gap-3">
      <select aria-label="Staff member" className="h-12 max-w-full rounded-md border border-input bg-background px-3" value={actor} onChange={(event) => setActor(event.target.value)}>
        <option value="">All staff</option>{actors.map(([id, name]) => <option key={id} value={id ?? ""}>{name}</option>)}
      </select>
      <select aria-label="Action" className="h-12 rounded-md border border-input bg-background px-3" value={action} onChange={(event) => setAction(event.target.value)}>
        <option value="">All actions</option>{actions.map((value) => <option key={value}>{value}</option>)}
      </select>
    </div>
    {query.isLoading && <p>Loading staff activity…</p>}
    {query.isError && <p role="alert" className="text-destructive">Staff activity could not be loaded.</p>}
    <ol className="divide-y divide-border">
      {events.filter((event) => (!actor || event.actorId === actor) && (!action || event.status === action)).map((event) => <li key={event.id} className="flex flex-wrap items-center gap-3 py-4">
        <div className="min-w-0 flex-1">
          <p className="break-words font-bold">{event.actor ?? "Guest / system"} · {event.status.replace(/_/g, " ")}</p>
          <p className="text-sm text-muted-foreground">Order #{orderNumber(event.orderId)} · Table {event.tableNumber} · {new Date(event.createdAt).toLocaleString()}</p>
          {event.note && <p className="mt-1 text-sm text-muted-foreground">{event.note}</p>}
        </div>
        <Button variant="outline" className="h-12" onClick={() => onOrder(event.orderId)}>View order</Button>
      </li>)}
    </ol>
    {!query.isLoading && !query.isError && !events.length && <p className="text-muted-foreground">No staff actions recorded.</p>}
    <p className="mt-4 text-xs text-muted-foreground">Most recent 1,000 recorded actions {branchId ? "in this branch" : "across all branches"}.</p>
  </section>;
}