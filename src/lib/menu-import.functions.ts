import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { IMPORT_MIME, MAX_IMPORT_BYTES, MAX_IMPORT_FILES, normalizeMenu, type ImportedMenu, type MenuScanFailure } from "./menu-import";
import { assertNotDemo } from "./demo-guard";

type InFile = { name: string; type: string; data: string; region?: boolean }; // data = base64 (no prefix)
// Counted per part: a detailed menu is scanned as several small parts, each saved on its own.
const HOURLY_LIMIT = 60;

async function sha(s: string) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const extractMenu = createServerFn({ method: "POST" })
  .inputValidator((d: { files: InFile[] }) => {
    if (!Array.isArray(d?.files) || !d.files.length) throw new Error("Add at least one menu photo or PDF.");
    if (d.files.length > MAX_IMPORT_FILES) throw new Error(`Up to ${MAX_IMPORT_FILES} files at a time.`);
    for (const f of d.files) {
      if (!(IMPORT_MIME as readonly string[]).includes(f.type)) throw new Error("Use JPG, PNG, WebP or PDF files.");
      if (typeof f.data !== "string" || f.data.length * 0.75 > MAX_IMPORT_BYTES) throw new Error("A file is too large (max 6 MB).");
    }
    return d;
  })
  .handler(async ({ data }) => {
    await (await import("./demo-guard.server")).assertCallerNotDemo();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const clientHash = await sha(`menu-import:${ip}`);
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await supabaseAdmin.from("menu_imports").select("id", { count: "exact", head: true }).eq("client_hash", clientHash).gte("created_at", since);
    if ((count ?? 0) >= HOURLY_LIMIT) {
      const failure: MenuScanFailure = { kind: "limit", message: "You've reached this hour's scan limit. Type your menu now, or try scanning again in an hour.", retryAfterSeconds: null };
      return { ok: false as const, failure };
    }
    const { callMenuVision, MenuScanError } = await import("./menu-vision.server");
    try {
      const menu = normalizeMenu((await callMenuVision(data.files.map((f) => ({ name: f.name, type: f.type, data: f.data, ...(f.region === true ? { region: true } : {}) })), process.env["GEMINI_API_KEY"])) as Parameters<typeof normalizeMenu>[0]);
      if (!menu.categories.length) throw new MenuScanError("empty", "No dishes could be read. Try clearer, straight-on photos.");
      const { data: row, error } = await supabaseAdmin.from("menu_imports").insert({ client_hash: clientHash, file_count: data.files.length, menu: JSON.parse(JSON.stringify(menu)) }).select("id,claim_token").single();
      if (error) throw error;
      return { ok: true as const, importId: row.id as string, claimToken: row.claim_token as string, menu };
    } catch (e) {
      if (!(e instanceof MenuScanError)) console.error("menu import failed", e);
      const failure: MenuScanFailure = e instanceof MenuScanError ? e.toFailure()
        : { kind: "temporary", message: "Your menu couldn't be saved. Please try again.", retryAfterSeconds: null };
      await supabaseAdmin.from("menu_imports").insert({ client_hash: clientHash, file_count: data.files.length, status: "failed", error: `${failure.kind}: ${failure.message}`.slice(0, 300) });
      return { ok: false as const, failure };
    }
  });

const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "restaurant";

