import { z } from "zod";

export const billingSchema = z.object({ country: z.enum(["AE", "OTHER"]).default("AE"), tax_label: z.string().trim().min(1).max(30).default("VAT"), tax_rate: z.number().min(0).max(100).default(5), service_rate: z.number().min(0).max(100).default(0), delivery_charge: z.number().min(0).max(10000).default(0) }).refine(v => v.country !== "AE" || v.tax_rate === 5, "UAE VAT must be 5%");
export type BillingSettings = z.infer<typeof billingSchema>;
export type Promo = { code: string; kind: "percent" | "fixed"; value: number; deal_type?: string | undefined; target_item_id?: string | null | undefined; min_order?: number | undefined };
export type BillLine = { menu_item_id?: string | null; unit_price: number | string; quantity: number };
export const DISCOUNT_DEALS = ["bill_discount", "dish_discount"];
export type Offer = Promo & { id: string; title: string; description: string | null; audience: "all" | "code" | "loyalty"; starts_at: string | null; expires_at: string | null; deal_price: number | null; points_required: number | null; active: boolean };
/** Live = active and inside its date window. */
export function offerIsLive(o: Pick<Offer, "active" | "starts_at" | "expires_at">, now = new Date()) {
  return o.active && (!o.starts_at || new Date(o.starts_at) <= now) && (!o.expires_at || new Date(o.expires_at) > now);
}
/** Why a discount offer cannot apply to these lines yet, or null when it can. */
export function promoBlocker(promo: Promo, lines: BillLine[]): string | null {
  const subtotal = lines.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0);
  if (promo.min_order && subtotal < promo.min_order) return `Add AED ${rounded(promo.min_order - subtotal).toFixed(2)} more to unlock`;
  if (promo.deal_type === "dish_discount" && !lines.some(l => l.menu_item_id === promo.target_item_id)) return "Add the featured dish to unlock";
  return null;
}
export function promoDiscount(promo: Promo | null, lines: BillLine[], subtotal: number) {
  if (!promo || promoBlocker(promo, lines)) return 0;
  if (promo.deal_type === "dish_discount") {
    const hit = lines.filter(l => l.menu_item_id === promo.target_item_id);
    const base = hit.reduce((s, l) => s + Number(l.unit_price) * l.quantity, 0), qty = hit.reduce((s, l) => s + l.quantity, 0);
    return rounded(Math.min(base, promo.kind === "percent" ? base * promo.value / 100 : promo.value * qty));
  }
  return rounded(Math.min(subtotal, promo.kind === "percent" ? subtotal * promo.value / 100 : promo.value));
}
export const defaultBilling: BillingSettings = { country: "AE", tax_label: "VAT", tax_rate: 5, service_rate: 0, delivery_charge: 0 };
function rounded(v: number) { return Math.round((v + Number.EPSILON) * 100) / 100; }
export function calculateBill(subtotal: number, settings: BillingSettings = defaultBilling, promo: Promo | null = null, fulfillment = "dine_in", lines?: BillLine[]) {
  subtotal = rounded(Math.max(0, subtotal));
  const discount = promoDiscount(promo, lines ?? [{ unit_price: subtotal, quantity: 1 }], subtotal);
  const service = rounded((subtotal - discount) * settings.service_rate / 100);
  const delivery = fulfillment === "delivery" ? rounded(settings.delivery_charge) : 0;
  const taxRate = settings.country === "AE" ? 5 : settings.tax_rate;
  const tax = rounded((subtotal - discount + service + delivery) * taxRate / 100);
  return { subtotal, discount, service, delivery, tax, taxRate, taxLabel: settings.country === "AE" ? "VAT" : settings.tax_label, total: rounded(subtotal - discount + service + delivery + tax), promoCode: promo?.code ?? null };
}
export type Bill = ReturnType<typeof calculateBill>;
export function combinedBills(bills: Bill[]): Bill {
  return { ...calculateBill(0), ...Object.fromEntries(["subtotal", "discount", "service", "delivery", "tax", "total"].map(k => [k, rounded(bills.reduce((s, b) => s + Number(b[k as keyof Bill] ?? 0), 0))])) };
}