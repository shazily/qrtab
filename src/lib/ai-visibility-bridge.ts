import { DUFOODIE_ORIGIN, hasVerifiedDufoodieLink } from "./dufoodie-utm";
import { cleanGoogleUrl, validGooglePlaceId } from "./google-listing";
import { dishDescription } from "./menu-json-ld";
import { CURRENCY_CODE } from "./money";

/** Pure logic for the QRtab → Dufoodie AI Visibility handoff. Safe to import in the browser. */

export type MenuSnapshotItem = {
  name: string;
  description: string | null;
  price: number | null;
  currency: string;
  available: boolean;
  variants?: { name: string; price: number | null }[];
};
export type MenuSnapshot = { categories: { name: string; items: MenuSnapshotItem[] }[] };

export type HandoffRequest = {
  tenant_id: string;
  branch_id: string | null;
  restaurant: {
    name: string;
    address?: string;
    website?: string;
    instagram?: string;
    google_listing_url?: string;
    google_place_id?: string;
    dufoodie_slug?: string;
  };
  branches: { id: string; name: string; address?: string }[];
  menu: MenuSnapshot;
  contact: { name?: string; email?: string; role: "owner" | "manager" };
};

export type BridgeSource = {
  restaurant: {
    id: string;
    name: string;
    google_listing_url?: string | null;
    google_place_id?: string | null;
    social_links?: unknown;
    dufoodie_slug?: string | null;
    dufoodie_link_status?: string | null;
  };
  branches: { id: string; name: string; address?: string | null }[];
  categories: { id: string; name: string }[];
  items: {
    id: string; category_id: string | null; name: string; base_price: number | string | null;
    notes?: string | null; ingredients?: string | null; preparation?: string | null;
    is_active: boolean; is_available?: boolean | null;
  }[];
  variants: { menu_item_id: string; variant_name: string; price: number | string | null }[];
  account: { roles: string[]; name?: string | null; email?: string | null };
};

// Limits mirror Dufoodie's validation so one oversized field cannot block a handoff.
const clip = (value: unknown, max: number) => (typeof value === "string" ? value.trim().slice(0, max).trim() : "");
const opt = <K extends string>(key: K, value: string | null | undefined) => (value ? ({ [key]: value } as Record<K, string>) : ({} as Partial<Record<K, string>>));

/** QRtab saves 0 when a dish has no price. */
function price(value: number | string | null | undefined): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? n : null;
}

function socialLink(links: unknown, platform: string, max: number): string | null {
  if (!links || typeof links !== "object") return null;
  const record = links as Record<string, unknown>;
  const raw = record[platform] ?? record[platform.toLowerCase()];
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw.trim());
    return /^https?:$/.test(url.protocol) && !url.username && !url.password && url.href.length <= max ? url.href : null;
  } catch {
    return null;
  }
}

/** The live menu: active dishes in menu order, sold-out dishes included and marked. */
export function buildMenuSnapshot({ categories, items, variants }: Pick<BridgeSource, "categories" | "items" | "variants">): MenuSnapshot {
  const byItem = new Map<string, { name: string; price: number | null }[]>();
  for (const v of variants) {
    const name = clip(v.variant_name, 200);
    if (!name) continue;
    const list = byItem.get(v.menu_item_id) ?? [];
    if (list.length < 50) list.push({ name, price: price(v.price) });
    byItem.set(v.menu_item_id, list);
  }
  const known = new Set(categories.map((c) => c.id));
  const grouped = new Map<string | null, MenuSnapshotItem[]>();
  for (const item of items) {
    const name = clip(item.name, 300);
    if (item.is_active !== true || !name) continue;
    const sizes = byItem.get(item.id);
    const key = item.category_id && known.has(item.category_id) ? item.category_id : null;
    const list = grouped.get(key) ?? [];
    list.push({
      name,
      description: clip(dishDescription(item), 2000) || null,
      price: price(item.base_price),
      currency: CURRENCY_CODE,
      available: item.is_available !== false,
      ...(sizes ? { variants: sizes } : {}),
    });
    grouped.set(key, list);
  }
  const out: MenuSnapshot["categories"] = [];
  for (const c of categories) {
    const list = grouped.get(c.id);
    if (list) out.push({ name: clip(c.name, 200) || "Menu", items: list.slice(0, 2000) });
  }
  const loose = grouped.get(null);
  if (loose) out.push({ name: "Other dishes", items: loose.slice(0, 2000) });
  return { categories: out.slice(0, 300) };
}

export const hasAvailableDishes = (menu: MenuSnapshot) => menu.categories.some((c) => c.items.some((i) => i.available));

/** Only the restaurant's own owner or manager can start a check; platform admins cannot. */
export function contactRole(roles: string[]): "owner" | "manager" | null {
  if (roles.includes("owner")) return "owner";
  return roles.includes("manager") ? "manager" : null;
}

/** A single-branch restaurant is checked as a whole; with several, one branch must be chosen. */
export function resolveBranchId(branches: { id: string }[], requested: string | null | undefined): { ok: true; branchId: string | null } | { ok: false } {
  if (branches.length <= 1) return { ok: true, branchId: null };
  return requested && branches.some((b) => b.id === requested) ? { ok: true, branchId: requested } : { ok: false };
}

