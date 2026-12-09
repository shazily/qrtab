import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import {
  Ban,
  CheckCircle2,
  ChefHat,
  CircleDollarSign,
  Clock3,
  Hourglass,
  PauseCircle,
  Printer,
  ReceiptText,
  Send,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { OrderChannel, PlatformAvatar } from "@/components/OrderChannel";
import { waitSince, orderNumber, type Any } from "@/components/floor";
import { BillSummary } from "@/components/BillSummary";
import { calculateBill } from "@/lib/billing";

export type StaffOrderState = "pending" | "queued" | "preparing" | "ready" | "served" | "paid" | "delayed" | "cancelled";

const stateDetails: Record<StaffOrderState, { label: string; className: string; dot: string; icon: ComponentType<{ className?: string }>; active: boolean }> = {
  pending: { label: "Needs approval", className: "border-status-pending-foreground/35 bg-status-pending text-status-pending-foreground", dot: "bg-status-pending-foreground", icon: Hourglass, active: true },
  queued: { label: "Queued", className: "border-status-queued-foreground/35 bg-status-queued text-status-queued-foreground", dot: "bg-status-queued-foreground", icon: Send, active: true },
  preparing: { label: "Preparing", className: "border-status-preparing-foreground/35 bg-status-preparing text-status-preparing-foreground", dot: "bg-status-preparing-foreground", icon: ChefHat, active: true },
  ready: { label: "Ready to serve", className: "border-status-ready-foreground/35 bg-status-ready text-status-ready-foreground", dot: "bg-status-ready-foreground", icon: UtensilsCrossed, active: true },
  served: { label: "Delivered", className: "border-status-complete-foreground/25 bg-status-complete text-status-complete-foreground", dot: "bg-status-complete-foreground", icon: CheckCircle2, active: false },
  paid: { label: "Paid", className: "border-status-complete-foreground/25 bg-status-complete text-status-complete-foreground", dot: "bg-status-complete-foreground", icon: CircleDollarSign, active: false },
  delayed: { label: "Delayed", className: "border-status-delayed-foreground/35 bg-status-delayed text-status-delayed-foreground", dot: "bg-status-delayed-foreground", icon: PauseCircle, active: true },
  cancelled: { label: "Cancelled", className: "border-status-cancelled-foreground/30 bg-status-complete text-status-complete-foreground", dot: "bg-status-complete-foreground", icon: Ban, active: false },
};

const itemDetails: Record<string, { label: string; className: string; dot: string; active: boolean }> = {
  queued: { label: "Queued", className: "bg-status-queued text-status-queued-foreground", dot: "bg-status-queued-foreground", active: true },
  preparing: { label: "Preparing", className: "bg-status-preparing text-status-preparing-foreground", dot: "bg-status-preparing-foreground", active: true },
  ready: { label: "Ready", className: "bg-status-ready text-status-ready-foreground", dot: "bg-status-ready-foreground", active: true },
  served: { label: "Delivered", className: "bg-status-complete text-status-complete-foreground", dot: "bg-status-complete-foreground", active: false },
};

/** Dishes of an order staff have not approved yet are not in the kitchen queue. */
const awaitingApproval = { label: "Awaiting approval", className: "bg-status-pending text-status-pending-foreground", dot: "bg-status-pending-foreground", active: true };

type DisplayItem = Any & { changeState?: "new" | "removed" };

export function StaffOrderCard({
  order,
  tableNumber,
  state,
  children,
  itemAction,
  updateKey,
  newItemIds,
  removedItems = [],
  className,
}: {
  order: Any;
  tableNumber: string;
  state: StaffOrderState;
  children?: ReactNode;
  itemAction?: (item: Any) => ReactNode;
  updateKey?: string | undefined;
  newItemIds?: string[] | undefined;
  removedItems?: Any[] | undefined;
  className?: string;
}) {
  const details = stateDetails[state];
  const items = (order.order_items ?? []) as Any[];
  const [displayItems, setDisplayItems] = useState<DisplayItem[]>(items);
  const [isUpdating, setIsUpdating] = useState(false);
  const previousUpdateKey = useRef<string | undefined>(undefined);
  const submittedAt = order.submitted_at ?? order.created_at ?? null;
  const StateIcon = details.icon;

  useEffect(() => {
    if (!updateKey || previousUpdateKey.current === updateKey) return;
    previousUpdateKey.current = updateKey;
    setIsUpdating(true);
    const additions = new Set(newItemIds ?? []);
    const incoming = items.map((item) => ({ ...item, changeState: additions.has(item.id) ? "new" as const : undefined }));
    const removed = removedItems.map((item) => ({ ...item, changeState: "removed" as const }));
    setDisplayItems([...incoming, ...removed]);
    const removeTimer = window.setTimeout(() => setDisplayItems(items), 450);
    const updateTimer = window.setTimeout(() => setIsUpdating(false), 1150);
    return () => {
      window.clearTimeout(removeTimer);
      window.clearTimeout(updateTimer);
    };
  }, [items, newItemIds, removedItems, updateKey]);

  return (
    <article className={cn("overflow-hidden rounded-lg border-2 bg-card text-card-foreground shadow-sm transition-[border-color,background-color,box-shadow] duration-500", details.className, isUpdating && "staff-card-update", className)}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-current/15 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <PlatformAvatar platform={order.delivery_platform} />
          <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold uppercase text-current/65">
            <ReceiptText className="h-4 w-4" /> Order
          </div>
          <p className="mt-1 break-all text-4xl font-black leading-none">#{orderNumber(order.id)}</p>
          {order.external_order_number && <p className="mt-2 break-all text-sm font-bold">Platform #{order.external_order_number}</p>}
          </div>
        </div>
        <div className="text-right">
          <div className="flex items-center justify-end gap-2 text-xs font-bold uppercase text-current/65">
            <UtensilsCrossed className="h-4 w-4" /> {(!order.fulfillment_type || order.fulfillment_type === "dine_in") ? "Table" : "Dispatch"}
          </div>
          <p className="mt-1 text-4xl font-black leading-none">{(!order.fulfillment_type || order.fulfillment_type === "dine_in") ? tableNumber : <ShoppingBag className="ml-auto size-9" />}</p>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 pt-1">
          <div className="w-full"><OrderChannel fulfillment={order.fulfillment_type} platform={order.delivery_platform} /></div>
          <span className="inline-flex min-h-10 items-center gap-2 rounded-full bg-card/65 px-3 py-1.5 text-sm font-bold">
            <span className="relative grid h-6 w-6 shrink-0 place-items-center">
              {details.active && <span className={cn("absolute h-5 w-5 rounded-full opacity-25 staff-status-pulse", details.dot)} />}
              <StateIcon className="relative h-4 w-4" />
            </span>
            {details.label}
          </span>
          <span className="flex items-center gap-1.5 text-sm font-semibold text-current/70">
            <Clock3 className="h-4 w-4" /> {waitSince(submittedAt)}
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
        {(isUpdating ? displayItems : items).map((item: DisplayItem) => {
          const itemState = state === "pending" && item.status === "queued" ? awaitingApproval : itemDetails[item.status] ?? { label: "Queued", className: "bg-status-queued text-status-queued-foreground", dot: "bg-status-queued-foreground", active: true };
          return (
            <div key={item.id} className={cn("min-w-0 overflow-hidden", item.changeState === "new" && "staff-item-in", item.changeState === "removed" && "staff-item-out")}>
            <div className="flex min-h-24 min-w-0 items-center gap-3 px-5 py-3 text-card-foreground">
              <span className="w-10 shrink-0 text-2xl font-black">{item.quantity}×</span>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-bold leading-tight">{item.item_name}</p>
                {item.variant_name && <p className="mt-1 text-sm text-muted-foreground">{item.variant_name}</p>}
                <span className={cn("mt-2 inline-flex min-h-8 items-center gap-2 rounded-full px-2.5 py-1 text-xs font-bold", itemState.className)}>
                  <span className={cn("h-2.5 w-2.5 rounded-full", itemState.dot, itemState.active && "staff-status-pulse")} />
                  {itemState.label}
                </span>
                {item.changeState === "new" && <span className="ml-2 inline-flex min-h-8 items-center rounded-full bg-primary px-2.5 py-1 text-xs font-black text-primary-foreground">New</span>}
                {item.changeState === "removed" && <span className="ml-2 text-xs font-bold text-destructive">Removed</span>}
              </div>
              {itemAction?.(item)}
              {item.status === "served" && <CheckCircle2 className="h-6 w-6 shrink-0 text-muted-foreground" />}
            </div>
            </div>
          );
        })}
      </div>

      {(order.status_note || children || order.bill_snapshot) && (
        <footer className="border-t border-current/15 bg-card px-5 py-4 text-card-foreground">
          {order.status_note && <p className="mb-3 text-sm font-medium text-muted-foreground">{order.status_note}</p>}
          {children}
          <div className="mt-3"><BillSummary bill={order.bill_snapshot ?? calculateBill(items.reduce((s,l)=>s+Number(l.unit_price)*l.quantity,0))} /></div>
        </footer>
      )}
    </article>
  );
}

export function OrderLane({
  title,
  count,
  state,
  children,
}: {
  title: string;
  count: number;
  state: StaffOrderState;
  children: ReactNode;
}) {
  const details = stateDetails[state];
  const Icon = details.icon;
  return (
    <section className="min-w-0">
      <div className="mb-3 flex items-center gap-2">
        <span className="relative grid h-8 w-8 shrink-0 place-items-center">
          {details.active && <span className={cn("absolute h-7 w-7 rounded-full opacity-20 staff-status-pulse", details.dot)} />}
          <Icon className={cn("relative h-5 w-5", details.active ? "text-current" : "text-muted-foreground")} />
        </span>
        <h2 className="text-lg font-black">{title}</h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-sm font-bold text-muted-foreground">{count}</span>
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  );
}