export const DELIVERY_PLATFORMS = [
  { id: "talabat", name: "Talabat", initials: "t", tone: "channel-talabat" },
  { id: "deliveroo", name: "Deliveroo", initials: "D", tone: "channel-deliveroo" },
  { id: "careem", name: "Careem Food", initials: "C", tone: "channel-careem" },
  { id: "noon", name: "Noon Food", initials: "n", tone: "channel-noon" },
  { id: "keeta", name: "Keeta", initials: "K", tone: "channel-keeta" },
  { id: "direct", name: "Direct delivery", initials: "QR", tone: "channel-direct" },
] as const;
export const FULFILLMENT = { dine_in: "Dine in", takeaway: "Takeaway", delivery: "Delivery" } as const;
export type Fulfillment = keyof typeof FULFILLMENT;
export type DeliveryPlatform = (typeof DELIVERY_PLATFORMS)[number]["id"];

type ChannelOrder = { fulfillment_type?: string; delivery_platform?: string | null; approval_status?: string; order_items?: { quantity: number; unit_price: number | string; status?: string }[] };
export function channelSummary(orders: ChannelOrder[]) {
  const groups = [
    ...Object.entries(FULFILLMENT).map(([id, name]) => ({ id, name, kind: "fulfillment" })),
    ...DELIVERY_PLATFORMS.map(({ id, name }) => ({ id, name, kind: "platform" })),
  ];
  return groups.map((group) => {
    const rows = orders.filter((o) => group.kind === "fulfillment" ? (o.fulfillment_type ?? "dine_in") === group.id : o.delivery_platform === group.id);
    const cancelled = rows.filter((o) => ["cancelled", "unavailable"].includes(o.approval_status ?? ""));
    const accepted = rows.filter((o) => o.approval_status === "accepted");
    const revenue = accepted.reduce((sum, o) => sum + (o.order_items ?? []).filter((i) => !["cancelled", "unavailable"].includes(i.status ?? "")).reduce((t, i) => t + Number(i.unit_price) * i.quantity, 0), 0);
    return { ...group, orders: rows.length, accepted: accepted.length, cancelled: cancelled.length, revenue, aov: accepted.length ? revenue / accepted.length : 0, cancelRate: rows.length ? cancelled.length / rows.length * 100 : 0 };
  });
}