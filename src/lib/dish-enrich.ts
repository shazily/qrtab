export type DishText = { description: string; ingredients: string; preparation: string };

export const DISH_ENRICH_SCHEMA = {
  type: "object", additionalProperties: false,
  required: ["description", "ingredients", "preparation"],
  properties: { description: { type: "string" }, ingredients: { type: "string" }, preparation: { type: "string" } },
} as const;

/** AI suggestions only fill empty fields; anything the manager wrote is kept. */
export function mergeEnrichment(current: DishText, ai: Partial<DishText>): DishText {
  const pick = (k: keyof DishText) => (current[k].trim() ? current[k] : String(ai[k] ?? "").trim().slice(0, 600));
  return { description: pick("description"), ingredients: pick("ingredients"), preparation: pick("preparation") };
}
