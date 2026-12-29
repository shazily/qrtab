import { ALLERGENS, cleanAllergens } from "@/lib/allergens";
import { listStaffAccounts, createStaffLogin, addStaffRole, removeStaffRole, ALL_ROLES, type StaffRole } from "@/lib/roles.functions";
import { enrichDish } from "@/lib/dish-enrich.functions";
import { mergeEnrichment } from "@/lib/dish-enrich";
import { StockSwitch } from "@/components/StockAvailability";
import { MenuDiscovery } from "@/components/MenuDiscovery";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { DishPhotoPicker } from "@/components/DishPhotoPicker";
import { Button } from "@/components/ui/button";
import { money } from "@/lib/money";
import { AccountingSettings } from "@/components/AccountingSettings";
import { PromotionsSettings } from "@/components/PromotionsSettings";
import { IntegrationsSettings } from "@/components/IntegrationsSettings";
import { OrderingModeSettings } from "@/components/OrderingModeSettings";
import { ReviewRewardSettings } from "@/components/ReviewRewardSettings";
import { RestaurantLinks } from "@/components/RestaurantLinks";
import { QRCodeSVG } from "qrcode.react";
import { StaffShell, Card } from "@/components/StaffShell";
import {
  getRestaurantSetup,
  createBranch,
  addTables,
  regenerateTableCode,
  updateBranding,
  getGuestExperience,
  saveGuestExperience,
  saveOffer,
  deleteOffer,
} from "@/lib/admin.functions";
import {
  getMenuBuilder,
  saveCategory,
  deleteCategory,
  saveItem,
  deleteItem,
  saveVariant,
  deleteVariant,
  savePairing,
  deletePairing,
  setSpecial,
} from "@/lib/menu.functions";

