import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { OrderActivity } from "@/components/OrderActivity";
import { markOrderPrinted, setOrderStatus } from "@/lib/staff.functions";
import { money, orderNumber, type Any } from "@/components/floor";

type Status = "queued" | "preparing" | "ready" | "served" | "cancelled";
const OPTIONS: { value: Status; label: string }[] = [
  { value: "queued", label: "Queued" },
  { value: "preparing", label: "Preparing" },
  { value: "ready", label: "Ready" },
  { value: "served", label: "Served" },
  { value: "cancelled", label: "Cancelled" },
];

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

function printTicket(order: Any, tableNumber: string) {
  const items = ((order.order_items ?? []) as Any[])
    .map(
      (i) =>
        `<tr><td>${i.quantity} × ${esc(i.item_name)}${i.variant_name ? ` (${esc(i.variant_name)})` : ""}</td><td style="text-align:right">${money(Number(i.unit_price) * i.quantity)}</td></tr>`,
    )
    .join("");
  const total = ((order.order_items ?? []) as Any[]).reduce((t, i) => t + Number(i.unit_price) * i.quantity, 0);
  const w = window.open("", "_blank", "width=380,height=600");
  if (!w) return;
  w.document.write(`<html><head><title>Order #${orderNumber(order.id)}</title><style>body{font-family:monospace;padding:12px;font-size:14px}table{width:100%;border-collapse:collapse}td{padding:4px 0;border-bottom:1px dashed #999}</style></head><body>
<h2 style="margin:0">Table ${esc(tableNumber)}</h2><p>Order #${orderNumber(order.id)}<br/>${new Date(order.submitted_at ?? order.created_at).toLocaleString()}</p>
<table>${items}</table><p style="text-align:right"><b>Total ${money(total)}</b></p>${order.status_note ? `<p>Note: ${esc(order.status_note)}</p>` : ""}
<script>window.onload=function(){window.print();setTimeout(function(){window.close()},300)}</script></body></html>`);
  w.document.close();
}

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
  const qc = useQueryClient();
  const setStatus = useServerFn(setOrderStatus);
  const markPrinted = useServerFn(markOrderPrinted);
  const refresh = () => qc.invalidateQueries({ queryKey: ["floor", branchId] });
  const statusMutation = useMutation({
    mutationFn: (status: Status) => setStatus({ data: { restaurantId, orderId: order.id, status } }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["order-activity", order.id] }); },
  });
  const printMutation = useMutation({
    mutationFn: () => markPrinted({ data: { restaurantId, orderId: order.id } }),
    onSuccess: () => { refresh(); qc.invalidateQueries({ queryKey: ["order-activity", order.id] }); },
  });

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <label className="flex min-w-0 flex-1 items-center gap-2 text-xs font-bold text-muted-foreground">
        Status
        <select
          aria-label="Change order status"
          className="h-12 min-w-0 flex-1 rounded-md border border-input bg-background px-3 text-sm font-semibold text-foreground"
          value={current && OPTIONS.some((o) => o.value === current) ? current : ""}
          disabled={statusMutation.isPending}
          onChange={(e) => {
            const value = e.target.value as Status;
            if (value === "cancelled" && !window.confirm("Cancel this order?")) return;
            if (value) statusMutation.mutate(value);
          }}
        >
          <option value="" disabled>Change status…</option>
          {OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <Button
        variant="outline"
        className="h-12 touch-manipulation select-none px-4 text-sm font-bold"
        onClick={() => { printTicket(order, tableNumber); printMutation.mutate(); }}
      >
        <Printer /> Print
      </Button>
      <OrderActivity restaurantId={restaurantId} orderId={order.id} tableNumber={tableNumber} />
      {statusMutation.isError && <p className="w-full text-xs text-destructive">Status could not be changed.</p>}
    </div>
  );
}
