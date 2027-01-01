import { Wheat, Milk, Egg, Nut, Bean, Fish, Shell, Flower2, Leaf, FlaskConical, Flame, CircleDot, type LucideIcon } from "lucide-react";
import { displayedAllergens, normalizeAllergenSettings } from "@/lib/menu-ai-profile";
import type { AllergenId } from "@/lib/allergens";

const icons: Record<AllergenId, LucideIcon> = { gluten: Wheat, milk: Milk, eggs: Egg, peanuts: Nut, tree_nuts: Nut, soy: Bean, sesame: CircleDot, fish: Fish, crustaceans: Shell, molluscs: Shell, mustard: Flower2, celery: Leaf, sulphites: FlaskConical, lupin: Flower2 };
type BadgeDish = { is_available?: boolean | null; is_veg?: boolean | null; is_spicy?: boolean | null; allergens?: unknown };

/** Card emphasis is configurable; full declared allergens remain in dish details for safety. */
export function DishBadges({ item, settings, detail = false, className = "" }: { item: BadgeDish; settings?: unknown; detail?: boolean; className?: string }) {
  const allergens = displayedAllergens(item.allergens, settings, detail);
  const showIcons = normalizeAllergenSettings(settings).show_icons;
  const soldOut = item.is_available === false;
  if (!soldOut && !item.is_veg && !item.is_spicy && !allergens.length) return null;
  const pill = "inline-flex items-center gap-1 rounded-md border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] font-medium leading-4 text-muted-foreground";
  return (
    <span className={`flex flex-wrap items-center gap-1 ${className}`}>
      {soldOut && <span className={pill}>Sold out</span>}
      {item.is_veg && <span className={pill}>{showIcons && <Leaf className="size-3 shrink-0" aria-hidden="true" />}Vegetarian</span>}
      {item.is_spicy && <span className={pill}>{showIcons && <Flame className="size-3 shrink-0" aria-hidden="true" />}Spicy</span>}
      {allergens.length > 0 && <span className="sr-only">Contains</span>}
      {allergens.map((a) => { const Icon = icons[a.id]; return <span key={a.id} className={pill} title={`Contains ${a.label}`}>{showIcons && <Icon className="size-3 shrink-0" aria-hidden="true" />}{a.label}</span>; })}
    </span>
  );
}