export const Route = createFileRoute("/_authenticated/admin/$restaurantId/setup")({
  head: () => ({
    meta: [
      { title: "Restaurant setup · TableQR" },
      { name: "description", content: "Branding, branches, tables, printable QR codes, menu builder and staff." },
      { property: "og:title", content: "Restaurant setup · TableQR" },
      { property: "og:description", content: "Set up your menu, tables and QR codes in one place." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminSetup,
});

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
type Tab = "branding" | "tables" | "menu" | "discovery" | "specials" | "pairings" | "guest" | "staff" | "accounting" | "promotions" | "integrations";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;

function AdminSetup() {
  const { restaurantId } = Route.useParams();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>("branding");
  const [error, setError] = useState<string | null>(null);

  const loadSetup = useServerFn(getRestaurantSetup);
  const loadMenu = useServerFn(getMenuBuilder);

  const setup = useQuery({
    queryKey: ["setup", restaurantId],
    queryFn: () => loadSetup({ data: { restaurantId } }),
  });
  const menu = useQuery({
    queryKey: ["menu-builder", restaurantId],
    queryFn: () => loadMenu({ data: { restaurantId } }),
  });

  const refetchAll = () => {
    void qc.invalidateQueries({ queryKey: ["setup", restaurantId] });
    void qc.invalidateQueries({ queryKey: ["menu-builder", restaurantId] });
  };

  const restaurant = setup.data?.restaurant as Any;
  const branches = (setup.data?.branches ?? []) as Any[];
  const tables = (setup.data?.tables ?? []) as Any[];
  const staff = (setup.data?.staff ?? []) as Any[];
  const categories = (menu.data?.categories ?? []) as Any[];
  const items = (menu.data?.items ?? []) as Any[];
  const variants = (menu.data?.variants ?? []) as Any[];
  const pairings = (menu.data?.pairings ?? []) as Any[];
  const specials = (menu.data?.specials ?? []) as Any[];

  const run = <T,>(fn: (v: T) => Promise<unknown>) =>
    async function (v: T) {
      setError(null);
      try {
        await fn(v);
        refetchAll();
      } catch (e) {
        setError((e as Error).message);
      }
    };

  return (
    <StaffShell
      title={restaurant?.name ?? "Restaurant setup"}
      subtitle="Branding, tables, QR codes, menu and staff"
      actions={
        <Link
          to="/admin/$restaurantId/live"
          params={{ restaurantId }}
          className="hidden rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground hover:bg-muted sm:inline-flex"
        >
          Live orders
        </Link>
      }
    >
      {restaurant && <OrderingModeSettings restaurantId={restaurantId} tableCount={tables.length} />}
      <div className="mb-5 flex min-w-0 max-w-full flex-wrap gap-2" role="tablist" aria-label="Restaurant setup sections">
        {(
          [
            ["branding", "Branding"],
            ["tables", "Branches & QR codes"],
            ["menu", "Menu builder"],
            ["discovery", "Get found on AI & Google"],
            ["specials", "Daily specials"],
            ["pairings", "Pairing rules"],
            ["guest", "Guest experience"],
            ["promotions", "Promotions & Loyalty"],
            ["integrations", "Integrations"],
            ["accounting", "Accounting"],
            ["staff", "Staff"],
          ] as [Tab, string][]
        ).map(([key, label]) => (
          <Button
            key={key}
            onClick={() => setTab(key)}
            role="tab" aria-selected={tab === key}
            variant={tab === key ? "default" : "outline"}
            className={`min-h-11 max-w-full whitespace-normal ${key === "discovery" ? "discovery-tab-blink" : ""}`}
          >
            {label}
            {key === "discovery" && (
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${tab === key ? "bg-primary-foreground text-primary" : "bg-primary text-primary-foreground"}`}>NEW</span>
            )}
          </Button>
        ))}
      </div>

      {error && <p className="mb-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {(setup.isLoading || menu.isLoading) && <p className="text-sm text-slate-500">Loading…</p>}

      {tab === "branding" && restaurant && (
        <BrandingTab restaurantId={restaurantId} restaurant={restaurant} onSaved={refetchAll} setError={setError} />
      )}
      {tab === "accounting" && <AccountingSettings restaurantId={restaurantId} />}
      {tab === "promotions" && <><PromotionsSettings restaurantId={restaurantId} /><ReviewRewardSettings restaurantId={restaurantId} /></>}
      {tab === "integrations" && <IntegrationsSettings restaurantId={restaurantId} />}

      {tab === "tables" && (
        <TablesTab
          restaurantId={restaurantId}
          slug={restaurant?.slug ?? ""}
          branches={branches}
          tables={tables}
          run={run}
        />
      )}

      {tab === "menu" && (
        <MenuTab restaurantId={restaurantId} categories={categories} items={items} variants={variants} run={run} />
      )}

      {tab === "discovery" && restaurant && menu.data && !setup.isError && !menu.isError && (
        <MenuDiscovery restaurantId={restaurantId} input={{ restaurant, branches, categories, items, variants }} />
      )}
      {tab === "discovery" && (setup.isError || menu.isError) && (
        <Card><p className="text-sm text-muted-foreground">We couldn't load your menu details.</p><Button variant="outline" className="mt-3" onClick={refetchAll}>Try again</Button></Card>
      )}

      {tab === "specials" && (
        <SpecialsTab restaurantId={restaurantId} items={items} specials={specials} run={run} />
      )}

      {tab === "pairings" && <PairingsTab restaurantId={restaurantId} pairings={pairings} run={run} />}

      {tab === "guest" && <GuestTab restaurantId={restaurantId} />}

      {tab === "staff" && <StaffTab restaurantId={restaurantId} staff={staff} branches={branches} run={run} />}
    </StaffShell>
  );
}

/* ---------------- Branding ---------------- */

function BrandingTab({
  restaurantId,
  restaurant,
  onSaved,
  setError,
}: {
  restaurantId: string;
  restaurant: Any;
  onSaved: () => void;
  setError: (v: string | null) => void;
}) {
  const save = useServerFn(updateBranding);
  const [name, setName] = useState(restaurant.name ?? "");
  const [description, setDescription] = useState(restaurant.description ?? "");
  const [primary, setPrimary] = useState(restaurant.primary_color ?? "#6B1220");
  const [accent, setAccent] = useState(restaurant.accent_color ?? "#B7862E");
  const [logoUrl, setLogoUrl] = useState(restaurant.logo_url ?? "");
  const [socialLinks, setSocialLinks] = useState<Record<string, string>>(restaurant.social_links ?? {});
  const [googleListingInput, setGoogleListingInput] = useState(restaurant.google_listing_url || restaurant.google_place_id || "");
  const [googleListingChanged, setGoogleListingChanged] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await save({
        data: { restaurantId, name, description, primaryColor: primary, accentColor: accent, logoUrl, socialLinks, ...(googleListingChanged ? { googleListingInput } : {}) },
      });
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <Field label="Restaurant name">
            <input className={input} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Short description">
            <textarea
              className={`${input} min-h-20`}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          <Field label="Logo image URL (optional)">
            <input className={input} value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Primary colour">
              <div className="flex items-center gap-2">
                <input type="color" value={primary} onChange={(e) => setPrimary(e.target.value)} className="h-10 w-14" />
                <input className={input} value={primary} onChange={(e) => setPrimary(e.target.value)} />
              </div>
            </Field>
            <Field label="Accent colour (prices)">
              <div className="flex items-center gap-2">
                <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-10 w-14" />
                <input className={input} value={accent} onChange={(e) => setAccent(e.target.value)} />
              </div>
            </Field>
          </div>
          <RestaurantLinks links={socialLinks} onLinks={setSocialLinks} placeId={restaurant.google_place_id ?? ""} listingUrl={restaurant.google_listing_url ?? ""} listingInput={googleListingInput} onListingInput={v => { setGoogleListingInput(v); setGoogleListingChanged(true); }} />
          <Button disabled={busy}>
            {busy ? "Saving…" : "Save branding"}
          </Button>
        </form>
      </Card>

      <Card>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Guest view preview</p>
        <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200">
          <div className="flex items-center gap-3 p-4" style={{ backgroundColor: primary, color: "#fff" }}>
            <div
              className="grid h-10 w-10 place-items-center rounded-full font-semibold"
              style={{ backgroundColor: accent }}
            >
              {(name || "R").charAt(0)}
            </div>
            <div>
              <p className="text-base font-semibold">
                {name || "Your restaurant"}
              </p>
              <p className="text-[10px] uppercase tracking-[0.18em] opacity-80">Branch · Table 1</p>
            </div>
          </div>
          <div className="space-y-2 p-4" style={{ backgroundColor: "#F7F4EE" }}>
            <div className="flex items-center justify-between rounded-xl bg-white p-3">
              <span className="text-sm">Sample dish</span>
              <span className="text-sm font-semibold" style={{ color: accent }}>
                AED 45
              </span>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}

/* ---------------- Branches, tables & QR ---------------- */

function TablesTab({
  restaurantId,
  slug,
  branches,
  tables,
  run,
}: {
  restaurantId: string;
  slug: string;
  branches: Any[];
  tables: Any[];
  run: Any;
}) {
  const addBranch = useServerFn(createBranch);
  const addTablesFn = useServerFn(addTables);
  const regen = useServerFn(regenerateTableCode);

  const [branchName, setBranchName] = useState("");
  const [branchAddress, setBranchAddress] = useState("");
  const [selectedBranch, setSelectedBranch] = useState<string>(branches[0]?.id ?? "");
  const [count, setCount] = useState(4);

  const branchId = selectedBranch || branches[0]?.id || "";
  const branchTables = tables.filter((t) => t.branch_id === branchId);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const urlFor = (t: Any) => `${origin}/order/${slug}/${t.branch_id}/${t.id}?token=${t.qr_token}`;

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-base font-semibold">Branches</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {branches.map((b) => (
            <button
              key={b.id}
              onClick={() => setSelectedBranch(b.id)}
              className={`rounded-xl px-3 py-2 text-sm ${
                b.id === branchId ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-700"
              }`}
            >
              {b.name}
            </button>
          ))}
        </div>
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await run(() => addBranch({ data: { restaurantId, name: branchName, address: branchAddress } }))(null);
            setBranchName("");
            setBranchAddress("");
          }}
        >
          <Field label="New branch name">
            <input className={input} value={branchName} onChange={(e) => setBranchName(e.target.value)} />
          </Field>
          <Field label="Address">
            <input className={input} value={branchAddress} onChange={(e) => setBranchAddress(e.target.value)} />
          </Field>
          <button className={primaryBtn}>Add branch</button>
        </form>
      </Card>

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Tables & printable QR codes</h2>
            <p className="text-sm text-slate-500">
              {branchTables.length} table{branchTables.length === 1 ? "" : "s"} in this branch
            </p>
          </div>
          <div className="flex items-end gap-2">
            <Field label="Add tables">
              <input
                type="number"
                min={1}
                max={50}
                className={`${input} w-24`}
                value={count}
                onChange={(e) => setCount(Number(e.target.value))}
              />
            </Field>
            <button
              className={primaryBtn}
              onClick={() => run(() => addTablesFn({ data: { restaurantId, branchId, count } }))(null)}
            >
              Add
            </button>
            <button className={secondaryBtn} onClick={() => window.print()}>
              Print all QR codes
            </button>
          </div>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {branchTables.map((t) => (
            <div key={t.id} className="rounded-2xl border border-slate-200 p-4 text-center">
              <p className="text-sm font-semibold">Table {t.table_number}</p>
              <div className="mt-3 flex justify-center">
                <QRCodeSVG value={urlFor(t)} size={148} level="M" />
              </div>
              <p className="mt-3 break-all text-[10px] text-slate-400">{urlFor(t)}</p>
              <button
                className="mt-2 text-xs font-medium text-indigo-700 hover:underline print:hidden"
                onClick={() => run(() => regen({ data: { restaurantId, tableId: t.id } }))(null)}
              >
                Regenerate code
              </button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

/* ---------------- Menu builder ---------------- */

function MenuTab({
  restaurantId,
  categories,
  items,
  variants,
  run,
}: {
  restaurantId: string;
  categories: Any[];
  items: Any[];
  variants: Any[];
  run: Any;
}) {
  const saveCat = useServerFn(saveCategory);
  const delCat = useServerFn(deleteCategory);
  const saveIt = useServerFn(saveItem);
  const delIt = useServerFn(deleteItem);
  const saveVar = useServerFn(saveVariant);
  const delVar = useServerFn(deleteVariant);

  const [catName, setCatName] = useState("");
  const [catIcon, setCatIcon] = useState("");
  const [openItem, setOpenItem] = useState<string | null>(null);
  const [detailsItem, setDetailsItem] = useState<string | null>(null);
  const [draft, setDraft] = useState({
    name: "",
    basePrice: 0,
    categoryId: categories[0]?.id ?? "",
    groupTag: "",
    notes: "",
    isSpicy: false,
    isVeg: false,
    isPopular: false,
  });

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-base font-semibold">Categories</h2>
        <div className="mt-3 space-y-2">
          {categories.map((c) => (
            <div key={c.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
              <span className="text-sm">
                {c.icon} {c.name}
              </span>
              <button
                className="text-xs text-red-600 hover:underline"
                onClick={() => run(() => delCat({ data: { restaurantId, id: c.id } }))(null)}
              >
                Remove
              </button>
            </div>
          ))}
        </div>
        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await run(() =>
              saveCat({ data: { restaurantId, name: catName, icon: catIcon, sortOrder: categories.length } }),
            )(null);
            setCatName("");
            setCatIcon("");
          }}
        >
          <Field label="Category name">
            <input className={input} value={catName} onChange={(e) => setCatName(e.target.value)} />
          </Field>
          <Field label="Icon (emoji)">
            <input className={`${input} w-20`} value={catIcon} onChange={(e) => setCatIcon(e.target.value)} />
          </Field>
          <button className={primaryBtn}>Add category</button>
        </form>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Add a dish</h2>
        <form
          className="mt-3 grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await run(() =>
              saveIt({
                data: {
                  restaurantId,
                  categoryId: draft.categoryId || null,
                  name: draft.name,
                  basePrice: Number(draft.basePrice),
                  notes: draft.notes,
                  groupTag: draft.groupTag,
                  isSpicy: draft.isSpicy,
                  isVeg: draft.isVeg,
                  isPopular: draft.isPopular,
                  isActive: true,
                  dayTags: [],
                },
              }),
            )(null);
            setDraft({ ...draft, name: "", basePrice: 0, notes: "" });
          }}
        >
          <Field label="Name">
            <input className={input} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <Field label="Base price">
            <input
              type="number"
              className={input}
              value={draft.basePrice}
              onChange={(e) => setDraft({ ...draft, basePrice: Number(e.target.value) })}
            />
          </Field>
          <Field label="Category">
            <select
              className={input}
              value={draft.categoryId}
              onChange={(e) => setDraft({ ...draft, categoryId: e.target.value })}
            >
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Group tag (powers recommendations)">
            <input
              className={input}
              placeholder="grilled, rice, drink, dessert…"
              value={draft.groupTag}
              onChange={(e) => setDraft({ ...draft, groupTag: e.target.value })}
            />
          </Field>
          <Field label="Availability note">
            <input className={input} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
          </Field>
          <div className="flex items-end gap-4 text-sm">
            <Check label="Spicy" v={draft.isSpicy} on={(v) => setDraft({ ...draft, isSpicy: v })} />
            <Check label="Veg" v={draft.isVeg} on={(v) => setDraft({ ...draft, isVeg: v })} />
            <Check label="Popular" v={draft.isPopular} on={(v) => setDraft({ ...draft, isPopular: v })} />
          </div>
          <div className="sm:col-span-2">
            <button className={primaryBtn}>Add dish</button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Dishes</h2>
        <div className="mt-3 space-y-2">
          {items.map((i) => {
            const vs = variants.filter((v) => v.menu_item_id === i.id);
            const open = openItem === i.id;
            return (
              <div key={i.id} className="rounded-xl border border-slate-200">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                  <div className="min-w-0 flex-1 basis-40">
                    <p className="truncate text-sm font-medium">
                      {i.name} {!i.is_active && <span className="text-xs text-slate-400">(hidden)</span>}
                    </p>
                    <p className="text-xs text-slate-500">
                      {money(Number(i.base_price))}
                      {i.group_tag ? ` · ${i.group_tag}` : ""}
                      {vs.length ? ` · ${vs.length} variants` : ""}
                    </p>
                  </div>
                  {i.is_active && <StockSwitch restaurantId={restaurantId} item={i} />}
                  <button className="text-xs text-indigo-700" onClick={() => setOpenItem(open ? null : i.id)}>
                    Variants
                  </button>
                  <button
                    className="text-xs text-indigo-700"
                    onClick={() => setDetailsItem(detailsItem === i.id ? null : i.id)}
                  >
                    Details
                  </button>
                  <button
                    className="text-xs text-red-600"
                    onClick={() => run(() => delIt({ data: { restaurantId, id: i.id } }))(null)}
                  >
                    Hide
                  </button>
                </div>
                {detailsItem === i.id && (
                  <DishDetailsForm
                    item={i}
                    restaurantId={restaurantId}
                    onSave={(v) =>
                      run(() =>
                        saveIt({
                          data: {
                            restaurantId,
                            id: i.id,
                            categoryId: i.category_id ?? null,
                            name: i.name,
                            basePrice: Number(i.base_price),
                            notes: v.description,
                            groupTag: i.group_tag ?? "",
                            isSpicy: i.is_spicy,
                            isVeg: i.is_veg,
                            isPopular: i.is_popular,
                            isActive: i.is_active,
                            dayTags: i.day_tags ?? [],
                            imageUrl: v.imageUrl,
                            ingredients: v.ingredients,
                            preparation: v.preparation,
                            allergens: v.allergens,
                          },
                        }),
                      )(null)
                    }
                  />
                )}
                {open && (
                  <div className="space-y-2 border-t border-slate-100 px-3 py-3">
                    {vs.map((v) => (
                      <div key={v.id} className="flex items-center justify-between text-sm">
                        <span>
                          {v.variant_name} — {money(Number(v.price))}
                        </span>
                        <button
                          className="text-xs text-red-600"
                          onClick={() => run(() => delVar({ data: { restaurantId, id: v.id } }))(null)}
                        >
                          Remove
                        </button>
                      </div>
                    ))}
                    <VariantForm
                      onAdd={(variantName, price) =>
                        run(() => saveVar({ data: { restaurantId, menuItemId: i.id, variantName, price } }))(null)
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

function DishDetailsForm({
  item,
  restaurantId,
  onSave,
}: {
  item: Any;
  restaurantId: string;
  onSave: (v: { imageUrl: string; description: string; ingredients: string; preparation: string; allergens: string[] }) => void;
}) {
  const [imageUrl, setImageUrl] = useState(item.image_url ?? "");
  const [description, setDescription] = useState(item.notes ?? "");
  const [ingredients, setIngredients] = useState(item.ingredients ?? "");
  const [preparation, setPreparation] = useState(item.preparation ?? "");
  const [allergens, setAllergens] = useState<string[]>(cleanAllergens(item.allergens));
  const enrich = useServerFn(enrichDish);
  const [writing, setWriting] = useState(false);
  const [aiError, setAiError] = useState("");
  async function writeWithAi() {
    setWriting(true); setAiError("");
    try {
      const ai = await enrich({ data: { restaurantId, name: item.name } });
      const m = mergeEnrichment({ description, ingredients, preparation }, ai);
      setDescription(m.description); setIngredients(m.ingredients); setPreparation(m.preparation);
    } catch (e) { setAiError(e instanceof Error ? e.message : "AI writer failed"); }
    finally { setWriting(false); }
  }
  return (
    <form
      className="space-y-2 border-t border-slate-100 px-3 py-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ imageUrl, description, ingredients, preparation, allergens });
      }}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        Guest-facing dish details (photo, description, ingredients, preparation)
      </p>
      <Field label="Photo URL">
        <input
          className={input}
          placeholder="https://…"
          value={imageUrl}
          onChange={(e) => setImageUrl(e.target.value)}
        />
      </Field>
      {imageUrl && <img src={imageUrl} alt="" className="h-24 w-32 rounded-lg object-cover" />}
      <DishPhotoPicker restaurantId={restaurantId} dishName={item.name} onPick={setImageUrl} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={secondaryBtn} disabled={writing} onClick={() => void writeWithAi()}>
          {writing ? "Writing…" : "✨ Write empty fields with AI"}
        </button>
        <span className="text-xs text-slate-500">Fills only blank boxes. Review before saving.</span>
        {aiError && <span className="text-xs text-red-600">{aiError}</span>}
      </div>
      <Field label="Description">
        <textarea
          className={input}
          rows={2}
          placeholder="Smoky, tender chicken pieces served with mint chutney…"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </Field>
      <Field label="Ingredients">
        <textarea
          className={input}
          rows={2}
          placeholder="Chicken, yoghurt, ginger, garlic, garam masala…"
          value={ingredients}
          onChange={(e) => setIngredients(e.target.value)}
        />
      </Field>
      <Field label="How it's prepared">
        <textarea
          className={input}
          rows={2}
          placeholder="Marinated overnight, cooked in the tandoor…"
          value={preparation}
          onChange={(e) => setPreparation(e.target.value)}
        />
      </Field>
      <fieldset>
        <legend className="text-sm font-medium">Contains allergens</legend>
        <p className="text-xs text-slate-500">Tick everything this dish contains. Guests see these on the menu.</p>
        <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-3">
          {ALLERGENS.map((a) => (
            <label key={a.id} className="flex min-h-9 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4" checked={allergens.includes(a.id)} onChange={(e) => setAllergens((v) => e.target.checked ? [...v, a.id] : v.filter((x) => x !== a.id))} />
              {a.label}
            </label>
          ))}
        </div>
      </fieldset>
      <button className="rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-brand hover:bg-primary/90">Save details</button>
    </form>
  );
}

function VariantForm({ onAdd }: { onAdd: (name: string, price: number) => void }) {
  const [name, setName] = useState("");
  const [price, setPrice] = useState(0);
  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onAdd(name, price);
        setName("");
        setPrice(0);
      }}
    >
      <Field label="Variant">
        <input className={input} placeholder="Half / Full" value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Price">
        <input
          type="number"
          className={`${input} w-24`}
          value={price}
          onChange={(e) => setPrice(Number(e.target.value))}
        />
      </Field>
      <button className={secondaryBtn}>Add variant</button>
    </form>
  );
}

/* ---------------- Specials ---------------- */

function SpecialsTab({
  restaurantId,
  items,
  specials,
  run,
}: {
  restaurantId: string;
  items: Any[];
  specials: Any[];
  run: Any;
}) {
  const setSp = useServerFn(setSpecial);
  const [day, setDay] = useState(new Date().getDay());
  const chosen = specials.filter((s) => s.day_of_week === day).map((s) => s.menu_item_id);

  return (
    <Card>
      <h2 className="text-base font-semibold">Today's special, by day</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        {DAYS.map((d, idx) => (
          <button
            key={d}
            onClick={() => setDay(idx)}
            className={`rounded-xl px-3 py-2 text-sm ${
              idx === day ? "bg-slate-900 text-white" : "border border-slate-200 text-slate-700"
            }`}
          >
            {d}
          </button>
        ))}
      </div>
      <div className="mt-4 space-y-2">
        {items
          .filter((i) => i.is_active)
          .map((i) => {
            const on = chosen.includes(i.id);
            return (
              <label key={i.id} className="flex items-center gap-3 rounded-xl border border-slate-200 px-3 py-2">
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() =>
                    run(() => setSp({ data: { restaurantId, dayOfWeek: day, menuItemId: i.id, add: !on } }))(null)
                  }
                />
                <span className="text-sm">{i.name}</span>
              </label>
            );
          })}
      </div>
    </Card>
  );
}

/* ---------------- Pairings ---------------- */

function PairingsTab({ restaurantId, pairings, run }: { restaurantId: string; pairings: Any[]; run: Any }) {
  const add = useServerFn(savePairing);
  const del = useServerFn(deletePairing);
  const [source, setSource] = useState("");
  const [target, setTarget] = useState("");
  const [reason, setReason] = useState("");

  return (
    <Card>
      <h2 className="text-base font-semibold">Pairing rules</h2>
      <p className="text-sm text-slate-500">
        When a guest adds a dish from the first group, suggest something from the second.
      </p>
      <div className="mt-3 space-y-2">
        {pairings.map((p) => (
          <div key={p.id} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2">
            <span className="text-sm">
              {p.source_group} → {p.target_group}
              <span className="ml-2 text-xs text-slate-500">{p.reason}</span>
            </span>
            <button
              className="text-xs text-red-600"
              onClick={() => run(() => del({ data: { restaurantId, id: p.id } }))(null)}
            >
              Remove
            </button>
          </div>
        ))}
      </div>
      <form
        className="mt-4 flex flex-wrap items-end gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          await run(() => add({ data: { restaurantId, sourceGroup: source, targetGroup: target, reason } }))(null);
          setSource("");
          setTarget("");
          setReason("");
        }}
      >
        <Field label="When they add">
          <input className={input} value={source} onChange={(e) => setSource(e.target.value)} />
        </Field>
        <Field label="Suggest">
          <input className={input} value={target} onChange={(e) => setTarget(e.target.value)} />
        </Field>
        <Field label="Reason shown to guests">
          <input className={input} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <button className={primaryBtn}>Add rule</button>
      </form>
    </Card>
  );
}

/* ---------------- Staff ---------------- */

const ROLE_INFO: Record<StaffRole, { label: string; body: string }> = {
  owner: { label: "Owner", body: "Super admin: everything, including owners and managers" },
  manager: { label: "Manager", body: "Setup, bookings, events, AI insights, staff roles" },
  waiter: { label: "Waiter", body: "Waiter board and order history" },
  kitchen: { label: "Kitchen", body: "Kitchen board and order history" },
  cashier: { label: "Front desk", body: "Tickets, payments and closing tables" },
};

function StaffTab({
  restaurantId,
  branches,
}: {
  restaurantId: string;
  staff: Any[];
  branches: Any[];
  run: Any;
}) {
  const qc = useQueryClient();
  const list = useServerFn(listStaffAccounts);
  const create = useServerFn(createStaffLogin);
  const add = useServerFn(addStaffRole);
  const remove = useServerFn(removeStaffRole);
  const q = useQuery({ queryKey: ["staff-accounts", restaurantId], queryFn: () => list({ data: { restaurantId } }) });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [roles, setRoles] = useState<StaffRole[]>(["waiter"]);
  const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const assignable = (q.data?.me.assignable ?? []) as StaffRole[];

  const act = useMutation({
    mutationFn: (fn: () => Promise<unknown>) => fn(),
    onSuccess: () => { setMsg({ ok: true, text: "Saved" }); void qc.invalidateQueries({ queryKey: ["staff-accounts", restaurantId] }); },
    onError: (e) => setMsg({ ok: false, text: (e as Error).message }),
  });

  const people = Object.values(((q.data?.rows ?? []) as Any[]).reduce<Record<string, { userId: string; email: string; branch: string | null; rows: Any[] }>>((acc, r) => {
    (acc[r.user_id] ??= { userId: r.user_id, email: r.email ?? "Staff member", branch: r.branches?.name ?? null, rows: [] }).rows.push(r);
    return acc;
  }, {}));

  if (q.isError) return <Card><p className="text-sm text-muted-foreground">{(q.error as Error).message}</p></Card>;

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-base font-semibold">Who can do what</h2>
        <ul className="mt-3 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-5">
          {ALL_ROLES.map((r) => (
            <li key={r} className="rounded-md border border-border p-3"><p className="font-semibold">{ROLE_INFO[r].label}</p><p className="text-muted-foreground">{ROLE_INFO[r].body}</p></li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">
          {q.data?.me.isOwner ? "As owner you can give any role, including manager and owner." : "Managers can give waiter, kitchen and front desk roles. Only the owner can add managers or owners."}
        </p>
      </Card>

      {msg && <p role="status" className={`text-sm ${msg.ok ? "text-primary" : "text-destructive"}`}>{msg.text}</p>}

      <Card>
        <h2 className="text-base font-semibold">Staff accounts</h2>
        {q.isLoading && <p className="mt-3 text-sm text-muted-foreground">Loading…</p>}
        <div className="mt-3 space-y-2">
          {people.map((p) => {
            const held = p.rows.map((r) => r.role as StaffRole);
            const addable = assignable.filter((r) => !held.includes(r));
            return (
              <div key={p.userId} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2">
                <div className="min-w-48 flex-1">
                  <p className="text-sm font-medium">{p.email}{p.userId === q.data?.me.userId && <span className="ml-1 text-xs text-muted-foreground">(you)</span>}</p>
                  {p.branch && <p className="text-xs text-muted-foreground">{p.branch}</p>}
                </div>
                {p.rows.map((r) => (
                  <span key={r.id} className="inline-flex items-center gap-1 rounded-full bg-secondary px-3 py-1 text-xs font-semibold">
                    {ROLE_INFO[r.role as StaffRole]?.label ?? r.role}
                    {assignable.includes(r.role) && (
                      <button aria-label={`Remove ${r.role} role from ${p.email}`} className="ml-1 grid size-6 place-items-center rounded-full hover:bg-destructive/15" onClick={() => act.mutate(() => remove({ data: { restaurantId, id: r.id } }))}>×</button>
                    )}
                  </span>
                ))}
                {addable.length > 0 && (
                  <select aria-label={`Add role for ${p.email}`} value="" className="h-10 rounded-md border border-input bg-background px-2 text-sm"
                    onChange={(e) => e.target.value && act.mutate(() => add({ data: { restaurantId, userId: p.userId, role: e.target.value as StaffRole } }))}>
                    <option value="">+ Add role</option>
                    {addable.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}
                  </select>
                )}
              </div>
            );
          })}
          {!q.isLoading && people.length === 0 && <p className="text-sm text-muted-foreground">No staff added yet.</p>}
        </div>
      </Card>

      {assignable.length > 0 && (
        <Card>
          <h2 className="text-base font-semibold">Create a staff login</h2>
          <p className="text-sm text-muted-foreground">Share the email and password with them. If the email already has an account, the roles are added to it.</p>
          <form
            className="mt-3 grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              act.mutate(async () => {
                await create({ data: { restaurantId, email, password, roles, branchId: branchId || null } });
                setEmail(""); setPassword("");
              });
            }}
          >
            <Field label="Email"><input className={input} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
            <Field label="Temporary password (8+ characters)"><input className={input} minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
            <fieldset className="sm:col-span-2">
              <legend className="mb-1 text-xs font-medium text-muted-foreground">Roles</legend>
              <div className="flex flex-wrap gap-2">
                {assignable.map((r) => (
                  <label key={r} className="flex min-h-11 items-center gap-2 rounded-md border border-border px-3 text-sm">
                    <input type="checkbox" checked={roles.includes(r)} onChange={(e) => setRoles(e.target.checked ? [...roles, r] : roles.filter((x) => x !== r))} />
                    {ROLE_INFO[r].label}
                  </label>
                ))}
              </div>
            </fieldset>
            <Field label="Branch">
              <select className={input} value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <button className={primaryBtn} disabled={act.isPending || roles.length === 0}>{act.isPending ? "Saving…" : "Create login"}</button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}

/* ---------------- shared bits ---------------- */

const input =
  "w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-500";
const primaryBtn = "rounded-xl bg-indigo-700 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-800";
const secondaryBtn =
  "rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 max-w-full text-sm">
      <span className="mb-1 block text-xs font-medium text-slate-500">{label}</span>
      {children}
    </label>
  );
}

function Check({ label, v, on }: { label: string; v: boolean; on: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2">
      <input type="checkbox" checked={v} onChange={(e) => on(e.target.checked)} />
      {label}
    </label>
  );
}

/* ---------------- Guest experience ---------------- */

function GuestTab({ restaurantId }: { restaurantId: string }) {
  const qc = useQueryClient();
  const load = useServerFn(getGuestExperience);
  const saveSettings = useServerFn(saveGuestExperience);
  const addOffer = useServerFn(saveOffer);
  const removeOffer = useServerFn(deleteOffer);

  const q = useQuery({
    queryKey: ["guest-experience", restaurantId],
    queryFn: () => load({ data: { restaurantId } }),
  });

  const [form, setForm] = useState<Any>(null);
  const [offer, setOffer] = useState({ kind: "promotion", title: "", body: "" });
  const [msg, setMsg] = useState<string | null>(null);

  const settings = form ?? q.data?.settings;
  const offers = (q.data?.offers ?? []) as Any[];
  const refresh = () => qc.invalidateQueries({ queryKey: ["guest-experience", restaurantId] });

  if (!settings) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <div className="space-y-5">
      <Card>
        <h2 className="text-base font-semibold">How orders reach the kitchen</h2>
        <p className="mt-3 text-sm text-muted-foreground">Customer orders require staff approval. Orders entered by authorized staff go directly to the kitchen.</p>

        <h3 className="mt-6 text-sm font-semibold">Free WiFi shown after ordering</h3>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          <input
            value={settings.wifiSsid}
            onChange={(e) => setForm({ ...settings, wifiSsid: e.target.value })}
            placeholder="Network name"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            value={settings.wifiPassword}
            onChange={(e) => setForm({ ...settings, wifiPassword: e.target.value })}
            placeholder="Password"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
        </div>

        <h3 className="mt-6 text-sm font-semibold">Reward points per AED spent</h3>
        <input
          type="number"
          step="0.1"
          value={settings.loyaltyPointsPerCurrency}
          onChange={(e) => setForm({ ...settings, loyaltyPointsPerCurrency: Number(e.target.value) })}
          className="mt-2 w-32 rounded-xl border border-slate-200 px-3 py-2 text-sm"
        />

        <h3 className="mt-6 text-sm font-semibold">"Help me choose" popup</h3>
        <p className="mt-1 text-xs text-muted-foreground">Asks guests a few questions when they open the menu, then suggests dishes.</p>
        <label className="mt-3 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={settings.wizard.enabled} onChange={(e) => setForm({ ...settings, wizard: { ...settings.wizard, enabled: e.target.checked } })} />
          Open automatically for new guests
        </label>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <input aria-label="Popup title" value={settings.wizard.title} maxLength={120} onChange={(e) => setForm({ ...settings, wizard: { ...settings.wizard, title: e.target.value } })} className="rounded-xl border border-border px-3 py-2 text-sm" />
          <input aria-label="Popup subtitle" value={settings.wizard.subtitle} maxLength={120} onChange={(e) => setForm({ ...settings, wizard: { ...settings.wizard, subtitle: e.target.value } })} className="rounded-xl border border-border px-3 py-2 text-sm" />
        </div>
        <div className="mt-3 flex flex-wrap gap-4 text-sm">
          {([["party", "Party size"], ["appetite", "How hungry"], ["diet", "Dietary preferences"], ["allergies", "Allergies"]] as const).map(([k, label]) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={settings.wizard.steps.includes(k)} onChange={(e) => setForm({ ...settings, wizard: { ...settings.wizard, steps: e.target.checked ? [...settings.wizard.steps, k] : settings.wizard.steps.filter((x: string) => x !== k) } })} />
              {label}
            </label>
          ))}
        </div>
        <p className="mt-1 text-xs text-muted-foreground">Guests can still open it any time from the menu header.</p>

        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={async () => {
              await saveSettings({ data: { restaurantId, ...settings } });
              setMsg("Saved");
              setForm(null);
              void refresh();
            }}
            className="rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-brand hover:bg-primary/90"
          >
            Save settings
          </button>
          {msg && <span className="text-sm text-emerald-700">{msg}</span>}
        </div>
      </Card>

      <Card>
        <h2 className="text-base font-semibold">Offers shown after guests order</h2>
        <p className="mt-1 text-sm text-slate-500">Promotions, catering, private parties and events.</p>
        <div className="mt-4 space-y-2">
          {offers.map((o) => (
            <div key={o.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-xs uppercase tracking-[0.14em] text-slate-400">{o.kind}</p>
                <p className="text-sm font-medium">{o.title}</p>
                {o.body && <p className="text-sm text-slate-500">{o.body}</p>}
              </div>
              <button
                onClick={async () => {
                  await removeOffer({ data: { restaurantId, id: o.id } });
                  void refresh();
                }}
                className="text-sm text-red-700"
              >
                Remove
              </button>
            </div>
          ))}
          {offers.length === 0 && <p className="text-sm text-slate-500">No offers yet.</p>}
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[160px_1fr]">
          <select
            value={offer.kind}
            onChange={(e) => setOffer({ ...offer, kind: e.target.value })}
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="promotion">Promotion</option>
            <option value="catering">Catering</option>
            <option value="events">Parties & events</option>
          </select>
          <input
            value={offer.title}
            onChange={(e) => setOffer({ ...offer, title: e.target.value })}
            placeholder="Title"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm"
          />
          <textarea
            value={offer.body}
            onChange={(e) => setOffer({ ...offer, body: e.target.value })}
            placeholder="Details"
            className="rounded-xl border border-slate-200 px-3 py-2 text-sm sm:col-span-2"
          />
        </div>
        <button
          onClick={async () => {
            await addOffer({ data: { restaurantId, ...offer } });
            setOffer({ kind: "promotion", title: "", body: "" });
            void refresh();
          }}
          className="mt-3 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
        >
          Add offer
        </button>
      </Card>
    </div>
  );
}
