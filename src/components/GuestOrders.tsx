import { Bell, Check, ChefHat, Clock, ConciergeBell, UtensilsCrossed, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { money } from "@/lib/money";
import { guestOrderNumber } from "@/lib/guest-order";
import { BillSummary } from "@/components/BillSummary";
import { calculateBill } from "@/lib/billing";

/* eslint-disable @typescript-eslint/no-explicit-any */
type Order = any;
const labels: Record<string, string> = { pending: "Awaiting staff approval", accepted: "In the kitchen", queued: "Queued", preparing: "Preparing", ready: "Ready to serve", served: "Served", unavailable: "Not available", rejected: "Not accepted", cancelled: "Cancelled", delayed: "Delayed" };

export function GuestOrders({ orders, open, onOpenChange, restaurantNote, notification, tableNumber }: {
  orders: Order[]; open: boolean; onOpenChange: (open: boolean) => void; restaurantNote?: string;
  notification: "approved" | "rejected" | null; tableNumber?: string | number;
}) {
  const pending = orders.some((o) => o.approval_status === "pending");
  const newestFirst = [...orders].sort((a, b) => new Date(b.submitted_at ?? 0).getTime() - new Date(a.submitted_at ?? 0).getTime());
  return <>
    <Button variant="ghost" onClick={() => onOpenChange(true)} aria-label={`My orders${orders.length ? `, ${orders.length} orders` : ""}`} title="My orders" className="relative h-11 gap-2 px-2 sm:px-3">
      <span className="relative"><ConciergeBell className="size-5" />{orders.length > 0 && <span className={`absolute -right-1 -top-1 size-2 rounded-full ${notification === "rejected" ? "bg-destructive" : "bg-primary"} ${pending || notification ? "motion-safe:animate-pulse" : ""}`} />}</span>
      <span className="text-xs font-medium">My orders</span>
      {orders.length > 0 && <span className="grid size-5 place-items-center rounded-full bg-muted text-[10px]">{orders.length}</span>}
    </Button>
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88dvh] w-[calc(100%-2rem)] overflow-y-auto rounded-lg bg-card pb-8 text-card-foreground" aria-describedby="guest-order-description">
        <DialogTitle className="font-editorial text-3xl font-normal">My orders</DialogTitle>
        <DialogDescription id="guest-order-description">{tableNumber ? `Table ${tableNumber} · ` : ""}Your table’s orders, from confirmation to the first bite.</DialogDescription>
        {restaurantNote && <p className="border-l-2 border-primary pl-3 text-sm text-muted-foreground">{restaurantNote}</p>}
        {orders.length === 0 && <div className="py-10 text-center"><ConciergeBell className="mx-auto mb-3 size-8 text-muted-foreground" /><p className="text-sm text-muted-foreground">No orders sent yet.</p></div>}
        {newestFirst.map((o: Order) => {
          const lines: Order[] = o.order_items ?? [];
          const rejected = ["unavailable", "rejected", "cancelled"].includes(o.approval_status);
          const preparing = lines.some((l) => l.status === "preparing" || l.status === "delayed");
          const stage = o.approval_status === "pending" ? 0 : o.allDone ? 4 : o.allReady ? 3 : preparing ? 2 : 1;
          const status = rejected ? labels[o.approval_status] : ["Awaiting staff approval", "In the kitchen", "Being prepared", "Ready to serve", "Served"][stage];
          const Icon = rejected ? XCircle : stage === 0 ? Clock : stage === 4 ? Check : ChefHat;
          return <section key={o.id} className="border-t border-border pt-5">
            <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
              <div className="min-w-0"><h3 className="text-sm font-semibold">Order #{guestOrderNumber(o)}</h3><p className="mt-1 text-xs text-muted-foreground">{new Date(o.submitted_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p></div>
              <span className={`inline-flex items-center gap-2 rounded-md px-2 py-2 text-xs font-medium ${rejected ? "bg-status-cancelled text-status-cancelled-foreground" : stage === 0 ? "bg-status-pending text-status-pending-foreground" : "bg-status-ready text-status-ready-foreground"}`}><Icon className={`size-4 shrink-0 ${stage < 4 && !rejected ? "motion-safe:animate-pulse" : ""}`} /><span className="max-w-36">{status}</span></span>
            </div>
            {!rejected && <ol className="my-5 grid grid-cols-5 gap-1" aria-label="Order progress">{[Clock, Bell, ChefHat, ConciergeBell, UtensilsCrossed].map((StepIcon, index) => <li key={index} aria-current={stage === index ? "step" : undefined} className="text-center"><div className={`mb-2 h-1 rounded-full ${index <= stage ? "bg-primary" : "bg-muted"}`} /><StepIcon className={`mx-auto size-4 ${index <= stage ? "text-primary" : "text-muted-foreground"}`} /><span className="mt-1 block text-[10px] text-muted-foreground">{["Approval", "Queued", "Preparing", "Ready", "Served"][index]}</span></li>)}</ol>}
            <p role="status" className="my-3 text-xs text-muted-foreground">{rejected ? "Your waiter can help you choose an alternative." : stage === 0 ? "Staff will confirm your order before it reaches the kitchen." : stage === 4 ? "Enjoy your meal." : o.minutesLeft > 0 ? `Estimated ready in ${o.minutesLeft} minutes` : "Your order is with the restaurant team."}</p>
            {o.status_note && <p className="mb-3 text-sm text-muted-foreground">{o.status_note}</p>}
            <div className="divide-y divide-border">{lines.map((line) => <div key={line.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 py-3 text-sm"><div className="min-w-0"><p>{line.quantity} × {line.item_name}{line.variant_name ? ` · ${line.variant_name}` : ""}</p><p className={`mt-1 text-[10px] ${line.added_by === "staff" ? "text-status-preparing-foreground" : "text-muted-foreground"}`}>{line.added_by === "staff" ? "Added by your waiter" : "Added by you"}</p></div><div className="shrink-0 text-right"><p>{money(Number(line.unit_price) * line.quantity)}</p><p className="mt-1 text-[10px] text-muted-foreground">{o.approval_status === "pending" ? "Awaiting approval" : labels[line.status] ?? line.status}</p></div></div>)}</div>
            <div className="mt-2"><BillSummary bill={o.bill_snapshot ?? calculateBill(lines.reduce((sum, l) => sum + Number(l.unit_price) * l.quantity, 0))} /></div>
          </section>;
        })}
        <Button variant="outline" className="mt-2 h-11" onClick={() => onOpenChange(false)}>Continue browsing</Button>
      </DialogContent>
    </Dialog>
  </>;
}