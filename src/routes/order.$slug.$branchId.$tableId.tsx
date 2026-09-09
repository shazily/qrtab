import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  getOrderingContext,
  getSessionState,
  addToCart,
  setCartQuantity,
  resetCart,
  submitOrder,
} from "@/lib/customer.functions";

export const Route = createFileRoute("/order/$slug/$branchId/$tableId")({
  ssr: false,
  validateSearch: (search: Record<string, unknown>) => ({ token: String(search['token'] ?? "") }),
  head: () => ({
    meta: [
      { title: "Order at your table" },
      { name: "description", content: "Browse the menu and send your order straight to the kitchen." },
      { property: "og:title", content: "Order at your table" },
      { property: "og:description", content: "Scan, browse the menu and order together from your table." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: OrderView,
});

type Row = Record<string, string | number | boolean | null | string[]>;

const money = (n: number) => `AED ${Number(n).toFixed(0)}`;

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

  const contextQuery = useQuery({
    queryKey: ["order-ctx", tableId, token],
    queryFn: () => loadContext({ data: ctx }),
    retry: false,
  });

  const stateQuery = useQuery({
    queryKey: ["order-state", tableId, token],
    queryFn: () => loadState({ data: ctx }),
    enabled: !!contextQuery.data,
    refetchInterval: 5000,
    retry: false,
  });

  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [variantFor, setVariantFor] = useState<Row | null>(null);
  const [nudge, setNudge] = useState<{ title: string; reason: string; item: Row } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const data = contextQuery.data;
  const state = stateQuery.data ?? data?.state;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cart = ((state?.cart ?? []) as any[]) ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const submitted = ((state?.submitted ?? []) as any[]) ?? [];

  const refresh = (next: unknown) => queryClient.setQueryData(["order-state", tableId, token], next);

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
    mutationFn: () => send({ data: ctx }),
    onSuccess: refresh,
    onError: (e: Error) => setError(e.message),
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const items = ((data?.items ?? []) as any[]) ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const categories = ((data?.categories ?? []) as any[]) ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const variants = ((data?.variants ?? []) as any[]) ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pairings = ((data?.pairings ?? []) as any[]) ?? [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const specials = ((data?.specials ?? []) as any[]) ?? [];

  const primary = (data?.restaurant?.primary_color as string) || "#6B1220";
  const accent = (data?.restaurant?.accent_color as string) || "#B7862E";

  const today = new Date().getDay();
  const specialIds = specials.filter((s) => s.day_of_week === today).map((s) => s.menu_item_id);

  const variantsOf = (itemId: string) => variants.filter((v) => v.menu_item_id === itemId);
  const priceLabel = (item: Row) => {
    const vs = variantsOf(item['id'] as string);
    if (!vs.length) return money(Number(item['base_price']));
    return `from ${money(Math.min(...vs.map((v) => Number(v.price))))}`;
  };

  const cartTotal = cart.reduce((sum, l) => sum + Number(l.unit_price) * l.quantity, 0);
  const cartCount = cart.reduce((sum, l) => sum + l.quantity, 0);
  const cartGroups = useMemo(() => {
    const set = new Set<string>();
    cart.forEach((l) => {
      const item = items.find((i) => i.id === l.menu_item_id);
      if (item?.group_tag) set.add(item.group_tag);
    });
    return set;
  }, [cart, items]);

  const visibleCategories = categories.filter((c) => items.some((i) => i.category_id === c.id));
  const currentCategory = activeCategory ?? visibleCategories[0]?.id ?? null;
  const listItems = items.filter((i) => i.category_id === currentCategory);
  const popular = items.filter((i) => i.is_popular);

  const recommended = useMemo(() => {
    if (!cartGroups.size) return popular;
    const targets = new Set(
      pairings.filter((p) => cartGroups.has(p.source_group)).map((p) => p.target_group as string),
    );
    const recs = items.filter((i) => i.group_tag && targets.has(i.group_tag) && !cartGroups.has(i.group_tag));
    return recs.length ? recs : popular;
  }, [cartGroups, pairings, items, popular]);

  function maybePairingNudge(added: Row) {
    const group = added['group_tag'] as string | null;
    if (!group) return;
    const rule = pairings.find((p) => p.source_group === group && !cartGroups.has(p.target_group));
    if (!rule) return;
    const suggestion = items.find((i) => i.group_tag === rule.target_group);
    if (!suggestion) return;
    setNudge({ title: `Since you added ${added['name']}`, reason: rule.reason || "Goes well together", item: suggestion });
  }

  async function addItem(item: Row, variantId?: string | null) {
    setError(null);
    await addMutation.mutateAsync({ menuItemId: item['id'] as string, variantId: variantId ?? null });
    setVariantFor(null);
    maybePairingNudge(item);
  }

  function onAddTap(item: Row) {
    const vs = variantsOf(item['id'] as string);
    if (vs.length) setVariantFor(item);
    else void addItem(item);
  }

  function trySend() {
    setError(null);
    const threshold = Number(data?.restaurant?.dessert_nudge_threshold ?? 100);
    const missingDrink = !cartGroups.has("drink") && items.find((i) => i.group_tag === "drink");
    const missingDessert =
      cartTotal >= threshold && !cartGroups.has("dessert") && items.find((i) => i.group_tag === "dessert");
    const suggestion = missingDrink || missingDessert;
    if (suggestion) {
      setNudge({
        title: "Anything else before we send it?",
        reason: missingDrink ? "Most tables add a drink" : "A dessert rounds off a big order",
        item: suggestion,
      });
      return;
    }
    sendMutation.mutate();
  }

  if (contextQuery.isLoading) {
    return <CenterMessage bg="#F7F4EE">Loading your table…</CenterMessage>;
  }
  if (contextQuery.error || !data) {
    return (
      <CenterMessage bg="#F7F4EE">
        {(contextQuery.error as Error)?.message ?? "This table link isn't valid. Please ask a staff member for help."}
      </CenterMessage>
    );
  }

  const alreadySent = submitted.length > 0;

  return (
    <div className="min-h-screen pb-28" style={{ backgroundColor: "#F7F4EE", color: "#201B17" }}>
      <header className="px-4 pb-4 pt-6" style={{ backgroundColor: primary, color: "#fff" }}>
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          {data.restaurant.logo_url ? (
            <img src={data.restaurant.logo_url as string} alt="" className="h-11 w-11 rounded-full object-cover" />
          ) : (
            <div
              className="grid h-11 w-11 place-items-center rounded-full text-lg font-semibold"
              style={{ backgroundColor: accent }}
            >
              {String(data.restaurant.name).charAt(0)}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-xl font-semibold" style={{ fontFamily: "Georgia, serif" }}>
              {data.restaurant.name}
            </h1>
            <p className="truncate text-xs uppercase tracking-[0.18em] opacity-80">
              {data.branch?.name} · Table {data.table.table_number}
            </p>
          </div>
          <button
            onClick={() => setConfirmReset(true)}
            className="rounded-full border border-white/40 px-3 py-1.5 text-xs"
          >
            Start over
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-2xl">
        <div className="flex gap-2 overflow-x-auto px-4 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {visibleCategories.map((c) => {
            const active = c.id === currentCategory;
            return (
              <button
                key={c.id}
                onClick={() => setActiveCategory(c.id)}
                className="shrink-0 rounded-full px-4 py-2 text-sm font-medium"
                style={
                  active
                    ? { backgroundColor: accent, color: "#fff" }
                    : { backgroundColor: "#fff", color: "#201B17", border: "1px solid #E7E0D5" }
                }
              >
                {c.icon ? `${c.icon} ` : ""}
                {c.name}
              </button>
            );
          })}
        </div>

        {recommended.length > 0 && (
          <div className="px-1 py-1" style={{ backgroundColor: "#EFE9DE" }}>
            <p className="px-4 pt-3 text-xs font-semibold uppercase tracking-[0.16em] opacity-60">
              {cartGroups.size ? "Recommended with your order" : "Popular this week"}
            </p>
            <div className="flex gap-3 overflow-x-auto px-4 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {recommended.slice(0, 8).map((i) => (
                <button
                  key={i.id}
                  onClick={() => onAddTap(i)}
                  className="w-40 shrink-0 rounded-2xl bg-white p-3 text-left shadow-sm"
                >
                  <p className="text-sm font-medium leading-tight">{i.name}</p>
                  <p className="mt-2 text-sm font-semibold" style={{ color: accent }}>
                    {priceLabel(i)}
                  </p>
                </button>
              ))}
            </div>
          </div>
        )}

        {specialIds.length > 0 && (
          <div className="mx-4 mt-4 rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Today's special</p>
            <div className="mt-2 divide-y divide-[#F0EBE1]">
              {items
                .filter((i) => specialIds.includes(i.id))
                .map((i) => (
                  <ItemRow key={i.id} item={i} accent={accent} priceLabel={priceLabel(i)} onAdd={() => onAddTap(i)} />
                ))}
            </div>
          </div>
        )}

        <div className="mx-4 mt-4 rounded-2xl bg-white p-4 shadow-sm">
          <div className="divide-y divide-[#F0EBE1]">
            {listItems.map((i) => (
              <ItemRow key={i.id} item={i} accent={accent} priceLabel={priceLabel(i)} onAdd={() => onAddTap(i)} />
            ))}
            {listItems.length === 0 && <p className="py-6 text-center text-sm opacity-60">Nothing in this section yet.</p>}
          </div>
        </div>

        {cart.length > 0 && (
          <div className="mx-4 mt-4 rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Your table's order</p>
            <div className="mt-2 divide-y divide-[#F0EBE1]">
              {cart.map((l) => (
                <div key={l.id} className="flex items-center gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {l.item_name}
                      {l.variant_name ? ` · ${l.variant_name}` : ""}
                    </p>
                    <p className="text-xs opacity-60">{money(Number(l.unit_price))} each</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => qtyMutation.mutate({ orderItemId: l.id, quantity: l.quantity - 1 })}
                      className="h-8 w-8 rounded-full border border-[#E7E0D5]"
                    >
                      –
                    </button>
                    <span className="w-5 text-center text-sm">{l.quantity}</span>
                    <button
                      onClick={() => qtyMutation.mutate({ orderItemId: l.id, quantity: l.quantity + 1 })}
                      className="h-8 w-8 rounded-full text-white"
                      style={{ backgroundColor: accent }}
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {alreadySent && (
          <div className="mx-4 mt-4 rounded-2xl bg-white p-4 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] opacity-60">Sent to the kitchen</p>
            <div className="mt-2 space-y-2">
              {submitted.flatMap((o) =>
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                (o.order_items as any[]).map((l) => (
                  <div key={l.id} className="flex items-center justify-between text-sm">
                    <span>
                      {l.quantity} × {l.item_name}
                      {l.variant_name ? ` · ${l.variant_name}` : ""}
                    </span>
                    <span className="capitalize opacity-60">{l.status}</span>
                  </div>
                )),
              )}
            </div>
          </div>
        )}

        {error && <p className="mx-4 mt-4 text-sm text-red-700">{error}</p>}
      </div>

      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 border-t border-[#E7E0D5] bg-white p-4">
          <div className="mx-auto flex max-w-2xl items-center gap-3">
            <div className="flex-1">
              <p className="text-xs opacity-60">
                {cartCount} item{cartCount === 1 ? "" : "s"}
              </p>
              <p className="text-lg font-semibold" style={{ color: accent }}>
                {money(cartTotal)}
              </p>
            </div>
            <button
              onClick={trySend}
              disabled={sendMutation.isPending}
              className="rounded-2xl px-6 py-3 text-sm font-semibold text-white disabled:opacity-60"
              style={{ backgroundColor: primary }}
            >
              {sendMutation.isPending ? "Sending…" : "Send to kitchen"}
            </button>
          </div>
        </div>
      )}

      {variantFor && (
        <Sheet onClose={() => setVariantFor(null)} title={String(variantFor['name'])}>
          <div className="space-y-2">
            {variantsOf(variantFor['id'] as string).map((v) => (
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

      {nudge && (
        <Sheet onClose={() => setNudge(null)} title={nudge.title}>
          <p className="text-sm opacity-70">{nudge.reason}</p>
          <div className="mt-4 flex items-center justify-between rounded-xl border border-[#E7E0D5] px-4 py-3">
            <span className="text-sm font-medium">{String(nudge.item['name'])}</span>
            <span className="text-sm font-semibold" style={{ color: accent }}>
              {priceLabel(nudge.item)}
            </span>
          </div>
          <div className="mt-4 flex gap-2">
            <button
              onClick={() => {
                const wasSendNudge = nudge.title.startsWith("Anything else");
                setNudge(null);
                if (wasSendNudge) sendMutation.mutate();
              }}
              className="flex-1 rounded-xl border border-[#E7E0D5] py-3 text-sm font-medium"
            >
              No thanks
            </button>
            <button
              onClick={() => {
                const item = nudge.item;
                setNudge(null);
                void addItem(item);
              }}
              className="flex-1 rounded-xl py-3 text-sm font-semibold text-white"
              style={{ backgroundColor: primary }}
            >
              Add {String(nudge.item['name'])}
            </button>
          </div>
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

function ItemRow({
  item,
  accent,
  priceLabel,
  onAdd,
}: {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  item: any;
  accent: string;
  priceLabel: string;
  onAdd: () => void;
}) {
  return (
    <div className="flex items-center gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium leading-tight">
          {item.name}
          {item.is_spicy && <span className="ml-1">🌶️</span>}
          {item.is_veg && <span className="ml-1 text-green-700">•</span>}
        </p>
        {item.notes && <p className="mt-0.5 text-xs opacity-60">{item.notes}</p>}
      </div>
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

function Sheet({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/50" onClick={onClose}>
      <div
        className="w-full rounded-t-3xl bg-white p-5"
        style={{ color: "#201B17" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-200" />
        <h2 className="text-base font-semibold">{title}</h2>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

function CenterMessage({ children, bg }: { children: React.ReactNode; bg: string }) {
  return (
    <div className="grid min-h-screen place-items-center px-6 text-center" style={{ backgroundColor: bg }}>
      <p className="max-w-sm text-sm" style={{ color: "#201B17" }}>
        {children}
      </p>
    </div>
  );
}
