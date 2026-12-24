import { allergenLabels } from "@/lib/allergens";

type BadgeDish = { is_available?: boolean | null; is_veg?: boolean | null; is_spicy?: boolean | null; allergens?: unknown };

/** Dietary and allergen pills shared by menu browsing and table ordering. */
export function DishBadges({ item, className = "" }: { item: BadgeDish; className?: string }) {
  const allergens = allergenLabels(item.allergens);
  const soldOut = item.is_available === false;
  if (!soldOut && !item.is_veg && !item.is_spicy && allergens.length === 0) return null;
  const pill = "rounded-md px-1.5 py-0.5 text-[11px] font-semibold leading-4";
  return (
    <span className={`flex flex-wrap items-center gap-1 ${className}`}>
      {soldOut && <span className={`${pill} border border-border bg-background text-muted-foreground`}>Sold out</span>}
      {item.is_veg && <span className={`${pill} bg-success/15 text-success`}>Vegetarian</span>}
      {item.is_spicy && <span className={`${pill} bg-muted text-foreground`}>Spicy</span>}
      {allergens.length > 0 && <span className="sr-only">Contains</span>}
      {allergens.map((label) => <span key={label} className={`${pill} bg-destructive text-destructive-foreground`}>{label}</span>)}
    </span>
  );
}
