import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Printer } from "lucide-react";
import { getBranches } from "@/lib/staff.functions";
import { receiptHtml, type ReceiptKind, type ReceiptOrder, type ReceiptWidth } from "@/lib/receipt-printer";
import { Button } from "./ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
export function ThermalPrint({ restaurantId, branchId, order, tableNumber, onPrinted, busy }: { restaurantId: string; branchId: string; order: ReceiptOrder; tableNumber: string; onPrinted: () => void; busy: boolean }) {
  const [open, setOpen] = useState(false);
  const [width, setWidth] = useState<ReceiptWidth>(80);
  const [kind, setKind] = useState<ReceiptKind>("bill");
  const [offered, setOffered] = useState(false);
  const [error, setError] = useState("");
  const load = useServerFn(getBranches);
  const q = useQuery({ queryKey: ["receipt-meta", restaurantId], queryFn: () => load({ data: { restaurantId } }), enabled: open });
  const print = () => {
    setError("");
    const restaurant = q.data?.restaurant;
    if (!restaurant) { setError("Restaurant details are still loading. Please try again."); return; }
    const branch = q.data?.branches.find((b) => b.id === branchId);
    const popup = window.open("", "_blank", "width=400,height=650");
    if (!popup) { setError("Allow pop-ups for TableQR, then try again."); return; }
    popup.opener = null;
    popup.document.open();
    popup.document.write(receiptHtml(order, { restaurant: restaurant.name, table: tableNumber, ...(branch ? { branch: branch.name, address: branch.address ?? "" } : {}) }, width, kind));
    popup.document.close();
    popup.focus();
    popup.print();
    setOffered(true);
  };
  return <>
    <Button variant="outline" className="h-12 touch-manipulation px-4 font-bold" onClick={() => { setOpen(true); setOffered(false); setError(""); }}><Printer /> Print</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90dvh] max-w-[calc(100%-2rem)] overflow-y-auto rounded-lg sm:max-w-md">
      <DialogTitle>Print ticket</DialogTitle><DialogDescription>Choose the same paper width in your printer settings. Uses the device’s print dialog; no direct printer connection is configured.</DialogDescription>
      <label className="text-sm font-semibold" htmlFor="receipt-paper">Paper width</label><select id="receipt-paper" className="h-12 w-full rounded-md border border-input bg-background px-3" value={width} onChange={(e) => { setWidth(Number(e.target.value) as ReceiptWidth); setOffered(false); }}><option value={80}>80 mm</option><option value={58}>58 mm</option></select>
      <label className="text-sm font-semibold" htmlFor="receipt-kind">Ticket type</label><select id="receipt-kind" className="h-12 w-full rounded-md border border-input bg-background px-3" value={kind} onChange={(e) => { setKind(e.target.value as ReceiptKind); setOffered(false); }}><option value="bill">Order bill</option><option value="kitchen">Kitchen ticket — no prices</option></select>
      {q.error && <p role="alert" className="text-sm text-destructive">Could not load restaurant details.</p>}
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button className="h-12" disabled={!q.data?.restaurant} onClick={print}><Printer /> Open print dialog</Button>
      {offered && <section className="space-y-2 rounded-lg bg-muted p-3"><p className="text-sm">Did the ticket actually print? Cancelling the device dialog does not mark it printed.</p><Button className="h-12 w-full" disabled={busy} onClick={() => { onPrinted(); setOpen(false); }}>Yes, mark ticket printed</Button></section>}
      <Button variant="ghost" onClick={() => setOpen(false)}>Close</Button>
    </DialogContent></Dialog>
  </>;
}
