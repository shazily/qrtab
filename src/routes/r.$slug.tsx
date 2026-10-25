import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { getRestaurantHome } from "@/lib/public.functions";
import { RestaurantCredit } from "@/components/PublicChrome";
import { SOCIAL_PLATFORMS } from "@/lib/customer-feedback";
import { CategoryPhotos } from "@/components/CategoryPhotos";
import { money } from "@/lib/money";

export const Route = createFileRoute("/r/$slug")({
  ssr: false,
  head: ({ params }) => {
    const name = String(params["slug"] ?? "")
      .split("-")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
    const title = `${name} — menu, dishes and prices`;
    const description = `Browse the full ${name} menu with prices before you visit. Scan the QR code at your table to order.`;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
      ],
    };
  },
  component: RestaurantHome,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

function RestaurantHome() {
  const { slug } = Route.useParams();
  const load = useServerFn(getRestaurantHome);
  const [active, setActive] = useState<string | null>(null);

  const q = useQuery({
    queryKey: ["restaurant-home", slug],
    queryFn: () => load({ data: { slug } }),
    retry: false,
  });

  const data = q.data as Any;
  const restaurant = data?.restaurant;
  const primary = restaurant?.primary_color ?? "#6B1220";
  const accent = restaurant?.accent_color ?? "#B7862E";
  const categories: Any[] = data?.categories ?? [];
  const items: Any[] = data?.items ?? [];
  const variants: Any[] = data?.variants ?? [];
  const offers: Any[] = data?.offers ?? [];
  const branches: Any[] = data?.branches ?? [];

  const currentCategory = active ?? categories[0]?.id ?? null;
  const listItems = useMemo(
    () => items.filter((i) => !currentCategory || i.category_id === currentCategory),
    [items, currentCategory],
  );
  const popular = items.filter((i) => i.is_popular).slice(0, 6);

  function priceLabel(item: Any) {
    const vs = variants.filter((v) => v.menu_item_id === item.id);
    if (!vs.length) return money(Number(item.base_price));
    const min = Math.min(...vs.map((v: Any) => Number(v.price)));
    return `from ${money(min)}`;
  }

  if (q.isLoading) {
    return <div className="grid min-h-screen place-items-center bg-[#F7F4EE] text-sm text-[#201B17]">Loading menu…</div>;
  }
  if (q.isError || !restaurant) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#F7F4EE] px-6 text-center text-[#201B17]">
        <div>
          <h1 className="text-xl font-semibold">We couldn&apos;t find that restaurant</h1>
          <p className="mt-2 text-sm opacity-70">Check the link, or scan the QR code on your table.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F7F4EE] text-[#201B17]">
      <header className="px-5 py-8 text-white" style={{ backgroundColor: primary }}>
        <div className="mx-auto flex max-w-3xl items-center gap-4">
          {restaurant.logo_url ? (
            <img src={restaurant.logo_url} alt={`${restaurant.name} logo`} className="h-14 w-14 rounded-2xl object-cover" />
          ) : (
            <div
              className="grid h-14 w-14 place-items-center rounded-2xl text-xl font-semibold"
              style={{ backgroundColor: accent }}
            >
              {String(restaurant.name).charAt(0)}
            </div>
          )}
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-semibold">{restaurant.name}</h1>
            {restaurant.description && <p className="mt-1 text-sm opacity-85">{restaurant.description}</p>}
          </div>
        </div>
        <p className="mx-auto mt-5 max-w-3xl rounded-2xl bg-white/15 px-4 py-3 text-sm">
          Browsing only — scan the QR code on your table to order.
        </p>
        <nav aria-label="Restaurant social links" className="mx-auto mt-4 flex max-w-3xl flex-wrap gap-4">
          {SOCIAL_PLATFORMS.map((platform) => {
            const url = restaurant.social_links?.[platform];
            if (typeof url !== "string" || !url.startsWith("https://")) return null;
            return <a key={platform} href={url} target="_blank" rel="noopener noreferrer" className="min-h-11 underline underline-offset-4">{platform}</a>;
          })}
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-4 pb-16">
        {branches.length > 0 && (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Where to find us</h2>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {branches.map((b) => (
                <div key={b.id} className="rounded-2xl bg-white p-4">
                  <p className="text-sm font-medium">{b.name}</p>
                  {b.address && <p className="text-xs opacity-60">{b.address}</p>}
                </div>
              ))}
            </div>
          </section>
        )}

        {popular.length > 0 && (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Most loved</h2>
            <div className="mt-2 flex gap-3 overflow-x-auto pb-1">
              {popular.map((i) => (
                <div key={i.id} className="min-w-[10rem] rounded-2xl bg-white p-4">
                  <p className="text-sm font-medium">{i.name}</p>
                  <p className="mt-1 text-sm font-semibold" style={{ color: accent }}>
                    {priceLabel(i)}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {categories.length > 0 && (
          <nav className="sticky top-0 z-10 -mx-4 mt-6 flex gap-2 overflow-x-auto bg-[#F7F4EE] px-4 py-3">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setActive(c.id)}
                className="whitespace-nowrap rounded-full px-4 py-2 text-sm"
                style={
                  c.id === currentCategory
                    ? { backgroundColor: primary, color: "#fff" }
                    : { backgroundColor: "#fff", color: "#201B17" }
                }
              >
                {c.name}
              </button>
            ))}
          </nav>
        )}

        <section className="mt-2 rounded-2xl bg-white px-4">
          <CategoryPhotos name={categories.find((c) => c.id === currentCategory)?.name ?? "Menu"} urls={categories.find((c) => c.id === currentCategory)?.image_urls} />
          {listItems.map((i) => (
            <div key={i.id} className="flex items-start gap-3 border-b border-[#F0EBE1] py-4 last:border-0">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">
                  {i.name}
                  {i.is_spicy && <span className="ml-2 text-xs text-red-700">spicy</span>}
                  {i.is_veg && <span className="ml-2 text-xs text-emerald-700">veg</span>}
                </p>
                {i.notes && <p className="mt-1 text-xs opacity-60">{i.notes}</p>}
                {i.prep_minutes && <p className="mt-1 text-xs opacity-50">about {i.prep_minutes} min</p>}
              </div>
              <span className="text-sm font-semibold" style={{ color: accent }}>
                {priceLabel(i)}
              </span>
            </div>
          ))}
          {listItems.length === 0 && <p className="py-8 text-center text-sm opacity-60">Menu coming soon.</p>}
        </section>

        {offers.length > 0 && (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">What&apos;s on</h2>
            <div className="mt-2 space-y-2">
              {offers.map((o) => (
                <div key={o.id} className="rounded-2xl bg-white p-4">
                  <p className="text-sm font-medium">{o.title}</p>
                  {o.body && <p className="mt-1 text-xs opacity-60">{o.body}</p>}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <RestaurantCredit />
    </div>
  );
}
