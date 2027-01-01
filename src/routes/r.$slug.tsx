import { createFileRoute, notFound, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import { MenuSwipePanel } from "@/components/MenuSwipePanel";
import { getRestaurantHome } from "@/lib/public.functions";
import { RestaurantCredit } from "@/components/PublicChrome";
import { SOCIAL_PLATFORMS } from "@/lib/customer-feedback";
import { CategoryPhotos } from "@/components/CategoryPhotos";
import { money } from "@/lib/money";
import { MenuNavigator } from "@/components/MenuNavigator";
import { demoCategoryPhotos, matchesMenuSearch, populatedCategories, menuDishNotes, MENU_PRICE_NOTICE } from "@/lib/menu-browsing";
import { recordPublicSocialClick } from "@/lib/menu-click.functions";
import { hasSocialLink, type SocialPlatform } from "@/lib/menu-click";
import { aiMenuFeedUrl } from "@/lib/menu-ai-profile";
import { DishBadges } from "@/components/DishBadges";
import { dishDescription, menuJsonLdScript, restaurantPageUrl } from "@/lib/menu-json-ld";
import { buildDufoodieReviewUrl, hasVerifiedDufoodieLink } from "@/lib/dufoodie-utm";
import { Instagram, Navigation, Star } from "lucide-react";
import { googleListingDestination, googleDirectionsDestination } from "@/lib/google-listing";

export const Route = createFileRoute("/r/$slug")({
  // Rendered on the server so search engines and AI assistants read the whole menu without running scripts.
  loader: async ({ params }) => {
    const home = await getRestaurantHome({ data: { slug: params.slug } });
    if (!home) throw notFound();
    return home;
  },
  head: ({ loaderData, params }) => {
    if (!loaderData) return { meta: [{ title: "Restaurant menu · TableQR" }, { name: "robots", content: "noindex, nofollow" }] };
    const { restaurant } = loaderData;
    const title = `${restaurant.name} — menu, dishes and prices`;
    const description = restaurant.description?.trim() || `Browse the full ${restaurant.name} menu with dishes, prices and what is in stock today.`;
    const logo = restaurant.logo_url?.startsWith("https://") ? restaurant.logo_url : null;
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { name: "robots", content: restaurant.is_demo || restaurant.is_test_restaurant ? "noindex, nofollow" : "index, follow" },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:type", content: "website" },
        { property: "og:url", content: restaurantPageUrl(params.slug) },
        { name: "twitter:card", content: "summary_large_image" },
        ...(logo ? [{ property: "og:image", content: logo }, { name: "twitter:image", content: logo }] : []),
      ],
      links: [{ rel: "canonical", href: restaurantPageUrl(params.slug) }, { rel: "alternate", type: "text/markdown", href: aiMenuFeedUrl(params.slug).replace("llms.txt", "menu.md"), title: "AI-readable menu" }],
      scripts: [{ type: "application/ld+json", children: menuJsonLdScript(loaderData) }],
    };
  },
  component: RestaurantHome,
  notFoundComponent: RestaurantMissing,
  errorComponent: RestaurantError,
});

function RestaurantMissing() {
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-center text-foreground">
      <div>
        <h1 className="font-editorial text-2xl">We couldn&apos;t find that restaurant</h1>
        <p className="mt-2 text-sm opacity-70">Check the link, or scan the QR code on your table.</p>
      </div>
    </div>
  );
}

