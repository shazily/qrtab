import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeSocialLinks } from "./customer-feedback";
import { z } from "zod";
import { googleListingPatch } from "./google-listing";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function requireManager(supabase: any, userId: string, restaurantId: string) {
  const { data: platform } = await supabase
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();
  if (platform) return;
  const { data } = await supabase
    .from("staff_users")
    .select("role")
    .eq("user_id", userId)
    .eq("restaurant_id", restaurantId)
    .in("role", ["manager", "owner"])
    .limit(1)
    .maybeSingle();
  if (!data) throw new Error("Only a manager can change this restaurant's setup");
}

function newToken() {
  return (crypto.randomUUID() + crypto.randomUUID()).replace(/-/g, "").slice(0, 36);
}

export const getRestaurantSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const [{ data: restaurant }, { data: branches }, { data: tables }, { data: staff }] = await Promise.all([
      supabase.from("restaurants").select("*").eq("id", data.restaurantId).maybeSingle(),
      supabase.from("branches").select("*").eq("restaurant_id", data.restaurantId).order("name"),
      supabase.from("restaurant_tables").select("*").eq("restaurant_id", data.restaurantId).order("table_number"),
      supabase.from("staff_users").select("id, role, email, branch_id").eq("restaurant_id", data.restaurantId),
    ]);
    return {
      restaurant,
      branches: (branches ?? []) as Record<string, string>[],
      tables: (tables ?? []).filter((t) => !t.is_service_station).map(({ is_service_station: _station, ...table }) => table),
      staff: (staff ?? []) as Record<string, string>[],
    };
  });

export const createBranch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; name: string; address?: string }) => {
    if (!d.name?.trim()) throw new Error("Branch name is required");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("max_branches")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { data: existing } = await supabase.from("branches").select("id").eq("restaurant_id", data.restaurantId);
    if (restaurant && (existing ?? []).length >= restaurant.max_branches)
      throw new Error("Your plan's branch limit has been reached");
    const { error } = await supabase
      .from("branches")
      .insert({ restaurant_id: data.restaurantId, name: data.name, address: data.address ?? null });
    if (error) throw error;
    return { ok: true };
  });

export const addTables = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; branchId: string; count: number }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("max_tables")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { data: existing } = await supabase
      .from("restaurant_tables")
      .select("id, table_number, branch_id, is_service_station")
      .eq("restaurant_id", data.restaurantId);
    const all = (existing ?? []).filter((t) => !t.is_service_station);
    const count = Math.max(1, Math.min(data.count || 1, 50));
    if (restaurant && all.length + count > restaurant.max_tables)
      throw new Error("Your plan's table limit has been reached");
    const inBranch = all.filter((t: { branch_id: string }) => t.branch_id === data.branchId);
    const highest = inBranch.reduce(
      (max: number, t: { table_number: string }) => Math.max(max, Number(t.table_number) || 0),
      0,
    );
    const rows = Array.from({ length: count }, (_, i) => ({
      restaurant_id: data.restaurantId,
      branch_id: data.branchId,
      table_number: String(highest + i + 1),
    }));
    const { error } = await supabase.from("restaurant_tables").insert(rows);
    if (error) throw error;
    return { ok: true };
  });

export const regenerateTableCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; tableId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurant_tables")
      .update({ qr_token: newToken() })
      .eq("id", data.tableId)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const updateBranding = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      restaurantId: string;
      name: string;
      description?: string;
      primaryColor: string;
      accentColor: string;
      logoUrl?: string;
      socialLinks?: Record<string, string>;
      googlePlaceId?: string;
      googleListingInput?: string;
    }) => {
      const fields = z.object({ restaurantId: z.string().uuid(), name: z.string().trim().min(1).max(200), description: z.string().max(4000).optional(), primaryColor: z.string(), accentColor: z.string(), logoUrl: z.string().optional(), socialLinks: z.record(z.string().max(2000)).optional(), googlePlaceId: z.string().optional(), googleListingInput: z.string().optional() }).parse(d);
      return { ...fields, ...(fields.socialLinks ? { socialLinks: normalizeSocialLinks(fields.socialLinks) } : {}) };
    },
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurants")
      .update({
        name: data.name,
        description: data.description ?? null,
        primary_color: data.primaryColor,
        accent_color: data.accentColor,
        logo_url: data.logoUrl || null,
        ...(data.socialLinks ? { social_links: data.socialLinks } : {}),
        ...(data.googleListingInput !== undefined ? googleListingPatch(data.googleListingInput) : data.googlePlaceId !== undefined ? googleListingPatch(data.googlePlaceId) : {}),
      })
      .eq("id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

import { normalizeWizard } from "@/lib/guest-wizard";
import { assertNotDemo } from "./demo-guard";

export const getGuestExperience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("auto_send_to_kitchen, wifi_ssid, wifi_password, loyalty_points_per_currency, guest_wizard")
      .eq("id", data.restaurantId)
      .maybeSingle();
    const { data: offers } = await supabase
      .from("restaurant_offers")
      .select("*")
      .eq("restaurant_id", data.restaurantId)
      .order("sort_order");
    return {
      settings: {
        autoSendToKitchen: false,
        wifiSsid: (restaurant?.wifi_ssid ?? "") as string,
        wifiPassword: (restaurant?.wifi_password ?? "") as string,
        loyaltyPointsPerCurrency: Number(restaurant?.loyalty_points_per_currency ?? 1),
        wizard: normalizeWizard(restaurant?.guest_wizard),
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      offers: (offers ?? []) as any[],
    };
  });

