import { Tag, Crown, CalendarDays, Sparkles, UtensilsCrossed, Percent, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/money";
import { promoBlocker, DISCOUNT_DEALS, type BillLine, type Offer, type Promo } from "@/lib/billing";

export type LoyaltyRule = { earnPerAed: number; redeemPoints: number; redeemValue: number };
const ICONS: Record<string, typeof Tag> = { bill_discount: Percent, dish_discount: Tag, buffet: UtensilsCrossed, new_dish: Sparkles, event: CalendarDays };
const LABEL: Record<string, string> = { bill_discount: "Bill discount", dish_discount: "Dish deal", buffet: "Buffet & set deal", new_dish: "New on the menu", event: "Upcoming event" };

export function offerHeadline(o: Offer, dishName?: string) {
  if (DISCOUNT_DEALS.includes(o.deal_type ?? "")) {
    const amount = o.kind === "percent" ? `${Number(o.value)}% off` : `${money(Number(o.value))} off`;
    return o.deal_type === "dish_discount" ? `${amount} ${dishName ?? "featured dish"}${o.kind === "fixed" ? " each" : ""}` : `${amount} your bill`;
  }
  return o.deal_price ? money(Number(o.deal_price)) : LABEL[o.deal_type ?? ""] ?? "Offer";
}
function conditions(o: Offer) {
  const bits: string[] = [];
  if (Number(o.min_order) > 0) bits.push(`Min. order ${money(Number(o.min_order))}`);
  if (o.expires_at) bits.push(`Until ${new Date(o.expires_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`);
  return bits.join(" · ");
}
export const asPromo = (o: Offer): Promo => ({ code: o.code, kind: o.kind, value: Number(o.value), deal_type: o.deal_type, target_item_id: o.target_item_id, min_order: Number(o.min_order) });

/** Best everyone-offer the current cart already qualifies for, else the closest one to unlock. */
export function bestCartOffer(offers: Offer[], lines: BillLine[]) {
  const usable = offers.filter((o) => o.audience === "all" && DISCOUNT_DEALS.includes(o.deal_type ?? ""));
  const ready = usable.filter((o) => !promoBlocker(asPromo(o), lines));
  if (ready.length) return { offer: ready[0], blocker: null as string | null };
  const next = usable[0];
  return next ? { offer: next, blocker: promoBlocker(asPromo(next), lines) } : null;
}

export function GuestPromos({ offers, lines, applied, applying, onApply, dishName, loyalty, guest }: {
  offers: Offer[]; lines: BillLine[]; applied: string | null; applying: boolean; onApply: (code: string) => void;
  dishName: (id?: string | null) => string | undefined; loyalty: LoyaltyRule; guest: { points: number; visits: number } | null;
}) {
  const everyone = offers.filter((o) => o.audience === "all");
  const members = offers.filter((o) => o.audience === "loyalty");
  const card = (o: Offer) => {
    const Icon = ICONS[o.deal_type ?? ""] ?? Tag;
    const discount = DISCOUNT_DEALS.includes(o.deal_type ?? "");
    const blocker = discount && o.audience === "all" ? promoBlocker(asPromo(o), lines) : null;
    const isApplied = applied === o.code && !!o.code;
    const cond = conditions(o);
    return (
      <li key={o.id} className="rounded-2xl border border-border bg-card p-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary/10 text-primary"><Icon className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">{LABEL[o.deal_type ?? ""]}</p>
            <p className="font-editorial text-lg leading-tight">{o.title}</p>
            <p className="mt-0.5 text-sm font-semibold text-primary">{offerHeadline(o, dishName(o.target_item_id))}</p>
            {o.description && <p className="mt-1 text-sm text-muted-foreground">{o.description}</p>}
            {cond && <p className="mt-1 text-xs text-muted-foreground">{cond}</p>}
            {o.audience === "loyalty" && <p className="mt-1 text-xs font-medium text-foreground">Unlocks at {o.points_required} points</p>}
          </div>
        </div>
        {discount && o.audience === "all" && (
          isApplied
            ? <p className="mt-3 flex items-center gap-1.5 text-sm font-semibold text-primary"><Check className="size-4" /> Applied to your order</p>
            : blocker
              ? <p className="mt-3 text-sm text-muted-foreground">{lines.length ? blocker : "Add dishes to use this offer"}</p>
              : <Button className="mt-3 h-11 w-full" disabled={applying} onClick={() => onApply(o.code)}>Apply to my order</Button>
        )}
      </li>
    );
  };
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 text-sm font-semibold">Offers for everyone</h3>
        {everyone.length ? <ul className="space-y-3">{everyone.map(card)}</ul> : <p className="text-sm text-muted-foreground">No offers running right now.</p>}
      </section>
      <section className="rounded-2xl bg-muted p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold"><Crown className="size-4 text-primary" /> Rewards club</h3>
        <p className="mt-1 text-sm text-muted-foreground">Earn {loyalty.earnPerAed} point{loyalty.earnPerAed === 1 ? "" : "s"} per AED spent · {loyalty.redeemPoints} points = {money(loyalty.redeemValue)} off.</p>
        {guest
          ? <p className="mt-3 text-2xl font-semibold">{guest.points} <span className="text-sm font-normal text-muted-foreground">points · {guest.visits} visit(s)</span></p>
          : <p className="mt-3 text-sm">Already a member? Ask your waiter to check your points. Phone sign-up is opening soon.</p>}
        {members.length > 0 && <ul className="mt-3 space-y-3">{members.map(card)}</ul>}
      </section>
    </div>
  );
}
