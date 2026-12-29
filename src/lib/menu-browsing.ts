import breakfastPhoto from "@/assets/daily-menu/demo-breakfast-category.jpg.asset.json";
import lunchPhoto from "@/assets/daily-menu/lunch-1.jpg.asset.json";

export type BrowseCategory = { id: string; name: string; image_urls?: string[] };
export type BrowseItem = { id: string; category_id: string | null; name: string; notes?: string | null; meal_periods?: string[] };

/** Existing category photographs are representative, never claimed as individual dish photos. */
export function demoCategoryPhotos<C extends BrowseCategory>(categories: C[], restaurant?: { is_demo?: boolean; slug?: string }): C[] {
  if (!restaurant?.is_demo || restaurant.slug !== "daily-restaurant") return categories;
  return categories.map((category) => {
    if (category.image_urls?.length) return category;
    const url = category.name.startsWith("Breakfast — ") ? breakfastPhoto.url
      : category.name === "Special of the Day" ? lunchPhoto.url : null;
    return url ? { ...category, image_urls: [url] } : category;
  });
}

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