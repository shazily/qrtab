/** Only follow Google Maps redirects; never fetch arbitrary owner-supplied URLs. */
export function mapsUrl(value: string) {
  const url = new URL(value);
  const allowed = ["google.com", "www.google.com", "maps.google.com", "maps.app.goo.gl", "goo.gl", "g.page"];
  if (url.protocol !== "https:" || !allowed.includes(url.hostname) || url.username || url.password || url.port ||
      (url.hostname === "goo.gl" && !url.pathname.startsWith("/maps/")) ||
      (["google.com", "www.google.com"].includes(url.hostname) && !url.pathname.startsWith("/maps"))) {
    throw new Error("Please paste a Google Maps share link, or search by restaurant name and city.");
  }
  return url;
}
export async function resolveListingQuery(value: string, request: typeof fetch = fetch): Promise<{ id?: string; text?: string }> {
  if (!/^https?:\/\//i.test(value)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) throw new Error("Please use a Google Maps link or restaurant name.");
    return /^ChIJ[\w-]+$/.test(value) ? { id: value } : { text: value };
  }
  let url = mapsUrl(value);
  for (let i = 0; i < 5; i++) {
    const id = url.searchParams.get("query_place_id") ?? url.searchParams.get("place_id") ?? url.searchParams.get("placeid") ?? url.href.match(/!1s(ChIJ[\w-]+)/)?.[1];
    if (id && /^[\w-]{3,200}$/.test(id)) return { id };
    const name = url.pathname.match(/\/maps\/place\/([^/]+)/)?.[1];
    const query = url.searchParams.get("query") ?? url.searchParams.get("q");
    if (name && !name.startsWith("@")) return { text: decodeURIComponent(name.replace(/\+/g, " ")) };
    if (query?.startsWith("place_id:")) return { id: query.slice(9) };
    if (query && !/^[\d.,\s+-]+$/.test(query)) return { text: query };
    if (!["maps.app.goo.gl", "goo.gl", "g.page"].includes(url.hostname)) break;
    const response = await request(url.href, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    const location = response.headers.get("location");
    if (response.status < 300 || response.status >= 400 || !location) break;
    url = mapsUrl(new URL(location, url).href);
  }
  throw new Error("We couldn't identify this Maps link. Search using your restaurant name and city instead.");
}
