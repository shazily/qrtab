import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { dishArticleMatches, photoSearchOffset, PHOTO_PAGE_SIZE } from "./dish-photo-search";
import { assertNotDemo } from "./demo-guard";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertManager(supabase: any, userId: string, restaurantId: string) {
  const { data: platform } = await supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (platform) return;
  const { data } = await supabase.from("staff_users").select("role").eq("user_id", userId)
    .eq("restaurant_id", restaurantId).in("role", ["manager", "owner"]).limit(1).maybeSingle();
  if (!data) throw new Error("Only a manager can change dish photos");
}

export type WebPhoto = { url: string; thumb: string; credit: string; source: string };

const UA = { "User-Agent": "TableQR/1.0 (menu photo search)" };
// File names that are almost never a plate of food.
const NOISE = /\b(map|logo|diagram|chart|flag|stamp|coin|sign|signboard|menu|label|packag|box|wrapper|poster|screenshot|drawing|illustration|icon|svg|seal|banner|shop|store|restaurant front|building|street|portrait|statue|plant|field|tree|seed|raw|market|factory|book|cover|text)\b/i;
const strip = (h: string) => h.replace(/<[^>]+>/g, "").trim();

type Info = { url: string; thumburl?: string; mime?: string; width?: number; height?: number; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> };

function toPhoto(title: string, info: Info | undefined): WebPhoto | null {
  if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime ?? "")) return null;
  if (NOISE.test(title)) return null;
  const w = info.width ?? 0, h = info.height ?? 0;
  if (w < 500 || h < 350 || w / h > 2.2 || h / w > 1.8) return null; // tiny or banner-shaped
  return { url: info.thumburl ?? info.url, thumb: info.thumburl ?? info.url, credit: strip(info.extmetadata?.["Artist"]?.value ?? "") || "Wikimedia Commons", source: info.descriptionurl ?? info.url };
}

/** Lead photos of matching Wikipedia dish articles: curated, usually well-plated. */
async function wikipediaLeads(q: string): Promise<WebPhoto[]> {
  const res = await fetch(`https://en.wikipedia.org/w/api.php?${new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrsearch: `${q} dish`, gsrlimit: "6",
    prop: "pageimages", piprop: "original|name", origin: "*",
  })}`, { headers: UA });
  if (!res.ok) return [];
  const json = (await res.json()) as { query?: { pages?: Record<string, { title: string; pageimage?: string }> } };
  const files = Object.values(json.query?.pages ?? {}).filter((p) => dishArticleMatches(p.title, q)).map((p) => p.pageimage).filter((f): f is string => !!f);
  if (!files.length) return [];
  const info = await commonsInfo(files.map((f) => `File:${f}`));
  return info;
}

async function commonsInfo(titles: string[]): Promise<WebPhoto[]> {
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: "query", format: "json", titles: titles.join("|"), prop: "imageinfo",
    iiprop: "url|extmetadata|mime|size", iiurlwidth: "600", origin: "*",
  })}`, { headers: UA });
  if (!res.ok) return [];
  const json = (await res.json()) as { query?: { pages?: Record<string, { title: string; imageinfo?: Info[] }> } };
  return Object.values(json.query?.pages ?? {}).map((p) => toPhoto(p.title, p.imageinfo?.[0])).filter((p): p is WebPhoto => !!p);
}

async function commonsSearch(q: string, offset: number): Promise<{ photos: WebPhoto[]; more: boolean }> {
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrnamespace: "6",
    gsrsearch: `"${q.replace(/"/g, "")}" filetype:bitmap`, gsrlimit: String(PHOTO_PAGE_SIZE), gsroffset: String(offset),
    prop: "imageinfo", iiprop: "url|extmetadata|mime|size", iiurlwidth: "600", origin: "*",
  })}`, { headers: UA });
  if (!res.ok) throw new Error("unavailable");
  const json = (await res.json()) as { continue?: unknown; query?: { pages?: Record<string, { title: string; index?: number; imageinfo?: Info[] }> } };
  const pages = Object.values(json.query?.pages ?? {}).sort((a, b) => (a.index ?? 0) - (b.index ?? 0));
  return { photos: pages.map((p) => toPhoto(p.title, p.imageinfo?.[0])).filter((p): p is WebPhoto => !!p), more: !!json.continue };
}

/** Finds food photos for a dish name. Page 0 starts with Wikipedia dish photos; later pages give fresh sets. */
export const searchDishPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; query: string; page?: number }) => {
    const query = String(d.query ?? "").trim().slice(0, 80);
    if (!query) throw new Error("Enter a dish name to search");
    return { restaurantId: String(d.restaurantId), query, page: Math.max(0, Math.min(20, Math.floor(Number(d.page) || 0))) };
  })
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    // Restaurant names often carry prefixes/codes ("Saada Paratha"); fall back to shorter tail phrases.
    const words = data.query.split(/\s+/);
    const phrases = words.map((_, i) => words.slice(i).join(" ")).slice(0, 3);
    try {
      for (const q of phrases) {
        const [leads, found] = await Promise.all([
          data.page === 0 ? wikipediaLeads(q).catch(() => []) : Promise.resolve([] as WebPhoto[]),
          commonsSearch(q, photoSearchOffset(data.page)),
        ]);
        const seen = new Set<string>();
        const photos = [...leads, ...found.photos].filter((p) => !seen.has(p.url) && seen.add(p.url));
        if (photos.length || found.more) return { photos, more: found.more, query: q, error: photos.length ? null as string | null : "No suitable photos in this set — try Show new photos" };
        if (data.page > 0) return { photos: [], more: false, query: q, error: "No more photos — try a different name" };
      }
      return { photos: [] as WebPhoto[], more: false, query: data.query, error: "No photos found — try a simpler name" };
    } catch (e) {
      console.error("photo search failed", e);
      return { photos: [] as WebPhoto[], more: false, query: data.query, error: "Photo search is unavailable right now" };
    }
  });

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Uploads a manager-supplied dish photo (base64) and returns its public URL. */
export const uploadDishPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; contentType: string; base64: string }) => {
    if (!TYPES[d.contentType]) throw new Error("Use a JPG, PNG or WebP photo");
    if (typeof d.base64 !== "string" || d.base64.length > 7_000_000) throw new Error("Photo must be under 5 MB");
    return d;
  })
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    const bytes = Uint8Array.from(atob(data.base64), (c) => c.charCodeAt(0));
    const path = `${data.restaurantId}/${crypto.randomUUID()}.${TYPES[data.contentType]}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage.from("menu-images").upload(path, bytes, { contentType: data.contentType });
    if (error) { console.error(error); throw new Error("Upload failed, please try again"); }
    return { url: `/api/public/menu-image/${path}` };
  });
