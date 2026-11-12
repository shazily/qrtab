import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertManager(supabase: any, userId: string, restaurantId: string) {
  const { data: platform } = await supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle();
  if (platform) return;
  const { data } = await supabase.from("staff_users").select("role").eq("user_id", userId)
    .eq("restaurant_id", restaurantId).in("role", ["manager", "owner"]).limit(1).maybeSingle();
  if (!data) throw new Error("Only a manager can change dish photos");
}

export type WebPhoto = { url: string; thumb: string; credit: string; source: string };

/** Searches Wikimedia Commons (free-licensed photos) for images matching a dish name. */
export const searchDishPhotos = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string; query: string }) => {
    const query = String(d.query ?? "").trim().slice(0, 80);
    if (!query) throw new Error("Enter a dish name to search");
    return { restaurantId: String(d.restaurantId), query };
  })
  .handler(async ({ data, context }) => {
    await assertManager(context.supabase, context.userId, data.restaurantId);
    // Restaurant names often carry prefixes/codes; drop leading words until the library finds matches.
    const words = data.query.split(/\s+/);
    const candidates = words.flatMap((_, i) => {
      const q = words.slice(i).join(" ");
      return [`${q} food`, q];
    });
    const urlFor = (q: string) => `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({
      action: "query", format: "json", generator: "search", gsrnamespace: "6",
      gsrsearch: `${q} filetype:bitmap`, gsrlimit: "12",
      prop: "imageinfo", iiprop: "url|extmetadata|mime", iiurlwidth: "480", origin: "*",
    })}`;
    try {
      let photos: WebPhoto[] = [];
      for (const q of candidates.slice(0, 6)) {
      const res = await fetch(urlFor(q), {
        headers: { "User-Agent": "TableQR/1.0 (menu photo search)" },
      });
      if (!res.ok) return { photos: [] as WebPhoto[], error: "Photo search is unavailable right now" };
      const json = (await res.json()) as { query?: { pages?: Record<string, { title: string; imageinfo?: Array<{ url: string; thumburl?: string; mime?: string; descriptionurl?: string; extmetadata?: Record<string, { value?: string }> }> }> } };
      photos = Object.values(json.query?.pages ?? {})
        .flatMap((p) => {
          const info = p.imageinfo?.[0];
          if (!info || !/^image\/(jpeg|png|webp)$/.test(info.mime ?? "")) return [];
          const artist = (info.extmetadata?.["Artist"]?.value ?? "").replace(/<[^>]+>/g, "").trim();
          return [{ url: info.thumburl ?? info.url, thumb: info.thumburl ?? info.url, credit: artist || "Wikimedia Commons", source: info.descriptionurl ?? info.url }];
        });
      if (photos.length) break;
      }
      return { photos, error: null as string | null };
    } catch (e) {
      console.error("photo search failed", e);
      return { photos: [] as WebPhoto[], error: "Photo search is unavailable right now" };
    }
  });

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Uploads a manager-supplied dish photo (base64) and returns its public URL. */
export const uploadDishPhoto = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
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
