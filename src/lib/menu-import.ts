// Client-safe schema + normalisation for AI menu extraction.
export type ImportedVariant = { name: string; price: number | null };
export type ImportedItem = {
  name: string; description: string | null; price: number | null;
  variants: ImportedVariant[]; is_veg: boolean; is_spicy: boolean;
  needs_review: boolean; review_reason: string | null;
};
export type ImportedCategory = { name: string; items: ImportedItem[] };
export type ImportedMenu = {
  restaurant_name: string | null; cuisine: string[]; currency: string; categories: ImportedCategory[];
  warnings: string[];
};

const variant = { type: "object", additionalProperties: false, required: ["name", "price_text"],
  properties: { name: { type: "string" }, price_text: { type: ["string", "null"] } } };
const item = { type: "object", additionalProperties: false,
  required: ["name", "description", "price_text", "variants", "is_veg", "is_spicy", "uncertain"],
  properties: { name: { type: "string" }, description: { type: ["string", "null"] }, price_text: { type: ["string", "null"] },
    variants: { type: "array", items: variant }, is_veg: { type: "boolean" }, is_spicy: { type: "boolean" }, uncertain: { type: "boolean" } } };
export const MENU_EXTRACTION_SCHEMA = {
  type: "object", additionalProperties: false, required: ["restaurant_name", "cuisine", "currency", "categories", "warnings"],
  properties: {
    restaurant_name: { type: ["string", "null"] }, cuisine: { type: "array", items: { type: "string" } }, currency: { type: ["string", "null"] },
    warnings: { type: "array", items: { type: "string" } },
    categories: { type: "array", items: { type: "object", additionalProperties: false, required: ["name", "items"],
      properties: { name: { type: "string" }, items: { type: "array", items: item } } } },
  },
} as const;

type RawItem = { name?: string; description?: string | null; price_text?: string | null; variants?: { name?: string; price_text?: string | null }[]; is_veg?: boolean; is_spicy?: boolean; uncertain?: boolean };
type RawMenu = { restaurant_name?: string | null; cuisine?: string[]; currency?: string | null; warnings?: string[]; categories?: { name?: string; items?: RawItem[] }[] };

/** "AED 25", "25/-", "25.50 Dhs", "1,250" -> number; "M.P." / "" -> null. */
export function parsePrice(text: string | null | undefined): number | null {
  if (!text) return null;
  // A slash-separated price list is not one price; require explicit variants.
  if (/\d\s*\/\s*\d/.test(text)) return null;
  const m = text.replace(/,(?=\d{3}\b)/g, "").match(/\d+(?:\.\d{1,3})?/);
  if (!m) return null;
  const n = Number(m[0]);
  return Number.isFinite(n) && n > 0 && n < 100000 ? Math.round(n * 100) / 100 : null;
}

const clean = (s: string | null | undefined, max = 120) => (s ?? "").replace(/\s+/g, " ").trim().slice(0, max);
const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]+/g, "");

export function normalizeMenu(raw: RawMenu): ImportedMenu {
  const cats = new Map<string, ImportedCategory>();
  for (const c of raw.categories ?? []) {
    const name = clean(c.name, 60) || "Menu";
    const k = key(name) || "menu";
    const cat = cats.get(k) ?? { name, items: [] };
    cats.set(k, cat);
    for (const it of c.items ?? []) {
      const iname = clean(it.name);
      if (!iname) continue;
      const variants = (it.variants ?? []).map((v) => ({ name: clean(v.name, 40), price: parsePrice(v.price_text) })).filter((v) => v.name);
      const price = parsePrice(it.price_text) ?? (variants.length ? Math.min(...variants.map((v) => v.price ?? Infinity)) : null);
      const finalPrice = price === Infinity ? null : price;
      const multiplePrices = !!it.price_text && /\d\s*\/\s*\d/.test(it.price_text);
      const reasons = [multiplePrices && !variants.length && `check price options: ${clean(it.price_text, 60)}`, finalPrice == null && "price missing", variants.some((v) => v.price == null) && "variant price missing", it.uncertain && "hard to read"].filter(Boolean) as string[];
      // Preserve every printed row, even when a template repeats names and prices.
      cat.items.push({ name: iname, description: clean(it.description, 300) || null, price: finalPrice, variants,
        is_veg: !!it.is_veg, is_spicy: !!it.is_spicy, needs_review: reasons.length > 0, review_reason: reasons.join(", ") || null });
    }
  }
  return {
    restaurant_name: clean(raw.restaurant_name, 80) || null,
    cuisine: [...new Set((raw.cuisine ?? []).map((c) => clean(c, 30)).filter(Boolean))].slice(0, 3),
    currency: (clean(raw.currency, 3).toUpperCase() || "AED"),
    categories: [...cats.values()].filter((c) => c.items.length),
    warnings: (raw.warnings ?? []).map((w) => clean(w, 200)).filter(Boolean).slice(0, 10),
  };
}

export const MAX_IMPORT_FILES = 8;
export const MAX_IMPORT_BYTES = 6 * 1024 * 1024; // per file, after client compression
export const IMPORT_MIME = ["image/jpeg", "image/png", "image/webp", "application/pdf"] as const;

/** Accept phone photos too: they may report HEIC, "image/jpg" or no type at all. */
export const MENU_FILE_ACCEPT = "image/*,application/pdf,.heic,.heif";
export function isSupportedMenuFile(file: { name: string; type: string }): boolean {
  if (file.type === "application/pdf" || file.type.startsWith("image/")) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ["jpg", "jpeg", "png", "webp", "heic", "heif", "pdf"].includes(ext);
}

/** Why a scan did not produce a menu. Every kind leaves typing the menu by hand available. */
export type MenuScanFailureKind = "busy" | "temporary" | "files" | "unavailable" | "limit";
export type MenuScanFailure = { kind: MenuScanFailureKind; message: string; retryAfterSeconds: number | null };
/** Retrying the same upload can help only for these kinds; the others need different files, time or setup. */
export function canRetryScan(kind: MenuScanFailureKind): boolean {
  return kind === "busy" || kind === "temporary";
}