function RestaurantError({ reset }: ErrorComponentProps) {
  const router = useRouter();
  return (
    <div className="grid min-h-screen place-items-center bg-background px-6 text-center text-foreground">
      <div>
        <h1 className="font-editorial text-2xl">The menu didn&apos;t load</h1>
        <p className="mt-2 text-sm opacity-70">Please try again in a moment.</p>
        <Button className="mt-4" onClick={() => { void router.invalidate(); reset(); }}>Try again</Button>
      </div>
    </div>
  );
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

function RestaurantHome() {
  const { slug } = Route.useParams();
  const load = useServerFn(getRestaurantHome);
  const count = useServerFn(recordPublicSocialClick);
  const click = useMutation({ mutationFn: (platform: SocialPlatform) => count({ data: { slug, platform } }) });
  const [active, setActive] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [detail, setDetail] = useState<Any>(null);

  const initial = Route.useLoaderData();
  const q = useQuery({
    queryKey: ["restaurant-home", slug],
    queryFn: () => load({ data: { slug } }),
    // The server already rendered this menu, so the page opens without a loading screen.
    initialData: initial,
    retry: false,
    // Keeps sold-out badges current while a guest browses.
    refetchInterval: 30000,
    refetchOnWindowFocus: true,
  });

  const data = q.data as Any;
  const restaurant = data?.restaurant;
  const categories: Any[] = demoCategoryPhotos(data?.categories ?? [], restaurant);
  const items: Any[] = data?.items ?? [];
  const variants: Any[] = data?.variants ?? [];
  const offers: Any[] = data?.offers ?? [];
  const branches: Any[] = data?.branches ?? [];

  const menuCategories = populatedCategories(categories, items);
  const currentCategory = menuCategories.some((c) => c.id === active) ? active : menuCategories[0]?.id ?? "";
  const listItems = items.filter((i) => matchesMenuSearch(i, search) && (search.trim() || currentCategory === "all" || i.category_id === currentCategory));
  const sections = menuCategories.filter((c) => listItems.some((i) => i.category_id === c.id));

  function priceLabel(item: Any) {
    const vs = variants.filter((v) => v.menu_item_id === item.id);
    if (!vs.length) return money(Number(item.base_price));
    const min = Math.min(...vs.map((v: Any) => Number(v.price)));
    return `from ${money(min)}`;
  }

  if (!restaurant) return <RestaurantMissing />;
  const reviewUrl = googleListingDestination(restaurant.google_place_id, restaurant.google_listing_url);
  const directionsUrl = googleDirectionsDestination(restaurant.google_place_id, restaurant.name, branches[0]?.address);
  const pillClass = "inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium transition-colors hover:border-primary hover:bg-primary/5 focus-visible:outline-2 focus-visible:outline-ring";

  return (
    <div className="guest-menu min-h-screen bg-background text-foreground" style={{ "--restaurant-primary": restaurant.primary_color, "--restaurant-accent": restaurant.accent_color } as CSSProperties}>
      <header className="border-b border-border bg-card px-4 py-4">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3">
          {restaurant.logo_url && <img src={restaurant.logo_url} alt={`${restaurant.name} logo`} className="h-12 w-12 rounded-md object-contain" />}
          <div className="min-w-0"><h1 className="font-editorial text-2xl">{restaurant.name}</h1><p className="text-xs text-muted-foreground">{branches.map((b) => b.name).join(" · ")} · Menu</p></div>
        </div>
        <nav aria-label="Restaurant actions" className="mx-auto mt-4 flex max-w-5xl flex-wrap gap-2">
          {reviewUrl && <a href={reviewUrl} target="_blank" rel="noopener noreferrer" className={pillClass}><Star className="size-4 text-primary" aria-hidden="true" />Google Review</a>}
          {hasSocialLink(restaurant.social_links, "Instagram") && <a href={restaurant.social_links.Instagram} onClick={() => click.mutate("Instagram")} target="_blank" rel="noopener noreferrer" className={pillClass}><Instagram className="size-4 text-primary" aria-hidden="true" />Instagram</a>}
          {directionsUrl && <a href={directionsUrl} target="_blank" rel="noopener noreferrer" className={pillClass}><Navigation className="size-4 text-primary" aria-hidden="true" />Directions</a>}
          {hasVerifiedDufoodieLink(restaurant) && restaurant.dufoodie_slug && (
            <a href={buildDufoodieReviewUrl(restaurant.dufoodie_slug)} target="_blank" rel="noopener noreferrer" className={pillClass}>
              <Star className="size-4 text-primary" aria-hidden="true" />
              Reviewed on Dufoodie
            </a>
          )}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 pb-12">
        <MenuNavigator visual categories={menuCategories} active={currentCategory} onCategory={(id) => { setActive(id); setSearch(""); }} search={search} onSearch={setSearch} count={listItems.length} />
        <MenuSwipePanel categories={menuCategories} active={currentCategory} onCategory={setActive} search={search}>
          {menuCategories.map((category) => (
            <section key={category.id} aria-label={category.name} hidden={!sections.includes(category)} className="min-w-0 break-inside-avoid py-3">
              <div className="mb-1 flex min-h-16 items-center justify-between gap-3 border-b border-border pb-2"><div className="min-w-0"><p className="mb-2 text-xs text-muted-foreground">Browse · Order · Enjoy</p><h2 className="font-editorial text-3xl">{category.name}</h2><p className="mt-1 text-xs text-muted-foreground">{listItems.filter((i) => i.category_id === category.id).length} dishes</p></div><CategoryPhotos name={category.name} urls={category.image_urls} /></div>
              <div className="grid gap-x-8 md:grid-cols-2">{items.filter((i) => i.category_id === category.id).map((i) => (
                <div key={i.id} hidden={!listItems.includes(i)} className={`flex items-start gap-3 border-b border-border py-2.5 last:border-0 ${i.is_available === false ? "opacity-60" : ""}`}>
                  <Button variant="ghost" type="button" onClick={() => setDetail(i)} className="h-auto min-w-0 flex-1 justify-start whitespace-normal p-0 text-left hover:bg-transparent" aria-label={`View ${i.name} details`}>{i.image_url && <img src={i.image_url} alt={i.name} className="size-16 shrink-0 rounded-md object-cover" loading="lazy" />}<span className="min-w-0"><span className="block text-sm font-medium">{i.name}</span>{menuDishNotes(i.notes) && <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{menuDishNotes(i.notes)}</span>}<DishBadges item={i} settings={restaurant.allergen_settings} className="mt-1.5" /></span></Button>
                  {/* Full dish text for search engines and screen readers; sighted guests open the dish for it. */}
                  <span className="sr-only">{dishDescription({ ingredients: i.ingredients, preparation: i.preparation })} {i.is_available === false ? "" : "In stock"}</span>
                  <span className="shrink-0 text-sm font-semibold">{priceLabel(i)}</span>
                </div>
              ))}</div>
            </section>
          ))}
        </MenuSwipePanel>
        {items.some((i) => i.notes?.includes(MENU_PRICE_NOTICE)) && <p className="mt-3 text-xs text-muted-foreground">{MENU_PRICE_NOTICE}</p>}
        {!listItems.length && <p className="py-8 text-center text-sm text-muted-foreground">{search ? "No dishes match your search." : "Menu coming soon."}</p>}
        <details className="mt-4 border-t border-border py-3 text-sm">
          <summary className="cursor-pointer font-medium">Restaurant information</summary>
          {restaurant.description && <p className="mt-3 text-muted-foreground">{restaurant.description}</p>}
          {branches.map((b) => <p key={b.id} className="mt-2">{b.name}{b.address ? ` · ${b.address}` : ""}</p>)}
          <div className="mt-3 flex flex-wrap gap-4">
            {SOCIAL_PLATFORMS.map((platform) => {
            const url = restaurant.social_links?.[platform];
            return typeof url === "string" && url.startsWith("https://") ? <a key={platform} onClick={() => click.mutate(platform)} href={url} target="_blank" rel="noopener noreferrer" className="underline">{platform}</a> : null;
          })}
          </div>
        </details>
        {offers.length > 0 && (
          <section className="mt-6">
            <h2 className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">What&apos;s on</h2>
            <div className="mt-2 space-y-2">
              {offers.map((o) => (
                <div key={o.id} className="rounded-md bg-card p-4">
                  <p className="text-sm font-medium">{o.title}</p>
                  {o.body && <p className="mt-1 text-xs opacity-60">{o.body}</p>}
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      {detail && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-overlay p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${detail.name} details`}
          onClick={() => setDetail(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl bg-card p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            {(() => {
              const category = categories.find((c: Any) => c.id === detail.category_id);
              const photo = detail.image_url || category?.image_urls?.[0] || null;
              const notes = menuDishNotes(detail.notes);
              return (
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="text-lg font-semibold">{detail.name}</h2>
                    <button type="button" onClick={() => setDetail(null)} aria-label="Close" className="rounded-full border border-border px-3 py-1 text-sm">Close</button>
                  </div>
                  {photo && <img src={photo} alt={String(detail.name)} className="mt-3 h-52 w-full rounded-xl object-cover" />}
                  <p className="mt-3 text-base font-semibold">{priceLabel(detail)}</p>
                  <DishBadges item={detail} detail settings={restaurant.allergen_settings} className="mt-2" />
                  {notes && <p className="mt-2 text-sm text-muted-foreground">{notes}</p>}
                  {detail.ingredients && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ingredients</p>
                      <p className="mt-1 text-sm">{detail.ingredients}</p>
                    </div>
                  )}
                  {detail.preparation && (
                    <div className="mt-4">
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">How it&apos;s prepared</p>
                      <p className="mt-1 text-sm">{detail.preparation}</p>
                    </div>
                  )}
                  {!notes && !detail.ingredients && !detail.preparation && !photo && (
                    <p className="mt-3 text-sm text-muted-foreground">The restaurant hasn&apos;t added details for this dish yet.</p>
                  )}
                </div>
              );
            })()}
          </div>
        </div>
      )}
      <RestaurantCredit />
    </div>
  );
}
