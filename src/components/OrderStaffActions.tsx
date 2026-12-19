import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { RotateCcw, Ban } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useMyAccess } from "@/components/useMyAccess";
import { useOrderConfirmation } from "@/components/OrderConfirmation";
import { OrderActivity } from "@/components/OrderActivity";
import { markOrderPrinted, setOrderStatus, decideOrder } from "@/lib/staff.functions";
import { orderNumber, type Any } from "@/components/floor";
import { ThermalPrint } from "./ThermalPrint";

type Status = "queued" | "preparing" | "ready" | "served" | "cancelled";
const OPTIONS: { value: Status; label: string }[] = [
  { value: "queued", label: "Queued" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "served", label: "Served" },
  { value: "cancelled", label: "Cancelled" },
];

export function OrderStaffActions({
  restaurantId,
  branchId,
  order,
  tableNumber,
  current,
}: {
  restaurantId: string;
  branchId: string;
  order: Any;
  tableNumber: string;
  current?: string | undefined;
}) {
  const access = useMyAccess(restaurantId);
  const canChange = access.isManager || access.roles?.some((role) => role === "waiter" || role === "cashier") === true;
  const qc = useQueryClient();
  const { confirm, dialog } = useOrderConfirmation();
  const restore = useServerFn(decideOrder);
  const setStatus = useServerFn(setOrderStatus);
  const markPrinted = useServerFn(markOrderPrinted);
  const refresh = () => { qc.invalidateQueries({ queryKey: ["order-history", restaurantId] }); qc.invalidateQueries({ queryKey: ["staff-action-log", restaurantId] }); return qc.invalidateQueries({ queryKey: ["floor", branchId] }); };
  const statusMutation = useMutation({
    mutationFn: (status: Status) => setStatus({ data: { restaurantId, orderId: order.id, status } }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["order-activity", order.id] }); },
  });
  const restoreMutation = useMutation({
    mutationFn: () => restore({ data: { restaurantId, orderId: order.id, decision: "restored", note: "Restored for waiter approval" } }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["order-activity", order.id] }); },
  });
  const printMutation = useMutation({
    mutationFn: () => markPrinted({ data: { restaurantId, orderId: order.id } }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["order-activity", order.id] }); },
  });

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      {canChange && (current === "cancelled" ? <Button variant="outline" className="h-12" onClick={() => confirm({ title: `Restore order #${orderNumber(order.id)}?`, description: "Return this order to Needs approval. It will not reach the kitchen until approved again.", run: () => restoreMutation.mutateAsync() })}><RotateCcw /> Bring order back</Button> : <>
      <label className="flex w-full min-w-0 items-center gap-2 text-xs font-bold text-muted-foreground">
        Status
        <select
          aria-label="Change order status"
          className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm font-semibold text-foreground"
          value={current && OPTIONS.some((o) => o.value === current) ? current : ""}
          disabled={statusMutation.isPending}
          onChange={(e) => {
            const value = e.target.value as Status;
            if (value) confirm({ title: `${value === "cancelled" ? "Cancel" : "Change"} order #${orderNumber(order.id)}?`, description: value === "cancelled" ? "The order will be removed from the kitchen and this decision will be logged." : `Set this order to ${value}. This action will be logged with your name and time.`, destructive: value === "cancelled", run: () => statusMutation.mutateAsync(value) });
          }}
        >
          <option value="" disabled>Change status…</option>
          {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <Button variant="destructive" className="h-12" onClick={() => confirm({ title: `Cancel order #${orderNumber(order.id)}?`, description: "Stop this order and notify the kitchen if already approved.", destructive: true, run: () => statusMutation.mutateAsync("cancelled") })}><Ban /> Cancel order</Button>
      </>)}
      <ThermalPrint restaurantId={restaurantId} branchId={branchId} order={order} tableNumber={tableNumber} onPrinted={() => printMutation.mutate()} busy={printMutation.isPending} />
      <OrderActivity restaurantId={restaurantId} orderId={order.id} tableNumber={tableNumber} />
      {dialog}
      {printMutation.isError && <p role="alert" className="w-full text-xs text-destructive">Could not save print confirmation. Please try again.</p>}
      {statusMutation.isError && <p className="w-full text-xs text-destructive">Status could not be changed.</p>}
    </div>
  );
}
