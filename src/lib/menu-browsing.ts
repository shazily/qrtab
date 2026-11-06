export type BrowseCategory = { id: string; name: string; image_urls?: string[] };
export type BrowseItem = { id: string; category_id: string | null; name: string; notes?: string | null; meal_periods?: string[] };

export function populatedCategories<C extends BrowseCategory>(categories: C[], items: BrowseItem[]): C[] {
  const ids = new Set(items.map((item) => item.category_id));
  return categories.filter((category) => ids.has(category.id));
}

export function matchesMenuSearch(item: BrowseItem, search: string) {
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const text = `${item.name} ${item.notes ?? ""}`.toLowerCase();
  return words.every((word) => text.includes(word));
}

export function matchesMenuPeriod(item: BrowseItem, period: string) {
  return period === "all" || !item.meal_periods?.length || item.meal_periods.includes(period);
}

export const MENU_PRICE_NOTICE = "Prices in AED. VAT and applicable charges appear on the final bill.";

export function menuDishNotes(notes?: string | null) {
  return (notes ?? "").replace(MENU_PRICE_NOTICE, "").replace("All prices in AED; VAT inclusive. Packaging charges may apply.", "").trim();
}