import { money } from "@/lib/money";
import type { Bill } from "@/lib/billing";
export function BillSummary({ bill }: { bill: Bill }) {
  return <dl className="space-y-2 border-t border-border pt-3 text-sm">
    <div className="flex justify-between gap-3"><dt>Subtotal</dt><dd>{money(bill.subtotal)}</dd></div>
    {bill.discount > 0 && <div className="flex justify-between gap-3 text-primary"><dt>Discount{bill.promoCode ? ` · ${bill.promoCode}` : ""}</dt><dd>−{money(bill.discount)}</dd></div>}
    {bill.service > 0 && <div className="flex justify-between gap-3"><dt>Service charge</dt><dd>{money(bill.service)}</dd></div>}
    {bill.delivery > 0 && <div className="flex justify-between gap-3"><dt>Delivery charge</dt><dd>{money(bill.delivery)}</dd></div>}
    <div className="flex justify-between gap-3"><dt>{bill.taxLabel} ({bill.taxRate}%)</dt><dd>{money(bill.tax)}</dd></div>
    <div className="flex justify-between gap-3 border-t border-border pt-2 text-base font-bold"><dt>Final bill</dt><dd>{money(bill.total)}</dd></div>
  </dl>;
}