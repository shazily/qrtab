/** The 14 standard allergens a restaurant can declare on a dish. The database accepts only these ids. */
export const ALLERGENS = [
  { id: "gluten", label: "Gluten", terms: ["wheat", "cereal"] },
  { id: "milk", label: "Milk/Dairy", terms: ["lactose", "cheese", "butter", "cream"] },
  { id: "eggs", label: "Eggs", terms: [] },
  { id: "peanuts", label: "Peanuts", terms: ["groundnut"] },
  { id: "tree_nuts", label: "Tree nuts", terms: ["almond", "cashew", "walnut", "pistachio", "hazelnut", "pecan"] },
  { id: "soy", label: "Soy", terms: ["soya"] },
  { id: "sesame", label: "Sesame", terms: ["tahini"] },
  { id: "fish", label: "Fish", terms: ["seafood"] },
  { id: "crustaceans", label: "Shellfish", terms: ["crustacean", "prawn", "shrimp", "crab", "lobster", "seafood"] },
  { id: "molluscs", label: "Molluscs", terms: ["squid", "calamari", "octopus", "mussel", "oyster", "clam", "seafood"] },
  { id: "mustard", label: "Mustard", terms: [] },
  { id: "celery", label: "Celery", terms: [] },
  { id: "sulphites", label: "Sulphites", terms: ["sulfite"] },
  { id: "lupin", label: "Lupin", terms: [] },
] as const;

export type AllergenId = (typeof ALLERGENS)[number]["id"];

/** Keeps only known allergens, once each, in the standard order. */
export function cleanAllergens(input: unknown): AllergenId[] {
  const wanted = new Set(Array.isArray(input) ? input.map((v) => String(v).trim().toLowerCase()) : []);
  return ALLERGENS.filter((a) => wanted.has(a.id)).map((a) => a.id);
}

export function allergenLabels(input: unknown): string[] {
  const ids = new Set<string>(cleanAllergens(input));
  return ALLERGENS.filter((a) => ids.has(a.id)).map((a) => a.label);
}

type AllergyDish = { name: string; notes?: string | null; ingredients?: string | null; allergens?: unknown };

/** True when a dish declares, or its text mentions, something the guest said they are allergic to. */
export function dishMatchesAllergy(dish: AllergyDish, allergies: string[]) {
  const declared = new Set<string>(cleanAllergens(dish.allergens));
  const hay = [dish.name, dish.notes ?? "", dish.ingredients ?? "", ...ALLERGENS.filter((a) => declared.has(a.id)).flatMap((a) => [a.id, a.label, ...a.terms])]
    .join(" ").toLowerCase().replace(/_/g, " ");
  return allergies.some((raw) => {
    const term = raw.trim().toLowerCase();
    if (term.length < 2) return false;
    return hay.includes(term) || (term.length > 3 && term.endsWith("s") && hay.includes(term.slice(0, -1)));
  });
}
