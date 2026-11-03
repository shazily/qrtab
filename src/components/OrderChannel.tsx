import { Bike, ShoppingBag, UtensilsCrossed } from "lucide-react";
import { DELIVERY_PLATFORMS, FULFILLMENT, type Fulfillment } from "@/lib/order-channels";
import { cn } from "@/lib/utils";

export function PlatformAvatar({ platform }: { platform?: string | null }) {
  const channel = DELIVERY_PLATFORMS.find((p) => p.id === platform);
  return <span aria-label={channel?.name ?? "TableQR"} title={channel?.name ?? "TableQR"} className={cn("grid size-11 shrink-0 place-items-center rounded-full text-xl font-black", channel?.tone ?? "channel-direct")}>{channel?.initials ?? "QR"}</span>;
}
export function OrderChannel({ fulfillment = "dine_in", platform }: { fulfillment?: string; platform?: string | null }) {
  const type: Fulfillment = fulfillment in FULFILLMENT ? fulfillment as Fulfillment : "dine_in";
  const Icon = type === "delivery" ? Bike : type === "takeaway" ? ShoppingBag : UtensilsCrossed;
  return <div className="flex flex-wrap items-center gap-2"><span className={cn("inline-flex min-h-10 items-center gap-2 rounded-md px-3 py-2 text-sm font-black uppercase", `fulfillment-${type}`)}><Icon className="size-5" />{FULFILLMENT[type]}</span>{platform && <span className="font-bold text-card-foreground">{DELIVERY_PLATFORMS.find((p) => p.id === platform)?.name}</span>}</div>;
}