export const claimMenuImport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  // A null importId means the menu was typed by hand (or skipped) after a scan was unavailable.
  .inputValidator((d: { importId: string | null; claimToken: string | null; restaurantName: string; menu: ImportedMenu; tableCount?: number; cuisine?: string[] }) => {
    if (!d || !!d.importId !== !!d.claimToken) throw new Error("This menu draft has expired. Please upload again.");
    if (!d.restaurantName?.trim()) throw new Error("Enter your restaurant name.");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { userId, claims } = context;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let importId: string | null = null;
    if (data.importId) {
      const { data: imp } = await supabaseAdmin.from("menu_imports").select("id,status,claim_token,claimed_restaurant_id").eq("id", data.importId).maybeSingle();
      if (!imp || imp.claim_token !== data.claimToken) throw new Error("This menu draft could not be found.");
      if (imp.status === "claimed" && imp.claimed_restaurant_id) return { restaurantId: imp.claimed_restaurant_id as string };
      if (imp.status !== "extracted") throw new Error("This menu draft cannot be used.");
      importId = imp.id as string;
    }
    // Edited menu from the review step, re-normalised server-side.
    const menu = normalizeMenu({ restaurant_name: data.restaurantName, cuisine: Array.isArray(data.cuisine) ? data.cuisine.slice(0, 5) : [], currency: data.menu?.currency ?? "AED", warnings: [],
      categories: (data.menu?.categories ?? []).slice(0, 60).map((c) => ({ name: c.name, items: (c.items ?? []).slice(0, 200).map((it) => ({
        name: it.name, description: it.description, price_text: it.price == null ? null : String(it.price), is_veg: it.is_veg, is_spicy: it.is_spicy,
        variants: (it.variants ?? []).slice(0, 10).map((v) => ({ name: v.name, price_text: v.price == null ? null : String(v.price) })) })) })) });
    // Scanned menus must contain dishes; a hand-typed menu may be empty and filled in later from the menu manager.
    if (importId && !menu.categories.length) throw new Error("Your menu has no dishes.");

    const name = data.restaurantName.trim().slice(0, 80);
    let slug = slugify(name);
    const { data: taken } = await supabaseAdmin.from("restaurants").select("id").eq("slug", slug).maybeSingle();
    if (taken) slug = `${slug}-${crypto.randomUUID().slice(0, 5)}`;
    const tables = Math.max(1, Math.min(data.tableCount ?? 10, 20));

    // Every sign-up starts on the Digital Menu; only TableQR turns ordering on.
    const { data: r, error: rErr } = await supabaseAdmin.from("restaurants").insert({ name, slug, plan: "free_trial", ordering_enabled: false, description: menu.cuisine.length ? menu.cuisine.join(" · ") : null }).select("id").single();
    if (rErr) throw new Error("Could not create the restaurant.");
    const rid = r.id as string;
    try {
      const { data: b, error: bErr } = await supabaseAdmin.from("branches").insert({ restaurant_id: rid, name: "Main branch" }).select("id").single();
      if (bErr) throw bErr;
      const { error: tErr } = await supabaseAdmin.from("restaurant_tables").insert(Array.from({ length: tables }, (_, i) => ({ restaurant_id: rid, branch_id: b.id, table_number: String(i + 1) })));
      if (tErr) throw tErr;
      const { error: sErr } = await supabaseAdmin.from("staff_users").insert({ user_id: userId, restaurant_id: rid, branch_id: b.id, role: "owner", email: (claims as { email?: string }).email ?? null });
      if (sErr) throw sErr;
      for (const [ci, c] of menu.categories.entries()) {
        const { data: cat, error: cErr } = await supabaseAdmin.from("menu_categories").insert({ restaurant_id: rid, name: c.name, sort_order: ci }).select("id").single();
        if (cErr) throw cErr;
        const { data: items, error: iErr } = await supabaseAdmin.from("menu_items").insert(c.items.map((it, ii) => ({
          restaurant_id: rid, category_id: cat.id, name: it.name, notes: it.description, base_price: it.price ?? 0,
          is_veg: it.is_veg, is_spicy: it.is_spicy, is_active: it.price != null, sort_order: ii }))).select("id");
        if (iErr) throw iErr;
        const variants = c.items.flatMap((it, ii) => {
          const savedItem = items?.[ii];
          if (!savedItem) throw new Error("A menu item was not saved.");
          return it.variants.filter((v) => v.price != null).map((v, vi) => ({ restaurant_id: rid, menu_item_id: savedItem.id, variant_name: v.name, price: v.price as number, sort_order: vi }));
        });
        if (variants.length) { const { error } = await supabaseAdmin.from("menu_item_variants").insert(variants); if (error) throw error; }
      }
      if (importId) await supabaseAdmin.from("menu_imports").update({ status: "claimed", claimed_restaurant_id: rid }).eq("id", importId);
      return { restaurantId: rid };
    } catch (e) {
      console.error("claim failed", e);
      await supabaseAdmin.from("restaurants").delete().eq("id", rid); // cascade rollback
      throw new Error("Restaurant setup failed. Please try again.");
    }
  });