export function buildHandoffRequest(source: BridgeSource, requestedBranchId: string | null): HandoffRequest {
  const role = contactRole(source.account.roles);
  if (!role) throw new Error("Only this restaurant's owner or manager can request a check");
  const branch = resolveBranchId(source.branches, requestedBranchId);
  if (!branch.ok) throw new Error("Choose a branch first");
  const r = source.restaurant;
  const multi = source.branches.length > 1;
  const listing = cleanGoogleUrl(r.google_listing_url);
  const email = clip(source.account.email, 200);
  const name = clip(source.account.name, 160);
  return {
    tenant_id: r.id,
    branch_id: branch.branchId,
    restaurant: {
      name: clip(r.name, 200),
      ...(multi ? {} : opt("address", clip(source.branches[0]?.address, 400))),
      ...opt("website", socialLink(r.social_links, "Website", 2000)),
      ...opt("instagram", socialLink(r.social_links, "Instagram", 300)),
      ...opt("google_listing_url", listing && listing.length <= 2000 ? listing : null),
      ...opt("google_place_id", validGooglePlaceId(r.google_place_id) ? clip(r.google_place_id, 300) : null),
      ...opt("dufoodie_slug", hasVerifiedDufoodieLink(r) ? clip(r.dufoodie_slug, 160) : null),
    },
    branches: source.branches.slice(0, 100).map((b) => ({ id: b.id, name: clip(b.name, 200) || "Branch", ...opt("address", clip(b.address, 400)) })),
    menu: buildMenuSnapshot(source),
    contact: { ...opt("name", name.includes("@") ? "" : name), ...opt("email", email), role },
  };
}

/* ---------- Responses ---------- */

export const AI_VISIBILITY_STATUSES = ["none", "pending_report", "generating", "published", "sent"] as const;
export type AiVisibilityStatus = (typeof AI_VISIBILITY_STATUSES)[number];
export type AiVisibilityReport = { url: string; score: number | null; dufoodieFixes: string[]; restaurantFixes: string[] };
export type AiVisibilityState = { status: AiVisibilityStatus; submittedAt: string | null; report: AiVisibilityReport | null; consultUrl: string | null };
export type AiVisibilityCardData =
  | { enabled: false }
  | { enabled: true; branches: { id: string; name: string }[]; branchId: string | null; state: AiVisibilityState };

const record = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Accepts only links on Dufoodie. With a local override origin, canonical links are moved onto it. */
function dufoodieLink(value: unknown, origin: string): URL | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.origin !== origin && url.origin !== DUFOODIE_ORIGIN) return null;
    return new URL(url.pathname + url.search + url.hash, origin);
  } catch {
    return null;
  }
}

function tag(url: URL): string {
  url.searchParams.set("utm_source", "qrtab");
  url.searchParams.set("utm_medium", "admin_discovery");
  url.searchParams.set("utm_campaign", "ai_visibility_report");
  return url.href;
}

export function parseHandoffResponse(body: unknown, origin = DUFOODIE_ORIGIN): string | null {
  const b = record(body);
  const url = dufoodieLink(b?.["url"], origin);
  const code = b?.["code"];
  if (!url || typeof code !== "string" || !/^[A-Za-z0-9_-]{16,200}$/.test(code)) return null;
  if (url.pathname.replace(/\/$/, "") !== "/ai-visibility" || url.hash !== `#handoff=${code}`) return null;
  return tag(url);
}

const fixes = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map((f) => clip(f, 1000)).filter(Boolean))].slice(0, 50) : []);

export function parseStatusResponse(body: unknown, origin = DUFOODIE_ORIGIN): AiVisibilityState | null {
  const b = record(body);
  const status = AI_VISIBILITY_STATUSES.find((s) => s === b?.["status"]);
  if (!b || !status) return null;
  const submitted = typeof b["submitted_at"] === "string" && Number.isFinite(Date.parse(b["submitted_at"])) ? b["submitted_at"] : null;
  const r = record(b["report"]);
  const reportUrl = dufoodieLink(r?.["url"], origin);
  const score = r?.["score"];
  const consult = dufoodieLink(b["consult_url"], origin);
  return {
    status,
    submittedAt: submitted,
    report: r && reportUrl && reportUrl.pathname.startsWith("/ai-visibility/report/")
      ? { url: reportUrl.href, score: typeof score === "number" && Number.isFinite(score) ? score : null, dufoodieFixes: fixes(r["dufoodie_fixes"]), restaurantFixes: fixes(r["restaurant_fixes"]) }
      : null,
    consultUrl: consult ? tag(consult) : null,
  };
}

/* ---------- Card presentation ---------- */

export const PROGRESS_STEPS = ["Requested", "Checking AI answers", "Final review", "Ready"] as const;

export function progressFor(status: AiVisibilityStatus): { step: number; title: string; detail: string } | null {
  switch (status) {
    case "none":
    case "sent":
      return null;
    case "pending_report":
      return { step: 0, title: "Your request is in", detail: "Dufoodie has your details and will start your check soon." };
    case "generating":
      return { step: 1, title: "We're checking what AI says about you", detail: "Dufoodie is asking AI the questions diners ask and preparing your report." };
    case "published":
      return { step: 2, title: "Your report is in final review", detail: "It will appear here as soon as Dufoodie releases it." };
    default: {
      const never: never = status;
      return never;
    }
  }
}

/** Dufoodie allows one free check per restaurant every 30 days. */
export function canRequestAgain(state: AiVisibilityState, now = Date.now()): boolean {
  if (state.status === "none") return true;
  if (!state.report || !state.submittedAt) return false;
  return now - Date.parse(state.submittedAt) >= 30 * 86_400_000;
}
