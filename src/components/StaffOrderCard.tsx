import type { ReactNode } from "react";
import { CheckCircle2, Clock3, Printer, ReceiptText, UtensilsCrossed } from "lucide-react";
import { cn } from "@/lib/utils";
import { minutesSince, orderNumber, type Any } from "@/components/floor";

export type StaffOrderState = "pending" | "queued" | "preparing" | "ready" | "served" | "delayed" | "cancelled";

const stateDetails: Record<StaffOrderState, { label: string; className: string }> = {
  pending: { label: "Needs approval", className: "border-amber-300 bg-amber-50 text-amber-950" },
  queued: { label: "Queued", className: "border-amber-300 bg-amber-50 text-amber-950" },
  preparing: { label: "Preparing", className: "border-sky-300 bg-sky-50 text-sky-950" },
  ready: { label: "Ready to serve", className: "border-emerald-300 bg-emerald-50 text-emerald-950" },
  served: { label: "Served", className: "border-border bg-muted text-muted-foreground" },
  delayed: { label: "Delayed", className: "border-orange-300 bg-orange-50 text-orange-950" },
  cancelled: { label: "Cancelled", className: "border-rose-300 bg-rose-50 text-rose-950" },
};

const itemDetails: Record<string, { label: string; className: string }> = {
  queued: { label: "Queued", className: "bg-amber-100 text-amber-900" },
  preparing: { label: "Preparing", className: "bg-sky-100 text-sky-900" },
  ready: { label: "Ready", className: "bg-emerald-100 text-emerald-900" },
  served: { label: "Served", className: "bg-muted text-muted-foreground" },
};

export function StaffOrderCard({
  order,
  tableNumber,
  state,
  children,
  itemAction,
  className,
}: {
  order: Any;
  tableNumber: string;
  state: StaffOrderState;
  children?: ReactNode;
  itemAction?: (item: Any) => ReactNode;
  className?: string;
}) {
  const details = stateDetails[state];
  const items = (order.order_items ?? []) as Any[];
  const submittedAt = order.submitted_at ?? order.created_at ?? null;

  return (
    <article className={cn("overflow-hidden rounded-lg border-2 bg-card text-card-foreground shadow-sm", details.className, className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-current/15 px-5 py-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-current/65">
            <ReceiptText className="h-4 w-4" /> Order
          </div>
          <p className="mt-1 text-3xl font-black leading-none">#{orderNumber(order.id)}</p>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-2 text-xs font-bold uppercase text-current/65">
            <UtensilsCrossed className="h-4 w-4" /> Table
          </div>
          <p className="mt-1 text-3xl font-black leading-none">{tableNumber}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 pt-1">
          <span className="rounded-full bg-current/10 px-3 py-1 text-sm font-bold">{details.label}</span>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-current/70">
            <Clock3 className="h-4 w-4" /> {minutesSince(submittedAt)} min
          </span>
          <span className="text-sm font-semibold text-current/70">
            {items.length} {items.length === 1 ? "dish" : "dishes"}
          </span>
          {order.is_printed && (
            <span className="ml-auto flex items-center gap-1.5 text-sm font-semibold text-current/70">
              <Printer className="h-4 w-4" /> Printed
            </span>
          )}
        </div>
      </header>

      <div className="divide-y divide-current/10 bg-card">
        {items.map((item) => {
          const itemState = itemDetails[item.status] ?? { label: "Queued", className: "bg-amber-100 text-amber-900" };
          return (
            <div key={item.id} className="flex min-h-20 items-center gap-3 px-5 py-3 text-card-foreground">
              <span className="w-10 shrink-0 text-2xl font-black">{item.quantity}×</span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold leading-tight">{item.item_name}</p>
                {item.variant_name && <p className="mt-1 text-sm text-muted-foreground">{item.variant_name}</p>}
                <span className={cn("mt-2 inline-flex rounded-full px-2.5 py-1 text-xs font-bold", itemState.className)}>
                  {itemState.label}
                </span>
              </div>
              {itemAction?.(item)}
              {item.status === "served" && <CheckCircle2 className="h-6 w-6 shrink-0 text-muted-foreground" />}
            </div>
          );
        })}
      </div>

      {(order.status_note || children) && (
        <footer className="border-t border-current/15 bg-card px-5 py-4 text-card-foreground">
          {order.status_note && <p className="mb-3 text-sm font-medium text-muted-foreground">{order.status_note}</p>}
          {children}
        </footer>
      )}
    </article>
  );
}

export function OrderLane({
  title,
  count,
  tone,
  children,
}: {
  title: string;
  count: number;
  tone: "amber" | "sky" | "emerald" | "slate";
  children: ReactNode;
}) {
  const tones = {
    amber: "bg-amber-500",
    sky: "bg-sky-500",
    emerald: "bg-emerald-500",
    slate: "bg-muted-foreground",
  };
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center gap-2">
        <span className={cn("h-3 w-3 rounded-full", tones[tone])} />
        <h2 className="text-lg font-black">{title}</h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-bold text-muted-foreground">{count}</span>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}