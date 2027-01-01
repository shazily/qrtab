import { orderingCopy, type OrderingLanguage } from "@/lib/ordering-copy";
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel } from "@/components/ui/alert-dialog";
import { normalizeWizard, type GuestWizard } from "@/lib/guest-wizard";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  Award,
  Star,
  Copy,
  ExternalLink,
  Tag,
  ChefHat,
  ConciergeBell,
  Gift,
  Heart,
  History,
  PartyPopper,
  Plus,
  ChevronLeft,
  LogOut,
  Minus,
  UtensilsCrossed,
  Wifi,
  X,
  ChevronRight as DetailsChevron,
  Clock3 as PrepClock,
  Check,
  BadgePercent,
  BellRing,
} from "lucide-react";
import { DishBadges } from "@/components/DishBadges";
import { allergenLabels, dishMatchesAllergy } from "@/lib/allergens";
import { Button } from "@/components/ui/button";
import { RestaurantCredit } from "@/components/PublicChrome";
import { CategoryPhotos } from "@/components/CategoryPhotos";
import { GuestOrders } from "@/components/GuestOrders";
import { TransitionLoading } from "@/components/TransitionLoading";
import { MenuSwipePanel } from "@/components/MenuSwipePanel";
import { money } from "@/lib/money";
import { googleReviewUrl, visitFeedbackMessage } from "@/lib/visit-feedback";
import { calculateBill, defaultBilling, promoBlocker, type Offer, type Promo } from "@/lib/billing";
import { GuestPromos, bestCartOffer, offerHeadline, type LoyaltyRule } from "@/components/GuestPromos";
import { GuestReward, useMenuReach } from "@/components/GuestReward";
import { BillSummary } from "@/components/BillSummary";
import { applyCartChanges, matchingCartLine, type CartChange } from "@/lib/cart-changes";
import { Input } from "@/components/ui/input";
import { guestOrderNumber } from "@/lib/guest-order";
import { optionalCourse, rankCartExtras, reviewedCartKey } from "@/lib/order-checkout";
import { MenuNavigator } from "@/components/MenuNavigator";
import { demoCategoryPhotos, matchesMenuPeriod, matchesMenuSearch, menuDishNotes, MENU_PRICE_NOTICE } from "@/lib/menu-browsing";
import { callWaiter,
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
  previewGuestPromo,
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
      { name: "robots", content: "noindex, nofollow" },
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
  const [visitId, setVisitId] = useState("");
  const [demoOrderingOn, setDemoOrderingOn] = useState(false);
  const [language, setLanguage] = useState<OrderingLanguage>("en");
  const copy = orderingCopy[language];
  const [confirmBrowse, setConfirmBrowse] = useState(false);
  const sessionRef = useRef("");
  useEffect(() => { setVisitId(crypto.randomUUID()); }, [slug, branchId, tableId, token]);
  const entryCtx = { slug, branchId, tableId, token, visitId, demoOrderingOn };
  const queryClient = useQueryClient();
  const [pendingAdds, setPendingAdds] = useState<Any[]>([]);
  const [pendingChanges, setPendingChanges] = useState<CartChange[]>([]);
  const [promoCode,setPromoCode] = useState("");
  const [promo,setPromo] = useState<Promo|null>(null);
  const previewPromo = useServerFn(previewGuestPromo);

  const loadContext = useServerFn(getOrderingContext);
  const loadState = useServerFn(getSessionState);
  const add = useServerFn(addToCart);
  const setQty = useServerFn(setCartQuantity);
  const reset = useServerFn(resetCart);
  const send = useServerFn(submitOrder);
  const savePrefs = useServerFn(savePreferences);
  const ringWaiter = useServerFn(callWaiter);
  const sendOtp = useServerFn(requestGuestOtp);
  const checkOtp = useServerFn(verifyGuestOtp);

  const contextQuery = useQuery({
    queryKey: ["order-ctx", tableId, token, visitId, demoOrderingOn],
    queryFn: () => loadContext({ data: { ...entryCtx, sessionToken: sessionRef.current } }),
    enabled: !!visitId,
    staleTime: 0,
    // Short enough that a dish marked sold out by staff shows up while the guest browses.
    refetchInterval: 20000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: false,
  });
  const ctx = { ...entryCtx, sessionToken: contextQuery.data?.state.sessionToken ?? "" };
  useEffect(() => { if (ctx.sessionToken) sessionRef.current = ctx.sessionToken; }, [ctx.sessionToken]);
  const stateQuery = useQuery({
    queryKey: ["order-state", tableId, token, visitId],
    queryFn: () => loadState({ data: ctx }),
    enabled: !!ctx.sessionToken && pendingAdds.length === 0 && pendingChanges.length === 0,
    // Poll quickly while staff approval is pending so the guest sees the decision live.
    refetchInterval: (q) => {
      const s = q.state.data as Any;
      if (s?.sessionClosed) return false;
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
  const [confirmReset, setConfirmReset] = useState(false);
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [skipExtras, setSkipExtras] = useState(false);
  const [showWaiter, setShowWaiter] = useState(false);
  const [showOffers, setShowOffers] = useState(false);
  const [postOrderView, setPostOrderView] = useState<
    "home" | "wifi" | "promos" | "recommended" | "story" | "catering"
  >("home");
  const [showLoyalty, setShowLoyalty] = useState(false);
  const [showPromos, setShowPromos] = useState(false);
  const [showCall, setShowCall] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approvalNotice, setApprovalNotice] = useState<{ kind: "approved" | "rejected"; at: number } | null>(null);
  const prevApproval = useRef<Map<string, string>>(new Map());

  const data = contextQuery.data as Any;
  const effectiveOrdering = !!data?.effectiveOrdering && (!data?.isDemo || demoOrderingOn) && (stateQuery.data as Any)?.orderingEnabled !== false;
  const viewed = useRef(false);
  useEffect(() => {
    if (!data || effectiveOrdering || viewed.current) return;
    viewed.current = true;
    window.__lovableEvents?.track?.("project.menu_viewed", { restaurant_id: data.restaurant.id });
  }, [data, effectiveOrdering]);
  const guestCtx = { slug, branchId, tableId, token };
  const reach = useMenuReach(guestCtx, !!data);
  const viewedDishId: string | undefined = dishDetail?.id;
  useEffect(() => { if (viewedDishId) reach({ kind: "dish_view", ref: viewedDishId }); }, [viewedDishId, reach]);
  const restaurantName: string | undefined = data?.restaurant?.name;
  useEffect(() => {
    if (restaurantName) document.title = `${restaurantName} — order from your table`;
  }, [restaurantName]);
  const state = (stateQuery.data ?? data?.state) as Any;
  let cart: Any[] = state?.sessionClosed ? [] : (state?.cart ?? []).map((l:Any)=>({...l}));
  if (!state?.sessionClosed) for (const pending of pendingAdds) {
    const existing=cart.find(l=>l.menu_item_id===pending.menu_item_id && (l.variant_name??null)===(pending.variant_name??null));
    if(existing) existing.quantity+=1; else cart.push({...pending,quantity:1});
  }
  if (!state?.sessionClosed) cart = applyCartChanges(cart, pendingChanges);
  for (let i=cart.length-1;i>=0;i--) if(cart[i].quantity<=0) cart.splice(i,1);
  const submitted: Any[] = state?.submitted ?? [];
  const latestOrder: Any = submitted.reduce<Any>(
    (newest, order) =>
      !newest || new Date(order.submitted_at).getTime() >= new Date(newest.submitted_at).getTime() ? order : newest,
    null,
  );
  const prefs = state?.preferences ?? {};
  const guest = state?.guest ?? null;

  // Cancel any in-flight poll before writing mutation results, so a stale
  // refetch can't overwrite freshly added cart items (race with fast polling).
  const refresh = async (next: unknown) => {
    await queryClient.cancelQueries({ queryKey: ["order-state", tableId, token, visitId] });
    queryClient.setQueryData(["order-state", tableId, token, visitId], (previous: Any) => ({ ...(previous ?? data?.state), ...(next as Any) }));
  };

  const addMutation = useMutation({
    scope: { id: `guest-add-${visitId}` },
    mutationFn: (v: { menuItemId: string; variantId?: string | null }) => add({ data: { ...ctx, ...v } }),
    onMutate: (v) => {
      const item=(contextQuery.data as Any)?.items.find((i:Any)=>i.id===v.menuItemId);
      const variant=(contextQuery.data as Any)?.variants.find((i:Any)=>i.id===v.variantId);
      const id=crypto.randomUUID();
      setPendingAdds(p=>[...p,{id,menu_item_id:v.menuItemId,item_name:item?.name,variant_name:variant?.variant_name??null,unit_price:variant?.price??item?.base_price,quantity:1}]);
      void queryClient.cancelQueries({queryKey:["order-state",tableId,token,visitId]});
      return {id};
    },
    onSuccess: async (r,_v,c) => { await refresh(r); setPendingAdds(p=>p.filter(l=>l.id!==c?.id)); },
    onError: (e: Error) => { setError(e.message.includes("ORDERING_DISABLED") ? copy.disabled : e.message); void contextQuery.refetch(); },
    onSettled: (_r,_e,_v,c) => setPendingAdds(p=>p.filter(l=>l.id!==c?.id)),
  });
  const promoRequest = useRef(0);
  const promoMutation=useMutation({mutationFn:(v:{code:string;request:number})=>previewPromo({data:{...ctx,code:v.code}}),onSuccess:(r,v)=>{if(v.request===promoRequest.current){setPromo(r.promo);setError(null);}},onError:(e:Error,v)=>{if(v.request===promoRequest.current){setPromo(null);setError(e.message);}}});
  // Review and menu edits share one queue and resolve persisted line IDs only
  // when their turn arrives. Pending deltas keep every tap instant.
  const qtyMutation = useMutation({
    scope: { id: `guest-add-${visitId}` },
    mutationFn: async (v: CartChange) => {
      const cur = queryClient.getQueryData(["order-state", tableId, token, visitId]) as Any;
      const line = matchingCartLine<Any>(cur?.cart ?? [], v);
      if (!line) return cur;
      return setQty({ data: { ...ctx, orderItemId: line.id, quantity: Math.max(0, line.quantity + v.delta) } });
    },
    onMutate: v => { setPendingChanges(p => [...p, v]); void queryClient.cancelQueries({queryKey:["order-state",tableId,token,visitId]}); },
    onSuccess: async (r, v) => { if (r) await refresh(r); setPendingChanges(p => p.filter(x => x.id !== v.id)); },
    onError: (e: Error) => { setError(e.message.includes("ORDERING_DISABLED") ? copy.disabled : e.message); void contextQuery.refetch(); },
    onSettled: (_r, _e, v) => setPendingChanges(p => p.filter(x => x.id !== v.id)),
  });
  const resetMutation = useMutation({
    scope: { id: `guest-add-${visitId}` },
    mutationFn: () => reset({ data: ctx }),
    onSuccess: (r) => {
      refresh(r);
      setConfirmReset(false);
    },
  });
  const sendMutation = useMutation({
    mutationFn: (reviewedCart: string) => send({ data: { ...ctx, reviewedCart, promoCode: promo && !promoBlocker(promo, cart) ? promo.code : "" } }),
    onSuccess: (r) => {
      refresh(r);
      setSummaryOpen(false);
      setPostOrderView("home");
      setShowOffers(true);
      setPromo(null);setPromoCode("");
    },
    onError: (e: Error) => { setError(e.message.includes("ORDERING_DISABLED") ? copy.disabled : e.message); void contextQuery.refetch(); },
  });
  const callMutation = useMutation({
    mutationFn: () => ringWaiter({ data: ctx }),
    onSuccess: () => { setError(null); void stateQuery.refetch(); },
    onError: (cause: Error) => { setError(cause.message.includes("ORDERING_DISABLED") ? copy.disabled : cause.message); void contextQuery.refetch(); },
  });
  const waiterCalled = !!state?.waiterCalledAt || !!callMutation.data?.waiterCalledAt && !stateQuery.data;
  const prefsMutation = useMutation({
    mutationFn: (v: Any) => savePrefs({ data: { ...ctx, ...v } }),
    onSuccess: (r) => {
      refresh(r);
      setShowWaiter(false);
    },
  });

  const items: Any[] = data?.items ?? [];
  const categories: Any[] = demoCategoryPhotos(data?.categories ?? [], data?.restaurant);
  const variants: Any[] = data?.variants ?? [];
  const pairings: Any[] = data?.pairings ?? [];
  const learned: Any[] = data?.learnedPairings ?? [];
  const specials: Any[] = data?.specials ?? [];
  const offers: Any[] = data?.offers ?? [];

  const primary = (data?.restaurant?.primary_color as string) || "#6B1220";
  const accent = (data?.restaurant?.accent_color as string) || "#B7862E";
  const wizard = normalizeWizard(data?.restaurant?.guest_wizard);

  const today = new Date().getDay();
  const specialIds = specials.filter((s) => s.day_of_week === today).map((s) => s.menu_item_id);

  const variantsOf = (itemId: string) => variants.filter((v) => v.menu_item_id === itemId);
  const priceLabel = (item: Any) => {
    const vs = variantsOf(item.id);
    if (!vs.length) return money(Number(item.base_price));
    return `from ${money(Math.min(...vs.map((v) => Number(v.price))))}`;
  };

  const cartTotal = cart.reduce((sum, l) => sum + Number(l.unit_price) * l.quantity, 0);
  const cartBill = calculateBill(cartTotal,state?.billing ?? defaultBilling,promo,"dine_in",cart);
  const publicOffers = (state?.promos ?? data?.promos ?? []) as Offer[];
  const loyaltyRule = ((data as Any)?.loyaltyRule ?? { earnPerAed: 1, redeemPoints: 100, redeemValue: 10 }) as LoyaltyRule;
  const cartOffer = bestCartOffer(publicOffers, cart);
  const promoIssue = promo ? promoBlocker(promo, cart) : null;
  const dishName = (id?: string | null) => items.find((i) => i.id === id)?.name as string | undefined;
  const applyOffer = (code: string) => { setPromoCode(code); promoMutation.mutate({ code, request: ++promoRequest.current }); };
  const cartCount = cart.reduce((sum, l) => sum + l.quantity, 0);
  const cartItemIds = useMemo(() => new Set(cart.map((l) => l.menu_item_id)), [cart]);
  const cartLineFor = (itemId: string) => cart.find((l) => l.menu_item_id === itemId);
  const changeQuantity = (line: Any, delta: number) => {
    setError(null);
    qtyMutation.mutate({id:crypto.randomUUID(),menu_item_id:line.menu_item_id,variant_name:line.variant_name??null,delta});
  };
  const removeOne = (item: Any) => {
    const line = cartLineFor(item.id);
    if (line) changeQuantity(line, -1);
  };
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
    return dishMatchesAllergy(item, allergies);
  };

  const presentCourses = new Set(cart.map((l) => optionalCourse(items.find((i) => i.id === l.menu_item_id) ?? { name: l.item_name })));
  const checkoutExtras = (["drink", "dessert", "coffee"] as const).flatMap((course) => presentCourses.has(course) ? [] : rankCartExtras(items.filter((i) => optionalCourse(i) === course && !allergyBlocked(i)), cart.map((l) => items.find((i) => i.id === l.menu_item_id) ?? { id: String(l.menu_item_id), name: l.item_name }), learned));

  const periodOk = (item: Any) => {
    return matchesMenuPeriod(item, period);
  };

  const filtered = items.filter(
    (i) => !allergyBlocked(i) && periodOk(i) && (tastes.length === 0 || tastes.some((t) => matchesTaste(i, t))),
  );

  const visibleCategories = categories.filter((c) => filtered.some((i) => i.category_id === c.id));
  const currentCategory =
    visibleCategories.some((c) => c.id === activeCategory) ? activeCategory
      : visibleCategories.length === 1 ? visibleCategories[0]?.id ?? "all" : "all";
  const categoryPhoto = (categoryId: string) => visibleCategories.find((c) => c.id === categoryId)?.image_urls?.[0] ?? null;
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

  useEffect(() => {
    if (effectiveOrdering && data && wizard.enabled && !prefs.partySize && !submitted.length && !cart.length) setShowWaiter(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!data]);

  // Watch for staff approval decisions and surface them without a refresh.
  useEffect(() => {
    if (!state?.sessionClosed) return;
    prevApproval.current.clear();
    setApprovalNotice(null);
    setShowOffers(false);
    setSummaryOpen(false);
    setShowLoyalty(false);
    setShowWaiter(false);
    setPendingAdds([]);setPendingChanges([]);setPromo(null);setPromoCode("");promoRequest.current+=1;
  }, [state?.sessionClosed]);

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


  async function addItem(item: Any, variantId?: string | null) {
    if (!effectiveOrdering) return;
    setError(null);
    setVariantFor(null);
    addMutation.mutate({ menuItemId: item.id, variantId: variantId ?? null });

  }

  function onAddTap(item: Any) {
    if (!effectiveOrdering) { setDishDetail(item); return; }
    if (item.is_available === false) { setError(`${item.name} is currently unavailable`); return; }
    const vs = variantsOf(item.id);
    if (vs.length) setVariantFor(item);
    else void addItem(item);
  }

  if (!visitId || contextQuery.isLoading) return <TransitionLoading completed={visitId ? 1 : 0} total={2} detail={visitId ? "Opening your table and menu" : "Starting your private table visit"} />;
  if (contextQuery.error || !data)
    return (
      <CenterMessage>
        {(contextQuery.error as Error)?.message ?? "This table link isn't valid. Please ask a staff member for help."}
      </CenterMessage>
    );

  if (state?.sessionClosed) return <div className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-6 py-10">
    <h1 className="font-editorial text-3xl">Thank you for dining with us</h1>
    <p className="mt-2 text-sm text-muted-foreground">Your visit has ended. Scan the table QR again for a new visit.</p>
    <RateVisit context={ctx} placeId={data.restaurant.google_place_id} listingUrl={data.restaurant.google_listing_url} onGoogle={() => reach({ kind: "link_click", ref: "google_review" })} language={language} />
    <RestaurantCredit />
  </div>;

  return (
    <div className={`guest-menu min-h-screen bg-background text-foreground ${effectiveOrdering ? "pb-32" : "pb-8"}`} style={{ "--restaurant-primary": primary, "--restaurant-accent": accent } as CSSProperties}>
      {data.isDemo && <section dir={language === "ar" ? "rtl" : "ltr"} className="border-b border-primary/20 bg-primary/5 px-4 py-3" aria-label={effectiveOrdering ? copy.fullDemo : copy.viewDemo}>
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-2">
          <span className="flex-1 text-sm font-semibold">{effectiveOrdering ? copy.fullDemo : copy.viewDemo}</span>
          <Button variant="ghost" size="sm" aria-label={language === "en" ? "العربية" : "English"} onClick={() => setLanguage(language === "en" ? "ar" : "en")}>{language === "en" ? "العربية" : "English"}</Button>
          <Button variant={effectiveOrdering ? "outline" : "default"} className="h-auto min-h-11 max-w-full whitespace-normal text-start" disabled={pendingAdds.length > 0 || pendingChanges.length > 0 || sendMutation.isPending} onClick={() => {
            if (effectiveOrdering && cart.length) { setConfirmBrowse(true); return; }
            setDemoOrderingOn(!demoOrderingOn);
            if (!demoOrderingOn) window.__lovableEvents?.track?.("project.demo_ordering_entered", { restaurant_id: data.restaurant.id });
          }}>{effectiveOrdering ? copy.leave : copy.enter}<DetailsChevron className="size-4 shrink-0 rtl:rotate-180" /></Button>
        </div>
      </section>}
      <AlertDialog open={confirmBrowse} onOpenChange={setConfirmBrowse}><AlertDialogContent dir={language === "ar" ? "rtl" : "ltr"} className="max-w-[calc(100%-2rem)] sm:max-w-lg"><AlertDialogHeader><AlertDialogTitle>{copy.clearTitle}</AlertDialogTitle><AlertDialogDescription>{copy.clearBody}</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>{copy.cancel}</AlertDialogCancel><Button disabled={resetMutation.isPending} onClick={async () => { try { await resetMutation.mutateAsync(); setSummaryOpen(false); setDemoOrderingOn(false); setConfirmBrowse(false); } catch { setError(copy.error); } }}>{resetMutation.isPending ? copy.busy : copy.clear}</Button></AlertDialogFooter></AlertDialogContent></AlertDialog>
      <header className="border-b border-border bg-card px-4 py-4">
        <div className="mx-auto max-w-5xl">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <div className="flex min-w-0 items-center gap-3">
              {data.restaurant.logo_url ? <img src={data.restaurant.logo_url} alt="" className="size-11 shrink-0 rounded-full object-contain" /> : <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary font-editorial text-xl text-primary-foreground">{String(data.restaurant.name).charAt(0)}</span>}
              <div className="min-w-0"><h1 className="truncate font-editorial text-xl sm:text-2xl">{data.restaurant.name}</h1>{data.branch?.name && <p className="mt-1 truncate text-xs text-muted-foreground">{data.branch.name}</p>}</div>
            </div>
            {(effectiveOrdering || submitted.length > 0) && <GuestOrders orders={submitted} open={ordersOpen} onOpenChange={(open) => { setOrdersOpen(open); if (open) setApprovalNotice(null); }} restaurantNote={state?.restaurantNote} notification={approvalNotice?.kind ?? null} tableNumber={data.table.table_number} />}
          </div>
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
            <div className="min-w-0">
              <p className="truncate text-lg font-semibold leading-tight text-foreground">Table {data.table.table_number}</p>
              <p className="truncate text-xs text-muted-foreground">{state?.waiterName ? `Your waiter · ${state.waiterName}` : "A seat at the table. A menu to explore."}</p>
            </div>
            <div className="flex shrink-0 gap-1.5">
              <Button variant="outline" size="icon" className="relative size-10 rounded-xl" aria-label={publicOffers.length ? `Promos, ${publicOffers.length} available` : "Promos"} title="Promos" onClick={() => setShowPromos(true)}><BadgePercent />{publicOffers.length > 0 && <span aria-hidden="true" className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold leading-5 text-primary-foreground">{publicOffers.length}</span>}</Button>
              {effectiveOrdering && <Button variant={waiterCalled ? "default" : "outline"} size="icon" className="size-10 rounded-xl" aria-label={waiterCalled ? "Waiter called" : "Call waiter"} aria-pressed={waiterCalled} title={waiterCalled ? "Waiter called" : "Call waiter"} onClick={() => setShowCall(true)}><BellRing /></Button>}
              {effectiveOrdering && <Button variant="outline" size="icon" className="size-10 rounded-xl" aria-label="Help me choose" title="Help me choose" onClick={() => setShowWaiter(true)}><UtensilsCrossed /></Button>}
              {effectiveOrdering && <Button variant="outline" size="icon" className="size-10 rounded-xl" aria-label="Clear draft order" title="Clear draft order" onClick={() => setConfirmReset(true)}><X /></Button>}
            </div>
          </div>
          {data.restaurant.is_demo && <div className="mt-2 flex justify-end"><Button asChild variant="outline" size="sm"><a href="/"><LogOut />Exit demo</a></Button></div>}
          <span className="sr-only" role="status" aria-live="polite">{approvalNotice ? approvalNotice.kind === "approved" ? "Your order was approved. View My orders for progress." : "Your order was not accepted. View My orders for details." : ""}</span>
        </div>
      </header>

      {!effectiveOrdering && <p role="status" className="px-4 pt-4 text-center text-sm font-medium text-muted-foreground">Please order with your waiter</p>}

      <div className="mx-auto max-w-5xl">
        {!data.isDemo && <div className="flex justify-end px-4 pt-2"><Button variant="ghost" size="sm" onClick={() => setLanguage(language === "en" ? "ar" : "en")}>{language === "en" ? "العربية" : "English"}</Button></div>}
        <GuestReward ctx={guestCtx} tableNumber={String(data.table.table_number)} onLink={reach} language={language} />
        {googleReviewUrl(data.restaurant.google_place_id, data.restaurant.google_listing_url) && <div className="px-4"><GoogleReviewLink placeId={data.restaurant.google_place_id} listingUrl={data.restaurant.google_listing_url} onGoogle={() => reach({ kind: "link_click", ref: "google_review" })} language={language} /></div>}
        {/* categories */}
        <div className="sticky top-0 z-20 px-4 bg-background">
          <MenuNavigator categories={visibleCategories} active={currentCategory} onCategory={(id) => { setActiveCategory(id); setMenuSearch(""); }} search={menuSearch} onSearch={setMenuSearch} count={listItems.length} filterCount={tastes.length + (period === "all" ? 0 : 1)} filters={<div className="space-y-4"><div><h3 className="mb-2 text-sm font-semibold">Meal time</h3><div className="grid grid-cols-2 gap-2">{PERIODS.map((p) => <Button key={p.id} variant={period === p.id ? "default" : "outline"} aria-pressed={period === p.id} onClick={() => setPeriod(p.id)}>{p.label}</Button>)}</div></div><div><h3 className="mb-2 text-sm font-semibold">Tastes</h3><div className="grid grid-cols-2 gap-2">{TASTES.map((t) => <Button key={t.id} variant={tastes.includes(t.id) ? "default" : "outline"} aria-pressed={tastes.includes(t.id)} className="h-auto min-h-10 whitespace-normal text-xs" onClick={() => setTastes((v) => v.includes(t.id) ? v.filter((x) => x !== t.id) : [...v, t.id])}>{t.label}</Button>)}</div></div><Button variant="ghost" className="w-full" onClick={() => { setTastes([]); setPeriod("all"); }}>Reset filters</Button></div>} />
        </div>

        {filtered.some((i) => specialIds.includes(i.id) && (menuSearch.trim() || currentCategory === "all" || i.category_id === currentCategory)) && (
          <section className="mt-4 px-4" aria-label="Today's special">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">Today's special</p>
            <div className="-mx-4 mt-2 flex snap-x gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {filtered
                .filter((i) => specialIds.includes(i.id) && (menuSearch.trim() || currentCategory === "all" || i.category_id === currentCategory))
                .map((i) => {
                  const photo = i.image_url || categoryPhoto(i.category_id);
                  return (
                    <div key={i.id} className="w-56 shrink-0 snap-start overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
                      <button type="button" onClick={() => setDishDetail(i)} className="relative block w-full text-left" aria-label={`View ${i.name} details`}>
                        <DishPhoto src={photo} name={i.image_url ? i.name : `${i.name} — category photo`} className="aspect-[4/3] w-full" />
                        {photo && !i.image_url && <span className="absolute left-2 top-2 rounded bg-background/90 px-1.5 py-0.5 text-[10px] text-foreground">Category photo</span>}
                        <span className="block px-3 pt-3 text-sm font-semibold leading-tight">{i.name}</span>
                      </button>
                      <div className="flex items-center justify-between px-3 pb-3 pt-2">
                        <span className="text-sm font-semibold text-primary">{priceLabel(i)}</span>
                        {effectiveOrdering && (i.is_available === false
                          ? <span className="text-[11px] font-semibold text-muted-foreground">Currently unavailable</span>
                          : <Button size="icon" onClick={() => onAddTap(i)} className="size-9 rounded-full" aria-label={`Add ${i.name}`}><Plus /></Button>)}
                      </div>
                    </div>
                  );
                })}
            </div>
          </section>
        )}

        {currentCategory === "all" && !menuSearch.trim() ? (
          <section aria-label="Menu categories" className="px-4 pt-4">
            <div className="mb-3 flex items-end justify-between">
              <div><p className="text-xs uppercase tracking-[0.16em] text-muted-foreground">Browse · Order · Enjoy</p><h2 className="font-editorial text-3xl">Our menu</h2></div>
              <p className="text-xs text-muted-foreground">{listItems.length} dishes</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {menuSections.map((category) => (
                <button key={category.id} type="button" onClick={() => setActiveCategory(category.id)} className="group overflow-hidden rounded-2xl border border-border bg-card text-left shadow-sm transition-transform active:scale-[0.98]">
                  <DishPhoto src={category.image_urls?.[0] ?? null} name={category.name} className="aspect-[4/3] w-full transition-transform duration-500 group-hover:scale-105" />
                  <span className="block px-3 pt-2.5 text-sm font-semibold uppercase tracking-wide">{category.name}</span>
                  <span className="block px-3 pb-3 text-xs text-muted-foreground">{listItems.filter((i) => i.category_id === category.id).length} dishes</span>
                </button>
              ))}
            </div>
          </section>
        ) : (
        <MenuSwipePanel categories={visibleCategories} active={currentCategory} onCategory={setActiveCategory} search={menuSearch}>
        {menuSections.map((category) => <section key={category.id} aria-label={category.name} className="mx-4 pt-3">
          <div className="relative mb-4 overflow-hidden rounded-2xl bg-muted">
            {category.image_urls?.[0] && <img src={category.image_urls[0]} alt="" className="absolute inset-0 size-full object-cover" />}
            <div className="relative bg-gradient-to-t from-foreground/80 via-foreground/30 to-transparent px-4 pb-4 pt-20 text-background">
              {!menuSearch.trim() && visibleCategories.length > 1 && <button type="button" onClick={() => setActiveCategory("all")} className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-background/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm"><ChevronLeft className="size-3.5" />All categories</button>}
              <h2 className="font-editorial text-3xl">{category.name}</h2>
              <p className="text-xs opacity-80">{listItems.filter((i) => i.category_id === category.id).length} dishes · swipe for more</p>
            </div>
          </div>
          <div className="grid md:grid-cols-2 md:gap-x-8">{listItems.filter((i) => i.category_id === category.id).map((i) => (
            <ItemRow
              key={i.id}
              item={i}
              allergenSettings={data?.restaurant?.allergen_settings}
              accent={accent}
              photo={i.image_url || categoryPhoto(i.category_id)}
              priceLabel={priceLabel(i)}
              ordering={effectiveOrdering}
              inCart={cart.filter((l) => l.menu_item_id === i.id).reduce((s, l) => s + l.quantity, 0)}
              onAdd={() => onAddTap(i)}
              onRemove={() => removeOne(i)}
              busy={sendMutation.isPending}
              onView={() => setDishDetail(i)}
            />
          ))}</div>
        </section>)}
        </MenuSwipePanel>
        )}
        {items.some((i) => i.notes?.includes(MENU_PRICE_NOTICE)) && <p className="mx-4 mt-3 text-xs text-muted-foreground">{MENU_PRICE_NOTICE}</p>}
          {listItems.length === 0 && (
            <p className="py-6 text-center text-sm opacity-60">Nothing matches those choices right now.</p>
          )}

        {error && <p className="mx-4 mt-4 text-sm text-red-700">{error}</p>}
      </div>

      <RestaurantCredit />

      {/* expanding order summary */}
      {effectiveOrdering && cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-4 z-30 px-4">
          <div className="mx-auto flex max-w-md items-center gap-3 rounded-lg border border-border bg-card p-2 shadow-xl">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setSummaryOpen(true)}
              className="h-14 min-w-0 flex-1 justify-start gap-3 rounded-xl px-3"
            >
              <span className="relative grid h-10 w-10 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
                <ConciergeBell className="h-5 w-5" aria-hidden="true" />
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-foreground px-1 text-[10px] text-background">
                  {cartCount}
                </span>
              </span>
              <span className="min-w-0 text-left">
                <span className="block text-xs font-medium opacity-60">Your order</span>
                <span className="block text-base font-semibold" style={{ color: accent }}>{money(cartBill.total)}</span>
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

      {effectiveOrdering && summaryOpen && (
        <Sheet onClose={() => setSummaryOpen(false)} title="Review your order" icon={<ConciergeBell className="h-6 w-6" />}>
          <div className="max-h-[42vh] overflow-y-auto pr-1">
            {cart.map((l) => (
              <div key={l.id} className="flex items-center gap-3 border-b border-[#F0EBE1] py-3 last:border-0">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{l.item_name}{l.variant_name ? ` · ${l.variant_name}` : ""}</p>
                  <p className="text-xs opacity-60">{money(Number(l.unit_price))} each</p>
                </div>
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" size="icon" aria-label={`Remove one ${l.item_name}`} disabled={sendMutation.isPending} className="size-11 rounded-full" onClick={() => changeQuantity(l, -1)}>–</Button>
                  <span className="grid size-11 shrink-0 place-items-center rounded-lg bg-primary text-lg font-bold tabular-nums text-primary-foreground">{l.quantity}</span>
                  <Button type="button" size="icon" aria-label={`Add one ${l.item_name}`} disabled={sendMutation.isPending || items.find((i) => i.id === l.menu_item_id)?.is_available === false} className="size-11 rounded-full" style={{ backgroundColor: accent }} onClick={() => changeQuantity(l, 1)}><Plus className="h-4 w-4" /></Button>
                </div>
              </div>
            ))}
          </div>
          {!skipExtras && checkoutExtras.length > 0 && <section className="mt-4 border-t border-border pt-3"><div className="mb-2 flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Drinks, dessert or coffee?</h3><Button variant="ghost" className="h-11" onClick={() => setSkipExtras(true)}>Skip extras</Button></div><div className="space-y-2">{checkoutExtras.map((item) => <div key={item.id} className="flex items-center gap-3"><div className="min-w-0 flex-1"><p className="text-sm font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{priceLabel(item)}</p></div><Button variant="outline" size="icon" className="size-11 shrink-0" aria-label={`Add ${item.name} to order`} disabled={addMutation.isPending || sendMutation.isPending} onClick={() => onAddTap(item)}><Plus className="size-4" /></Button></div>)}</div></section>}
          {cartOffer && !promo && <div className="mt-4 flex items-center gap-3 rounded-xl border border-primary/30 bg-primary/10 p-3"><Tag className="size-5 shrink-0 text-primary" /><div className="min-w-0 flex-1"><p className="text-sm font-semibold">{cartOffer.offer.title}</p><p className="text-xs text-muted-foreground">{cartOffer.blocker ?? offerHeadline(cartOffer.offer, dishName(cartOffer.offer.target_item_id))}</p></div>{!cartOffer.blocker && <Button className="h-11 shrink-0" disabled={promoMutation.isPending || pendingAdds.length>0 || pendingChanges.length>0} onClick={() => applyOffer(cartOffer.offer.code)}>Apply</Button>}</div>}
          {promo && promoIssue && <p role="status" className="mt-4 rounded-xl bg-muted p-3 text-sm">{promo.code}: {promoIssue}. It will apply automatically once you qualify.</p>}
          <div className="my-4 flex gap-2"><Input aria-label="Promo code" placeholder="Promo code" value={promoCode} onChange={e=>{promoRequest.current+=1;setPromoCode(e.target.value);setPromo(null);}} /><Button variant="outline" disabled={promoMutation.isPending || pendingAdds.length>0 || pendingChanges.length>0 || !promoCode.trim()} onClick={()=>promoMutation.mutate({code:promoCode,request:++promoRequest.current})}>Apply</Button>{promo && <Button variant="ghost" onClick={()=>{promoRequest.current+=1;setPromo(null);setPromoCode("");}}>Remove</Button>}</div>
          <BillSummary bill={cartBill} />
          <p className="mt-4 text-sm text-muted-foreground">Your waiter will approve this order before it reaches the kitchen.</p>
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          <div className="sticky -bottom-5 z-10 -mx-5 -mb-5 mt-4 flex items-center justify-between gap-3 border-t border-[#F0EBE1] bg-card px-5 py-4">
            <div><p className="text-xs opacity-60">Total</p><p className="text-xl font-semibold" style={{ color: accent }}>{money(cartBill.total)}</p></div>
            <Button type="button" className="h-11 px-4" disabled={!cartCount || sendMutation.isPending || qtyMutation.isPending || addMutation.isPending || pendingAdds.length>0 || pendingChanges.length>0 || promoMutation.isPending || resetMutation.isPending} onClick={() => sendMutation.mutate(reviewedCartKey(cart))}>{sendMutation.isPending ? "Sending…" : "Confirm & send"}</Button>
          </div>
        </Sheet>
      )}

      {effectiveOrdering && variantFor && (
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
                  <div className="relative -mx-5 -mt-3 mb-4 overflow-hidden">
                    <img src={photo} alt={String(dishDetail.name)} className="aspect-[4/3] w-full object-cover" />
                    {!dishDetail.image_url && category && <span className="absolute bottom-3 left-3 rounded-full bg-card/90 px-2.5 py-1 text-[11px] font-medium text-foreground backdrop-blur-sm">{category.name} · representative photo</span>}
                  </div>
                )}
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xl font-semibold tabular-nums text-foreground">{priceLabel(dishDetail)}</p>
                  <div className="flex flex-wrap justify-end gap-1.5 text-xs">
                    {dishDetail.prep_minutes ? <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-muted-foreground"><PrepClock className="size-3" aria-hidden="true" />{dishDetail.prep_minutes} min</span> : null}
                  </div>
                </div>
                <DishBadges item={dishDetail} detail settings={data?.restaurant?.allergen_settings} className="mt-2" />
                {allergenLabels(dishDetail.allergens).length > 0 && <p className="mt-1.5 text-xs text-muted-foreground">Contains {allergenLabels(dishDetail.allergens).join(", ")}. Tell your waiter about any allergy before ordering.</p>}
                {notes && <p className="mt-3 font-editorial text-base leading-relaxed text-foreground/85">{notes}</p>}
                {dishDetail.ingredients && (
                  <div className="mt-4 rounded-2xl bg-muted/60 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Ingredients</p>
                    <p className="mt-1 text-sm leading-6 text-foreground">{dishDetail.ingredients}</p>
                  </div>
                )}
                {dishDetail.preparation && (
                  <div className="mt-3 rounded-2xl bg-muted/60 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">How it's prepared</p>
                    <p className="mt-1 text-sm leading-6 text-foreground">{dishDetail.preparation}</p>
                  </div>
                )}
                {!notes && !dishDetail.ingredients && !dishDetail.preparation && (
                  <p className="mt-3 text-sm text-muted-foreground">{category ? `From our ${category.name} selection. ` : ""}Ask your waiter about ingredients, allergens or how it's prepared.</p>
                )}
                {effectiveOrdering && <Button
                  type="button"
                  className="mt-5 h-12 w-full rounded-xl text-sm"
                  style={dishDetail.is_available === false ? undefined : { backgroundColor: primary }}
                  variant={dishDetail.is_available === false ? "secondary" : "default"}
                  disabled={dishDetail.is_available === false}
                  onClick={() => {
                    const item = dishDetail;
                    setDishDetail(null);
                    onAddTap(item);
                  }}
                >
                  {dishDetail.is_available === false ? "Currently unavailable" : "Add to my order"}
                </Button>}
              </div>
            );
          })()}
        </Sheet>
      )}

      {effectiveOrdering && showWaiter && (
        <WaiterSheet
          accent={accent}
          primary={primary}
          prefs={prefs}
          wizard={wizard}
          busy={prefsMutation.isPending}
          onClose={() => setShowWaiter(false)}
          onSave={(v) => prefsMutation.mutate(v)}
        />
      )}

      {effectiveOrdering && showCall && (
        <Sheet onClose={() => setShowCall(false)} title={waiterCalled ? "Waiter requested" : `Call a waiter to Table ${data.table.table_number}?`} icon={<BellRing className="h-6 w-6" />}>
          <p className="text-sm text-muted-foreground">{waiterCalled ? "The team has received your request." : "We'll let the team know your table needs someone."}</p>
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          {waiterCalled
            ? <Button className="mt-5 h-12 w-full" variant="outline" onClick={() => setShowCall(false)}>Close</Button>
            : <Button className="mt-5 h-12 w-full" disabled={callMutation.isPending} onClick={() => callMutation.mutate()}><BellRing />{callMutation.isPending ? "Calling…" : "Call waiter"}</Button>}
        </Sheet>
      )}

      {showPromos && (
        <Sheet onClose={() => setShowPromos(false)} title="Promos & rewards" icon={<Tag className="h-6 w-6" />}>
          <div className="max-h-[70vh] overflow-y-auto pr-1">
            {effectiveOrdering ? <GuestPromos offers={publicOffers} lines={cart} applied={promo?.code ?? null} applying={promoMutation.isPending} onApply={(code) => { applyOffer(code); }} dishName={dishName} loyalty={loyaltyRule} guest={guest ? { points: Number(guest.points), visits: Number(guest.visits) } : null} /> : <div className="space-y-3">{publicOffers.map(offer => <article key={offer.id} className="border-b border-border pb-3"><h3 className="font-semibold">{offer.title}</h3><p className="text-sm text-muted-foreground">{offer.description}</p></article>)}</div>}
            {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
          </div>
        </Sheet>
      )}

      {effectiveOrdering && showLoyalty && (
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

      {effectiveOrdering && showOffers && (
        <Sheet onClose={() => setShowOffers(false)} title="Thank you — your order is sent" icon={<ChefHat className="h-6 w-6" />}>
          <PostOrderExperience
            view={postOrderView}
            setView={setPostOrderView}
            restaurant={data.restaurant}
            onGoogle={() => reach({ kind: "link_click", ref: "google_review" })}
            offers={offers}
            recommended={recommended}
            priceLabel={priceLabel}
            guest={guest}
            primary={primary}
            accent={accent}
            tableNumber={data.table.table_number}
            order={latestOrder}
            onAdd={(item) => { setShowOffers(false); onAddTap(item); }}
            onRewards={() => { setShowOffers(false); setShowPromos(true); }}
            onMoreItems={() => setShowOffers(false)}
            onViewOrder={() => { setShowOffers(false); setOrdersOpen(true); }}
          />
        </Sheet>
      )}

      {effectiveOrdering && confirmReset && (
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
      aria-pressed={active}
      className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-4 py-2 text-sm transition-colors ${active ? "border-foreground bg-foreground font-bold text-background shadow-md" : "border-border bg-card font-medium text-foreground hover:border-foreground/40"}`}
      data-accent={accent}
    >
      {active && <Check className="size-4" aria-hidden="true" />}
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

function DishPhoto({ src, name, className = "" }: { src: string | null; name: string; className?: string }) {
  return (
    <span className={`relative block overflow-hidden bg-gradient-to-br from-muted to-secondary ${className}`}>
      {src ? <img src={src} alt={name} loading="lazy" className="absolute inset-0 size-full object-cover" /> : <span aria-hidden="true" className="absolute inset-0 grid place-items-center font-editorial text-4xl text-primary/40">{name.charAt(0)}</span>}
    </span>
  );
}

function ItemRow({
  item,
  allergenSettings,
  photo,
  priceLabel,
  inCart,
  ordering = true,
  onAdd,
  onRemove,
  busy,
  onView,
}: {
  item: Any;
  allergenSettings?: unknown;
  accent: string;
  photo?: string | null;
  priceLabel: string;
  inCart: number;
  ordering?: boolean;
  onAdd: () => void;
  onRemove: () => void;
  busy: boolean;
  onView?: () => void;
}) {
  const notes = menuDishNotes(item.notes);
  const img = photo ?? item.image_url ?? null;
  const soldOut = item.is_available === false;
  const stepper = soldOut && inCart === 0 ? (
    <button type="button" disabled aria-label={`${item.name} is currently unavailable`}
      className="h-9 whitespace-nowrap rounded-full border border-border bg-background px-3 text-[11px] font-semibold text-muted-foreground shadow-sm">
      Currently unavailable
    </button>
  ) : (
    <div
      className={`flex h-11 items-center overflow-hidden rounded-full shadow-md transition-[width,background-color] duration-200 ease-out ${inCart > 0 ? "w-[7.5rem] bg-primary" : "w-11 bg-primary"}`}
      role="group"
      aria-label={inCart > 0 ? `${inCart} ${item.name} in your order` : undefined}
    >
      {inCart > 0 && (
        <button type="button" onClick={(e) => { e.stopPropagation(); onRemove(); }} aria-label={`Remove one ${item.name}`}
          className="grid size-11 shrink-0 place-items-center text-primary-foreground active:scale-90 transition-transform touch-manipulation">
          <Minus className="size-4" strokeWidth={2.5} />
        </button>
      )}
      {inCart > 0 && (
        <span key={inCart} className="flex-1 text-center text-lg font-bold tabular-nums text-primary-foreground animate-in zoom-in-75 duration-150">{inCart}</span>
      )}
      <button type="button" disabled={busy || soldOut} onClick={(e) => { e.stopPropagation(); onAdd(); }} aria-label={soldOut ? `${item.name} is currently unavailable` : `Add ${item.name}`}
        className="grid size-11 shrink-0 place-items-center text-primary-foreground active:scale-90 transition-transform touch-manipulation disabled:opacity-50">
        <Plus className="size-5" strokeWidth={2.5} />
      </button>
    </div>
  );
  return (
    <div className={`grid ${img || ordering ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-1"} gap-4 border-b border-border py-4 last:border-b-0`}>
      <div className="flex min-w-0 flex-col gap-2">
        <button type="button" onClick={onView} className={`min-w-0 text-left ${soldOut ? "opacity-60" : ""}`} aria-label={`View ${item.name} details`}>
          <span className="block font-editorial text-lg leading-snug tracking-tight text-foreground">{item.name}</span>
          {notes && <span className="mt-1 line-clamp-2 block text-sm leading-5 text-muted-foreground">{notes}</span>}
        </button>
        <DishBadges item={item} settings={allergenSettings} />
        <span className="mt-auto pt-1 text-base font-semibold tabular-nums text-foreground">{priceLabel}</span>
      </div>
      {(img || ordering) && <div className={`relative shrink-0 ${img ? "size-28" : soldOut && inCart === 0 ? "self-end" : "w-11 self-end"}`}>
        {img && (
          <button type="button" onClick={onView} className="relative block size-full overflow-hidden rounded-2xl" aria-label={`View ${item.name} photo and details`}>
            <DishPhoto src={img} name={item.image_url ? item.name : `${item.name} — category photo`} className={`size-full ${soldOut ? "opacity-60 grayscale" : ""}`} />
            {!item.image_url && <span className="absolute left-1 top-1 rounded bg-background/90 px-1.5 py-0.5 text-[9px] text-foreground">Category photo</span>}
          </button>
        )}
        {ordering && <div className={img ? "absolute -bottom-2 right-1.5" : "flex justify-end"}>{stepper}</div>}
      </div>}
    </div>
  );
}

function WaiterSheet({
  prefs,
  wizard,
  accent,
  primary,
  busy,
  onClose,
  onSave,
}: {
  prefs: Any;
  wizard: GuestWizard;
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
    <Sheet onClose={onClose} title={wizard.title}>
      <p className="text-sm opacity-70">{wizard.subtitle}</p>
      <div className="mt-4 space-y-4">
        {wizard.steps.includes("party") && <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">How many of you?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[1, 2, 3, 4, 6, 8].map((n) => (
              <Pill key={n} active={partySize === n} accent={accent} onClick={() => setPartySize(n)}>
                {n}
              </Pill>
            ))}
          </div>
        </div>}
        {wizard.steps.includes("appetite") && <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">How hungry?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {["light", "normal", "very"].map((a) => (
              <Pill key={a} active={appetite === a} accent={accent} onClick={() => setAppetite(a)}>
                {a === "light" ? "Just a bite" : a === "normal" ? "Normal" : "Very hungry"}
              </Pill>
            ))}
          </div>
        </div>}
        {wizard.steps.includes("diet") && <div>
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
        </div>}
        {wizard.steps.includes("allergies") && <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] opacity-60">Any allergies?</p>
          <input
            value={allergies}
            onChange={(e) => setAllergies(e.target.value)}
            placeholder="e.g. peanut, prawn"
            className="mt-2 w-full rounded-xl border border-[#E7E0D5] px-4 py-3 text-sm"
          />
          <p className="mt-1 text-xs opacity-60">We hide dishes that mention these, but always tell your waiter too.</p>
        </div>}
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
  tableNumber,
  order,
  onAdd,
  onRewards,
  onMoreItems,
  onViewOrder,
  onGoogle,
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
  tableNumber: string | number;
  order: Any;
  onAdd: (item: Any) => void;
  onRewards: () => void;
  onMoreItems: () => void;
  onViewOrder: () => void;
  onGoogle: () => void;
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

        {view === "wifi" && <WifiDetails restaurant={restaurant} onGoogle={onGoogle} />}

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
    { id: "promos" as const, label: "Discounts & rewards", detail: "Deals and member offers", icon: Gift },
    { id: "recommended" as const, label: "Diners recommend", detail: "Popular pairings", icon: Heart },
    { id: "story" as const, label: "Our story", detail: `Meet ${restaurant.name}`, icon: History },
    { id: "catering" as const, label: "Catering & events", detail: "Parties and celebrations", icon: PartyPopper },
  ];

  return (
    <div>
      <div className="rounded-xl border border-border bg-muted/60 p-4">
        <div className="grid grid-cols-2 items-start gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Table</p>
            <p className="mt-1 font-editorial text-3xl leading-none">{tableNumber}</p>
          </div>
          <div className="border-l border-border pl-3">
            <p className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">Order</p>
            <p className="mt-1 font-editorial text-3xl leading-none">#{guestOrderNumber(order)}</p>
          </div>
        </div>
        <Button type="button" className="mt-4 h-12 w-full rounded-xl" style={{ backgroundColor: primary }} onClick={onViewOrder}>
          <ConciergeBell className="mr-2 h-4 w-4" /> View your order
        </Button>
      </div>
      <p className="mt-4 text-sm leading-6 opacity-70">
        Your order is waiting for staff approval. What would you like to explore while you wait?
      </p>
      <div className="mt-5 grid grid-cols-2 gap-2">
        {choices.map(({ id, label, detail, icon: Icon }, index) => (
          <Button
            key={id}
            type="button"
            variant="outline"
            onClick={() => id === "promos" ? onRewards() : setView(id)}
            className={`h-auto min-h-24 min-w-0 flex-col items-start justify-between whitespace-normal rounded-xl p-3 text-left ${index === choices.length - 1 ? "col-span-2" : ""}`}
          >
            <Icon className="h-5 w-5" style={{ color: accent }} aria-hidden="true" />
            <span className="mt-3 w-full">
              <span className="block text-sm font-semibold">{label}</span>
              <span className="mt-0.5 block text-xs font-normal opacity-55">{detail}</span>
            </span>
          </Button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button type="button" variant="outline" className="h-11 rounded-xl" onClick={onMoreItems}>
          <UtensilsCrossed className="mr-2 h-4 w-4" /> Add more items
        </Button>
        <Button type="button" className="h-11 rounded-xl" style={{ backgroundColor: primary }} onClick={onRewards}>
          <Tag className="mr-2 h-4 w-4" /> View promos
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
    <div className="fixed inset-0 z-50 grid place-items-center bg-overlay p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-lg border border-border bg-card p-5 text-card-foreground shadow-2xl"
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

function GoogleReviewLink({ placeId, listingUrl, onGoogle, language = "en" }: { placeId: unknown; listingUrl?: unknown; onGoogle: () => void; language?: OrderingLanguage }) {
  const url = googleReviewUrl(placeId, listingUrl);
  return url ? <Button asChild variant="outline" className="mt-4 h-11 w-full"><a href={url} onClick={onGoogle} target="_blank" rel="noopener noreferrer"><ExternalLink className="mr-2 size-4" />{language === "ar" ? "اترك تقييماً على Google" : "Leave a Google review"}</a></Button> : null;
}

function WifiDetails({ restaurant, onGoogle }: { restaurant: Any; onGoogle: () => void }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");
  return <div className="mt-4">
    <div className="rounded-lg border border-border bg-muted p-4">
      {restaurant.wifi_ssid ? <>
        <p className="text-xs font-semibold text-muted-foreground">Network</p><p className="mt-1 text-lg font-semibold">{restaurant.wifi_ssid}</p>
        <p className="mt-4 text-xs font-semibold text-muted-foreground">Password</p><p className="mt-1 break-all text-lg font-semibold">{restaurant.wifi_password || "No password needed"}</p>
        {restaurant.wifi_password && <Button className="mt-4 h-11 w-full" onClick={async () => { try { await navigator.clipboard.writeText(restaurant.wifi_password); setCopied(true); setCopyError(""); } catch { setCopyError("Please copy the password shown above."); } }}><Copy className="mr-2 size-4" />{copied ? "Copied" : "Copy password"}</Button>}
        {copyError && <p role="status" className="mt-2 text-sm">{copyError}</p>}
      </> : <p className="text-sm">Ask your waiter for today’s WiFi details.</p>}
    </div>
    <GoogleReviewLink placeId={restaurant.google_place_id} listingUrl={restaurant.google_listing_url} onGoogle={onGoogle} />
  </div>;
}

function RateVisit({ context, placeId, listingUrl, onGoogle, language }: { onGoogle: () => void; language: OrderingLanguage; context: { slug: string; branchId: string; tableId: string; token: string; sessionToken: string; visitId: string }; placeId: unknown; listingUrl?: unknown }) {
  const rate = useServerFn(rateVisit);
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [sent, setSent] = useState(false);
  const ar = language === "ar";
  const feedback = useMutation({
    mutationFn: rate,
    onSuccess: () => setSent(true),
  });
  return <section dir={ar ? "rtl" : "ltr"} className="mt-8 border-t border-border pt-6">
    {sent ? <p role="status" className="text-lg font-semibold">{visitFeedbackMessage(stars, true, language)}</p> : <>
      <h2 className="font-editorial text-2xl">{ar ? "كيف كانت زيارتك؟" : "How was your visit?"}</h2>
      <div className="mt-4 flex justify-between gap-2" role="group" aria-label="Visit rating">
        {[1, 2, 3, 4, 5].map(n => <Button key={n} variant="outline" size="icon" disabled={feedback.isPending} aria-label={ar ? `${n} نجوم` : `${n} stars`} aria-pressed={stars === n} onClick={() => setStars(n)} className={`size-12 shrink-0 ${n <= stars ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground"}`}><Star className={`size-7 ${n <= stars ? "fill-current" : ""}`} /></Button>)}
      </div>
      <p role="status" className="mt-3 min-h-6 text-center text-sm font-semibold">{visitFeedbackMessage(stars, false, language)}</p>
      <label className="mt-4 block text-sm">{ar ? "ملاحظات لفريق المطعم (اختياري)" : "Private note to the restaurant team (optional)"}<textarea disabled={feedback.isPending} className="mt-2 min-h-24 w-full rounded-md border border-input bg-background p-3 text-sm" maxLength={500} value={comment} onChange={e => setComment(e.target.value)} /></label>
      {feedback.error && <p role="alert" className="mt-2 text-sm text-destructive">{ar ? "تعذر إرسال ملاحظاتك. حاول مرة أخرى." : "Couldn't send your feedback. Please try again."}</p>}
      <Button className="mt-4 h-12 w-full" disabled={!stars || feedback.isPending} onClick={() => feedback.mutate({ data: { ...context, rating: stars, ...(comment ? { comment } : {}) } })}>{feedback.isPending ? (ar ? "جارٍ الإرسال…" : "Sending…") : (ar ? "إرسال الملاحظات" : "Send feedback")}</Button>
    </>}
    <GoogleReviewLink placeId={placeId} listingUrl={listingUrl} onGoogle={onGoogle} language={language} />
  </section>;
}
