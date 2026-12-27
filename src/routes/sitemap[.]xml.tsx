import { createFileRoute } from "@tanstack/react-router";
import { SITE_ORIGIN, restaurantPageUrl } from "@/lib/menu-json-ld";

const PAGE = 1000;

/** Lists the home page and every real restaurant's public menu; demos and private screens are never listed. */
export const Route = createFileRoute("/sitemap.xml")({
  server: { handlers: { GET: async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const slugs: string[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabaseAdmin.from("restaurants").select("slug").eq("is_demo", false).eq("is_test_restaurant", false).order("slug").range(from, from + PAGE - 1);
      if (error) return new Response("Sitemap unavailable", { status: 503, headers: { "Retry-After": "600" } });
      slugs.push(...(data ?? []).map((row) => row.slug));
      if ((data?.length ?? 0) < PAGE) break;
    }
    const escape = (value: string) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const urls = [`${SITE_ORIGIN}/`, ...slugs.map(restaurantPageUrl)];
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((url) => `  <url><loc>${escape(url)}</loc></url>`).join("\n")}\n</urlset>\n`;
    return new Response(xml, { headers: { "Content-Type": "application/xml", "Cache-Control": "public, max-age=900" } });
  } } },
});
