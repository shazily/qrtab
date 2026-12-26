import type { MenuLdInput } from "./menu-json-ld";

export type MenuDiscoveryInput = Omit<MenuLdInput, "restaurant" | "items"> & {
  restaurant: MenuLdInput["restaurant"] & { is_demo?: boolean; google_place_id?: string | null };
  items: (MenuLdInput["items"][number] & { is_active: boolean })[];
};

const present = (value?: string | null) => Boolean(value?.trim());

/** Only saved active dishes contribute to the owner's visibility checklist. */
export function menuDiscoverySummary(input: MenuDiscoveryInput) {
  const items = input.items.filter((item) => item.is_active === true);
  const soldOut = items.filter((item) => item.is_available === false).length;
  const missingDescriptions = items.filter((item) => !present(item.notes) && !present(item.ingredients)).length;
  const missingPhotos = items.filter((item) => !present(item.image_url)).length;
  const tips: string[] = [];
  if (!present(input.restaurant.description)) tips.push("Add a short restaurant description so diners know what you serve.");
  if (!input.branches.some((branch) => present(branch.address))) tips.push("Add your street address in setup so nearby diners can find you.");
  if (!present(input.restaurant.google_place_id) && !present(input.restaurant.google_listing_url)) tips.push("Connect your Google listing so your live menu links to your profile.");
  if (missingDescriptions) tips.push(`${missingDescriptions} dishes are missing a short description — adding ingredients helps diners and AI assistants match cravings.`);
  if (missingPhotos) tips.push(`${missingPhotos} dishes don't have a photo yet.`);
  return { items, ready: items.length > 0, available: items.length - soldOut, soldOut, tips };
}