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
/** "empty" = the part was read but holds no dishes (a cover or photo page); it is not an error when other parts succeed. */
/** "dense" = one page holds more than a single scan can return; the setup screen cuts it into smaller regions and scans each. */
export type MenuScanFailureKind = "busy" | "temporary" | "files" | "unavailable" | "limit" | "empty" | "dense";
export type MenuScanFailure = { kind: MenuScanFailureKind; message: string; retryAfterSeconds: number | null };
/** Retrying the same upload can help only for these kinds; the others need different files, time or setup. */
export function canRetryScan(kind: MenuScanFailureKind): boolean {
  return kind === "busy" || kind === "temporary";
}

/** A scan is sent in small parts so one bad page never loses the rest. */
export const MAX_SCAN_BATCHES = 20;
export const PDF_PAGES_PER_BATCH = 2;

/** Split a PDF into 1-based inclusive page ranges, growing each part only when the PDF would exceed the part budget. */
export function planPdfBatches(pageCount: number, maxBatches: number, perBatch = PDF_PAGES_PER_BATCH): [number, number][] {
  if (!Number.isInteger(pageCount) || pageCount < 1) return [];
  const size = Math.max(1, perBatch, Math.ceil(pageCount / Math.max(1, maxBatches)));
  const ranges: [number, number][] = [];
  for (let start = 1; start <= pageCount; start += size) ranges.push([start, Math.min(pageCount, start + size - 1)]);
  return ranges;
}

/** After these failures every further part would fail the same way, so the rest wait for a retry instead of spending free scans. */
export function stopsScanQueue(kind: MenuScanFailureKind): boolean {
  return kind === "busy" || kind === "limit" || kind === "unavailable";
}

/** Upper bound on parts after dense pages are cut into regions; keeps one upload well inside the hourly free-scan limit. */
export const MAX_SCAN_PARTS = 40;
/** A page region is halved at most this many times (up to four regions per page). */
export const MAX_REGION_DEPTH = 2;
/** The scanner files rows that start a region without a heading under this name; merging joins them to the category before. */
export const CONTINUED_CATEGORY = "Continued";

/** How much print crosses each line of an RGBA image: one value per row (byRow) or per column. Blank gaps score near zero. */
export function lineEnergy(rgba: ArrayLike<number>, width: number, height: number, byRow: boolean): number[] {
  const lum = (x: number, y: number) => { const o = (y * width + x) * 4; return (rgba[o] ?? 0) * 0.3 + (rgba[o + 1] ?? 0) * 0.59 + (rgba[o + 2] ?? 0) * 0.11; };
  const lines = byRow ? height : width, span = byRow ? width : height;
  const out: number[] = [];
  for (let l = 0; l < lines; l++) {
    let e = 0;
    for (let i = 1; i < span; i++) e += byRow ? Math.abs(lum(i, l) - lum(i - 1, l)) : Math.abs(lum(l, i) - lum(l, i - 1));
    out.push(e);
  }
  return out;
}

/** Where to cut a dense page in two: the emptiest line near the middle, so the cut falls between rows instead of through one. */
export function quietestCut(energy: number[], window = 0.15): number {
  const n = energy.length, mid = Math.floor(n / 2);
  if (n < 8) return mid;
  const lo = Math.max(1, Math.floor(n * (0.5 - window))), hi = Math.min(n - 2, Math.ceil(n * (0.5 + window)));
  let best = mid, bestScore = Infinity;
  for (let i = lo; i <= hi; i++) {
    const score = (energy[i - 1] ?? 0) + (energy[i] ?? 0) + (energy[i + 1] ?? 0);
    if (score < bestScore || (score === bestScore && Math.abs(i - mid) < Math.abs(best - mid))) { best = i; bestScore = score; }
  }
  return best;
}

/** Join menus read from separate parts in order; a category continued on a later part joins the earlier one. Rows are never dropped or deduplicated. */
export function mergeMenus(menus: ImportedMenu[]): ImportedMenu {
  const categories: ImportedCategory[] = [];
  const byKey = new Map<string, ImportedCategory>();
  const continuedKey = key(CONTINUED_CATEGORY);
  let previousLast: ImportedCategory | null = null;
  for (const m of menus) {
    let last: ImportedCategory | null = null;
    for (const c of m.categories) {
      const items = c.items.map((i) => ({ ...i, variants: i.variants.map((v) => ({ ...v })) }));
      const k = key(c.name) || "menu";
      // Heading-less rows at the start of a region belong to the category the previous part ended with.
      let target: ImportedCategory | null | undefined = k === continuedKey ? previousLast ?? byKey.get(k) : byKey.get(k);
      if (target) target.items.push(...items);
      else { target = { name: k === continuedKey ? "More dishes" : c.name, items }; byKey.set(k, target); categories.push(target); }
      last = target;
    }
    if (last) previousLast = last;
  }
  return {
    restaurant_name: menus.find((m) => m.restaurant_name)?.restaurant_name ?? null,
    cuisine: [...new Set(menus.flatMap((m) => m.cuisine))].slice(0, 3),
    currency: menus[0]?.currency ?? "AED",
    categories,
    warnings: [...new Set(menus.flatMap((m) => m.warnings))].slice(0, 10),
  };
}