export const saveGuestExperience = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator(
    (d: {
      restaurantId: string;
      autoSendToKitchen: boolean;
      wifiSsid: string;
      wifiPassword: string;
      loyaltyPointsPerCurrency: number;
      wizard?: unknown;
    }) => d,
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurants")
      .update({
        auto_send_to_kitchen: false,
        wifi_ssid: data.wifiSsid || null,
        wifi_password: data.wifiPassword || null,
        loyalty_points_per_currency: data.loyaltyPointsPerCurrency || 1,
        ...(data.wizard ? { guest_wizard: normalizeWizard(data.wizard) } : {}),
      })
      .eq("id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

export const saveOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id?: string; kind: string; title: string; body: string }) => {
    if (!d.title?.trim()) throw new Error("Give the offer a title");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const row = {
      restaurant_id: data.restaurantId,
      kind: data.kind,
      title: data.title.trim(),
      body: data.body ?? "",
      is_active: true,
    };
    const { error } = data.id
      ? await supabase.from("restaurant_offers").update(row).eq("id", data.id).eq("restaurant_id", data.restaurantId)
      : await supabase.from("restaurant_offers").insert(row);
    if (error) throw error;
    return { ok: true };
  });

export const deleteOffer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; id: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurant_offers")
      .delete()
      .eq("id", data.id)
      .eq("restaurant_id", data.restaurantId);
    if (error) throw error;
    return { ok: true };
  });

/* ---------------- Loyalty (manager floor) ---------------- */

export const getLoyaltyMembers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { restaurantId: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { data: members } = await supabase
      .from("guest_profiles")
      .select("id, phone, full_name, points, visits, created_at")
      .eq("restaurant_id", data.restaurantId)
      .order("points", { ascending: false })
      .limit(100);
    const { data: restaurant } = await supabase
      .from("restaurants")
      .select("loyalty_points_per_currency")
      .eq("id", data.restaurantId)
      .maybeSingle();
    return {
      members: (members ?? []) as Record<string, string | number | null>[],
      pointsPerCurrency: Number(restaurant?.loyalty_points_per_currency ?? 1),
    };
  });

/** Step 1 of an in-person loyalty signup: issue a one-time code for the guest's phone. */
export const startLoyaltySignup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; phone: string }) => {
    if (!d.phone || d.phone.replace(/\D/g, "").length < 7) throw new Error("Enter a valid phone number");
    return d;
  })
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const phone = data.phone.replace(/\s/g, "");
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("guest_otps").insert({
      restaurant_id: data.restaurantId,
      phone,
      code,
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });
    if (error) throw error;
    // No SMS provider is connected yet, so the code is read out to the guest.
    return { sent: true, code };
  });

/** Step 2: confirm the code and enrol the guest. */
export const confirmLoyaltySignup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; phone: string; code: string; fullName?: string }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const phone = data.phone.replace(/\s/g, "");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: otp } = await supabaseAdmin
      .from("guest_otps")
      .select("id")
      .eq("restaurant_id", data.restaurantId)
      .eq("phone", phone)
      .eq("code", data.code.trim())
      .eq("consumed", false)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!otp) throw new Error("That code isn't right or has expired");
    await supabaseAdmin.from("guest_otps").update({ consumed: true }).eq("id", otp.id);

    const { data: existing } = await supabaseAdmin
      .from("guest_profiles")
      .select("id")
      .eq("restaurant_id", data.restaurantId)
      .eq("phone", phone)
      .maybeSingle();
    if (existing) {
      if (data.fullName) {
        await supabaseAdmin.from("guest_profiles").update({ full_name: data.fullName }).eq("id", existing.id);
      }
      return { enrolled: true, alreadyMember: true };
    }
    const { error } = await supabaseAdmin.from("guest_profiles").insert({
      restaurant_id: data.restaurantId,
      phone,
      full_name: data.fullName ?? null,
      visits: 0,
    });
    if (error) throw error;
    return { enrolled: true, alreadyMember: false };
  });

export const saveLoyaltyRate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth, assertNotDemo])
  .inputValidator((d: { restaurantId: string; pointsPerCurrency: number }) => d)
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    await requireManager(supabase, userId, data.restaurantId);
    const { error } = await supabase
      .from("restaurants")
      .update({ loyalty_points_per_currency: data.pointsPerCurrency })
      .eq("id", data.restaurantId);
    if (error) throw error;
    return { saved: true };
  });
