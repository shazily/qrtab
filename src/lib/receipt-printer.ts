import { calculateBill, type Bill } from "./billing";
import { guestOrderNumber } from "./guest-order";
export type ReceiptWidth = 58 | 80;
export type ReceiptKind = "bill" | "kitchen";
export type ReceiptItem = { item_name: string; variant_name?: string | null; quantity: number; unit_price: number | string; status?: string | null; notes?: string | null };
export type ReceiptOrder = { id: string; order_number?: string | null; created_at: string; submitted_at?: string | null; status_note?: string | null; bill_snapshot?: Bill | null; order_items?: ReceiptItem[]; fulfillment?: string | null; delivery_platform?: string | null };
export type ReceiptMeta = { restaurant: string; branch?: string; address?: string; table: string };
export function receiptItems(order: ReceiptOrder) {
  return (order.order_items ?? []).filter((item) => item.quantity > 0 && item.status !== "cancelled" && item.status !== "unavailable");
}
export function receiptBill(order: ReceiptOrder): Bill {
  return order.bill_snapshot ?? calculateBill(receiptItems(order).reduce((sum, i) => sum + Number(i.unit_price) * i.quantity, 0));
}
export const escapeReceipt = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
const amount = (n: number) => `AED ${n.toFixed(2)}`;
/** Browser print layout; driver paper size must also match. Never asserts the hardware printed. */
export function receiptHtml(order: ReceiptOrder, meta: ReceiptMeta, width: ReceiptWidth, kind: ReceiptKind): string {
  const esc = escapeReceipt;
  const bill = receiptBill(order);
  const ref = guestOrderNumber(order);
  const items = receiptItems(order).map((i) => `<tr><td dir="auto">${i.quantity} × ${esc(i.item_name)}${i.variant_name ? `<br><small>${esc(i.variant_name)}</small>` : ""}${i.notes ? `<br><small>${esc(i.notes)}</small>` : ""}</td>${kind === "bill" ? `<td class="amount">${amount(Number(i.unit_price) * i.quantity)}</td>` : ""}</tr>`).join("");
  const totals = kind === "bill" ? `<section class="totals">Subtotal <span>${amount(bill.subtotal)}</span><br>Discount <span>−${amount(bill.discount)}</span><br>Service <span>${amount(bill.service)}</span><br>Delivery <span>${amount(bill.delivery)}</span><br>${esc(bill.taxLabel)} (${bill.taxRate}%) <span>${amount(bill.tax)}</span><hr><strong>Total <span>${amount(bill.total)}</span></strong></section><p>Order bill · not proof of payment</p>` : "";
  return `<!doctype html><html><head><meta charset="utf-8"><title>${kind === "kitchen" ? "Kitchen ticket" : "Order bill"} #${esc(ref)}</title><style>@page{size:${width}mm auto;margin:0}*{box-sizing:border-box}body{width:${width}mm;margin:0;padding:3mm;font:12px Arial,sans-serif;color:#000;background:#fff;overflow-wrap:anywhere}h1{font-size:18px;margin:0}h2{font-size:18px;margin:6px 0}p{margin:6px 0}small{font-size:11px}table{width:100%;border-collapse:collapse}td{padding:6px 0;vertical-align:top;border-bottom:1px dashed #000}.amount{text-align:right;white-space:nowrap;padding-left:4px}.totals{margin-top:8px;line-height:1.6}.totals span{float:right}hr{border:0;border-top:1px dashed #000}@media print{body{print-color-adjust:exact}}</style></head><body><h1 dir="auto">${esc(meta.restaurant)}</h1>${meta.branch ? `<p dir="auto">${esc(meta.branch)}</p>` : ""}${meta.address ? `<p dir="auto">${esc(meta.address)}</p>` : ""}<h2>${kind === "kitchen" ? "Kitchen ticket" : "Order bill"} #${esc(ref)}</h2><p>Table / Station ${esc(meta.table)}${order.fulfillment ? ` · ${esc(order.fulfillment)}` : ""}${order.delivery_platform ? ` · ${esc(order.delivery_platform)}` : ""}<br>${esc(new Date(order.submitted_at ?? order.created_at).toLocaleString("en-GB", { timeZone: "Asia/Dubai" }))} (UAE)</p><table>${items}</table>${order.status_note ? `<p dir="auto"><b>Note:</b> ${esc(order.status_note)}</p>` : ""}${totals}</body></html>`;
}
/** ASCII baseline only. Arabic needs a tested printer code page or raster transport, not UTF-8 bytes. */
export function encodeEscPos(lines: string[], cut = false): Uint8Array {
  const clean = lines.map((line) => line.replace(/[\x00-\x1f\x7f]/g, " "));
  if (clean.some((line) => /[^\x20-\x7e]/.test(line))) throw new Error("This direct-print formatter supports ASCII only. Use browser printing for Arabic until a printer is configured.");
  const text = new TextEncoder().encode(`${clean.join("\n")}\n\n\n`);
  return new Uint8Array([27, 64, 27, 97, 0, ...text, ...(cut ? [29, 86, 66, 0] : [])]);
}
