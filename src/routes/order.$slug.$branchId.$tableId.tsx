import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Award,
  ChefHat,
  ConciergeBell,
  Gift,
  Heart,
  History,
  PartyPopper,
  Plus,
  UtensilsCrossed,
  Wifi,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { RestaurantCredit } from "@/components/PublicChrome";
import { CategoryPhotos } from "@/components/CategoryPhotos";
import { money } from "@/lib/money";
import { optionalCourse, reviewedCartKey } from "@/lib/order-checkout";
import { MenuNavigator } from "@/components/MenuNavigator";
import { matchesMenuPeriod, matchesMenuSearch, menuDishNotes, MENU_PRICE_NOTICE } from "@/lib/menu-browsing";
import {
  getOrderingContext,
  getSessionState,
  addToCart,
  setCartQuantity,
  resetCart,
  submitOrder,
  savePreferences,
  requestGuestOtp,
  verifyGuestOtp,
  rateVisit,
} from "@/lib/customer.functions";

export const Route = createFileRoute("/order/$slug/$branchId/$tableId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({ token: String(search["token"] ?? "") }),
  head: () => ({
    meta: [
      { title: "TableQR — order at your restaurant table" },
      { name: "description", content: "Browse your restaurant’s full menu, select dishes and follow your table’s order with TableQR." },
      { property: "og:title", content: "TableQR — order at your restaurant table" },
      { property: "og:description", content: "Scan, browse the menu and order together from your table." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderView,
});

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

const TASTES = [
  { id: "veg", label: "Vegetarian" },
  { id: "chicken", label: "Chicken" },
  { id: "beef", label: "Beef" },
  { id: "seafood", label: "Seafood" },
  { id: "light", label: "Something light" },
  { id: "spicy", label: "Spicy" },
];

const PERIODS = [
  { id: "all", label: "All day" },
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
];

const STATUS_LABEL: Record<string, string> = {
  pending: "Awaiting staff approval",
  accepted: "In the kitchen",
  unavailable: "Not available",
  delayed: "Running a little late",
  queued: "In the kitchen",
  preparing: "Being prepared",
  ready: "Ready",
  served: "Served",
};

function matchesTaste(item: Any, taste: string) {
  const tags: string[] = [...(item.diet_tags ?? [])].map((t: string) => String(t).toLowerCase());
  const hay = `${item.name} ${item.notes ?? ""} ${item.group_tag ?? ""}`.toLowerCase();
  if (taste === "veg") return item.is_veg || tags.includes("veg") || tags.includes("vegetarian");
  if (taste === "spicy") return item.is_spicy || tags.includes("spicy");
  if (taste === "light") return tags.includes("light") || /salad|soup|light|grill/.test(hay);
  return tags.includes(taste) || hay.includes(taste);
}

function OrderView() {
  const { slug, branchId, tableId } = Route.useParams();
  const { token } = Route.useSearch();
  const ctx = { slug, branchId, tableId, token };
  const queryClient = useQueryClient();

  const loadContext = useServerFn(getOrderingContext);
  const loadState = useServerFn(getSessionState);
  const add = useServerFn(addToCart);
  const setQty = useServerFn(setCartQuantity);
  const reset = useServerFn(resetCart);
  const send = useServerFn(submitOrder);
  const savePrefs = useServerFn(savePreferences);
  const sendOtp = useServerFn(requestGuestOtp);
  const checkOtp = useServerFn(verifyGuestOtp);

  const contextQuery = useQuery({
    queryKey: ["order-ctx", tableId, token],
    queryFn: () => loadContext({ data: ctx }),
    retry: false,
  });
  const stateQuery = useQuery({
    queryKey: ["order-state", tableId, token],
    queryFn: () => loadState({ data: ctx }),
    enabled: !!contextQuery.data,
    // Poll quickly while staff approval is pending so the guest sees the decision live.
    refetchInterval: (q) => {
      const s = q.state.data as Any;
      return s?.submitted?.some((o: Any) => o.approval_status === "pending") ? 2500 : 8000;
    },
    retry: false,
  });

  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [menuSearch, setMenuSearch] = useState("");
  const [tastes, setTastes] = useState<string[]>([]);
  const [period, setPeriod] = useState<string>("all");
  const [variantFor, setVariantFor] = useState<Any>(null);
  const [dishDetail, setDishDetail] = useState<Any>(null);
  const [justAdded, setJustAdded] = useState<{ name: string; suggestions: Any[]; reason: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [skipExtras, setSkipExtras] = useState(false);
  const [showWaiter, setShowWaiter] = useState(false);
  const [showOffers, setShowOffers] = useState(false);
  const [postOrderView, setPostOrderView] = useState<
    "home" | "wifi" | "promos" | "recommended" | "story" | "catering"
  >("home");
  const [showLoyalty, setShowLoyalty] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvalNotice, setApprovalNotice] = useState<{ kind: "approved" | "rejected"; at: number } | null>(null);
  const prevApproval = useRef<Map<string, string>>(new Map());

  const data = contextQuery.data as Any;
  const state = (stateQuery.data ?? data?.state) as Any;
  const cart: Any[] = state?.cart ?? [];
  const submitted: Any[] = state?.submitted ?? [];
  const prefs = state?.preferences ?? {};
  const guest = state?.guest ?? null;

  // Cancel any in-flight poll before writing mutation results, so a stale
  // refetch can't overwrite freshly added cart items (race with fast polling).
  const refresh = async (next: unknown) => {
    await queryClient.cancelQueries({ queryKey: ["order-state", tableId, token] });
    queryClient.setQueryData(["order-state", tableId, token], next);
  };

  const addMutation = useMutation({
    mutationFn: (v: { menuItemId: string; variantId?: string | null }) => add({ data: { ...ctx, ...v } }),
    onSuccess: refresh,
    onError: (e: Error) => setError(e.message),
  });
  const qtyMutation = useMutation({
    mutationFn: (v: { orderItemId: string; quantity: number }) => setQty({ data: { ...ctx, ...v } }),
    onSuccess: refresh,
  });
  const resetMutation = useMutation({
    mutationFn: () => reset({ data: ctx }),
    onSuccess: (r) => {
      refresh(r);
      setConfirmReset(false);
    },
  });
  const sendMutation = useMutation({
    mutationFn: (reviewedCart: string) => send({ data: { ...ctx, reviewedCart } }),
    onSuccess: (r) => {
      refresh(r);
      setSummaryOpen(false);
      setPostOrderView("home");
      setShowOffers(true);
    },
    onError: (e: Error) => setError(e.message),
  });
  const prefsMutation = useMutation({
    mutationFn: (v: Any) => savePrefs({ data: { ...ctx, ...v } }),
    onSuccess: (r) => {
      refresh(r);
      setShowWaiter(false);
    },
  });

  const items: Any[] = data?.items ?? [];
  const categories: Any[] = data?.categories ?? [];
  const variants: Any[] = data?.variants ?? [];
  const pairings: Any[] = data?.pairings ?? [];
  const learned: Any[] = data?.learnedPairings ?? [];
  const specials: Any[] = data?.specials ?? [];
  const offers: Any[] = data?.offers ?? [];

  const primary = (data?.restaurant?.primary_color as string) || "#6B1220";
  const accent = (data?.restaurant?.accent_color as string) || "#B7862E";

  const today = new Date().getDay();
  const specialIds = specials.filter((s) => s.day_of_week === today).map((s) => s.menu_item_id);

  const variantsOf = (itemId: string) => variants.filter((v) => v.menu_item_id === itemId);
  const priceLabel = (item: Any) => {
    const vs = variantsOf(item.id);
    if (!vs.length) return money(Number(item.base_price));
    return `from ${money(Math.min(...vs.map((v) => Number(v.price))))}`;
  };

  const cartTotal = cart.reduce((sum, l) => sum + Number(l.unit_price) * l.quantity, 0);
  const cartCount = cart.reduce((sum, l) => sum + l.quantity, 0);
  const cartItemIds = useMemo(() => new Set(cart.map((l) => l.menu_item_id)), [cart]);
  const cartGroups = useMemo(() => {
    const set = new Set<string>();
    cart.forEach((l) => {
      const item = items.find((i) => i.id === l.menu_item_id);
      if (item?.group_tag) set.add(item.group_tag);
    });
    return set;
  }, [cart, items]);

  const allergyBlocked = (item: Any) => {
    const allergies: string[] = prefs.allergies ?? [];
    if (!allergies.length) return false;
    const hay = `${item.name} ${item.notes ?? ""}`.toLowerCase();
    return allergies.some((a) => a.trim() && hay.includes(a.trim().toLowerCase()));
  };

  const presentCourses = new Set(cart.map((l) => optionalCourse(items.find((i) => i.id === l.menu_item_id) ?? { name: l.item_name })));
  const checkoutExtras = (["drink", "dessert", "coffee"] as const).flatMap((course) => presentCourses.has(course) ? [] : items.filter((i) => optionalCourse(i) === course && !cartItemIds.has(i.id) && !allergyBlocked(i)).slice(0, 2));

  const periodOk = (item: Any) => {
    return matchesMenuPeriod(item, period);
  };

  const filtered = items.filter(
    (i) => !allergyBlocked(i) && periodOk(i) && (tastes.length === 0 || tastes.some((t) => matchesTaste(i, t))),
  );

  const visibleCategories = categories.filter((c) => filtered.some((i) => i.category_id === c.id));
  const currentCategory =
    activeCategory === "all" || visibleCategories.some((c) => c.id === activeCategory)
      ? activeCategory
      : "all";
  const listItems = filtered.filter((i) => matchesMenuSearch(i, menuSearch) && (menuSearch.trim() || currentCategory === "all" || i.category_id === currentCategory));
  const menuSections = visibleCategories.filter((c) => listItems.some((i) => i.category_id === c.id));

  // Chef's picks / learned recommendations
  const recommended = useMemo(() => {
    if (cartItemIds.size) {
      const scores = new Map<string, number>();
      learned.forEach((s) => {
        if (cartItemIds.has(s.item_a) && !cartItemIds.has(s.item_b))
          scores.set(s.item_b, (scores.get(s.item_b) ?? 0) + Number(s.co_orders));
      });
      const learnedItems = [...scores.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => items.find((i) => i.id === id))
        .filter(Boolean) as Any[];
      const targets = new Set(
        pairings.filter((p) => cartGroups.has(p.source_group)).map((p) => p.target_group as string),
      );
      const chefItems = items.filter((i) => i.group_tag && targets.has(i.group_tag) && !cartGroups.has(i.group_tag));
      const merged = [...learnedItems, ...chefItems].filter(
        (i, idx, arr) => arr.findIndex((x) => x.id === i.id) === idx && !allergyBlocked(i),
      );
      if (merged.length) return merged;
    }
    return items.filter((i) => i.is_popular && !allergyBlocked(i));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartItemIds, cartGroups, learned, pairings, items, prefs.allergies]);

  const recTitle = cartItemIds.size
    ? learned.length
      ? "Guests often add"
      : "Chef recommends with your order"
    : "Chef's picks";

  useEffect(() => {
    if (data && !prefs.partySize && !submitted.length && !cart.length) setShowWaiter(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!data]);

  // Watch for staff approval decisions and surface them without a refresh.
  useEffect(() => {
    const prev = prevApproval.current;
    let notice: { kind: "approved" | "rejected"; at: number } | null = null;
    submitted.forEach((o: Any) => {
      const before = prev.get(o.id);
      if (before === "pending" && o.approval_status === "accepted") notice = { kind: "approved", at: Date.now() };
      if (before === "pending" && (o.approval_status === "rejected" || o.approval_status === "unavailable"))
        notice = { kind: "rejected", at: Date.now() };
      prev.set(o.id, o.approval_status);
    });
    if (notice) {
      setApprovalNotice(notice);
      const t = setTimeout(() => setApprovalNotice(null), 12000);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [submitted]);

  const pendingOrders = submitted.filter((o: Any) => o.approval_status === "pending");

  async function addItem(item: Any, variantId?: string | null) {
    setError(null);
    await addMutation.mutateAsync({ menuItemId: item.id, variantId: variantId ?? null });
    setVariantFor(null);
    const group = item.group_tag as string | null;
    const rule = group ? pairings.find((p) => p.source_group === group && !cartGroups.has(p.target_group)) : null;
    const learnedIds = learned
      .filter((s) => s.item_a === item.id)
      .sort((a, b) => b.co_orders - a.co_orders)
      .map((s) => s.item_b);
    const suggestions = [
      ...learnedIds.map((id) => items.find((i) => i.id === id)),
      ...(rule ? items.filter((i) => i.group_tag === rule.target_group) : []),
    ]
      .filter(Boolean)
      .filter((i: Any) => !cartItemIds.has(i.id) && !allergyBlocked(i))
      .slice(0, 3) as Any[];
    if (suggestions.length && !summaryOpen)
      setJustAdded({
        name: item.name,
        suggestions,
        reason: learnedIds.length ? "Guests usually pair these" : rule?.reason || "Goes well together",
      });
  }

  function onAddTap(item: Any) {
    const vs = variantsOf(item.id);
    if (vs.length) setVariantFor(item);
    else void addItem(item);
  }

  if (contextQuery.isLoading) return <CenterMessage>Loading your table…</CenterMessage>;
  if (contextQuery.error || !data)
    return (
      <CenterMessage>
        {(contextQuery.error as Error)?.message ?? "This table link isn't valid. Please ask a staff member for help."}
      </CenterMessage>
    );

  return (
    <div className="min-h-screen pb-32" style={{ backgroundColor: "#F7F4EE", color: "#201B17" }}>
      <header className="px-4 pb-5 pt-6" style={{ backgroundColor: primary, color: "#fff" }}>
        <div className="mx-auto max-w-2xl">
          <div className="flex items-center gap-3">
            {data.restaurant.logo_url ? (
              <img src={data.restaurant.logo_url} alt="" className="h-12 w-12 rounded-full object-cover" />
            ) : (
              <div
                className="grid h-12 w-12 place-items-center rounded-full text-lg font-semibold"
                style={{ backgroundColor: accent }}
              >
                {String(data.restaurant.name).charAt(0)}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <h1 className="truncate text-xl font-semibold" style={{ fontFamily: "Georgia, serif" }}>
                {data.restaurant.name}
              </h1>
              <p className="truncate text-xs uppercase tracking-[0.18em] opacity-80">{data.branch?.name}</p>
            </div>
            <button
              onClick={() => setConfirmReset(true)}
              className="rounded-full border border-white/30 px-3 py-1.5 text-xs"
            >
              Start over
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs">
            <Chip>Table {data.table.table_number}</Chip>
            {state?.waiterName && <Chip>Your waiter · {state.waiterName}</Chip>}
            <button onClick={() => setShowLoyalty(true)}>
              <Chip>{guest ? `${guest.points} points` : "Join rewards"}</Chip>
            </button>
            <button onClick={() => setShowWaiter(true)}>
              <Chip>Help me choose</Chip>
            </button>
          </div>
        </div>
      </header>

      {/* live approval status — no refresh needed */}
      {pendingOrders.length > 0 && (
        <div role="status" className="sticky top-0 z-30 border-b border-amber-200 bg-amber-50 px-4 py-3">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <span className="relative flex h-3 w-3 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60 motion-safe:animate-ping" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-600" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-900">
                Awaiting staff approval
              </p>
              <p className="text-xs text-amber-800/80">
                {pendingOrders.length === 1
                  ? "Your order was sent — a staff member is confirming it before it goes to the kitchen."
                  : `${pendingOrders.length} orders are waiting for staff confirmation.`}
              </p>
            </div>
          </div>
        </div>
      )}
      {approvalNotice && pendingOrders.length === 0 && (
        <div
          role="status"
          className={`sticky top-0 z-30 border-b px-4 py-3 ${
            approvalNotice.kind === "approved"
              ? "border-emerald-200 bg-emerald-50"
              : "border-rose-200 bg-rose-50"
          }`}
        >
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <span
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-white ${
                approvalNotice.kind === "approved" ? "bg-emerald-600" : "bg-rose-700"
              }`}
            >
              {approvalNotice.kind === "approved" ? "✓" : "!"}
            </span>
            <p
              className={`text-sm font-semibold ${
                approvalNotice.kind === "approved" ? "text-emerald-900" : "text-rose-900"
              }`}
            >
              {approvalNotice.kind === "approved"
                ? "Approved — your order is now with the kitchen."
                : "This order couldn't be accepted — your waiter will come over to help."}
            </p>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-2xl">
        {/* current order status, first thing a returning guest sees */}
        {submitted.length > 0 && (
          <Panel title="Your order status">
            {state?.restaurantNote && (
              <p className="mt-1 rounded-xl bg-[#F7F4EE] px-3 py-2 text-xs opacity-80">{state.restaurantNote}</p>
            )}
            {submitted.map((o) => (
              <div key={o.id} className="py-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs uppercase tracking-[0.14em] opacity-60">
                    {new Date(o.submitted_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                  <span
                    className="rounded-full px-3 py-1 text-xs font-semibold text-white"
                    style={{ backgroundColor: o.approval_status === "unavailable" ? "#9F1239" : primary }}
                  >
                    {o.allDone
                      ? "Served"
                      : o.allReady
                        ? "Ready"
                        : (STATUS_LABEL[o.approval_status] ?? o.approval_status)}
                  </span>
                </div>
                <p className="mt-1 text-xs opacity-70">
                  {o.approval_status === "pending"
                    ? "Awaiting staff approval — your waiter is confirming this order."
                    : o.approval_status === "unavailable"
                      ? "Something on this order isn't available — your waiter will come over."
                      : o.allDone
                        ? "Enjoy your meal."
                        : o.allReady
                          ? "Ready — on its way to your table."
                          : o.minutesLeft !== null && o.minutesLeft > 0
                            ? `Ready in about ${o.minutesLeft} min`
                            : "Any moment now"}
                </p>
                {o.status_note && <p className="mt-1 text-xs opacity-70">{o.status_note}</p>}
                <div className="mt-2 space-y-1">
                  {o.order_items.map((l: Any) => (
                    <div key={l.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0">
                        {l.quantity} × {l.item_name}
                        {l.variant_name ? ` · ${l.variant_name}` : ""}
                        {l.added_by === "staff" && (
                          <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 align-middle text-[10px] font-semibold uppercase tracking-wide text-sky-800">
                            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-500" />
                            New · added by your waiter
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 text-xs opacity-60">
                        {o.approval_status === "pending"
                          ? "Waiting to be confirmed"
                          : (STATUS_LABEL[l.status] ?? l.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </Panel>
        )}

        {/* recommendations, high on the page */}
        {recommended.length > 0 && cartCount > 0 && (
          <section className="mt-4 px-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">{recTitle}</p>
            <div className="-mx-4 mt-2 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {recommended.slice(0, 8).map((i) => (
                <div key={i.id} className="w-44 shrink-0 rounded-2xl bg-white p-3 shadow-sm">
                  <p className="text-sm font-medium leading-tight">{i.name}</p>
                  {i.notes && <p className="mt-1 line-clamp-2 text-xs opacity-60">{i.notes}</p>}
                  <div className="mt-3 flex items-center justify-between">
                    <span className="text-sm font-semibold" style={{ color: accent }}>
                      {priceLabel(i)}
                    </span>
                    <button
                      onClick={() => onAddTap(i)}
                      className="grid h-8 w-8 place-items-center rounded-full text-white"
                      style={{ backgroundColor: accent }}
                      aria-label={`Add ${i.name}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* categories */}
        <div className="sticky top-0 z-20 px-4 bg-background">
          <MenuNavigator categories={visibleCategories} active={currentCategory} onCategory={(id) => { setActiveCategory(id); setMenuSearch(""); }} search={menuSearch} onSearch={setMenuSearch} count={listItems.length} filterCount={tastes.length + (period === "all" ? 0 : 1)} filters={<div className="space-y-4"><div><h3 className="mb-2 text-sm font-semibold">Meal time</h3><div className="grid grid-cols-2 gap-2">{PERIODS.map((p) => <Button key={p.id} variant={period === p.id ? "default" : "outline"} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</Button>)}</div></div><div><h3 className="mb-2 text-sm font-semibold">Tastes</h3><div className="grid grid-cols-2 gap-2">{TASTES.map((t) => <Button key={t.id} variant={tastes.includes(t.id) ? "default" : "outline"} aria-pressed={tastes.includes(t.id)} className="h-auto min-h-10 whitespace-normal text-xs" onClick={() => setTastes((v) => v.includes(t.id) ? v.filter((x) => x !== t.id) : [...v, t.id])}>{t.label}</Button>)}</div></div><Button variant="ghost" className="w-full" onClick={() => { setTastes([]); setPeriod("all"); }}>Reset filters</Button></div>} />
        </div>

        {filtered.some((i) => specialIds.includes(i.id)) && (
          <Panel title="Today's special">
            {filtered
              .filter((i) => specialIds.includes(i.id))
              .map((i) => (
                <ItemRow
                  key={i.id}
                  item={i}
                  accent={accent}
                  priceLabel={priceLabel(i)}
                  inCart={cart.filter((l) => l.menu_item_id === i.id).reduce((s, l) => s + l.quantity, 0)}
                  onAdd={() => onAddTap(i)}
                  onView={() => setDishDetail(i)}
                />
              ))}
          </Panel>
        )}

        {menuSections.map((category) => <section key={category.id} aria-label={category.name} className="mx-4 pt-4">
          <div className="mb-1 flex min-h-16 items-center justify-between gap-3 border-b border-border pb-2"><div className="min-w-0"><h2 className="text-lg font-semibold">{category.name}</h2><p className="mt-1 text-xs text-muted-foreground">{listItems.filter((i) => i.category_id === category.id).length} dishes</p></div><CategoryPhotos name={category.name} urls={category.image_urls} /></div>
          {listItems.filter((i) => i.category_id === category.id).map((i) => (
            <ItemRow
              key={i.id}
              item={i}
              accent={accent}
              priceLabel={priceLabel(i)}
              inCart={cart.filter((l) => l.menu_item_id === i.id).reduce((s, l) => s + l.quantity, 0)}
              onAdd={() => onAddTap(i)}
              onView={() => setDishDetail(i)}
            />
          ))}
        </section>)}
        {items.some((i) => i.notes?.includes(MENU_PRICE_NOTICE)) && <p className="mx-4 mt-3 text-xs text-muted-foreground">{MENU_PRICE_NOTICE}</p>}
          {listItems.length === 0 && (
            <p className="py-6 text-center text-sm opacity-60">Nothing matches those choices right now.</p>
          )}

        <Panel title="Rewards">
          {guest ? (
            <div className="py-2">
              <p className="text-sm">
                <span className="font-semibold" style={{ color: accent }}>
                  {Math.round(Number(guest.points))} points
                </span>{" "}
                · {guest.visits} {guest.visits === 1 ? "visit" : "visits"}
              </p>
              <p className="mt-1 text-xs opacity-60">Points are added automatically every time you order here.</p>
            </div>
          ) : (
            <div className="py-2">
              <p className="text-sm opacity-80">Collect points on every order with just your phone number.</p>
              <button
                onClick={() => setShowLoyalty(true)}
                className="mt-3 rounded-full px-4 py-2 text-sm font-semibold text-white"
                style={{ backgroundColor: primary }}
              >
                Join rewards
              </button>
            </div>
          )}
        </Panel>


        {error && <p className="mx-4 mt-4 text-sm text-red-700">{error}</p>}
      </div>

      <RestaurantCredit />

      {/* expanding order summary */}
      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 px-4">
          <div className="mx-auto flex max-w-md items-center gap-3 rounded-2xl border border-[#E7E0D5] bg-white p-2 shadow-xl">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setSummaryOpen(true)}
              className="h-14 min-w-0 flex-1 justify-start gap-3 rounded-xl px-3"
            >
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full" style={{ backgroundColor: accent, color: "#fff" }}>
                <ConciergeBell className="h-5 w-5" aria-hidden="true" />
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#201B17] px-1 text-[10px] text-white">
                  {cartCount}
                </span>
              </span>
              <span className="min-w-0 text-left">
                <span className="block text-xs font-medium opacity-60">Your order</span>
                <span className="block text-base font-semibold" style={{ color: accent }}>{money(cartTotal)}</span>
              </span>
            </Button>
            <Button
              type="button"
              onClick={() => { setSkipExtras(false); setSummaryOpen(true); }}
              disabled={sendMutation.isPending}
              className="h-12 rounded-xl px-5 text-sm"
              style={{ backgroundColor: primary }}
            >
              Review order
            </Button>
          </div>
        </div>
      )}

      {summaryOpen && (
        <Sheet onClose={() => setSummaryOpen(false)} title="Review your order" icon={<ConciergeBell className="h-6 w-6" />}>
          <div className="max-h-[42vh] overflow-y-auto pr-1">
            {cart.map((l) => (
              <div key={l.id} className="flex items-center gap-3 border-b border-[#F0EBE1] py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{l.item_name}{l.variant_name ? ` · ${l.variant_name}` : ""}</p>
                  <p className="text-xs opacity-60">{money(Number(l.unit_price))} each</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon" aria-label={`Remove one ${l.item_name}`} disabled={qtyMutation.isPending || sendMutation.isPending} className="size-11 rounded-full" onClick={() => qtyMutation.mutate({ orderItemId: l.id, quantity: l.quantity - 1 })}>–</Button>
                  <span className="w-5 text-center text-sm">{l.quantity}</span>
                  <Button type="button" size="icon" aria-label={`Add one ${l.item_name}`} disabled={qtyMutation.isPending || sendMutation.isPending} className="size-11 rounded-full" style={{ backgroundColor: accent }} onClick={() => qtyMutation.mutate({ orderItemId: l.id, quantity: l.quantity + 1 })}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
            ))}
          </div>
          {!skipExtras && checkoutExtras.length > 0 && <section className="mt-4 border-t border-border pt-3"><div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Drinks, dessert or coffee?</h3><Button variant="ghost" className="h-11" onClick={() => setSkipExtras(true)}>Skip extras</Button></div><div className="space-y-2">{checkoutExtras.map((item) => <div key={item.id} className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{priceLabel(item)}</p></div><Button variant="outline" size="icon" className="size-11 shrink-0" aria-label={`Add ${item.name} to order`} disabled={addMutation.isPending || sendMutation.isPending} onClick={() => onAddTap(item)}><Plus className="size-4" /></Button></div>)}</div></section>}
          <p className="mt-4 text-sm text-muted-foreground">Your waiter will approve this order before it reaches the kitchen.</p>
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          <div className="mt-4 flex items-center justify-between border-t border-[#F0EBE1] pt-4">
            <div><p className="text-xs opacity-60">Total</p><p className="text-xl font-semibold" style={{ color: accent }}>{money(cartTotal)}</p></div>
            <Button type="button" className="h-11 px-4" disabled={!cartCount || sendMutation.isPending || qtyMutation.isPending || addMutation.isPending} onClick={() => sendMutation.mutate(reviewedCartKey(cart))}>{sendMutation.isPending ? "Sending…" : "Confirm & send"}</Button>
          </div>
        </Sheet>
      )}

      {variantFor && (
        <Sheet onClose={() => setVariantFor(null)} title={String(variantFor.name)}>
          <div className="space-y-2">
            {variantsOf(variantFor.id).map((v) => (
              <button
                key={v.id}
                onClick={() => void addItem(variantFor, v.id)}
                className="flex w-full items-center justify-between rounded-xl border border-[#E7E0D5] px-4 py-3 text-left"
              >
                <span className="text-sm font-medium">{v.variant_name}</span>
                <span className="text-sm font-semibold" style={{ color: accent }}>
                  {money(Number(v.price))}
                </span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {dishDetail && (
        <Sheet onClose={() => setDishDetail(null)} title={String(dishDetail.name)}>
          {(() => {
            const category = categories.find((c: Any) => c.id === dishDetail.category_id);
            const photo = dishDetail.image_url || category?.image_urls?.[0] || null;
            const notes = menuDishNotes(dishDetail.notes);
            return (
              <div>
                {photo && (
                  <img
                    src={photo}
                    alt={String(dishDetail.name)}
                    className="h-48 w-full rounded-2xl object-cover"
                  />
                )}
                <div className="mt-3 flex items-center justify-between gap-3">
                  <p className="text-lg font-semibold" style={{ color: accent }}>
                    {priceLabel(dishDetail)}
                  </p>
                  <div className="flex gap-1 text-xs">
                    {dishDetail.is_veg && <span className="rounded-full bg-green-100 px-2 py-1 text-green-800">Vegetarian</span>}
                    {dishDetail.is_spicy && <span className="rounded-full bg-red-100 px-2 py-1 text-red-800">Spicy</span>}
                  </div>
                </div>
                {notes && <p className="mt-3 text-sm opacity-80">{notes}</p>}
                {dishDetail.ingredients && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">Ingredients</p>
                    <p className="mt-1 text-sm opacity-80">{dishDetail.ingredients}</p>
                  </div>
                )}
                {dishDetail.preparation && (
                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">How it's prepared</p>
                    <p className="mt-1 text-sm opacity-80">{dishDetail.preparation}</p>
                  </div>
                )}
                {!notes && !dishDetail.ingredients && !dishDetail.preparation && !photo && (
                  <p className="mt-3 text-sm opacity-60">The restaurant hasn't added details for this dish yet.</p>
                )}
                <Button
                  type="button"
                  className="mt-5 h-12 w-full rounded-xl text-sm"
                  style={{ backgroundColor: primary }}
                  onClick={() => {
                    const item = dishDetail;
                    setDishDetail(null);
                    onAddTap(item);
                  }}
                >
                  Add to my order
                </Button>
              </div>
            );
          })()}
        </Sheet>
      )}

      {justAdded && (
        <Sheet onClose={() => setJustAdded(null)} title={`${justAdded.name} added`}>
          <p className="text-sm opacity-70">{justAdded.reason}</p>
          <div className="mt-4 space-y-2">
            {justAdded.suggestions.map((s) => (
              <button
                key={s.id}
                onClick={() => {
                  setJustAdded(null);
                  onAddTap(s);
                }}
                className="flex w-full items-center justify-between rounded-xl border border-[#E7E0D5] px-4 py-3 text-left"
              >
                <span className="text-sm font-medium">{s.name}</span>
                <span className="text-sm font-semibold" style={{ color: accent }}>
                  {priceLabel(s)}
                </span>
              </button>
            ))}
          </div>
          <button
            onClick={() => setJustAdded(null)}
            className="mt-4 w-full rounded-xl border border-[#E7E0D5] py-3 text-sm font-medium"
          >
            No thanks
          </button>
        </Sheet>
      )}

      {showWaiter && (
        <WaiterSheet
          accent={accent}
          primary={primary}
          prefs={prefs}
          busy={prefsMutation.isPending}
          onClose={() => setShowWaiter(false)}
          onSave={(v) => prefsMutation.mutate(v)}
        />
      )}

      {showLoyalty && (
        <LoyaltySheet
          accent={accent}
          primary={primary}
          guest={guest}
          onClose={() => setShowLoyalty(false)}
          onRequest={(phone) => sendOtp({ data: { ...ctx, phone } })}
          onVerify={async (phone, code, fullName) => {
            const r = await checkOtp({ data: { ...ctx, phone, code, fullName } });
            refresh(r);
          }}
        />
      )}

      {showOffers && (
        <Sheet onClose={() => setShowOffers(false)} title="Thank you — your order is sent" icon={<ChefHat className="h-6 w-6" />}>
          <PostOrderExperience
            view={postOrderView}
            setView={setPostOrderView}
            restaurant={data.restaurant}
            offers={offers}
            recommended={recommended}
            priceLabel={priceLabel}
            guest={guest}
            primary={primary}
            accent={accent}
            onAdd={(item) => { setShowOffers(false); onAddTap(item); }}
            onRewards={() => { setShowOffers(false); setShowLoyalty(true); }}
            onMoreItems={() => setShowOffers(false)}
          />
        </Sheet>
      )}

      {confirmReset && (
        <Sheet onClose={() => setConfirmReset(false)} title="Clear this table's order?">
          <p className="text-sm opacity-70">
            This removes everything your table has added but not yet sent to the kitchen.
          </p>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => setConfirmReset(false)}
              className="flex-1 rounded-xl border border-[#E7E0D5] py-3 text-sm font-medium"
            >
              Keep it
            </button>
            <button
              onClick={() => resetMutation.mutate()}
              className="flex-1 rounded-xl bg-red-700 py-3 text-sm font-semibold text-white"
            >
              Clear order
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded-full bg-white/15 px-3 py-1 text-xs">{children}</span>;
}

function Pill({
  children,
  active,
  accent,
  onClick,
}: {
  children: React.ReactNode;
  active: boolean;
  accent: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="shrink-0 rounded-full px-4 py-2 text-sm font-medium"
      style={
        active
          ? { backgroundColor: accent, color: "#fff" }
          : { backgroundColor: "#fff", color: "#201B17", border: "1px solid #E7E0D5" }
      }
    >
      {children}
    </button>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mx-4 mt-4 rounded-2xl bg-white p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">{title}</p>
      <div className="mt-1 divide-y divide-[#F0EBE1]">{children}</div>
    </section>
  );
}

function ItemRow({
  item,
  accent,
  priceLabel,
  inCart,
  onAdd,
  onView,
}: {
  item: Any;
  accent: string;
  priceLabel: string;
  inCart: number;
  onAdd: () => void;
  onView?: () => void;
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      <button type="button" onClick={onView} className="min-w-0 flex-1 text-left" aria-label={`View ${item.name} details`}>
        <p className="text-sm font-medium leading-tight">
          {item.name}
          {item.is_spicy && <span className="ml-1">🌶️</span>}
          {item.is_veg && <span className="ml-1 text-green-700">•</span>}
          {inCart > 0 && (
            <span className="ml-2 rounded-full bg-[#F0EBE1] px-2 py-0.5 text-xs font-semibold">{inCart} added</span>
          )}
        </p>
        {menuDishNotes(item.notes) && <p className="mt-0.5 text-xs opacity-60">{menuDishNotes(item.notes)}</p>}
      </button>
      <span className="text-sm font-semibold" style={{ color: accent }}>
        {priceLabel}
      </span>
      <button
        onClick={onAdd}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white"
        style={{ backgroundColor: accent }}
        aria-label={`Add ${item.name}`}
      >
        +
      </button>
    </div>
  );
}

function WaiterSheet({
  prefs,
  accent,
  primary,
  busy,
  onClose,
  onSave,
}: {
  prefs: Any;
  accent: string;
  primary: string;
  busy: boolean;
  onClose: () => void;
  onSave: (v: Any) => void;
}) {
  const [partySize, setPartySize] = useState<number>(prefs.partySize ?? 2);
  const [appetite, setAppetite] = useState<string>(prefs.appetite ?? "normal");
  const [allergies, setAllergies] = useState<string>((prefs.allergies ?? []).join(", "));
  const [diet, setDiet] = useState<string[]>(prefs.dietPreferences ?? []);

  return (
    <Sheet onClose={onClose} title="Let us help you choose">
      <p className="text-sm opacity-70">A few quick questions — or skip and browse the menu yourself.</p>
      <div className="mt-4 space-y-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">How many of you?</p>
          <div className="mt-2 flex gap-2">
            {[1, 2, 3, 4, 6, 8].map((n) => (
              <Pill key={n} active={partySize === n} accent={accent} onClick={() => setPartySize(n)}>
                {n}
              </Pill>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">How hungry?</p>
          <div className="mt-2 flex gap-2">
            {["light", "normal", "very"].map((a) => (
              <Pill key={a} active={appetite === a} accent={accent} onClick={() => setAppetite(a)}>
                {a === "light" ? "Just a bite" : a === "normal" ? "Normal" : "Very hungry"}
              </Pill>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">Preferences</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {TASTES.map((t) => (
              <Pill
                key={t.id}
                active={diet.includes(t.id)}
                accent={accent}
                onClick={() => setDiet((v) => (v.includes(t.id) ? v.filter((x) => x !== t.id) : [...v, t.id]))}
              >
                {t.label}
              </Pill>
            ))}
          </div>
        </div>
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">Any allergies?</p>
          <input
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder="e.g. peanut, prawn"
            className="mt-2 w-full rounded-xl border border-[#E7E0D5] px-4 py-3 text-sm"
          />
          <p className="mt-1 text-xs opacity-60">We hide dishes that mention these, but always tell your waiter too.</p>
        </div>
      </div>
      <div className="mt-5 flex gap-2">
        <button onClick={onClose} className="flex-1 rounded-xl border border-[#E7E0D5] py-3 text-sm font-medium">
          Skip
        </button>
        <button
          disabled={busy}
          onClick={() =>
            onSave({
              partySize,
              appetite,
              allergies: allergies.split(",").map((a) => a.trim()).filter(Boolean),
              dietPreferences: diet,
            })
          }
          className="flex-1 rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: primary }}
        >
          {busy ? "Saving…" : "Show me dishes"}
        </button>
      </div>
    </Sheet>
  );
}

function LoyaltySheet({
  guest,
  accent,
  primary,
  onClose,
  onRequest,
  onVerify,
}: {
  guest: Any;
  accent: string;
  primary: string;
  onClose: () => void;
  onRequest: (phone: string) => Promise<Any>;
  onVerify: (phone: string, code: string, fullName: string) => Promise<void>;
}) {
  const [phone, setPhone] = useState("");
  const [fullName, setFullName] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [hint, setHint] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (guest) {
    return (
      <Sheet onClose={onClose} title="Your rewards">
        <p className="text-sm opacity-70">{guest.full_name ? `${guest.full_name}, ` : ""}you're signed up.</p>
        <div className="mt-4 rounded-xl border border-[#E7E0D5] p-4">
          <p className="text-3xl font-semibold" style={{ color: accent }}>
            {guest.points}
          </p>
          <p className="text-sm opacity-60">points · {guest.visits} visit(s)</p>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} title="Join the rewards club">
      <p className="text-sm opacity-70">Earn points on every order. Just your phone number — no password.</p>
      <div className="mt-4 space-y-3">
        <input
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Your name (optional)"
          className="w-full rounded-xl border border-[#E7E0D5] px-4 py-3 text-sm"
        />
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          placeholder="Phone number"
          inputMode="tel"
          className="w-full rounded-xl border border-[#E7E0D5] px-4 py-3 text-sm"
        />
        {stage === "code" && (
          <input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="6-digit code"
            inputMode="numeric"
            className="w-full rounded-xl border border-[#E7E0D5] px-4 py-3 text-sm"
          />
        )}
        {hint && <p className="text-sm text-emerald-700">{hint}</p>}
        {err && <p className="text-sm text-red-700">{err}</p>}
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr(null);
            try {
              if (stage === "phone") {
                const r = await onRequest(phone);
                setStage("code");
                setHint(r?.code ? `Your code is ${r.code}` : "Code sent");
              } else {
                await onVerify(phone, code, fullName);
                onClose();
              }
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Something went wrong");
            } finally {
              setBusy(false);
            }
          }}
          className="w-full rounded-xl py-3 text-sm font-semibold text-white disabled:opacity-60"
          style={{ backgroundColor: primary }}
        >
          {busy ? "Please wait…" : stage === "phone" ? "Send my code" : "Confirm"}
        </button>
      </div>
    </Sheet>
  );
}

type PostOrderView = "home" | "wifi" | "promos" | "recommended" | "story" | "catering";

function PostOrderExperience({
  view,
  setView,
  restaurant,
  offers,
  recommended,
  priceLabel,
  guest,
  primary,
  accent,
  onAdd,
  onRewards,
  onMoreItems,
}: {
  view: PostOrderView;
  setView: (view: PostOrderView) => void;
  restaurant: Any;
  offers: Any[];
  recommended: Any[];
  priceLabel: (item: Any) => string;
  guest: Any;
  primary: string;
  accent: string;
  onAdd: (item: Any) => void;
  onRewards: () => void;
  onMoreItems: () => void;
}) {
  const promotionOffers = offers.filter((offer) => !["catering", "party", "event"].includes(String(offer.kind).toLowerCase()));
  const cateringOffers = offers.filter((offer) => ["catering", "party", "event"].includes(String(offer.kind).toLowerCase()));

  if (view !== "home") {
    const titles: Record<Exclude<PostOrderView, "home">, string> = {
      wifi: "Free WiFi",
      promos: "Offers for your table",
      recommended: "What diners recommend",
      story: `Our story`,
      catering: "Catering & celebrations",
    };
    return (
      <div>
        <Button type="button" variant="ghost" className="-ml-3 h-9 px-3 text-sm" onClick={() => setView("home")}>
          ← Back
        </Button>
        <h3 className="mt-2 text-xl font-semibold">{titles[view]}</h3>

        {view === "wifi" && (
          <div className="mt-4 rounded-xl border border-[#E7E0D5] bg-[#F7F4EE] p-4">
            {restaurant.wifi_ssid ? (
              <>
                <p className="text-xs uppercase tracking-[0.14em] opacity-55">Network</p>
                <p className="mt-1 text-base font-semibold">{restaurant.wifi_ssid}</p>
                <p className="mt-3 text-xs uppercase tracking-[0.14em] opacity-55">Password</p>
                <p className="mt-1 text-base font-semibold">{restaurant.wifi_password || "No password needed"}</p>
              </>
            ) : (
              <p className="text-sm opacity-70">Please ask your waiter for today&apos;s WiFi details.</p>
            )}
          </div>
        )}

        {view === "promos" && (
          <OfferList offers={promotionOffers} empty="There are no table offers today. Please check again next time." />
        )}

        {view === "catering" && (
          <OfferList offers={cateringOffers} empty="Ask your waiter about private events, celebrations and catering." />
        )}

        {view === "story" && (
          <div className="mt-4 border-l-2 pl-4" style={{ borderColor: accent }}>
            <p className="text-base font-semibold">{restaurant.name}</p>
            <p className="mt-2 text-sm leading-6 opacity-75">
              {restaurant.description || `Discover the food, hospitality and story behind ${restaurant.name}. Ask your waiter to tell you more about the restaurant.`}
            </p>
          </div>
        )}

        {view === "recommended" && (
          <div className="mt-4 space-y-2">
            {recommended.slice(0, 5).map((item) => (
              <div key={item.id} className="flex items-center gap-3 rounded-xl border border-[#E7E0D5] px-3 py-3">
                <Heart className="h-4 w-4 shrink-0" style={{ color: accent }} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{item.name}</p>
                  <p className="text-xs opacity-60">{priceLabel(item)}</p>
                </div>
                <Button type="button" size="icon" className="h-8 w-8 rounded-full" style={{ backgroundColor: accent }} onClick={() => onAdd(item)} aria-label={`Add ${item.name}`}>
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            ))}
            {recommended.length === 0 && <p className="py-5 text-sm opacity-65">Diner favourites will appear here as more guests order.</p>}
          </div>
        )}
      </div>
    );
  }

  const choices = [
    { id: "wifi" as const, label: "Free WiFi", detail: "Network & password", icon: Wifi },
    { id: "promos" as const, label: "Promos", detail: "Offers for your table", icon: Gift },
    { id: "recommended" as const, label: "Diners recommend", detail: "Popular pairings", icon: Heart },
    { id: "story" as const, label: "Our story", detail: `Meet ${restaurant.name}`, icon: History },
    { id: "catering" as const, label: "Catering & events", detail: "Parties and celebrations", icon: PartyPopper },
  ];

  return (
    <div>
      <p className="text-sm leading-6 opacity-70">
        Your order is waiting for staff approval. What would you like to explore while you wait?
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {choices.map(({ id, label, detail, icon: Icon }, index) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            onClick={() => setView(id)}
            className={`h-auto min-h-24 flex-col items-start justify-between rounded-xl p-3 text-left ${index === choices.length - 1 ? "col-span-2" : ""}`}
          >
            <Icon className="h-5 w-5" style={{ color: accent }} aria-hidden="true" />
            <span className="mt-3 w-full">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="mt-0.5 block text-xs font-normal opacity-55">{detail}</span>
            </span>
          </Button>
        ))}
      </div>
      <RateVisit accent={accent} />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={onMoreItems}>
          <UtensilsCrossed className="mr-2 h-4 w-4" /> Add more items
        </Button>
        <Button type="button" className="h-11 rounded-xl" style={{ backgroundColor: primary }} onClick={onRewards}>
          <Award className="mr-2 h-4 w-4" /> {guest ? `${guest.points} points` : "Join rewards"}
        </Button>
      </div>
    </div>
  );
}

function OfferList({ offers, empty }: { offers: Any[]; empty: string }) {
  if (!offers.length) return <p className="mt-4 rounded-xl bg-[#F7F4EE] p-4 text-sm opacity-70">{empty}</p>;
  return (
    <div className="mt-4 space-y-2">
      {offers.map((offer) => (
        <div key={offer.id} className="rounded-xl border border-[#E7E0D5] p-4">
          <p className="text-xs uppercase tracking-[0.14em] opacity-50">{offer.kind}</p>
          <p className="mt-1 text-sm font-semibold">{offer.title}</p>
          {offer.body && <p className="mt-1 text-sm leading-5 opacity-70">{offer.body}</p>}
        </div>
      ))}
    </div>
  );
}

function Sheet({ title, children, onClose, icon }: { title: string; children: React.ReactNode; onClose: () => void; icon?: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#E7E0D5] bg-white p-5 shadow-2xl"
        style={{ color: "#201B17" }}
        onClick={(e) => e.stopPropagation()}
      >
        <Button type="button" variant="ghost" size="icon" className="absolute right-3 top-3 h-9 w-9 rounded-full" onClick={onClose} aria-label="Close">
          <X className="h-4 w-4" />
        </Button>
        <div>
          {icon && <div className="mb-3 grid h-11 w-11 place-items-center rounded-full bg-[#F7F4EE]">{icon}</div>}
          <h2 className="pr-10 text-xl font-semibold">{title}</h2>
          <div className="mt-3">{children}</div>
        </div>
      </div>
    </div>
  );
}

function CenterMessage({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="grid min-h-screen place-items-center px-6 text-center text-sm"
      style={{ backgroundColor: "#F7F4EE", color: "#201B17" }}
    >
      {children}
    </div>
  );
}

function RateVisit({ accent }: { accent: string }) {
  const params = Route.useParams();
  const { token } = Route.useSearch();
  const rate = useServerFn(rateVisit);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  if (sent) return <p className="mt-4 rounded-xl bg-[#F7F4EE] p-3 text-center text-sm">Thank you for your rating!</p>;
  return (
    <div className="mt-4 rounded-xl border border-[#E7E0D5] p-3">
      <p className="text-sm font-medium">How was your visit?</p>
      <div className="mt-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n} stars`} onClick={() => setStars(n)} className="p-1.5 text-2xl leading-none" style={{ color: n <= stars ? accent : "#D6CFC4" }}>
            ★
          </button>
        ))}
      </div>
      {stars > 0 && (
        <div className="mt-2 flex gap-2">
          <input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Anything to add? (optional)" className="h-11 min-w-0 flex-1 rounded-lg border border-[#E7E0D5] px-3 text-sm" />
          <Button
            type="button"
            className="h-11 rounded-lg"
            style={{ backgroundColor: accent }}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await rate({ data: { ...params, token, rating: stars, ...(comment ? { comment } : {}) } });
                setSent(true);
              } finally {
                setBusy(false);
              }
            }}
          >
            Send
          </Button>
        </div>
      )}
    </div>
  );
}
