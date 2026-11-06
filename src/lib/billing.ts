import { z } from "zod";

export const billingSchema = z.object({ country: z.enum(["AE", "OTHER"]).default("AE"), tax_label: z.string().trim().min(1).max(30).default("VAT"), tax_rate: z.number().min(0).max(100).default(5), service_rate: z.number().min(0).max(100).default(0), delivery_charge: z.number().min(0).max(10000).default(0) }).refine(v => v.country !== "AE" || v.tax_rate === 5, "UAE VAT must be 5%");
export type BillingSettings = z.infer<typeof billingSchema>;
export type Promo = { code: string; kind: "percent" | "fixed"; value: number };
export const defaultBilling: BillingSettings = { country: "AE", tax_label: "VAT", tax_rate: 5, service_rate: 0, delivery_charge: 0 };
const rounded = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
export function calculateBill(subtotal: number, settings: BillingSettings = defaultBilling, promo: Promo | null = null, fulfillment = "dine_in") {
  subtotal = rounded(Math.max(0, subtotal));
  const discount = rounded(Math.min(subtotal, promo ? promo.kind === "percent" ? subtotal * promo.value / 100 : promo.value : 0));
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