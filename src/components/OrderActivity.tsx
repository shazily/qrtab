import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { History, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { getOrderActivity } from "@/lib/staff.functions";
import { orderNumber } from "@/components/floor";

const label = (s: string) => s.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());

export function OrderActivity({ restaurantId, orderId, tableNumber }: { restaurantId: string; orderId: string; tableNumber: string }) {
  const [open, setOpen] = useState(false);
  const load = useServerFn(getOrderActivity);
  const q = useQuery({
    queryKey: ["order-activity", orderId],
    queryFn: () => load({ data: { restaurantId, orderId } }),
    enabled: open,
    refetchInterval: open ? 5000 : false,
  });
  return (
    <>
      <Button variant="outline" className="h-12 touch-manipulation select-none px-4 text-sm font-bold" onClick={() => setOpen(true)}>
        <History /> Activity
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Order #{orderNumber(orderId)} · Table {tableNumber}</DialogTitle>
          </DialogHeader>
          {q.isLoading && <p className="text-sm text-muted-foreground">Loading activity…</p>}
          {q.isError && <p className="text-sm text-destructive">Activity could not be loaded.</p>}
          {q.data?.length === 0 && <p className="text-sm text-muted-foreground">No changes recorded yet.</p>}
          <ol className="relative ml-3 space-y-5 border-l-2 border-border pl-5">
            {q.data?.map((e) => (
              <li key={e.id} className="relative">
                <span className="absolute -left-[1.72rem] top-1 h-3 w-3 rounded-full bg-primary ring-4 ring-background" />
                <p className="font-bold">{label(e.status)}</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <UserRound className="h-3.5 w-3.5" /> {e.actor ?? "Guest / system"} · {new Date(e.createdAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}
                </p>
                {e.note && <p className="mt-1 text-sm">{e.note}</p>}
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>
    </>
  );
}
