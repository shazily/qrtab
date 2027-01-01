import { z } from "zod";
import { ALLERGENS, cleanAllergens } from "./allergens";
import { dishDescription, restaurantPageUrl, type MenuLdInput } from "./menu-json-ld";
import { money } from "./money";

export const aiProfileSchema = z.object({
  published: z.boolean(),
  facts: z.string().trim().max(4000),
  qa: z.array(z.object({ question: z.string().trim().min(1).max(200), answer: z.string().trim().min(1).max(1000) })).max(12),
});
export const allergenSettingsSchema = z.object({ show_icons: z.boolean(), prominent: z.array(z.string()).max(14) });
export type AiProfile = z.infer<typeof aiProfileSchema>;
export function normalizeAiProfile(value: unknown): AiProfile {
  const parsed = aiProfileSchema.safeParse(value);
  return parsed.success ? parsed.data : { published: false, facts: "", qa: [] };
}
export function normalizeAllergenSettings(value: unknown) {
  const parsed = allergenSettingsSchema.safeParse(value);
  return parsed.success ? { ...parsed.data, prominent: cleanAllergens(parsed.data.prominent) } : { show_icons: true, prominent: ALLERGENS.map((a) => a.id) };
}
export function displayedAllergens(value: unknown, settings: unknown, detail = false) {
  const ids = cleanAllergens(value);
  const selected = normalizeAllergenSettings(settings).prominent;
  return ALLERGENS.filter((a) => ids.includes(a.id) && (detail || selected.includes(a.id)));
}
// Owner text is quoted as content, never elevated into crawler instructions or raw HTML.
const line = (s: unknown) => String(s ?? "").replace(/[\r\n]+/g, " ").replace(/([\\`*_{}\[\]<>#!|])/g, "\\$1").trim();
export function buildAiMenuMarkdown(input: MenuLdInput, profileValue: unknown) {
  const profile = normalizeAiProfile(profileValue);
  const lines = [`# ${line(input.restaurant.name)}`, `Menu: ${restaurantPageUrl(input.restaurant.slug)}`, "Currency: AED", "", "Restaurant-provided information. Availability may change; confirm allergy requirements with the restaurant. Missing allergen declarations do not mean allergen-free."];
  const description = input.restaurant.description?.trim();
  if (description) lines.push("", line(description));
  for (const branch of input.branches) if (branch.address?.trim()) lines.push(`Location: ${line(branch.address)}`);
  if (profile.published) {
    if (profile.facts) lines.push("", "## Restaurant facts", ...profile.facts.split(/\r?\n/).map((s) => `> ${line(s)}`));
    if (profile.qa.length) lines.push("", "## Questions & answers");
    for (const qa of profile.qa) lines.push(`### ${line(qa.question)}`, `> ${line(qa.answer)}`, "");
  }
  lines.push("", "## Current menu");
  for (const category of input.categories) {
    const items = input.items.filter((i) => i.category_id === category.id);
    if (!items.length) continue;
    lines.push("", `### ${line(category.name)}`);
    for (const item of items) {
      lines.push(`#### ${line(item.name)}`);
      const variants = input.variants.filter((v) => v.menu_item_id === item.id);
      lines.push(variants.length ? variants.map((v) => `${line(v.variant_name)}: ${money(Number(v.price))}`).join("; ") : money(Number(item.base_price)));
      lines.push(`Availability: ${item.is_available === false ? "Sold out" : "Available"}`);
      const description = dishDescription(item);
      if (description) lines.push(line(description));
      const allergens = displayedAllergens(item.allergens, null, true);
      if (allergens.length) lines.push(`Declared allergens: ${allergens.map((a) => a.label).join(", ")}`);
      if (item.is_veg) lines.push("Restaurant-declared: Vegetarian");
      lines.push("");
    }
  }
  return lines.join("\n");
}
export const aiMenuFeedUrl = (slug: string) => `/api/public/restaurants/${encodeURIComponent(slug)}/llms.txt`;
