import { allergenLabels } from "./allergens";
import { cleanGoogleUrl } from "./google-listing";
import { SOCIAL_PLATFORMS } from "./customer-feedback";
import { menuDishNotes, populatedCategories } from "./menu-browsing";
import { CURRENCY_CODE } from "./money";
import { DUFOODIE_ORIGIN, hasVerifiedDufoodieLink } from "./dufoodie-utm";

/** Canonical public address used in search metadata and the sitemap. */
export const SITE_ORIGIN = "https://qrtab.dufoodie.ae";
export const restaurantPageUrl = (slug: string) => `${SITE_ORIGIN}/r/${encodeURIComponent(slug)}`;

export type MenuLdInput = {
  restaurant: {
    slug: string;
    name: string;
    description?: string | null;
    logo_url?: string | null;
    google_listing_url?: string | null;
    social_links?: unknown;
    dufoodie_slug?: string | null;
    dufoodie_link_status?: string | null;
  };
  branches: { address?: string | null }[];
  categories: { id: string; name: string }[];
  items: {
    id: string; category_id: string | null; name: string; base_price: number | string;
    notes?: string | null; ingredients?: string | null; preparation?: string | null; image_url?: string | null;
    is_veg?: boolean | null; is_available?: boolean | null; allergens?: unknown;
  }[];
  variants: { menu_item_id: string; variant_name: string; price: number | string }[];
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
const webUrl = (value: unknown) => {
  const raw = text(value);
  if (!/^https?:\/\//i.test(raw)) return null;
  try { return new URL(raw).href; } catch { return null; }
};
const sentence = (value: string) => (/[.!?]$/.test(value) ? value : `${value}.`);

/** One description per dish, shared by the page text and structured data. */
export function dishDescription(item: { notes?: string | null; ingredients?: string | null; preparation?: string | null }) {
  const notes = menuDishNotes(item.notes);
  const ingredients = text(item.ingredients);
  const preparation = text(item.preparation);
  return [notes && sentence(notes), ingredients && sentence(`Ingredients: ${ingredients}`), preparation && sentence(`Preparation: ${preparation}`)].filter(Boolean).join(" ");
}

/**
 * schema.org Restaurant + Menu built only from saved, non-empty fields.
 * It receives no Wi-Fi, table, token, staff or order data, so none can leak.
 */
export function buildMenuJsonLd({ restaurant, branches, categories, items, variants }: MenuLdInput) {
  const ld: Record<string, unknown> = { "@context": "https://schema.org", "@type": "Restaurant", name: restaurant.name, url: restaurantPageUrl(restaurant.slug) };
  const description = text(restaurant.description);
  if (description) ld["description"] = description;
  const logo = webUrl(restaurant.logo_url);
  if (logo) { ld["image"] = logo; ld["logo"] = logo; }
  const map = webUrl(restaurant.google_listing_url) && cleanGoogleUrl(restaurant.google_listing_url);
  if (map) ld["hasMap"] = map;
  const links = restaurant.social_links && typeof restaurant.social_links === "object" ? (restaurant.social_links as Record<string, unknown>) : {};
  const sameAs = SOCIAL_PLATFORMS.map((platform) => webUrl(links[platform])).filter((url): url is string => Boolean(url));
  if (hasVerifiedDufoodieLink(restaurant) && restaurant.dufoodie_slug) {
    sameAs.push(`${DUFOODIE_ORIGIN}/r/${encodeURIComponent(restaurant.dufoodie_slug)}`);
  }
  if (sameAs.length) ld["sameAs"] = sameAs;
  const addresses = branches.map((b) => text(b.address)).filter(Boolean).map((streetAddress) => ({ "@type": "PostalAddress", streetAddress }));
  if (addresses.length) ld["address"] = addresses.length === 1 ? addresses[0] : addresses;

  const sections = populatedCategories(categories, items).map((category) => ({
    "@type": "MenuSection",
    name: category.name,
    hasMenuItem: items.filter((item) => item.category_id === category.id).map((item) => {
      const availability = item.is_available === false ? "https://schema.org/OutOfStock" : "https://schema.org/InStock";
      const offer = (price: number | string, name?: string) => ({ "@type": "Offer", ...(name ? { name } : {}), price: Number(price), priceCurrency: CURRENCY_CODE, availability });
      const sizes = variants.filter((v) => v.menu_item_id === item.id);
      const dish: Record<string, unknown> = { "@type": "MenuItem", name: item.name };
      const declared = allergenLabels(item.allergens);
      const about = [dishDescription(item), declared.length ? `Contains: ${declared.join(", ")}.` : ""].filter(Boolean).join(" ");
      if (about) dish["description"] = about;
      const image = webUrl(item.image_url);
      if (image) dish["image"] = image;
      if (item.is_veg) dish["suitableForDiet"] = "https://schema.org/VegetarianDiet";
      dish["offers"] = sizes.length ? sizes.map((v) => offer(v.price, v.variant_name)) : offer(item.base_price);
      return dish;
    }),
  }));
  if (sections.length) ld["hasMenu"] = { "@type": "Menu", name: `${restaurant.name} menu`, hasMenuSection: sections };
  return ld;
}

/** Serialised for a script tag: "<" is escaped so dish text can never close the tag. */
export const menuJsonLdScript = (input: MenuLdInput) => JSON.stringify(buildMenuJsonLd(input)).replace(/</g, "\\u003c");
